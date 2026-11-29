using System;
using System.Collections.Generic;
using System.Linq;
using System.Net.Http;
using System.Net.Http.Json;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using Pos.Api.Data;
using Pos.Api.Models;

namespace Pos.Api.Services;

// ============================================================
// SYNC
//
// Moves what happened on a business host up to the cloud, and brings entitlements back down.
//
// The governing rule: SYNC MUST NEVER BE ABLE TO STOP A SHOP SELLING. Every failure path here
// ends in "log it, back off, try later" — never in an exception that reaches a till. A shop with
// no internet for a week should notice nothing except a banner, and should find all seven days of
// sales waiting at head office when the line comes back.
//
// Ordering matters and is deliberate:
//   1. Orders      — the money. If only one thing syncs, this is it.
//   2. Expenses    — money out.
//   3. CashShifts  — reconciliation, useless without the orders it reconciles.
//   4. Stock       — largest volume, least urgent; safe to lag.
// ============================================================

public sealed record SyncOutcome(string EntityType, int Attempted, int Succeeded, bool Ok, string? Error)
{
    public static SyncOutcome Nothing(string entityType) => new(entityType, 0, 0, true, null);
}

public interface ISyncService
{
    /// <summary>Pushes every pending entity type for one tenant, newest cursor first.</summary>
    Task<IReadOnlyList<SyncOutcome>> PushAllAsync(Guid tenantId, CancellationToken ct = default);

    /// <summary>Pulls entitlements down so a host learns about a plan change or a suspension.</summary>
    Task<SyncOutcome> PullEntitlementsAsync(Guid tenantId, CancellationToken ct = default);

    /// <summary>Pulls the head-office catalogue down, but only where head office owns it.</summary>
    Task<SyncOutcome> PullCatalogAsync(Guid tenantId, CancellationToken ct = default);
}

public class SyncService : ISyncService
{
    /// <summary>Kept small on purpose: a shop on a bad connection is far better served by twenty
    /// batches of 100 that mostly land than by one batch of 2,000 that times out every time.</summary>
    private const int BatchSize = 100;

    private readonly AppDbContext _db;
    private readonly IHttpClientFactory _httpFactory;
    private readonly IConfiguration _config;
    private readonly HostLink _link;
    private readonly HostEntitlementMirror _mirror;
    private readonly CatalogMirror _catalog;
    private readonly ILogger<SyncService> _log;

    public SyncService(
        AppDbContext db,
        IHttpClientFactory httpFactory,
        IConfiguration config,
        HostLink link,
        HostEntitlementMirror mirror,
        CatalogMirror catalog,
        ILogger<SyncService> log)
    {
        _db = db;
        _httpFactory = httpFactory;
        _config = config;
        _link = link;
        _mirror = mirror;
        _catalog = catalog;
        _log = log;
    }

    private string? CloudUrl => _link.CloudUrl;
    private string? BusinessId => _link.BusinessId;
    private string? SyncKey => _link.SyncKey;

    public async Task<IReadOnlyList<SyncOutcome>> PushAllAsync(Guid tenantId, CancellationToken ct = default)
    {
        var results = new List<SyncOutcome>();
        if (string.IsNullOrWhiteSpace(CloudUrl))
            return results; // standalone host with no cloud configured: nothing to do, not an error

        // Money first. If the connection dies halfway through, the shop's sales are already up.
        foreach (var entityType in new[] { "Order", "OrderReturn", "Expense", "CashShift", "StockLedgerEntry" })
        {
            ct.ThrowIfCancellationRequested();
            var cursor = await GetCursorAsync(tenantId, entityType);
            // Replay older batches once when a newer wire format can repair historical data.
            var syncVersion = entityType switch
            {
                "Order" => "order-payment-v1",
                "CashShift" => "closing-corrections-v1",
                "StockLedgerEntry" => "outlet-balances-v2",
                _ => null
            };
            if (syncVersion != null && cursor.SnapshotVersion != syncVersion)
            {
                cursor.LastSyncedAt = DateTime.UnixEpoch;
                cursor.LastSyncedRecordId = null;
                cursor.SnapshotVersion = syncVersion;
                await _db.SaveChangesAsync(ct);
            }

            // Respect backoff: a host that has failed six times running should not try every tick.
            if (cursor.ConsecutiveFailures > 0 && cursor.NextAttemptAfter(cursor.LastAttemptAt ?? DateTime.UtcNow) > DateTime.UtcNow)
                continue;

            var outcome = await PushEntityAsync(tenantId, entityType, cursor, ct);
            results.Add(outcome);

            // One entity type failing must not stop the rest — stock timing out should never
            // hold up tomorrow's sales.
        }
        return results;
    }

    private async Task<SyncOutcome> PushEntityAsync(Guid tenantId, string entityType, SyncCursor cursor, CancellationToken ct)
    {
        var batchId = Guid.NewGuid().ToString("N");
        var startedAt = DateTime.UtcNow;

        List<object> payload;
        DateTime? newWatermark;
        Guid? lastId;

        try
        {
            (payload, newWatermark, lastId) = await CollectAsync(tenantId, entityType, cursor.LastSyncedAt, cursor.LastSyncedRecordId, ct);
        }
        catch (Exception ex)
        {
            _log.LogWarning(ex, "Sync: could not read pending {EntityType} for tenant {TenantId}", entityType, tenantId);
            return new SyncOutcome(entityType, 0, 0, false, ex.Message);
        }

        if (payload.Count == 0) return SyncOutcome.Nothing(entityType);

        var log = new SyncLog
        {
            TenantId = tenantId,
            HostIdentifier = BusinessId,
            Direction = SyncDirection.Push,
            EntityType = entityType,
            BatchId = batchId,
            RecordsAttempted = payload.Count,
            Status = SyncStatus.InProgress,
            StartedAt = startedAt
        };
        _db.SyncLogs.Add(log);
        await _db.SaveChangesAsync(ct);

        try
        {
            var client = _httpFactory.CreateClient("cloud-sync");
            client.Timeout = TimeSpan.FromSeconds(60);

            var request = new HttpRequestMessage(HttpMethod.Post, $"{CloudUrl!.TrimEnd('/')}/api/sync/receive")
            {
                Content = JsonContent.Create(new
                {
                    businessId = BusinessId,
                    tenantId,
                    entityType,
                    batchId,
                    records = payload
                })
            };
            if (!string.IsNullOrWhiteSpace(SyncKey))
                request.Headers.Add("X-Sync-Key", SyncKey);

            var response = await client.SendAsync(request, ct);
            var body = await response.Content.ReadAsStringAsync(ct);

            if (!response.IsSuccessStatusCode)
                throw new HttpRequestException($"Cloud returned {(int)response.StatusCode}: {Truncate(body, 300)}");

            using var acknowledgement = JsonDocument.Parse(body);
            var reply = acknowledgement.RootElement;
            if (reply.ValueKind != JsonValueKind.Object ||
                !reply.TryGetProperty("accepted", out var acceptedValue) || !acceptedValue.TryGetInt32(out var accepted) ||
                !reply.TryGetProperty("rejected", out var rejectedValue) || !rejectedValue.TryGetInt32(out var rejected) ||
                accepted < 0 || rejected < 0 || (long)accepted + rejected > payload.Count)
                throw new JsonException("Head office did not acknowledge the sync batch.");

            if (entityType == "OrderReturn" && (!reply.TryGetProperty("entityType", out var acknowledgedType) ||
                acknowledgedType.ValueKind != JsonValueKind.String || acknowledgedType.GetString() != entityType))
                throw new JsonException("Head office must be upgraded before it can import branch returns.");

            // A malformed or incomplete reply keeps the cursor where it was. Confirmed rejections
            // are visible in the sync log and do not hold up subsequent batches.
            var settled = accepted + rejected == payload.Count;

            log.RecordsSucceeded = accepted;
            log.RecordsFailed = rejected;
            log.Status = settled && rejected == 0 ? SyncStatus.Success : SyncStatus.Partial;
            log.ErrorMessage = rejected > 0
                ? $"{rejected} of {payload.Count} record(s) rejected at the cloud."
                : (!settled ? $"Cloud acknowledged {accepted} of {payload.Count}." : null);
            log.CompletedAt = DateTime.UtcNow;
            log.DurationMs = (int)(log.CompletedAt.Value - startedAt).TotalMilliseconds;

            // Advance on a settled batch, not only a perfect one. Every receiver is idempotent, so
            // re-sending is always safe — but a record that will never be acceptable must not stop
            // the shop's later sales from reaching head office.
            if (settled && newWatermark.HasValue)
            {
                cursor.LastSyncedAt = newWatermark.Value;
                cursor.LastSyncedRecordId = lastId;
                cursor.ConsecutiveFailures = 0;
                cursor.LastError = null;
            }
            cursor.LastAttemptAt = DateTime.UtcNow;
            cursor.UpdatedAt = DateTime.UtcNow;

            await _db.SaveChangesAsync(ct);
            return new SyncOutcome(entityType, payload.Count, accepted, log.Status == SyncStatus.Success, null);
        }
        catch (Exception ex)
        {
            log.Status = SyncStatus.Failed;
            log.ErrorMessage = Truncate(ex.Message, 500);
            log.CompletedAt = DateTime.UtcNow;
            log.DurationMs = (int)(log.CompletedAt.Value - startedAt).TotalMilliseconds;

            cursor.ConsecutiveFailures += 1;
            cursor.LastAttemptAt = DateTime.UtcNow;
            cursor.LastError = Truncate(ex.Message, 500);
            cursor.UpdatedAt = DateTime.UtcNow;

            await _db.SaveChangesAsync(CancellationToken.None);
            _log.LogWarning("Sync: {EntityType} batch {BatchId} failed ({Failures} in a row): {Error}",
                entityType, batchId, cursor.ConsecutiveFailures, ex.Message);

            return new SyncOutcome(entityType, payload.Count, 0, false, ex.Message);
        }
    }

    /// <summary>
    /// Reads one batch of records created after the watermark.
    ///
    /// Everything is projected to a flat anonymous shape rather than sent as EF entities: the
    /// wire format must not change just because a navigation property was added.
    /// </summary>
    private async Task<(List<object> Records, DateTime? Watermark, Guid? LastId)> CollectAsync(
        Guid tenantId, string entityType, DateTime after, Guid? afterId, CancellationToken ct)
    {
        switch (entityType)
        {
            case "Order":
            {
                // A waiter tab or a COD order may have reached HQ before anyone paid for it.
                var page = await _db.Orders.IgnoreQueryFilters().AsNoTracking().Include(o => o.Items)
                    .Where(o => o.TenantId == tenantId)
                    .Select(o => new { Order = o, PaidOrCreated = o.PaidAt > o.CreatedAt ? o.PaidAt.Value : o.CreatedAt })
                    .Select(x => new { x.Order, ChangedAt = x.Order.CompletedAt > x.PaidOrCreated
                        ? x.Order.CompletedAt.Value : x.PaidOrCreated })
                    .Where(x => x.ChangedAt > after || (x.ChangedAt == after && afterId.HasValue &&
                        x.Order.Id.CompareTo(afterId.GetValueOrDefault()) > 0))
                    .OrderBy(x => x.ChangedAt).ThenBy(x => x.Order.Id).Take(BatchSize).ToListAsync(ct);
                if (page.Count == 0) return (new List<object>(), null, null);
                var rows = page.Select(x => x.Order).ToList();

                // A pharmacy's prescription goes with its sale, so head office's controlled-medicine
                // register has it too. Its photo stays on this host.
                var orderIds = rows.Select(o => o.Id).ToList();
                var prescriptions = await _db.Prescriptions.IgnoreQueryFilters().AsNoTracking()
                    .Where(p => orderIds.Contains(p.OrderId))
                    .ToDictionaryAsync(p => p.OrderId, ct);
                var stockCosts = await _db.StockLedgerEntries.IgnoreQueryFilters().AsNoTracking()
                    .Where(e => e.TenantId == tenantId && e.ReferenceType == "Order" && e.ReferenceId != null
                        && orderIds.Contains(e.ReferenceId.Value) && e.MovementType == StockMovementType.SaleConsumption)
                    .GroupBy(e => e.ReferenceId!.Value)
                    .Select(g => new { Id = g.Key, Cost = g.Sum(e => -e.QuantityChange * e.UnitCostPKR) })
                    .ToDictionaryAsync(x => x.Id, x => x.Cost, ct);

                var records = rows.Select(o => (object)new
                {
                    o.Id, o.TenantId, o.BranchId, o.OrderNumber,
                    orderType = o.OrderType.ToString(), status = o.Status.ToString(),
                    o.SubTotalPKR, o.DiscountPKR, o.TaxPKR, o.TotalPKR,
                    paymentMethod = o.PaymentMethod.ToString(),
                    o.AmountPaidPKR, o.ChangeDuePKR, o.IsPaid,
                    o.PaidAt, o.CashShiftId, stockCostPKR = stockCosts.GetValueOrDefault(o.Id),
                    o.CashierName, o.CreatedByRole, o.CreatedAt, o.CompletedAt,
                    // Provenance travels with the sale so the cloud can reconcile an offline
                    // capture against the price the catalogue would give today.
                    o.ClientLocalId, o.IsOfflineOrigin, o.CapturedAt,
                    o.DeviceReportedTotalPKR, o.PriceVariancePKR, o.HasPriceVariance,
                    o.CustomerId, o.CustomerName, o.CustomerPhone,
                    items = o.Items.Select(i => new
                    {
                        i.Id, i.ProductId, i.ProductName, i.Quantity,
                        i.UnitPricePKR, i.TotalPricePKR, i.ModifiersSummary,
                        i.DeviceReportedUnitPricePKR,
                        // A medicine sold loose: what one of the quantity was (box, strip, tablet).
                        saleUnit = i.SaleUnit?.ToString(), i.UnitsPerSaleUnit,
                        // How the line was taxed, for the tax-by-rate report at head office.
                        taxTreatment = i.TaxTreatment?.ToString(), i.TaxRatePercent, i.TaxPKR
                    }),
                    prescription = prescriptions.TryGetValue(o.Id, out var rx)
                        ? new
                        {
                            rx.Id, rx.PatientName, rx.PatientPhone, rx.PatientCnic, rx.DoctorName, rx.DoctorRegistrationNo,
                            rx.PrescribedOn, rx.Notes, rx.RecordedBy, rx.CreatedAt
                        }
                        : null
                }).ToList();
                return (records, page[^1].ChangedAt, rows[^1].Id);
            }

            case "OrderReturn":
            {
                var rows = await _db.OrderReturns.IgnoreQueryFilters().AsNoTracking().Include(r => r.Lines)
                    .Where(r => r.TenantId == tenantId && (r.CreatedAt > after ||
                        (r.CreatedAt == after && afterId.HasValue && r.Id.CompareTo(afterId.GetValueOrDefault()) > 0)))
                    .OrderBy(r => r.CreatedAt).ThenBy(r => r.Id).Take(BatchSize).ToListAsync(ct);
                if (rows.Count == 0) return (new List<object>(), null, null);

                // Older returns predate the saved restock cost. Their original stock ledger is the source.
                var ids = rows.Select(r => r.Id).ToList();
                var costs = await _db.StockLedgerEntries.IgnoreQueryFilters().Where(e => e.TenantId == tenantId &&
                        e.ReferenceType == "OrderReturn" && e.ReferenceId.HasValue && ids.Contains(e.ReferenceId.Value)
                        && e.MovementType == StockMovementType.SaleReturn)
                    .GroupBy(e => e.ReferenceId).Select(g => new { Id = g.Key!.Value, Cost = g.Sum(e => e.QuantityChange * e.UnitCostPKR) })
                    .ToDictionaryAsync(x => x.Id, x => x.Cost, ct);
                var records = rows.Select(r => (object)new
                {
                    r.Id, r.BranchId, r.OrderId, r.ReturnNumber, refundMethod = r.RefundMethod.ToString(),
                    r.SubTotalRefundedPKR, r.TaxRefundedPKR, r.TotalRefundedPKR,
                    restockedCostPKR = r.RestockedCostPKR > 0 ? r.RestockedCostPKR : Math.Round(costs.GetValueOrDefault(r.Id), 2),
                    r.Restocked, r.ExternalRefundReference, r.Reason, r.CreatedBy, r.CreatedAt, r.FiscalInvoiceNumber,
                    lines = r.Lines.Select(l => new { l.Id, l.OrderItemId, l.Quantity, l.UnitPricePKR, l.TotalPKR })
                }).ToList();
                return (records, rows[^1].CreatedAt, rows[^1].Id);
            }

            case "Expense":
            {
                var rows = await _db.Expenses.IgnoreQueryFilters().AsNoTracking()
                    .Where(e => e.TenantId == tenantId && e.CreatedAt > after)
                    .OrderBy(e => e.CreatedAt).Take(BatchSize).ToListAsync(ct);
                if (rows.Count == 0) return (new List<object>(), null, null);

                var records = rows.Select(e => (object)new
                {
                    e.Id, e.TenantId, e.BranchId, e.ExpenseNumber, e.Category, e.Description,
                    e.PayeeName, e.SupplierId, e.AmountPKR, e.TaxPKR, e.TotalPKR, e.ExpenseDate,
                    paymentMethod = e.PaymentMethod.ToString(), status = e.Status.ToString(),
                    e.ExpenseAccountId, e.PaidFromAccountId, e.JournalEntryId,
                    e.CreatedByName, e.ApprovedAt, e.PaidAt, e.ReceiptReference, e.CreatedAt
                }).ToList();
                return (records, rows[^1].CreatedAt, rows[^1].Id);
            }

            case "CashShift":
            {
                // Only closed shifts. An open shift's numbers are still moving, and syncing a
                // half-counted drawer would put a figure at head office that is wrong by design.
                //
                // CashShift carries no TenantId of its own, so the tenant reaches it through its
                // branches. Skipping that filter would push another business's drawer counts up
                // whenever two tenants shared a host — the one thing multi-tenant sync must never
                // do.
                var branchIds = await _db.Branches.IgnoreQueryFilters().AsNoTracking()
                    .Where(b => b.TenantId == tenantId)
                    .Select(b => b.Id)
                    .ToListAsync(ct);

                var page = await _db.CashShifts.IgnoreQueryFilters().AsNoTracking()
                    .Where(s => branchIds.Contains(s.BranchId) && s.IsClosed && s.ClosedAt != null)
                    .Select(s => new { Shift = s, ChangedAt = s.ClosingUpdatedAt ?? s.ClosedAt!.Value })
                    .Where(x => x.ChangedAt > after || (x.ChangedAt == after && afterId.HasValue &&
                        x.Shift.Id.CompareTo(afterId.GetValueOrDefault()) > 0))
                    .OrderBy(x => x.ChangedAt).ThenBy(x => x.Shift.Id).Take(BatchSize).ToListAsync(ct);
                if (page.Count == 0) return (new List<object>(), null, null);

                var records = page.Select(x => x.Shift).Select(s => (object)new
                {
                    s.Id, s.BranchId, s.TerminalId, s.TerminalName, s.CashierName, s.OpenedAt, s.ClosedAt, s.ClosingUpdatedAt,
                    s.OpeningFloatPKR, s.CashSalesPKR, s.CashReceivedPKR, s.CashPaidOutPKR,
                    s.ExpectedCashPKR, s.ActualCashCountedPKR, s.VariancePKR, s.Notes
                }).ToList();
                return (records, page[^1].ChangedAt, page[^1].Shift.Id);
            }

            case "StockLedgerEntry":
            {
                var rows = await _db.StockLedgerEntries.IgnoreQueryFilters().AsNoTracking()
                    .Where(s => s.TenantId == tenantId && (s.CreatedAt > after ||
                        (s.CreatedAt == after && afterId.HasValue && s.Id.CompareTo(afterId.GetValueOrDefault()) > 0)))
                    .OrderBy(s => s.CreatedAt).ThenBy(s => s.Id).Take(BatchSize).ToListAsync(ct);
                if (rows.Count == 0) return (new List<object>(), null, null);

                var records = rows.Select(s => (object)new
                {
                    s.Id, s.TenantId, s.BranchId, s.IngredientId, s.ProductId,
                    movementType = s.MovementType.ToString(),
                    s.QuantityChange, s.UnitCostPKR, s.BalanceAfter,
                    s.ReferenceType, s.ReferenceId, s.Notes, s.CreatedBy, s.CreatedAt
                }).ToList();
                return (records, rows[^1].CreatedAt, rows[^1].Id);
            }

            default:
                return (new List<object>(), null, null);
        }
    }

    public async Task<SyncOutcome> PullEntitlementsAsync(Guid tenantId, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(CloudUrl)) return SyncOutcome.Nothing("Entitlements");

        var startedAt = DateTime.UtcNow;
        try
        {
            var client = _httpFactory.CreateClient("cloud-sync");
            client.Timeout = TimeSpan.FromSeconds(30);

            var request = new HttpRequestMessage(HttpMethod.Get,
                $"{CloudUrl!.TrimEnd('/')}/api/sync/entitlements?businessId={BusinessId}&tenantId={tenantId}");
            if (!string.IsNullOrWhiteSpace(SyncKey)) request.Headers.Add("X-Sync-Key", SyncKey);

            var response = await client.SendAsync(request, ct);
            if (!response.IsSuccessStatusCode)
                throw new HttpRequestException($"Cloud returned {(int)response.StatusCode}");

            // Fetching was never the point — applying it is. A host that pulls a suspension and
            // then keeps selling is worse than one that never looked.
            var body = await response.Content.ReadAsStringAsync(ct);
            using var doc = JsonDocument.Parse(body);
            var applied = await _mirror.ApplyAsync(tenantId, doc.RootElement, ct);

            _db.SyncLogs.Add(new SyncLog
            {
                TenantId = tenantId, HostIdentifier = BusinessId,
                Direction = SyncDirection.Pull, EntityType = "Entitlements",
                BatchId = Guid.NewGuid().ToString("N"),
                RecordsAttempted = 1, RecordsSucceeded = 1,
                // Fetched but unusable is not a successful pull: it needs a warning, not a tick.
                Status = applied.SkippedBecause == null ? SyncStatus.Success : SyncStatus.Partial,
                ErrorMessage = applied.SkippedBecause,
                StartedAt = startedAt, CompletedAt = DateTime.UtcNow,
                DurationMs = (int)(DateTime.UtcNow - startedAt).TotalMilliseconds
            });
            await _db.SaveChangesAsync(ct);
            return new SyncOutcome("Entitlements", 1, 1, applied.SkippedBecause == null, applied.SkippedBecause);
        }
        catch (Exception ex)
        {
            _db.SyncLogs.Add(new SyncLog
            {
                TenantId = tenantId, HostIdentifier = BusinessId,
                Direction = SyncDirection.Pull, EntityType = "Entitlements",
                BatchId = Guid.NewGuid().ToString("N"),
                RecordsAttempted = 1, RecordsSucceeded = 0, RecordsFailed = 1,
                Status = SyncStatus.Failed, ErrorMessage = Truncate(ex.Message, 500),
                StartedAt = startedAt, CompletedAt = DateTime.UtcNow
            });
            await _db.SaveChangesAsync(CancellationToken.None);
            return new SyncOutcome("Entitlements", 1, 0, false, ex.Message);
        }
    }

    /// <summary>
    /// Brings head office's catalogue down onto this till.
    ///
    /// Decided before any network: a business that lets its branches edit the menu has nothing to
    /// fetch, and fetching it anyway would be a request whose only possible outcome is overwriting
    /// somebody's work. The mirror checks the same policy again at apply time, so a future caller
    /// cannot get round it by calling the endpoint directly.
    /// </summary>
    public async Task<SyncOutcome> PullCatalogAsync(Guid tenantId, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(CloudUrl)) return SyncOutcome.Nothing("Catalog");

        var settings = await _db.TenantSettings.IgnoreQueryFilters()
            .FirstOrDefaultAsync(s => s.TenantId == tenantId, ct);
        if (settings == null || settings.CatalogControl != CatalogControl.HeadOfficeOnly)
            return SyncOutcome.Nothing("Catalog");

        var cursor = await GetCursorAsync(tenantId, "Catalog");
        if (cursor.ConsecutiveFailures > 0
            && cursor.NextAttemptAfter(cursor.LastAttemptAt ?? DateTime.UtcNow) > DateTime.UtcNow)
            return SyncOutcome.Nothing("Catalog");

        var branchId = await ResolveBranchIdAsync(ct);
        if (branchId == null)
        {
            // Without a branch there are no per-branch prices to reconcile, and a host that cannot
            // say where it sits should not be guessing at one.
            cursor.LastAttemptAt = DateTime.UtcNow;
            cursor.UpdatedAt = DateTime.UtcNow;
            await _db.SaveChangesAsync(ct);
            return SyncOutcome.Nothing("Catalog");
        }

        var startedAt = DateTime.UtcNow;
        var attempted = 1;
        try
        {
            var client = _httpFactory.CreateClient("cloud-sync");
            client.Timeout = TimeSpan.FromSeconds(60);

            var known = string.IsNullOrEmpty(cursor.SnapshotVersion)
                ? string.Empty
                : $"&known={Uri.EscapeDataString(cursor.SnapshotVersion)}";
            var request = new HttpRequestMessage(HttpMethod.Get,
                $"{CloudUrl!.TrimEnd('/')}/api/sync/catalog?businessId={BusinessId}&tenantId={tenantId}{known}");
            if (!string.IsNullOrWhiteSpace(SyncKey)) request.Headers.Add("X-Sync-Key", SyncKey);

            var response = await client.SendAsync(request, ct);
            var body = await response.Content.ReadAsStringAsync(ct);
            if (!response.IsSuccessStatusCode)
                throw new HttpRequestException($"Cloud returned {(int)response.StatusCode}: {Truncate(body, 300)}");

            var pull = JsonSerializer.Deserialize<CatalogPullResponse>(body, JsonOptions)
                ?? throw new JsonException("Cloud returned an empty catalogue payload.");

            if (pull.Unchanged || pull.Catalog == null)
            {
                // The menu has not moved. Nothing to write, nothing to log — a green line every
                // five minutes for "still the same menu" would bury the lines that matter.
                cursor.ConsecutiveFailures = 0;
                cursor.LastError = null;
                cursor.LastAttemptAt = DateTime.UtcNow;
                cursor.UpdatedAt = DateTime.UtcNow;
                await _db.SaveChangesAsync(ct);
                return SyncOutcome.Nothing("Catalog");
            }

            var applied = await _catalog.ApplyAsync(tenantId, branchId, pull.Catalog, ct);

            var log = new SyncLog
            {
                TenantId = tenantId, HostIdentifier = BusinessId,
                Direction = SyncDirection.Pull, EntityType = "Catalog",
                BatchId = Guid.NewGuid().ToString("N"),
                RecordsAttempted = pull.Catalog.Products.Count,
                RecordsSucceeded = applied.Applied ? applied.ProductsWritten : 0,
                // A refusal is reported, not swallowed: an empty head-office catalogue arriving at
                // a till that has five hundred items is a problem somebody should see.
                Status = applied.Applied
                    ? (applied.Reasons.Count == 0 ? SyncStatus.Success : SyncStatus.Partial)
                    : SyncStatus.Partial,
                ErrorMessage = applied.Applied ? applied.ReasonSummary : applied.SkippedBecause,
                StartedAt = startedAt, CompletedAt = DateTime.UtcNow,
                DurationMs = (int)(DateTime.UtcNow - startedAt).TotalMilliseconds
            };
            _db.SyncLogs.Add(log);

            if (applied.Applied)
            {
                cursor.SnapshotVersion = pull.CatalogVersion;
                cursor.ConsecutiveFailures = 0;
                cursor.LastError = null;
            }
            // Not applied: the version is deliberately left where it was, so the next tick asks
            // again rather than concluding the problem solved itself.
            cursor.LastAttemptAt = DateTime.UtcNow;
            cursor.UpdatedAt = DateTime.UtcNow;

            await _db.SaveChangesAsync(ct);
            return new SyncOutcome("Catalog", attempted,
                applied.Applied ? applied.ProductsWritten : 0, applied.Applied,
                applied.Applied ? applied.ReasonSummary : applied.SkippedBecause);
        }
        catch (Exception ex) when (!ct.IsCancellationRequested)
        {
            // The mirror rolled back. Discard its pending inserts before saving the failure log.
            _db.ChangeTracker.Clear();
            cursor = await GetCursorAsync(tenantId, "Catalog");
            _db.SyncLogs.Add(new SyncLog
            {
                TenantId = tenantId, HostIdentifier = BusinessId,
                Direction = SyncDirection.Pull, EntityType = "Catalog",
                BatchId = Guid.NewGuid().ToString("N"),
                RecordsAttempted = attempted, RecordsSucceeded = 0, RecordsFailed = attempted,
                Status = SyncStatus.Failed, ErrorMessage = Truncate(ex.Message, 500),
                StartedAt = startedAt, CompletedAt = DateTime.UtcNow
            });

            cursor.ConsecutiveFailures += 1;
            cursor.LastAttemptAt = DateTime.UtcNow;
            cursor.LastError = Truncate(ex.Message, 500);
            cursor.UpdatedAt = DateTime.UtcNow;

            await _db.SaveChangesAsync(CancellationToken.None);
            _log.LogWarning("Sync: catalogue pull failed ({Failures} in a row): {Error}",
                cursor.ConsecutiveFailures, ex.Message);
            return new SyncOutcome("Catalog", attempted, 0, false, ex.Message);
        }
    }

    /// <summary>The branch this host sits at, which is the scope its price overrides live in.
    /// Read from the host's own registration rather than from configuration, because that is the
    /// row head office also used when it decided whose prices to send.</summary>
    private async Task<Guid?> ResolveBranchIdAsync(CancellationToken ct)
    {
        if (!string.IsNullOrWhiteSpace(BusinessId))
        {
            var code = BusinessId.Trim().ToUpperInvariant();
            var host = await _db.BusinessHosts.IgnoreQueryFilters().AsNoTracking()
                .FirstOrDefaultAsync(h => h.HostCode == code, ct);
            if (host != null) return host.BranchId;
        }

        var raw = _config["Host:BranchId"] ?? Environment.GetEnvironmentVariable("BRANCH_ID");
        return Guid.TryParse(raw, out var parsed) ? parsed : null;
    }

    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    private async Task<SyncCursor> GetCursorAsync(Guid tenantId, string entityType)
    {
        var cursor = await _db.SyncCursors.IgnoreQueryFilters()
            .FirstOrDefaultAsync(c => c.TenantId == tenantId && c.EntityType == entityType);
        if (cursor != null) return cursor;

        cursor = new SyncCursor { TenantId = tenantId, EntityType = entityType };
        _db.SyncCursors.Add(cursor);
        try
        {
            await _db.SaveChangesAsync();
            return cursor;
        }
        catch (DbUpdateException ex) when (ex.InnerException is Npgsql.PostgresException { SqlState: Npgsql.PostgresErrorCodes.UniqueViolation })
        {
            // The setup request and the background worker can both start the first pull.
            _db.Entry(cursor).State = EntityState.Detached;
            return await _db.SyncCursors.IgnoreQueryFilters()
                .SingleAsync(c => c.TenantId == tenantId && c.EntityType == entityType);
        }
    }

    private static string Truncate(string s, int max) => s.Length <= max ? s : s[..max];
}
