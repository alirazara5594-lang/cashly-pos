using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;

namespace Pos.Api.Models;

public enum BusinessType
{
    Restaurant = 1,
    Retail = 2,
    CashAndCarry = 3,
    Hybrid = 4
}

public enum SubscriptionTier
{
    Starter = 1,
    Standard = 2,
    Professional = 3
}

/// <summary>
/// What a given machine IS. This — not the building it stands in — is what decides whether it
/// runs the till or the back office.
///
/// A single restaurant with an office upstairs, and one with an office across town, are the same
/// case as far as the software is concerned: one counter machine and one back-office machine.
/// Geography never enters into it; the pairing code does.
/// </summary>
public enum TerminalType
{
    /// <summary>A full till: takes payment, owns a cash drawer, prints receipts. Metered.</summary>
    Counter = 1,

    /// <summary>Waiter tablet / mPOS: captures orders, may not settle payment. Metered.</summary>
    OrderTab = 2,

    /// <summary>Kitchen or prep screen. Unmetered — charging for these pushes kitchens back to paper.</summary>
    KitchenDisplay = 3,

    /// <summary>
    /// A back-office workstation: the ERP, with no till. This is what an operations office runs,
    /// whether that office is a room above the restaurant or a separate building.
    ///
    /// Unmetered for the same reason as a kitchen screen: it does not sell, so charging per seat
    /// for it just pushes the accounts work back into spreadsheets.
    /// </summary>
    BackOffice = 4
}

public enum OrderType
{
    DineIn = 1,
    Takeaway = 2,
    Delivery = 3,
    CallOrder = 4
}

public enum OrderStatus
{
    New = 1,
    InKitchen = 2,
    ReadyForDispatch = 3,
    OutForDelivery = 4,
    Completed = 5,
    Cancelled = 6
}

public enum PaymentMethod
{
    Cash = 1,
    Card = 2,
    JazzCash = 3,
    EasyPaisa = 4,
    Raast = 5,
    CustomerKhata = 6,
    Split = 7
}

public enum KitchenStation
{
    MainKitchen = 1,
    BeverageBar = 2,
    Grill = 3
}

public class Tenant
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Name { get; set; } = string.Empty;
    public string Slug { get; set; } = string.Empty; // unique URL-safe identifier
    public string ContactName { get; set; } = string.Empty;
    public string ContactEmail { get; set; } = string.Empty;
    public string ContactPhone { get; set; } = string.Empty;

    /// <summary>The owner's mobile number given at registration, digits only with the country code
    /// (923001234567). One free trial per mobile number: signup refuses a number already used.</summary>
    public string? ContactMobile { get; set; }

    /// <summary>When the owner proved the mobile is theirs with a code sent to it. Null when codes
    /// were not switched on at registration (the number was then only checked for being new).</summary>
    public DateTime? ContactMobileVerifiedAt { get; set; }

    public string? City { get; set; }
    public string? Address { get; set; }
    public string Country { get; set; } = "Pakistan";
    public string? State { get; set; }
    public BusinessType BusinessType { get; set; } = BusinessType.Restaurant;
    public SubscriptionTier Tier { get; set; } = SubscriptionTier.Starter;

    /// <summary>
    /// Kept as the hard on/off kill switch, but it is no longer how billing state is expressed —
    /// see <see cref="Status"/>. IsActive false means "this account is off", full stop.
    /// </summary>
    public bool IsActive { get; set; } = true;

    /// <summary>
    /// Graduated lifecycle state. Non-payment walks this down (PastDue, Restricted, ReadOnly)
    /// rather than killing the register on day one.
    /// </summary>
    public TenantStatus Status { get; set; } = TenantStatus.Trial;

    /// <summary>
    /// Standalone shop, or head office with branches beneath it. Chosen at signup and decisive
    /// for what the app even looks like: a head office runs the ERP and never shows a till.
    /// </summary>
    public DeploymentMode DeploymentMode { get; set; } = DeploymentMode.Standalone;

    public bool IsTrialActive { get; set; } = true;
    public DateTime TrialEndsAt { get; set; } = DateTime.UtcNow.AddDays(30);
    public DateTime? SubscriptionPaidUntil { get; set; } // null = not paid yet
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    /// <summary>When the owner agreed to the Terms of Service and Privacy Policy at registration, and
    /// which edition of them. Null for businesses registered before agreement was asked for.</summary>
    public DateTime? TermsAcceptedAt { get; set; }
    public string? TermsVersion { get; set; }
    /// <summary>When the account was closed (status Cancelled); null while open.</summary>
    public DateTime? CancelledAt { get; set; }

    // --- Provisioning ------------------------------------------------------
    /// <summary>
    /// How this tenant came to exist. Self-serve signups own their credentials from the start;
    /// provider-provisioned ones are created by platform staff and the owner sets their own PIN
    /// through a one-time invite, so staff never know a customer's credentials.
    /// </summary>
    public bool IsProviderProvisioned { get; set; } = false;

    /// <summary>SHA-256 of the one-time owner invite token. Null once redeemed or never issued.</summary>
    public string? OwnerInviteTokenHash { get; set; }
    public DateTime? OwnerInviteExpiresAt { get; set; }
    public DateTime? OwnerInviteRedeemedAt { get; set; }

    public ICollection<Branch> Branches { get; set; } = new List<Branch>();
    public ICollection<AddOnSubscription> AddOns { get; set; } = new List<AddOnSubscription>();
    public TenantSettings? Settings { get; set; }
}

public class TenantSettings
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public string CountryCode { get; set; } = "PK";
    public string CurrencyCode { get; set; } = "PKR";
    public string CurrencySymbol { get; set; } = "₨";
    public int DecimalPlaces { get; set; } = 0;
    public string TaxAuthorityName { get; set; } = "FBR";
    public decimal DefaultTaxRate { get; set; } = 16;
    public bool UseDualTaxRate { get; set; } = true;
    public decimal DigitalTaxRate { get; set; } = 8;
    public string PhoneCode { get; set; } = "+92";
    public string DefaultCity { get; set; } = "Islamabad";
    public string DateFormat { get; set; } = "dd/MM/yyyy";
    public string ReceiptFooter { get; set; } = "Thank you for your visit!";
    public string AllowedPaymentMethods { get; set; } = "Cash,Card,JazzCash,EasyPaisa,Raast,CustomerKhata";

    /// <summary>
    /// When true, tax rates are resolved per-branch from <see cref="TaxJurisdiction"/> using
    /// Branch.RegionCode. When false, the flat per-tenant DefaultTaxRate/DigitalTaxRate apply.
    /// </summary>
    public bool UseProvincialTax { get; set; } = false;

    /// <summary>
    /// Whether menu and shelf prices already include tax (the tax is the part of the price it makes
    /// up), or tax is added on top at checkout. Used by the till and by the server's own pricing, so
    /// both always arrive at the same total.
    /// </summary>
    public bool PricesIncludeTax { get; set; } = false;

    // --- Business policies: who decides what, once there is more than one location ----------
    // Chosen at setup from the business's shape and editable later. The code checks these, never
    // the business type, so a chain that lets its branches buy their own bread just says so.

    /// <summary>Whether branch staff may add or change items, or only head office / the owner.</summary>
    public CatalogControl CatalogControl { get; set; } = CatalogControl.BranchesMayEdit;

    /// <summary>Whether a branch may sell an item at its own price (an airport branch charging more).</summary>
    public bool BranchPricing { get; set; } = false;

    /// <summary>Whether branches buy from suppliers themselves, or ask head office for stock.</summary>
    public PurchasingControl PurchasingControl { get; set; } = PurchasingControl.BranchesMayBuy;

    /// <summary>
    /// Whether the till sells a counted item the system thinks is out of stock. True by default:
    /// the item is physically at the counter, so the count is what is wrong, and refusing the sale
    /// loses real money over a data problem. The count goes below zero and the branch is alerted.
    /// </summary>
    public bool AllowNegativeStock { get; set; } = true;
}

/// <summary>Who may add or change items and their prices.</summary>
public enum CatalogControl
{
    /// <summary>Only tenant-wide users (the owner, head office staff) edit the catalogue.</summary>
    HeadOfficeOnly = 1,
    /// <summary>Branch staff with menu permission may edit it too.</summary>
    BranchesMayEdit = 2
}

/// <summary>Who buys from suppliers.</summary>
public enum PurchasingControl
{
    /// <summary>Head office buys; branches raise stock requests to it.</summary>
    HeadOfficeBuys = 1,
    /// <summary>Branches may raise purchase orders with suppliers themselves.</summary>
    BranchesMayBuy = 2
}

/// <summary>
/// Editable provincial/state tax jurisdiction rates. Seeded with Pakistan defaults — these are
/// editable defaults for convenience, NOT verified legal advice.
/// </summary>
public class TaxJurisdiction
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string CountryCode { get; set; } = "PK";
    public string RegionCode { get; set; } = string.Empty; // e.g. PK-PB, PK-SD, PK-KP, PK-BA, PK-ICT
    public string AuthorityName { get; set; } = string.Empty;
    public decimal CashTaxRate { get; set; }
    public decimal DigitalTaxRate { get; set; }
    public bool IsActive { get; set; } = true;
}

/// <summary>How an item is taxed.</summary>
public enum TaxTreatment
{
    /// <summary>At the business's rate for the sale (one rate, cash/card, or the outlet's province).</summary>
    Standard = 0,
    /// <summary>Not taxed, and not a taxable sale (e.g. many medicines).</summary>
    Exempt = 1,
    /// <summary>A taxable sale at 0%.</summary>
    ZeroRated = 2,
    /// <summary>At the item's own rate, whatever the sale.</summary>
    OwnRate = 3
}

/// <summary>
/// A business's own rates for one province (region), when they differ from the platform's defaults
/// in <see cref="TaxJurisdiction"/>. The platform defaults are shared by every business and only the
/// platform admin changes them; a business that needs other rates keeps them here, for itself alone.
/// </summary>
public class TenantTaxRegionRate
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public string RegionCode { get; set; } = string.Empty;
    public decimal CashTaxRate { get; set; }
    public decimal DigitalTaxRate { get; set; }
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}

/// <summary>
/// Immutable trail of security/finance-sensitive actions (price changes, voids, overrides).
/// </summary>
public class AuditLog
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid UserId { get; set; }
    public string UserName { get; set; } = string.Empty; // denormalized for display
    public string Action { get; set; } = string.Empty;   // PriceChanged, OrderVoided, PermissionChanged, ManagerOverride, ...
    public string EntityType { get; set; } = string.Empty;
    public Guid? EntityId { get; set; }
    public string? OldValue { get; set; }
    public string? NewValue { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public class Branch
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Tenant? Tenant { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Code { get; set; } = string.Empty;
    public string Address { get; set; } = string.Empty;
    public string City { get; set; } = "Islamabad";
    public string Phone { get; set; } = string.Empty;
    /// <summary>
    /// Mirror of LocationType == HeadOffice. Kept because a great deal of existing code and every
    /// client reads it; set both through Program.cs ApplyLocationType, never one alone.
    /// </summary>
    public bool IsHeadOffice { get; set; } = false;
    public string? TimeZoneId { get; set; }
    public string? RegionCode { get; set; } // e.g. PK-PB, PK-SD, PK-KP, PK-BA, PK-ICT — resolves provincial tax jurisdiction

    /// <summary>What this location is — see Models/OrganizationEntities.cs.</summary>
    public LocationType LocationType { get; set; } = LocationType.Branch;

    /// <summary>May this location ring up sales and hold a till? False for a head office that only
    /// runs the back office, and always for a warehouse. Only selling locations count against the plan.</summary>
    public bool CanSell { get; set; } = true;

    /// <summary>Does this location keep stock — receive it, count it, transfer it? A pure office does not.</summary>
    public bool HoldsStock { get; set; } = true;

    /// <summary>The legal entity this location trades under.</summary>
    public Guid? CompanyId { get; set; }

    /// <summary>Optional grouping for chains (a <see cref="Region"/>). Not the tax region: that is RegionCode.</summary>
    public Guid? RegionId { get; set; }

    /// <summary>
    /// The POS version this location runs: how many tills and tablets it may connect, and whether
    /// it may run kitchen screens. With a head office the ERP is the same for every business and
    /// each branch pays for its own POS version, chosen by head office. Null means "the business's
    /// own plan", which is what every location had before branches carried a version.
    /// </summary>
    public SubscriptionTier? PosEdition { get; set; }

    /// <summary>The token in this shop's online pickup-ordering link (null = no link yet).</summary>
    public string? OnlineOrderToken { get; set; }

    // ------------------------------------------------------------------
    // DEPRECATED device quotas.
    //
    // These were a second, independent store of the same limit that SaaSPackageConfig already
    // held, reconciled ad hoc at each call site with a Math.Min — so the two could disagree and
    // the defaults written here (5/15, 10/25, 2/10 in different code paths) frequently did.
    //
    // The authoritative answer now comes from IEntitlementService, which folds plan, add-ons and
    // overrides into one number. The columns survive only so existing rows and older API clients
    // do not break; nothing reads them for an authorization decision any more.
    // ------------------------------------------------------------------
    [Obsolete("Not authoritative. Use IEntitlementService.CanAddDeviceAsync — see the note above.")]
    public int AllowedCounters { get; set; } = 5;

    [Obsolete("Not authoritative. Use IEntitlementService.CanAddDeviceAsync — see the note above.")]
    public int AllowedOrderTabs { get; set; } = 15;

    public ICollection<Terminal> Terminals { get; set; } = new List<Terminal>();
    public ICollection<DiningTable> Tables { get; set; } = new List<DiningTable>();
    public ICollection<BranchStock> Stocks { get; set; } = new List<BranchStock>();
}

public class Terminal
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid BranchId { get; set; }
    public Branch? Branch { get; set; }
    public string TerminalName { get; set; } = string.Empty;
    public TerminalType TerminalType { get; set; } = TerminalType.Counter;

    /// <summary>
    /// Opaque device identity. Only ever compared, never shown after activation — the device's
    /// actual credential is the signed licence (see <see cref="DeviceLicenseService"/>), and this
    /// is the stable key that licence is issued against.
    /// </summary>
    public string DeviceToken { get; set; } = Guid.NewGuid().ToString("N");

    public bool IsActive { get; set; } = true;
    public DateTime LastSeenAt { get; set; } = DateTime.UtcNow;

    // --- Device licensing ---------------------------------------------------
    // A Terminal row is a licence GRANT; the signed token the device holds is the licence
    // ITSELF. Everything below is what makes that grant verifiable, expiring and revocable
    // instead of a permanent GUID that works forever from any machine that has the string.

    /// <summary>Hardware/browser fingerprint captured at activation. A licence renewal presenting
    /// a different fingerprint is refused — that is a copied token, not a roaming device.</summary>
    public string? DeviceFingerprint { get; set; }

    /// <summary>Free-text device description captured at activation (OS, browser, screen), for
    /// support. Never used for authorization.</summary>
    public string? DeviceInfo { get; set; }

    public DateTime? ActivatedAt { get; set; }
    public DateTime? LicenseIssuedAt { get; set; }

    /// <summary>When the device's current licence stops being accepted. The device keeps working
    /// offline until this passes, then degrades — it is never cut off mid-shift.</summary>
    public DateTime? LicenseExpiresAt { get; set; }

    /// <summary>Entitlement snapshot version the last issued licence was stamped with. When the
    /// tenant's snapshot moves ahead of this, the next heartbeat hands the device a fresh licence.</summary>
    public int LicenseSnapshotVersion { get; set; } = 0;

    /// <summary>Set when the licence is deliberately killed (lost device, refund, fraud).
    /// Revocation is permanent for this row; the slot is freed immediately.</summary>
    public DateTime? RevokedAt { get; set; }
    public string? RevokedReason { get; set; }

    /// <summary>Set when a device is retired normally. The slot stays counted against quota until
    /// <see cref="DeviceSlotCooldownHours"/> has passed, so a tenant cannot cycle add/delete/add to
    /// run more devices than they pay for.</summary>
    public DateTime? DeactivatedAt { get; set; }

    /// <summary>How long a retired device keeps occupying its quota slot.</summary>
    public const int DeviceSlotCooldownHours = 12;

    /// <summary>True while this row should still be counted against the branch device quota.</summary>
    public bool OccupiesQuotaSlot(DateTime now) =>
        RevokedAt == null
        && (DeactivatedAt == null || DeactivatedAt.Value.AddHours(DeviceSlotCooldownHours) > now);
}

public class AddOnSubscription
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Tenant? Tenant { get; set; }
    public string AddOnKey { get; set; } = string.Empty; // e.g. "EXTRA_COUNTER", "EXTRA_TABLET", "EXTRA_USER", or a SaaSPackageConfig flag name
    public int Quantity { get; set; } = 1;
    public decimal PricePKR { get; set; }
    public bool IsActive { get; set; } = true;
    /// <summary>Set only for branch-scoped add-ons (EXTRA_COUNTER, EXTRA_TABLET) — which specific
    /// branch's device quota this grant raises. Null for tenant-wide add-ons (EXTRA_USER, and every
    /// boolean feature flag add-on, which apply across the whole tenant regardless of branch).</summary>
    public Guid? BranchId { get; set; }

    /// <summary>Paid up to here when it was bought and paid through an invoice. Extra tablets are billed
    /// per tablet, so a tablet connected under this purchase starts covered to this date.</summary>
    public DateTime? CoveredUntil { get; set; }
}

public enum SubscriptionPartKind
{
    Erp = 1,     // the head office's ERP
    Pos = 2,     // one selling location's POS version
    Tablet = 3,  // one waiter tablet beyond what its location's POS version includes
    AddOn = 4    // any other add-on (extra counter, kitchen screen, feature)
}

/// <summary>
/// One thing a business pays for, renewing on its own date from when it was installed: the ERP
/// from registration, each outlet's POS from its first till, each extra tablet from its
/// activation. A chain grows over time, and each piece is billed from the day it went in rather
/// than being pulled onto the business's first date.
///
/// Kept in step with the real setup by SubscriptionPartsService.SyncAsync, keyed by <see cref="Key"/>
/// ("erp", "pos:{branch}", "tablet:{terminal}", "addon:{add-on}").
/// </summary>
public class SubscriptionPart
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public string Key { get; set; } = string.Empty;
    public SubscriptionPartKind Kind { get; set; }
    public Guid? BranchId { get; set; }
    public Guid? TerminalId { get; set; }
    public Guid? AddOnSubscriptionId { get; set; }
    public string Name { get; set; } = string.Empty;

    /// <summary>When it went in; null while not installed (an outlet with no till yet), which bills nothing.</summary>
    public DateTime? InstalledAt { get; set; }
    /// <summary>Installed during the business's free trial: covered until the trial ends.</summary>
    public DateTime? TrialEndsAt { get; set; }
    /// <summary>End of the last period paid for; null when never paid.</summary>
    public DateTime? PaidUntil { get; set; }
    /// <summary>Renews yearly rather than monthly.</summary>
    public bool Annual { get; set; }
    /// <summary>Today's price for one period (month or year, per <see cref="Annual"/>).</summary>
    public decimal PricePKR { get; set; }
    /// <summary>Today's price for a month and for a year, so an invoice can bill either.</summary>
    public decimal MonthlyPricePKR { get; set; }
    public decimal YearlyPricePKR { get; set; }

    /// <summary>False once the thing is gone — the outlet stopped selling, the tablet was revoked.</summary>
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? EndedAt { get; set; }

    /// <summary>
    /// Set when this part was stopped for not being paid: only this part stops — the outlet's tills,
    /// the one tablet, the head office's changes, or the one add-on. Cleared when it is paid.
    /// </summary>
    public DateTime? StoppedAt { get; set; }
}

public class Category
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? LocalName { get; set; }
    public string Icon { get; set; } = "utensils";
    public int SortOrder { get; set; }
    /// <summary>Part of the sample menu a new business can start with; removed together with it.</summary>
    public bool IsSample { get; set; }
    public ICollection<Product> Products { get; set; } = new List<Product>();
}

public class Product
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid CategoryId { get; set; }
    public Category? Category { get; set; }
    public string SKU { get; set; } = string.Empty;
    public string Barcode { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string? UrduName { get; set; }
    public string Description { get; set; } = string.Empty;
    public decimal CostPricePKR { get; set; }
    public decimal SellingPricePKR { get; set; }
    public string Unit { get; set; } = "Piece"; // Piece, Pack, Kg, Carton
    public string? ImageUrl { get; set; }

    // The item's photo (Services/ProductPhotos.cs): made by AI, uploaded, or a link typed in.
    /// <summary>"ai", "upload", or null for none / a link.</summary>
    public string? PhotoSource { get; set; }
    /// <summary>Where it is in getting an AI photo: "pending", "making", "failed"; null when there is nothing to do.</summary>
    public string? PhotoStatus { get; set; }
    /// <summary>Why the last try did not give a photo.</summary>
    public string? PhotoError { get; set; }
    public int PhotoAttempts { get; set; }
    /// <summary>When a photo that failed for a passing reason is tried again.</summary>
    public DateTime? PhotoNextTryAt { get; set; }

    public KitchenStation Station { get; set; } = KitchenStation.MainKitchen;
    public bool IsActive { get; set; } = true;
    /// <summary>Part of the sample menu a new business can start with, so a trial can ring up a test
    /// sale straight away. The business can delete these like any other item once its own arrive.</summary>
    public bool IsSample { get; set; }

    // A medicine's details (Models/PharmacyEntities.cs). Empty for anything that is not a medicine.
    /// <summary>The formula / salt, e.g. "Paracetamol" — how a substitute is found.</summary>
    public string? GenericName { get; set; }
    /// <summary>e.g. "500 mg", "120 mg/5 ml".</summary>
    public string? Strength { get; set; }
    /// <summary>Tablet, capsule, syrup, injection, cream, drops...</summary>
    public string? DosageForm { get; set; }
    /// <summary>The pharmaceutical company that makes it.</summary>
    public string? Manufacturer { get; set; }
    /// <summary>DRAP registration number.</summary>
    public string? DrapRegistrationNo { get; set; }
    /// <summary>Where it sits in the shop, e.g. "Rack B-3".</summary>
    public string? RackLocation { get; set; }
    public MedicineSchedule Schedule { get; set; } = MedicineSchedule.None;

    // Packing, for a medicine sold loose (Services/MedicinePacking.cs). The prices above stay per box.
    /// <summary>
    /// How many of the smallest unit (tablet, capsule...) one box holds. Null: sold whole only, and
    /// stock is counted in boxes. Set: stock is counted in the smallest unit, and it sells loose too.
    /// </summary>
    public int? PackUnits { get; set; }
    /// <summary>How many of the smallest unit one strip holds, when the box comes in strips.</summary>
    public int? StripUnits { get; set; }
    /// <summary>The business's own price for one strip, when it is not worked out from the box price.</summary>
    public decimal? StripPricePKR { get; set; }
    /// <summary>The business's own price for one tablet (capsule...), when not worked out from the box price.</summary>
    public decimal? LooseUnitPricePKR { get; set; }

    /// <summary>How this item is taxed (Tax Setup): at the business's rate, not at all, or at its own rate.</summary>
    public TaxTreatment TaxTreatment { get; set; } = TaxTreatment.Standard;
    /// <summary>The item's own rate, for <see cref="TaxTreatment.OwnRate"/>.</summary>
    public decimal? TaxRatePercent { get; set; }

    public ICollection<ProductModifier> Modifiers { get; set; } = new List<ProductModifier>();
    public ICollection<ProductRecipeItem> RecipeItems { get; set; } = new List<ProductRecipeItem>();
}

public class ProductModifier
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ProductId { get; set; }
    public Product? Product { get; set; }
    public string Name { get; set; } = string.Empty; // e.g. "Extra Cheese", "Spicy Dip"
    public decimal PricePKR { get; set; }
    public Guid? IngredientId { get; set; } // If modifier consumes raw ingredient (e.g. Extra Cheese Slice)
    public decimal? IngredientQty { get; set; }
}

/// <summary>
/// One location's stock of a raw ingredient. The ingredient itself is defined company-wide
/// (<see cref="IngredientMaster"/>); this row is what this location holds and what it cost here.
/// </summary>
public class Ingredient
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid BranchId { get; set; }
    /// <summary>The company-wide ingredient this row is stock of.</summary>
    public Guid? MasterIngredientId { get; set; }
    public string Name { get; set; } = string.Empty; // e.g. "Burger Buns", "Chicken Patty", "Cheese Slice"
    public string Category { get; set; } = "General"; // Buns, Meat/Patty, Dairy, Sauces, Produce, Packaging
    public string Unit { get; set; } = "Piece"; // Piece, Gram, Kg, Litre, Slice, Can
    public decimal CostPerUnitPKR { get; set; }
    public decimal CurrentStock { get; set; }
    public decimal MinAlertLevel { get; set; } = 20;
    public string? SupplierName { get; set; }
    [Timestamp]
    public byte[]? RowVersion { get; set; }
}

public class ProductRecipeItem
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ProductId { get; set; }
    public Product? Product { get; set; }
    public Guid IngredientId { get; set; }
    public Ingredient? Ingredient { get; set; }
    public decimal QuantityRequired { get; set; } // e.g. 1 bun, 1 patty, 25 grams sauce
    public string Unit { get; set; } = "Piece";
}

public class BranchStock
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid BranchId { get; set; }
    public Branch? Branch { get; set; }
    public Guid ProductId { get; set; }
    public Product? Product { get; set; }
    public decimal QuantityOnHand { get; set; }
    public decimal MinAlertLevel { get; set; } = 10;
    public string? BatchNumber { get; set; }
    public DateTime? ExpiryDate { get; set; }

    /// <summary>
    /// What this location's stock cost on average, updated on every receipt. Zero until the first
    /// costed receipt, when the product's catalogue cost stands in. Kept per location because two
    /// branches buying the same item at different prices each have their own cost.
    /// </summary>
    public decimal AverageCostPKR { get; set; }

    [Timestamp]
    public byte[]? RowVersion { get; set; }
}


public class DiningTable
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid BranchId { get; set; }
    public Branch? Branch { get; set; }
    public string TableNumber { get; set; } = string.Empty;
    public string Section { get; set; } = "Main Hall"; // Main Hall, Terrace, Family Lounge
    public int Capacity { get; set; } = 4;
    public bool IsOccupied { get; set; } = false;
    public Guid? CurrentOrderId { get; set; }

    /// <summary>
    /// The unguessable token printed in this table's QR code. A guest who scans it orders for this
    /// table at this branch without signing in; replacing the token retires every printed code.
    /// Null until QR ordering is set up for the table.
    /// </summary>
    public string? QrToken { get; set; }
}

public class Order
{
    public Guid? CashShiftId { get; set; }
    public DateTime? PaidAt { get; set; }
    public bool JournalPending { get; set; }
    public DateTime? JournalRetryAt { get; set; }
    public decimal? HostReportedStockCostPKR { get; set; }
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid BranchId { get; set; }
    public Branch? Branch { get; set; }
    public string OrderNumber { get; set; } = string.Empty;
    public OrderType OrderType { get; set; } = OrderType.DineIn;
    public OrderStatus Status { get; set; } = OrderStatus.New;
    public string? TableNumber { get; set; }
    
    // Customer / Delivery info
    public string? CustomerName { get; set; }
    public string? CustomerPhone { get; set; }
    public string? DeliveryAddress { get; set; }
    public Guid? AssignedRiderId { get; set; }
    public Rider? AssignedRider { get; set; }
    // Cash collected at the door stays with the rider until a recorded handover.
    public decimal? RiderCashCollectedPKR { get; set; }
    public Guid? RiderSettlementId { get; set; }
    public bool LegacyCodNeedsReview { get; set; }

    // Pricing in PKR
    public decimal SubTotalPKR { get; set; }
    public decimal DiscountPKR { get; set; }
    public decimal TaxPKR { get; set; }
    public decimal TotalPKR { get; set; }
    public PaymentMethod PaymentMethod { get; set; } = PaymentMethod.Cash;
    public decimal AmountPaidPKR { get; set; }
    public decimal ChangeDuePKR { get; set; }
    public bool IsPaid { get; set; } = false;

    public string? CashierName { get; set; }
    public string? CreatedByRole { get; set; } // Cashier, WaiterTab, OnlineWeb, CallCenter
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    // Stage timestamps (for prep-time / SLA analytics)
    public DateTime? InKitchenAt { get; set; }
    public DateTime? ReadyAt { get; set; }
    public DateTime? OutForDeliveryAt { get; set; }
    public DateTime? CompletedAt { get; set; }
    public DateTime? CancelledAt { get; set; }

    // Fiscal / tax-authority e-invoicing (populated by IFiscalInvoiceProvider; null until configured)
    public string? FiscalInvoiceNumber { get; set; }
    public string? FiscalQrPayload { get; set; }

    // CRM / loyalty / gift-card linkage. All optional — a walk-in order with no linked Customer
    // record behaves exactly as before; CustomerName/CustomerPhone above remain the free-text fields.
    public Guid? CustomerId { get; set; }
    public Customer? Customer { get; set; }
    public Guid? PromoCodeId { get; set; }
    public PromoCode? PromoCode { get; set; }
    /// <summary>
    /// Amount settled by gift card. Applied AFTER tax — it reduces what is owed through the
    /// order's payment method, it is not a tax-affecting discount.
    /// </summary>
    public decimal GiftCardRedeemedPKR { get; set; } = 0;
    /// <summary>Amount settled by loyalty points. Applied after tax, like a gift card.</summary>
    public decimal LoyaltyDiscountPKR { get; set; } = 0;

    // --- Offline origin & reconciliation -----------------------------------
    // An offline sale already happened: the customer handed over money at a price the device
    // showed them. Re-deriving the total from today's catalog at sync time silently rewrites
    // history, so the device-reported figures are kept and any drift is recorded, not erased.

    /// <summary>Device-generated id, unique per tenant. Makes sync idempotent: a retried batch
    /// (or a response lost after the server already committed) cannot post the sale twice.</summary>
    public string? ClientLocalId { get; set; }

    /// <summary>True when this order was captured offline and posted later by sync.</summary>
    public bool IsOfflineOrigin { get; set; } = false;

    /// <summary>When the sale actually happened on the device, as opposed to when it reached the
    /// server. Reports and Z-readings should use this.</summary>
    public DateTime? CapturedAt { get; set; }

    /// <summary>Total the device charged the customer. Authoritative for the sale.</summary>
    public decimal? DeviceReportedTotalPKR { get; set; }

    /// <summary>Server-recomputed total minus the device total. Non-zero means the catalog moved
    /// between capture and sync — surfaced for reconciliation rather than silently applied.</summary>
    public decimal PriceVariancePKR { get; set; } = 0;

    public bool HasPriceVariance { get; set; } = false;

    /// <summary>Everything refunded against this sale so far (see OrderReturn). The sale itself is
    /// never edited; this is the running total of what came back.</summary>
    public decimal RefundedPKR { get; set; } = 0;

    public ICollection<OrderItem> Items { get; set; } = new List<OrderItem>();
    public ICollection<KitchenTicket> KitchenTickets { get; set; } = new List<KitchenTicket>();
}

public class OrderItem
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid OrderId { get; set; }
    public Order? Order { get; set; }
    public Guid ProductId { get; set; }
    public Product? Product { get; set; }
    public string ProductName { get; set; } = string.Empty;
    public int Quantity { get; set; }
    public decimal UnitPricePKR { get; set; }
    public decimal TotalPricePKR { get; set; }
    public string? ModifiersSummary { get; set; }
    public string? SpecialNotes { get; set; }
    public KitchenStation Station { get; set; } = KitchenStation.MainKitchen;

    /// <summary>What one of <see cref="Quantity"/> is for a medicine sold loose: a box, a strip or one tablet.
    /// Null for everything else.</summary>
    public SaleUnit? SaleUnit { get; set; }
    /// <summary>
    /// How much of the product's stock one of <see cref="Quantity"/> takes: 30 for a box of 30 tablets,
    /// 10 for a strip of 10, 1 for everything else. Kept with the sale so a later change to the
    /// packing never changes what an old sale took or what its return puts back.
    /// </summary>
    public decimal UnitsPerSaleUnit { get; set; } = 1;

    /// <summary>How this line was taxed, as sold (the product's treatment then). Null on sales from
    /// before tax was worked out per item.</summary>
    public TaxTreatment? TaxTreatment { get; set; }
    /// <summary>The rate this line was taxed at (0 for exempt and zero-rated).</summary>
    public decimal? TaxRatePercent { get; set; }
    /// <summary>The tax in this line, after its share of the bill's discount.</summary>
    public decimal? TaxPKR { get; set; }

    /// <summary>
    /// Unit price the device actually charged, when it differs from the catalog price the server
    /// would apply now. Null for ordinary online sales (where the two are the same by definition).
    /// Kept so an offline receipt can always be reproduced exactly as the customer received it.
    /// </summary>
    public decimal? DeviceReportedUnitPricePKR { get; set; }
}

public class KitchenTicket
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid OrderId { get; set; }
    public Order? Order { get; set; }
    public Guid BranchId { get; set; }
    public string TicketNumber { get; set; } = string.Empty;
    public KitchenStation Station { get; set; } = KitchenStation.MainKitchen;
    public string Status { get; set; } = "Pending"; // Pending, Cooking, Ready
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public class Rider
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid BranchId { get; set; }
    public Branch? Branch { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Phone { get; set; } = string.Empty;
    public string VehicleNumber { get; set; } = string.Empty;
    public bool IsAvailable { get; set; } = true;
    public bool IsActive { get; set; } = true;
}

public class RiderSettlement
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid BranchId { get; set; }
    public Guid RiderId { get; set; }
    public Rider? Rider { get; set; }
    public DateTime ShiftDate { get; set; } = DateTime.UtcNow;
    public int TotalOrdersDelivered { get; set; }
    public decimal TotalCODExpectedPKR { get; set; }
    public decimal TotalCashCollectedPKR { get; set; }
    public decimal ShortageSurplusPKR { get; set; }
    public string SettledBy { get; set; } = string.Empty;
    public DateTime SettledAt { get; set; } = DateTime.UtcNow;
}

public class CashShift
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid BranchId { get; set; }
    public Guid? TerminalId { get; set; }
    public string TerminalName { get; set; } = string.Empty;
    public string CashierName { get; set; } = string.Empty;
    public DateTime OpenedAt { get; set; } = DateTime.UtcNow;
    public DateTime? ClosedAt { get; set; }
    public DateTime? ClosingUpdatedAt { get; set; }
    public decimal OpeningFloatPKR { get; set; }
    public decimal CashSalesPKR { get; set; }
    public decimal CashReceivedPKR { get; set; } // Cash received from owner/personal
    public decimal CashPaidOutPKR { get; set; } // Cash paid to vendor/owner personal
    public decimal ExpectedCashPKR { get; set; }
    public decimal ActualCashCountedPKR { get; set; }
    public decimal VariancePKR { get; set; }
    public string? Notes { get; set; }
    public bool IsClosed { get; set; } = false;

    public ICollection<CashEntry> Entries { get; set; } = new List<CashEntry>();
}

public enum CashEntryType
{
    PaidOut = 1,      // Cash given to vendor, owner personal use
    Received = 2,     // Cash received from owner
    Adjustment = 3    // Manual adjustment
}

public class CashEntry
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid CashShiftId { get; set; }
    public CashShift? CashShift { get; set; }
    public CashEntryType EntryType { get; set; } = CashEntryType.PaidOut;
    public decimal AmountPKR { get; set; }
    public string Description { get; set; } = string.Empty; // e.g. "Paid to vendor for vegetables"
    public string? RecipientOrSource { get; set; } // Vendor name, owner name, etc.
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public string CreatedBy { get; set; } = string.Empty;
}

public class NotificationLog
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? OrderId { get; set; }
    public string Channel { get; set; } = "whatsapp"; // whatsapp, sms
    public string RecipientPhone { get; set; } = string.Empty;
    public string MessageType { get; set; } = string.Empty; // order_placed, order_preparing, order_ready, order_delivered, receipt
    public string MessageBody { get; set; } = string.Empty;
    public string Status { get; set; } = "queued"; // queued, sent, delivered, failed
    public string? ProviderMessageId { get; set; }
    public string? ErrorMessage { get; set; }
    public DateTime SentAt { get; set; } = DateTime.UtcNow;
}

public class WhatsAppConfig
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public string Provider { get; set; } = "manual"; // manual, twilio, meta_api, whaticket
    public string? ApiKey { get; set; }
    public string? ApiSecret { get; set; }
    public string? PhoneNumberId { get; set; }
    public string? AccessToken { get; set; }
    public string? WebhookUrl { get; set; }
    public bool IsEnabled { get; set; } = false;
    public bool AutoSendOrderUpdates { get; set; } = true;
    public bool AutoSendReceipt { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public class SaaSPackageConfig
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string PackageKey { get; set; } = string.Empty; // Starter, Standard, Professional
    public string DisplayName { get; set; } = string.Empty;
    public decimal MonthlyPricePKR { get; set; }
    public decimal YearlyPricePKR { get; set; }
    public int MaxBranches { get; set; }
    public int MaxCounters { get; set; }
    public int MaxOrderTabs { get; set; }
    /// <summary>Kitchen screens per shop on this version (999 = unlimited, 0 = none).</summary>
    public int MaxKitchenDisplays { get; set; }
    public int MaxUsers { get; set; }

    /// <summary>What one branch of a head-office business pays for this version. Lower than the
    /// single-shop price (MonthlyPricePKR): a branch's back office is the Head Office ERP.</summary>
    public decimal BranchMonthlyPricePKR { get; set; }
    public decimal BranchYearlyPricePKR { get; set; }

    public bool HasKitchenDisplay { get; set; }
    public bool HasDeliveryCOD { get; set; }
    public bool HasInventoryManagement { get; set; }
    public bool HasStockTransfers { get; set; }
    public bool HasDirectorDashboard { get; set; }
    public bool HasConsolidatedReports { get; set; }
    public bool HasWhatsAppMessaging { get; set; }
    public bool HasAdvancedReports { get; set; }
    public bool HasMultiBranch { get; set; }
    public int WhatsAppMessagesPerMonth { get; set; } // -1 = unlimited
    public bool IsActive { get; set; } = true;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}

/// <summary>
/// A platform price that is not a version or an add-on — today the Head Office ERP, one flat fee
/// per business with a head office. Edited on the Package Pricing screen.
/// </summary>
public class PlatformPrice
{
    public string Key { get; set; } = string.Empty;
    public string DisplayName { get; set; } = string.Empty;
    public decimal MonthlyPricePKR { get; set; }
    public decimal YearlyPricePKR { get; set; }
    /// <summary>For the ERP: WhatsApp messages it includes per month.</summary>
    public int IncludedWhatsAppMessages { get; set; }
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}

/// <summary>A one-time platform data change that has been applied, so it never runs twice and an
/// operator's later edits on the pricing screens survive every restart.</summary>
public class PlatformDataVersion
{
    public string Key { get; set; } = string.Empty;
    public DateTime AppliedAt { get; set; } = DateTime.UtcNow;
}

public class ModulePermission
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid UserId { get; set; }
    public AppUser? User { get; set; }
    public string ModuleKey { get; set; } = string.Empty; // pos, kitchen, inventory, reports, etc.
    public string SubModuleKey { get; set; } = string.Empty; // e.g. pos.void, reports.tax, inventory.stock_in
    public bool CanView { get; set; } = false;
    public bool CanEdit { get; set; } = false;
    public bool CanDelete { get; set; } = false;
    public bool CanExport { get; set; } = false;
}

public class SmartAlert
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    public string AlertType { get; set; } = string.Empty; // low_stock, unusual_sales, shift_reminder, peak_hour, daily_summary
    public string Severity { get; set; } = "info"; // info, warning, critical
    public string Title { get; set; } = string.Empty;
    public string Message { get; set; } = string.Empty;
    public string? Metadata { get; set; } // JSON for additional data
    public bool IsRead { get; set; } = false;
    public bool IsDismissed { get; set; } = false;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public enum UserRole
{
    SuperAdmin = 0,
    OwnerAdmin = 1,
    BranchManager = 2,
    Cashier = 3,
    KitchenChef = 4,
    Waiter = 5,

    // Back-office specialists. These exist because "Branch Manager" was doing too much work:
    // a bookkeeper who should see the ledger but never the roster, and a storekeeper who should
    // receive stock but never the P&L, were both being handed manager access to get their job
    // done. Each gets a narrow baseline here; ModulePermission still overrides per user.
    /// <summary>Books and money: chart of accounts, journals, expenses, tax, financial reports.
    /// No POS, no staff administration.</summary>
    Accountant = 6,

    /// <summary>Stock and supply: inventory, stock counts, transfers, purchase orders, suppliers.
    /// No financial reports, no POS.</summary>
    InventoryUser = 7,

    /// <summary>
    /// Runs the whole business day to day, like the owner: every location, every module. What it
    /// cannot do is what the business PAYS or who OWNS it: change the plan or a branch's POS version,
    /// add a selling location, open a head office, or create, change or remove an owner or another
    /// HQ admin. So an owner never has to share their own login with the office.
    /// </summary>
    HqAdmin = 8
}

public static class UserRoles
{
    /// <summary>The owner or an HQ admin: passes every module and permission check, at every
    /// location. Commercial and ownership decisions still check for the owner alone.</summary>
    public static bool RunsBusiness(UserRole role) => role is UserRole.OwnerAdmin or UserRole.HqAdmin;

    /// <summary>Roles only the owner may hand out, and whose accounts only the owner may change.</summary>
    public static bool IsOwnerLevel(UserRole role) => role is UserRole.OwnerAdmin or UserRole.HqAdmin;
}

public class AppUser
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; } // null = all branches (Owner/Head Office)
    public string FullName { get; set; } = string.Empty;
    public string Username { get; set; } = string.Empty;
    public string PinCodeHash { get; set; } = string.Empty;

    // Sign-in the way Toast does it: on a till paired to a branch, staff type only their PIN; in
    // the back office, owners and managers use email + password.
    /// <summary>Back-office sign-in. Unique across the platform, stored lower-case; null for
    /// staff who only ever use a till.</summary>
    public string? Email { get; set; }
    public string? PasswordHash { get; set; }
    /// <summary>Keyed hash of the PIN (HMAC with the server secret, per business), so a till can
    /// find whose PIN was typed without trying every staff member's BCrypt hash. Unique within a
    /// business: two people at one restaurant cannot share a PIN.</summary>
    public string? PinLookup { get; set; }

    // 2-step sign-in for the back office: a code from an authenticator app (see Services/TwoFactor.cs).
    public bool TwoFactorEnabled { get; set; }
    /// <summary>The authenticator secret, encrypted (SecretProtector).</summary>
    public string? TwoFactorSecret { get; set; }
    /// <summary>A secret being set up, until the first code from it is confirmed. Encrypted.</summary>
    public string? TwoFactorPendingSecret { get; set; }
    /// <summary>JSON array of SHA-256 hashes of the unused recovery codes.</summary>
    public string? TwoFactorRecoveryCodes { get; set; }
    /// <summary>The time step of the last code accepted, so a code cannot be used twice.</summary>
    public long TwoFactorLastStep { get; set; }

    /// <summary>When the person proved they own <see cref="Email"/> by opening the link sent to it.
    /// Null until then; changing the email clears it.</summary>
    public DateTime? EmailConfirmedAt { get; set; }

    public UserRole Role { get; set; } = UserRole.Cashier;
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    /// <summary>For a member of the Cashly platform team (Role SuperAdmin): Owner, Billing, Support or
    /// Sales — see PlatformRoles. Null for everyone else, and for the old setup-PIN account.</summary>
    public string? PlatformRole { get; set; }
    public DateTime? LastSignInAt { get; set; }

    // Permissions flags
    public bool CanViewFinancialReports { get; set; } = false;
    public bool CanManageInventory { get; set; } = false;
    public bool CanManageMenuAndTax { get; set; } = false;
    public bool CanGiveDiscounts { get; set; } = false;
    public bool CanVoidOrders { get; set; } = false;

    // Account lockout after repeated failed PIN attempts (see /api/auth/login).
    public int FailedLoginAttempts { get; set; } = 0;
    public DateTime? LockedUntil { get; set; }

    // Payroll (additive — a walk-in/legacy user with none of this set simply isn't payroll-eligible).
    // Department/Designation are free-text here rather than their own master-data tables: this stays
    // consistent with how the rest of staff management already works (no separate Employee entity),
    // and can be promoted to real lookup tables later if HQ needs centrally-managed dropdowns.
    public string? Department { get; set; }
    public string? Designation { get; set; }
    public EmploymentType EmploymentType { get; set; } = EmploymentType.FullTime;
    /// <summary>Flat pay per payroll period when set (e.g. a fixed monthly period). Mutually exclusive with HourlyRatePKR in practice, not enforced.</summary>
    public decimal MonthlyRatePKR { get; set; } = 0;
    /// <summary>Used instead of MonthlyRatePKR when pay is computed from actual TimeClockEntry hours.</summary>
    public decimal HourlyRatePKR { get; set; } = 0;
    public string? BankAccountNumber { get; set; }
    public DateTime? JoiningDate { get; set; }
    public bool IsPayrollEligible { get; set; } = false;
    /// <summary>Optional link to real master data — when set, takes display precedence over the
    /// free-text Department/Designation strings above (which remain for backward compatibility).</summary>
    public Guid? DepartmentId { get; set; }
    public Guid? DesignationId { get; set; }
}

public enum EmploymentType
{
    FullTime = 1,
    PartTime = 2,
    Contract = 3
}

public enum TransferStatus
{
    Requested = 1,
    InTransit = 2,
    Received = 3,
    Cancelled = 4
}

public class StockTransferOrder
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public string TransferNumber { get; set; } = string.Empty; // e.g. "TR-1001"
    public Guid SourceBranchId { get; set; } // Central Commissary / Warehouse
    public Branch? SourceBranch { get; set; }
    public Guid DestinationBranchId { get; set; } // Receiving Outlet
    public Branch? DestinationBranch { get; set; }
    public TransferStatus Status { get; set; } = TransferStatus.Requested;
    public DateTime RequestedAt { get; set; } = DateTime.UtcNow;
    public DateTime? DispatchedAt { get; set; }
    public DateTime? ReceivedAt { get; set; }
    public string? DispatchedBy { get; set; }
    public string? ReceivedBy { get; set; }
    public string? VehicleOrDriver { get; set; }
    public string? Notes { get; set; }
    public decimal TotalEstimatedCostPKR { get; set; }

    public ICollection<StockTransferItem> Items { get; set; } = new List<StockTransferItem>();
}

/// <remarks>A line moves EITHER an ingredient (IngredientId) OR a finished product (ProductId).
/// IngredientName is the line's item name whichever it is.</remarks>
public class StockTransferItem
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TransferOrderId { get; set; }
    public StockTransferOrder? TransferOrder { get; set; }
    public Guid? IngredientId { get; set; }
    public Ingredient? Ingredient { get; set; }
    public Guid? ProductId { get; set; }
    public string IngredientName { get; set; } = string.Empty;
    public string Unit { get; set; } = "Piece";
    public decimal QuantityRequested { get; set; }
    public decimal QuantityDispatched { get; set; }
    public decimal QuantityReceived { get; set; }
    public decimal UnitCostPKR { get; set; }
}

public enum POStatus
{
    Draft = 1,
    Ordered = 2,
    Received = 3,
    Cancelled = 4,
    PartiallyReceived = 5
}

public class Supplier
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? ContactName { get; set; }
    public string? Phone { get; set; }
    public string? Email { get; set; }
    public string? Address { get; set; }
    public string? TaxNumber { get; set; } // NTN / STRN etc.
    public string? PaymentTerms { get; set; } // e.g. "Net 30", "Cash on Delivery"
    /// <summary>Amount owed to this supplier when the record was created (migrating an existing balance in).</summary>
    public decimal OpeningBalancePKR { get; set; } = 0;
    /// <summary>Running payable balance — increases on invoice, decreases on payment. Server-maintained only.</summary>
    public decimal CurrentBalancePKR { get; set; } = 0;
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public class PurchaseOrder
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid BranchId { get; set; }
    public Branch? Branch { get; set; }
    public string PONumber { get; set; } = string.Empty; // e.g. "PO-501"
    /// <summary>Denormalized display name — kept even after linking SupplierId so historical POs
    /// still render correctly if a supplier is later renamed or deactivated.</summary>
    public string SupplierName { get; set; } = string.Empty;
    public Guid? SupplierId { get; set; }
    public Supplier? Supplier { get; set; }
    public POStatus Status { get; set; } = POStatus.Ordered;
    public decimal TotalCostPKR { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? ReceivedAt { get; set; }
    public string? ReceivedBy { get; set; }
    public string? Notes { get; set; }

    public ICollection<PurchaseOrderItem> Items { get; set; } = new List<PurchaseOrderItem>();
}

/// <remarks>A line buys EITHER an ingredient (IngredientId) OR a finished product for resale
/// (ProductId). IngredientName is the line's item name whichever it is.</remarks>
public class PurchaseOrderItem
{
    public decimal QuantityReceived { get; set; }
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid PurchaseOrderId { get; set; }
    public PurchaseOrder? PurchaseOrder { get; set; }
    public Guid? IngredientId { get; set; }
    public Ingredient? Ingredient { get; set; }
    public Guid? ProductId { get; set; }
    public string IngredientName { get; set; } = string.Empty;
    public decimal Quantity { get; set; }
    public string Unit { get; set; } = "Piece";
    public decimal UnitCostPKR { get; set; }
    public decimal TotalPKR { get; set; }
}

public enum StockRequestType
{
    ToOwner = 1,   // Single Restaurant: BM sends to Owner for approval
    ToVendor = 2,  // Single Restaurant: BM contacts vendor directly
    ToHQ = 3       // Multi-Branch: BM always sends to HQ
}

public enum StockRequestStatus
{
    Pending = 1,
    Approved = 2,
    Rejected = 3,
    Ordered = 4,    // Vendor has been contacted / order placed
    Fulfilled = 5   // Stock received
}

public class StockRequest
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid BranchId { get; set; }
    public Branch? Branch { get; set; }
    public string RequestNumber { get; set; } = string.Empty; // e.g. "SR-1001"
    public StockRequestType RequestType { get; set; } = StockRequestType.ToOwner;
    public StockRequestStatus Status { get; set; } = StockRequestStatus.Pending;
    public string? VendorName { get; set; } // filled if ToVendor
    public string? Notes { get; set; }
    public decimal EstimatedCostPKR { get; set; }
    public string CreatedBy { get; set; } = string.Empty; // BM name
    public Guid? CreatedByUserId { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public string? ReviewedBy { get; set; } // Owner/HQ name
    public DateTime? ReviewedAt { get; set; }
    public string? ReviewNotes { get; set; }
    /// <summary>The transfer head office sent in answer. The request is Fulfilled when it is received.</summary>
    public Guid? TransferOrderId { get; set; }

    public ICollection<StockRequestItem> Items { get; set; } = new List<StockRequestItem>();
}

public class StockRequestItem
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid StockRequestId { get; set; }
    public StockRequest? StockRequest { get; set; }
    public Guid IngredientId { get; set; }
    public Ingredient? Ingredient { get; set; }
    public string IngredientName { get; set; } = string.Empty;
    public string Unit { get; set; } = "Piece";
    public decimal QuantityRequested { get; set; }
    public decimal CurrentStock { get; set; } // snapshot at request time
    public decimal UnitCostPKR { get; set; }
}

/// <summary>
/// Every stock movement, in order, for a given ingredient — the audit trail that
/// <see cref="Ingredient.CurrentStock"/> alone can't provide. That field stays as the fast
/// current-balance cache existing code already reads; this table is additive, written
/// alongside every mutation of it so the balance can always be reconstructed/audited.
/// </summary>
public enum StockMovementType
{
    PurchaseReceipt = 1,
    SaleConsumption = 2,
    TransferOut = 3,
    TransferIn = 4,
    Adjustment = 5,
    Waste = 6,
    OpeningBalance = 7,
    StockCount = 8,
    /// <summary>Goods a customer brought back, put back on the shelf.</summary>
    SaleReturn = 9,
    /// <summary>Goods sent back to the supplier (a pharmacy's expired or near-expiry batch to its distributor).</summary>
    ReturnToSupplier = 10
}

/// <remarks>One row is EITHER an ingredient movement (IngredientId) OR a finished-product
/// movement (ProductId) — every change to a stock count, of either kind, is recorded here.</remarks>
public class StockLedgerEntry
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid BranchId { get; set; }
    public Guid? IngredientId { get; set; }
    public Ingredient? Ingredient { get; set; }
    public bool ReceivedFromOutlet { get; set; }
    public Guid? ProductId { get; set; }
    public Product? Product { get; set; }
    public StockMovementType MovementType { get; set; }
    /// <summary>Signed — positive for stock in, negative for stock out.</summary>
    public decimal QuantityChange { get; set; }
    public decimal UnitCostPKR { get; set; }
    /// <summary>Running balance snapshot immediately after this entry, for fast history reads without re-summing.</summary>
    public decimal BalanceAfter { get; set; }
    public string? ReferenceType { get; set; } // "PurchaseOrder", "StockTransfer", "Order", "Adjustment"
    public Guid? ReferenceId { get; set; }
    public string? Notes { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public string CreatedBy { get; set; } = string.Empty;
}


// ============================================================
// CRM / Loyalty / Gift cards / Promotions
// ============================================================

public class Customer
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public string FullName { get; set; } = string.Empty;
    public string Phone { get; set; } = string.Empty;
    public string? Email { get; set; }
    public int LoyaltyPoints { get; set; } = 0;
    public int TotalVisits { get; set; } = 0;
    public decimal TotalSpentPKR { get; set; } = 0;
    /// <summary>Amount owed on a CustomerKhata (pay-later) tab. Increases when an order is settled
    /// via CustomerKhata, decreases via CustomerPayment — mirrors Supplier.CurrentBalancePKR.</summary>
    public decimal CurrentBalancePKR { get; set; } = 0;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? LastVisitAt { get; set; }
}

public class GiftCard
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public string CardCode { get; set; } = string.Empty; // 8-16 char alphanumeric, globally unique
    public decimal InitialBalancePKR { get; set; }
    public decimal CurrentBalancePKR { get; set; }
    public Guid? IssuedToCustomerId { get; set; }
    public DateTime IssuedAt { get; set; } = DateTime.UtcNow;
    public DateTime? ExpiresAt { get; set; }
    public bool IsActive { get; set; } = true;
}

public enum GiftCardTransactionType
{
    Issue = 1,
    Redeem = 2,
    Reload = 3,
    Adjustment = 4
}

public class GiftCardTransaction
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid GiftCardId { get; set; }
    public GiftCard? GiftCard { get; set; }
    public Guid? OrderId { get; set; }
    public GiftCardTransactionType Type { get; set; } = GiftCardTransactionType.Issue;
    public decimal AmountPKR { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public string CreatedBy { get; set; } = string.Empty;
}

/// <summary>
/// One row per tenant (like <see cref="TenantSettings"/>), lazily created on first access.
/// Units: PointsPerPKRSpent is "points earned per 100 PKR spent"; PKRValuePerPoint is the
/// redemption value of a single point in PKR.
/// </summary>
public class LoyaltyProgramConfig
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public bool IsEnabled { get; set; } = false;
    public decimal PointsPerPKRSpent { get; set; } = 1;  // 1 point per 100 PKR spent
    public decimal PKRValuePerPoint { get; set; } = 1;   // 1 point = 1 PKR off
    public int MinRedeemPoints { get; set; } = 100;
}

public enum PromoDiscountType
{
    Percent = 1,
    Fixed = 2
}

public class PromoCode
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public string Code { get; set; } = string.Empty; // stored uppercase, unique per tenant
    public PromoDiscountType DiscountType { get; set; } = PromoDiscountType.Percent;
    public decimal DiscountValue { get; set; }
    public decimal MinOrderAmountPKR { get; set; } = 0;
    public int? MaxUsesTotal { get; set; }
    public int? MaxUsesPerCustomer { get; set; }
    public int UsesCount { get; set; } = 0;
    public DateTime ValidFrom { get; set; } = DateTime.UtcNow;
    public DateTime? ValidUntil { get; set; }
    public bool IsActive { get; set; } = true;
}

// ============================================================
// Payments
// ============================================================

public enum PaymentProvider
{
    JazzCash = 1,
    EasyPaisa = 2,
    Card = 3,
    Cash = 4
}

public enum PaymentTransactionStatus
{
    Pending = 1,
    Completed = 2,
    Failed = 3,
    Refunded = 4
}

public class PaymentTransaction
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid BranchId { get; set; }
    public Guid OrderId { get; set; }

    /// <summary>
    /// Set instead of <see cref="OrderId"/> when the money is for the business's subscription
    /// rather than for a sale. Exactly one of the two is meaningful on any row; both are
    /// non-nullable only because they always have been, and a subscription payment simply has no
    /// order and no shop to point at.
    /// </summary>
    public Guid? SubscriptionInvoiceId { get; set; }

    public PaymentProvider Provider { get; set; } = PaymentProvider.Cash;
    public string? ProviderTransactionId { get; set; }
    public PaymentTransactionStatus Status { get; set; } = PaymentTransactionStatus.Pending;
    public decimal AmountPKR { get; set; }
    public DateTime RequestedAt { get; set; } = DateTime.UtcNow;
    public DateTime? CompletedAt { get; set; }
    public string? RawResponsePayload { get; set; }
    public string? FailureReason { get; set; }
}

// ============================================================
// Delivery-platform integration
// ============================================================

public enum DeliveryPlatform
{
    Foodpanda = 1,
    Other = 99
}

public class ExternalOrderMapping
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid BranchId { get; set; }
    public DeliveryPlatform Platform { get; set; } = DeliveryPlatform.Foodpanda;
    public string ExternalOrderId { get; set; } = string.Empty;
    public Guid InternalOrderId { get; set; }
    public string RawPayload { get; set; } = string.Empty;
    public DateTime ReceivedAt { get; set; } = DateTime.UtcNow;
}

// ============================================================
// Labor: scheduling + time clock
// ============================================================

public class StaffShiftSchedule
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid BranchId { get; set; }
    public Guid UserId { get; set; }
    public AppUser? User { get; set; }
    public DateTime ScheduledStart { get; set; }
    public DateTime ScheduledEnd { get; set; }
    public string Position { get; set; } = string.Empty; // Cashier, Chef, Waiter, Rider, ...
    public string? Notes { get; set; }
    public string CreatedBy { get; set; } = string.Empty;
}

public class TimeClockEntry
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid BranchId { get; set; }
    public Guid UserId { get; set; }
    public AppUser? User { get; set; }
    public DateTime ClockInAt { get; set; } = DateTime.UtcNow;
    public DateTime? ClockOutAt { get; set; }
    public Guid? LinkedCashShiftId { get; set; }
    public decimal? HoursWorked { get; set; }
}

// ============================================================
// Payroll — built on top of AppUser (no separate Employee master) and the
// TimeClockEntry hours already being recorded above.
// ============================================================

public enum PayrollPeriodStatus
{
    Open = 1,       // still accruing; payslips not yet generated
    Generated = 2,  // draft payslips exist, can still be adjusted
    Finalized = 3,  // locked — payslips are no longer editable, only payable
    Paid = 4        // all payslips in the period have been marked paid
}

public class PayrollPeriod
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public DateTime PeriodStart { get; set; }
    public DateTime PeriodEnd { get; set; }
    public PayrollPeriodStatus Status { get; set; } = PayrollPeriodStatus.Open;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? GeneratedAt { get; set; }
    public DateTime? FinalizedAt { get; set; }
    public string? Notes { get; set; }

    public ICollection<Payslip> Payslips { get; set; } = new List<Payslip>();
}

public enum PayslipStatus
{
    Draft = 1,
    Finalized = 2,
    Paid = 3
}

public class Payslip
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid BranchId { get; set; }
    public Guid UserId { get; set; }
    public AppUser? User { get; set; }
    public Guid PayrollPeriodId { get; set; }
    public PayrollPeriod? PayrollPeriod { get; set; }

    public decimal HoursWorked { get; set; }
    public decimal BasicPayPKR { get; set; }
    public decimal TotalAllowancesPKR { get; set; } = 0;
    public decimal TotalDeductionsPKR { get; set; } = 0;
    public decimal NetPayPKR { get; set; }

    public PayslipStatus Status { get; set; } = PayslipStatus.Draft;
    public DateTime GeneratedAt { get; set; } = DateTime.UtcNow;
    public DateTime? PaidAt { get; set; }
    public string? PaymentMethod { get; set; }
    public string? Notes { get; set; }

    public ICollection<PayslipLine> Lines { get; set; } = new List<PayslipLine>();
}

public enum PayslipLineType
{
    Allowance = 1,
    Deduction = 2,
    Overtime = 3
}

public class PayslipLine
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid PayslipId { get; set; }
    public Payslip? Payslip { get; set; }
    public PayslipLineType Type { get; set; }
    public string Description { get; set; } = string.Empty;
    public decimal AmountPKR { get; set; }
}

// ============================================================
// Accounting — proper double-entry bookkeeping. Every posted JournalEntry's
// lines must balance (total debits == total credits); this is enforced in the
// posting helper (Program.cs: PostJournalEntryAsync), not trusted from callers.
// Accounting is opt-in per tenant: nothing here runs for a tenant with no
// Chart of Accounts seeded, so tenants who never open Accounting are unaffected.
// ============================================================

public enum AccountType
{
    Asset = 1,
    Liability = 2,
    Equity = 3,
    Revenue = 4,
    Expense = 5
}

public class Account
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public string Code { get; set; } = string.Empty; // e.g. "1000"
    public string Name { get; set; } = string.Empty; // e.g. "Cash on Hand"
    public AccountType Type { get; set; }
    public string? SubType { get; set; } // e.g. "Current Asset", "Cost of Goods Sold"
    public Guid? ParentAccountId { get; set; }
    public Account? ParentAccount { get; set; }
    /// <summary>Seeded accounts the system posts to automatically (Cash, AR, AP, Sales Revenue, ...).
    /// Protected from deletion — renaming is fine, removing one would silently break auto-posting.</summary>
    public bool IsSystemAccount { get; set; } = false;
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public enum JournalEntryStatus
{
    Posted = 1,
    Reversed = 2
}

public class JournalEntry
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid? BranchId { get; set; }
    /// <summary>
    /// The legal entity whose books this entry is in (see <see cref="Company"/>). Set by the posting
    /// helper from the branch's company, or the default company for an entry with no branch, so a
    /// business trading as several companies gets a separate set of books for each. Null only on
    /// entries made before this existed and not yet backfilled.
    /// </summary>
    public Guid? CompanyId { get; set; }
    public string EntryNumber { get; set; } = string.Empty; // e.g. "JE-1001"
    public DateTime EntryDate { get; set; } = DateTime.UtcNow;
    public string Description { get; set; } = string.Empty;
    /// <summary>What triggered this — "Order", "PurchaseOrder", "Payslip", or "Manual" for a hand-entered one.</summary>
    public string ReferenceType { get; set; } = "Manual";
    public Guid? ReferenceId { get; set; }
    public JournalEntryStatus Status { get; set; } = JournalEntryStatus.Posted;
    /// <summary>Set on the reversing entry itself, pointing back at the entry it reverses.
    /// Reversal is how a mistake gets corrected — the original entry is never edited or deleted.</summary>
    public Guid? ReversalOfEntryId { get; set; }
    public string CreatedBy { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public ICollection<JournalLine> Lines { get; set; } = new List<JournalLine>();
}

public class JournalLine
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid JournalEntryId { get; set; }
    public JournalEntry? JournalEntry { get; set; }
    public Guid AccountId { get; set; }
    public Account? Account { get; set; }
    public decimal DebitPKR { get; set; } = 0;
    public decimal CreditPKR { get; set; } = 0;
    public string? Description { get; set; }
    public bool IsReconciled { get; set; } = false;
    public DateTime? ReconciledAt { get; set; }
    public Guid? BankReconciliationId { get; set; }
}

public enum AccountingPeriodStatus
{
    Open = 1,
    Closed = 2
}

public class AccountingPeriod
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public DateTime PeriodStart { get; set; }
    public DateTime PeriodEnd { get; set; }
    public AccountingPeriodStatus Status { get; set; } = AccountingPeriodStatus.Open;
    public DateTime? ClosedAt { get; set; }
    public string? ClosedBy { get; set; }
}

// ============================================================
// Warehouses — a storage location within a branch. Most tenants have exactly
// one per branch (their kitchen store), which is why every stock endpoint keeps
// scoping by BranchId as the primary key, not WarehouseId — this is additive
// structure for tenants who need more than one storage location per branch
// (e.g. a walk-in freezer separate from dry storage), not a required migration.
// ============================================================

public class Warehouse
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid BranchId { get; set; }
    public Branch? Branch { get; set; }
    public string Name { get; set; } = string.Empty; // e.g. "Main Store", "Walk-in Freezer", "Central Commissary"
    public string? Code { get; set; }
    /// <summary>Every branch's original, implicit storage location — the one existing Ingredient
    /// records belong to before this feature existed. Exactly one per branch.</summary>
    public bool IsPrimary { get; set; } = false;
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

// ============================================================
// Subscription billing history — separate from Tenant.Tier/SubscriptionPaidUntil
// (the tenant's *current* state) and from SaaSPackageConfig (the tier *template*).
// This is the actual invoice trail: what was billed, when, and whether it was paid.
// ============================================================

public enum SubscriptionInvoiceStatus
{
    Pending = 1,
    Paid = 2,
    Overdue = 3,
    Cancelled = 4,
    /// <summary>Some money received, not all of it.</summary>
    PartiallyPaid = 5
}

public class SubscriptionInvoice
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public string InvoiceNumber { get; set; } = string.Empty; // e.g. "INV-1001"
    public string Tier { get; set; } = string.Empty; // snapshot of the tier billed — a later tier change doesn't rewrite history
    public DateTime BillingPeriodStart { get; set; }
    public DateTime BillingPeriodEnd { get; set; }
    public decimal AmountPKR { get; set; }
    public SubscriptionInvoiceStatus Status { get; set; } = SubscriptionInvoiceStatus.Pending;
    public DateTime IssuedAt { get; set; } = DateTime.UtcNow;
    public DateTime DueAt { get; set; }
    public DateTime? PaidAt { get; set; }
    public string? PaymentMethod { get; set; }
    public string? Notes { get; set; }

    /// <summary>
    /// What the amount is made of, as issued: the Head Office ERP, each shop's POS version and each
    /// add-on (JSON array of { description, quantity, unitPricePKR, amountPKR }). A snapshot, so a
    /// later price change never rewrites an invoice already sent.
    /// </summary>
    public string? LinesJson { get; set; }

    /// <summary>
    /// What a paid invoice *buys*, as `{ kind: "plan"|"addon", ... }`.
    ///
    /// Held on the invoice rather than applied at purchase, so "paid" and "in effect" stay two
    /// separate states that one settlement path moves between — whether a human pressed Mark Paid
    /// or a gateway webhook arrived in the night. Null for an invoice raised by hand to bill a
    /// period rather than to sell something.
    /// </summary>
    public string? EffectJson { get; set; }

    /// <summary>Before tax. Older invoices have 0 here and carry everything in <see cref="AmountPKR"/>.</summary>
    public decimal SubtotalPKR { get; set; }
    public decimal TaxPKR { get; set; }
    public decimal TaxRatePercent { get; set; }
    /// <summary>Money received against it so far (payments less any voided).</summary>
    public decimal PaidPKR { get; set; }
    /// <summary>renewal (raised for parts coming up), purchase (an owner bought something), manual.</summary>
    public string Kind { get; set; } = "manual";
}

/// <summary>
/// Settles part or all of what's owed to a Supplier. Closes the loop the PO-receive flow opened —
/// receiving a PO on account increases Supplier.CurrentBalancePKR; a payment decreases it and, if
/// accounting is set up for the tenant, posts Debit Accounts Payable / Credit Cash or Bank.
/// </summary>
public class SupplierPayment
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    /// <summary>The location that paid, so its cash and books show the payment.</summary>
    public Guid? BranchId { get; set; }
    public Guid SupplierId { get; set; }
    public Supplier? Supplier { get; set; }
    public decimal AmountPKR { get; set; }
    public string PaymentMethod { get; set; } = "Bank Transfer";
    public string? ReferenceNumber { get; set; } // cheque #, transaction ID, etc.
    public string? Notes { get; set; }
    public DateTime PaidAt { get; set; } = DateTime.UtcNow;
    public string CreatedBy { get; set; } = string.Empty;
}

/// <summary>
/// Settles part of what a Customer owes on a CustomerKhata (pay-later) tab — the receivables
/// mirror of SupplierPayment. Decreases Customer.CurrentBalancePKR and posts Debit Cash/Bank,
/// Credit Accounts Receivable when accounting is set up for the tenant.
/// </summary>
public class CustomerPayment
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    /// <summary>The location that took the payment, so its cash and books show it.</summary>
    public Guid? BranchId { get; set; }
    public Guid CustomerId { get; set; }
    public Customer? Customer { get; set; }
    public decimal AmountPKR { get; set; }
    public string PaymentMethod { get; set; } = "Cash";
    public string? ReferenceNumber { get; set; }
    public string? Notes { get; set; }
    public DateTime PaidAt { get; set; } = DateTime.UtcNow;
    public string CreatedBy { get; set; } = string.Empty;
}

// ============================================================
// Departments & Designations — real master data, promoted out of the free-text
// AppUser.Department/Designation strings so HQ can manage one standardized list
// across branches. The free-text fields stay (existing data, walk-in edge cases);
// these are additive, matched by name where possible, not a breaking migration.
// ============================================================

public class Department
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public string Name { get; set; } = string.Empty;
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public class Designation
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public string Name { get; set; } = string.Empty;
    public Guid? DepartmentId { get; set; }
    public Department? Department { get; set; }
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

// ============================================================
// Leave requests — a formal approval workflow, distinct from the free-form
// "Notes" field on StaffShiftSchedule/TimeClockEntry.
// ============================================================

public enum LeaveType { Annual = 1, Sick = 2, Casual = 3, Unpaid = 4 }
public enum LeaveRequestStatus { Pending = 1, Approved = 2, Rejected = 3, Cancelled = 4 }

public class LeaveRequest
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid BranchId { get; set; }
    public Guid UserId { get; set; }
    public AppUser? User { get; set; }
    public LeaveType LeaveType { get; set; } = LeaveType.Annual;
    public DateTime StartDate { get; set; }
    public DateTime EndDate { get; set; }
    public decimal DaysRequested { get; set; }
    public string? Reason { get; set; }
    public LeaveRequestStatus Status { get; set; } = LeaveRequestStatus.Pending;
    public DateTime RequestedAt { get; set; } = DateTime.UtcNow;
    public string? ReviewedBy { get; set; }
    public DateTime? ReviewedAt { get; set; }
    public string? ReviewNotes { get; set; }
}

// ============================================================
// Bank reconciliation — matches posted JournalLines against a bank statement.
// A completed run's balance either matches the statement or the gap is visible,
// never silently assumed correct.
// ============================================================

public enum BankReconciliationStatus { InProgress = 1, Completed = 2 }

public class BankReconciliation
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TenantId { get; set; }
    public Guid AccountId { get; set; } // the bank/cash Account being reconciled
    public Account? Account { get; set; }
    public DateTime StatementDate { get; set; }
    public decimal StatementBalancePKR { get; set; }
    public decimal ReconciledBookBalancePKR { get; set; }
    public BankReconciliationStatus Status { get; set; } = BankReconciliationStatus.InProgress;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? CompletedAt { get; set; }
    public string? CompletedBy { get; set; }
}

// ============================================================
// Add-on catalog — what's sellable independent of tier, and its price. A grant to
// a specific tenant is the existing AddOnSubscription row (TenantId + AddOnKey);
// this table is the platform-wide definition: what the key means, its price, and
// whether it's currently for sale. RequireFeatureFilter checks tier OR an active
// AddOnSubscription with a matching key — either one unlocks the feature.
// ============================================================

public class AddOnCatalogItem
{
    public Guid Id { get; set; } = Guid.NewGuid();
    /// <summary>Matches a SaaSPackageConfig flag name (e.g. "HasKitchenDisplay") for a tier
    /// feature sold standalone, or a free-form key (e.g. "EXTRA_COUNTER") for anything else.</summary>
    public string Key { get; set; } = string.Empty;
    public string DisplayName { get; set; } = string.Empty;
    public string? Description { get; set; }
    public decimal MonthlyPricePKR { get; set; }
    public decimal YearlyPricePKR { get; set; }
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

// ============================================================
// Refresh tokens — lets a signed-in session outlive the short-lived access JWT
// without forcing a re-login. Only the SHA-256 hash is stored (never the raw
// token), same principle as PinCodeHash: a DB read alone can't impersonate a
// session. Rotated on every use (old one revoked, new one issued) so a stolen
// token that gets reused after the legitimate client already rotated is a
// detectable signal, not a silent free pass.
// ============================================================

/// <summary>
/// A "forgot password" link. Only a hash of the token is kept; it works once and for 30 minutes.
/// </summary>
public class PasswordResetToken
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid UserId { get; set; }
    public string TokenHash { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime ExpiresAt { get; set; }
    public DateTime? UsedAt { get; set; }
    public string? CreatedByIp { get; set; }
}

/// <summary>
/// A "confirm your email" link. Same rules as a password reset link: only a hash is kept, it works
/// once, and only the newest one works. Lasts longer (3 days), because confirming is not urgent.
/// </summary>
public class EmailConfirmationToken
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid UserId { get; set; }
    public string TokenHash { get; set; } = string.Empty;
    /// <summary>The address the link was sent to. The link confirms this address only, so a link
    /// sent before the email was changed cannot confirm the new one.</summary>
    public string Email { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime ExpiresAt { get; set; }
    public DateTime? UsedAt { get; set; }
}

/// <summary>
/// A code sent to a mobile number at registration, and — once the right code is typed — the proof
/// that signup then presents. Only hashes are kept. A code lasts 10 minutes and allows 5 tries;
/// the proof lasts 30 minutes and is used once.
/// </summary>
public class MobileVerification
{
    public Guid Id { get; set; } = Guid.NewGuid();
    /// <summary>Digits with the country code (923001234567).</summary>
    public string Mobile { get; set; } = string.Empty;
    public string CodeHash { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    /// <summary>When the code stops working; once verified, when the proof does.</summary>
    public DateTime ExpiresAt { get; set; }
    public int Attempts { get; set; }
    public DateTime? VerifiedAt { get; set; }
    public string? ProofHash { get; set; }
    /// <summary>Set when a registration used the proof.</summary>
    public DateTime? ConsumedAt { get; set; }
    public string? CreatedByIp { get; set; }
}

public class RefreshToken
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid UserId { get; set; }
    public Guid TenantId { get; set; }
    public string TokenHash { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime ExpiresAt { get; set; }
    public DateTime? RevokedAt { get; set; }
    public Guid? ReplacedByTokenId { get; set; }
    public string? CreatedByIp { get; set; }
    public bool IsSuperAdminToken { get; set; } = false;

    /// <summary>The branch this session is signed in at, when that is not the user's home branch
    /// (see UserBranchAccess). Kept so a refresh does not quietly move the session back home.</summary>
    public Guid? SessionBranchId { get; set; }
}
