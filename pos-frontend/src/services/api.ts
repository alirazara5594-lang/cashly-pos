import type { SmartAnalyticsData } from '../types';
import axios from 'axios';
import { authStorage } from './authStorage';
import { OFFLINE_SESSION_TOKEN } from './offlineStaff';
import type { 
  Tenant, 
  Branch, 
  Category, 
  Product, 
  Order, 
  KitchenTicket, 
  Rider, 
  DirectorKPIs, 
  OrderType, 
  PaymentMethod,
  BranchStockItem,
  StockBatch,
  ExpirySummary,
  SaleUnit,
  PrescriptionInput,
  ControlledRegister,
  BranchTax,
  TaxSetup,
  SaveTaxSetup,
  TaxItems,
  TaxTreatment,
  TaxByRateReport,
  ExpiryReportRow,
  StockRemovalRow,
  PrescriptionSaleRow,
  SlowMoverRow,
  CompanyMarginRow,
  ZReportSummary,
  CategorySalesReport,
  ItemPerformanceReport,
  RawIngredient,
  ProductRecipeItem,
  AppUser,
  StockTransferOrder,
  PurchaseOrder,
  RiderSettlementRecord,
  DiningTable,
  TaxAuditReport,
  PaymentMethodsReport,
  ConsolidatedFinancialReport,
  SetupInitPayload,
  SetupStatusResponse,
  DeviceCapacity,
  PairingCodeResponse,
  PendingPairingCode,
  DeviceActivationResponse,
  HeartbeatResponse,
  VerticalPackInfo,
  LoginResponse,
  ModulePermission,
  OverridePermissionKey,
  TaxJurisdiction,
  VerifyPinResponse,
  Customer,
  LoyaltyProgramConfig,
  LoyaltyRedeemPreview,
  GiftCard,
  PromoCode,
  PromoDiscountType,
  PaymentProvider,
  PaymentInitiateResponse,
  PaymentStatusResponse,
  DeliveryIntegrationConfig,
  StaffShiftSchedule,
  TimeClockEntry,
  MenuEngineeringReport,
  Supplier,
  StockLedgerEntry,
  PayrollPeriod,
  Payslip,
  PayslipLineType,
  Account,
  AccountType,
  JournalEntry,
  TrialBalanceReport,
  ProfitLossReport,
  BalanceSheetReport,
  AuditLogPage,
  AddOnCatalogItem,
  TenantAddOnCatalogRow,
  AddOnSubscriptionRow,
  Warehouse,
  SubscriptionInvoice,
  CheckoutRequest,
  CheckoutQuote,
  CheckoutResult,
  PlanRow,
  MySubscriptionSummary,
  SubscriptionPayResponse,
  Department,
  Designation,
  LeaveRequest,
  LeaveType,
  AccountingPeriod,
  UnreconciledReport,
  BankReconciliation,
  CustomerPayment,
  BusinessType,
  PublicPackage,
  CountryProfile,
  MyPackageInfo,
  AdminTenantRow,
  AdminPlatformStats,
  PlanOption,
  PlanChangePreview,
  TenantOverview,
  DeviceHealthReport,
  LocationType,
  BusinessStructure,
  Company,
  Region,
  MyBranch,
  BusinessPolicies,
  BranchPriceInfo,
  IngredientMasterRow,
  ReturnableOrder,
  SetupCompanyPayload,
  SetupHeadOfficePayload,
  SubscriptionTier,
  BillingLine,
  MyCharges,
  PlatformPrice,
  TenantOwnerAccount,
  AccountSecurity,
  SupportSessionStart,
  FiscalConnections,
  FiscalAuthority,
  FiscalEnvironment,
  PublicMenu,
  PublicOrderResult,
  SubscriptionPartRow,
  RenewalsSummary,
  SubscriptionInvoiceDetail,
  SubscriptionPaymentRow,
  BillingSummary,
  AutomationReport,
  BillingDetails,
  PlatformSettingsData,
  DemoVideoStep,
  AiPhotoSettings,
  PlatformMessagePage,
  PlatformMessageRow,
  TeamMember,
  ActivityPage,
  TenantNote,
  TenantNoteKind,
  FollowUp,
  Announcement,
  RevenueReport,
  AddOnKeyOption,
  AddOnHolder,
  PlatformRole
} from '../types';

/**
 * Where the API lives. Baked at build time by default, but a branch/restaurant terminal must be
 * able to point at its Head Office server after installation, so a stored override (written by
 * the setup wizard's "HQ Server API URL" / "Cloud API Server URL" fields) wins over the build.
 */
const API_BASE_URL =
  (typeof localStorage !== 'undefined' && localStorage.getItem('cashly_api_url')) ||
  import.meta.env.VITE_API_BASE_URL ||
  'http://localhost:5288';

export const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

export function getApiServer(): string {
  return new URL(api.defaults.baseURL || '/', window.location.origin).href.replace(/\/+$/, '');
}

export async function isApiReachable(signal: AbortSignal): Promise<boolean> {
  try {
    const readyUrl = new URL(`${getApiServer()}/api/health/ready`);
    // Also avoids any response stored by an older version of the service worker.
    readyUrl.searchParams.set('_probe', Date.now().toString());
    const response = await fetch(readyUrl, { cache: 'no-store', signal, redirect: 'error' });
    return response.ok && (await response.json()).status === 'ready';
  } catch {
    return false;
  }
}

export function isApiUnavailable(error: unknown): boolean {
  if (!axios.isAxiosError(error)) return false;
  if (error.response) return [502, 503, 504].includes(error.response.status);
  return ['ERR_NETWORK', 'ECONNABORTED', 'ETIMEDOUT', 'CASHLY_ORDER_UNCONFIRMED'].includes(error.code ?? '');
}

export interface CreateOrderPayload {
  branchId: string;
  orderType: OrderType;
  tableNumber?: string;
  customerName?: string;
  customerPhone?: string;
  deliveryAddress?: string;
  subTotalPKR: number;
  discountPKR: number;
  taxPKR: number;
  totalPKR: number;
  paymentMethod: PaymentMethod;
  amountPaidPKR: number;
  changeDuePKR: number;
  isPaid: boolean;
  cashierName?: string;
  createdByRole?: string;
  /**
   * CRM / loyalty extras. All optional and additive — a checkout that omits
   * them behaves exactly as it did before these fields existed.
   */
  customerId?: string;
  promoCode?: string;
  giftCardCode?: string;
  giftCardRedeemAmount?: number;
  /** Named as the server reads it (CreateOrderDto.LoyaltyPointsRedeemed). */
  loyaltyPointsRedeemed?: number;
  /**
   * This sale's own id, the same on every attempt to send it: a retry after a dropped response
   * returns the sale already saved instead of saving it twice.
   */
  clientLocalId?: string;
  capturedAt?: string;
  items: {
    productId: string;
    productName: string;
    quantity: number;
    unitPricePKR: number;
    modifiersSummary?: string;
    specialNotes?: string;
    station: string;
    /** A medicine sold loose: what one of the quantity is. The server prices it itself. */
    saleUnit?: SaleUnit;
  }[];
  /** Required by the server for a prescription-only or controlled medicine. */
  prescription?: PrescriptionInput;
}

export interface OfflineOrderAcknowledgement {
  clientLocalId?: string | null;
  status: string;
  orderId?: string | null;
  reason?: string | null;
}

/**
 * Re-point this device at a different server (e.g. a branch pairing to its Head Office).
 * Persists the choice and updates the live client in one step, so the very next call —
 * including the activation request itself — goes to the new address.
 */
export function setApiBaseUrl(url: string) {
  const trimmed = url.trim().replace(/\/+$/, '');
  if (!trimmed) return;
  try {
    localStorage.setItem('cashly_api_url', trimmed);
  } catch { /* storage blocked — the in-memory re-point still applies for this session */ }
  api.defaults.baseURL = trimmed;
}

// JWT Auth interceptor
api.interceptors.request.use((config) => {
  const token = authStorage.getItem('cashly_pos_token');
  if (token && token !== OFFLINE_SESSION_TOKEN) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

/** A report's location: every location of the business, as head office reads it. */
export const ALL_LOCATIONS = 'all';
const reportLocation = (branchId: string) =>
  branchId === ALL_LOCATIONS ? { allLocations: true } : { branchId };

/**
 * Endpoints the backend leaves open (no bearer token required). A 401 from any
 * of these is a credential/setup problem, not an expired session, so it must NOT
 * tear down the current session.
 */
const PUBLIC_ENDPOINTS = [
  '/api/auth/login',
  '/api/auth/pin-login',
  '/api/auth/email-login',
  '/api/auth/2fa/verify',
  '/api/auth/forgot-password',
  '/api/auth/reset-password',
  '/api/auth/confirm-email',
  '/api/auth/signup',
  '/api/auth/super-admin-login',
  '/api/auth/platform-login',
  '/api/auth/refresh',
  '/api/auth/redeem-invite',
  '/api/setup/status',
  '/api/setup/initialize',
  // Device activation: a brand-new terminal has no session yet, so a 401 here means a bad
  // pairing code, not an expired login, and must not tear the current session down.
  '/api/devices/activate',
  '/api/terminals/heartbeat',
  '/api/public/'
];

function isPublicEndpoint(url?: string): boolean {
  if (!url) return false;
  return PUBLIC_ENDPOINTS.some(p => url.startsWith(p));
}

/** Pull the server's message off an axios rejection, falling back to `fallback`. */
export function getApiErrorMessage(err: unknown, fallback: string): string {
  const data = (err as { response?: { data?: { message?: string; error?: string } } })?.response?.data;
  return data?.message || data?.error || fallback;
}

/** HTTP status of an axios rejection, when there is one. */
export function getApiErrorStatus(err: unknown): number | undefined {
  return (err as { response?: { status?: number } })?.response?.status;
}

/**
 * True when the server refused because the account's plan (or an add-on) does not include the
 * thing being asked for, rather than because the user lacks permission or the record is missing.
 * The filters answer this in the body (`upgradeRequired`), not by status code — the feature filter
 * says 403 and the module/limit filters say 402, so clients cannot key off the number.
 */
export function isUpgradeRequired(err: unknown): boolean {
  const data = (err as { response?: { data?: { upgradeRequired?: boolean } } })?.response?.data;
  return data?.upgradeRequired === true;
}

/**
 * Session teardown + router-aware redirect for expired tokens.
 *
 * `api.ts` is imported BY the store, so it cannot import the store back without
 * a cycle. Instead App.tsx registers a handler at mount that calls
 * `posStore.logout()` and navigates back to the login gate.
 */
type UnauthorizedHandler = () => void;
let onUnauthorized: UnauthorizedHandler | null = null;

export function registerAuthRedirect(fn: UnauthorizedHandler | null) {
  onUnauthorized = fn;
}

/** Keeps a fresh sign-in where the request interceptor and the refresh logic look for it. */
function storeSession(data: LoginResponse) {
  if (!data.token) return;
  authStorage.setItem('cashly_pos_token', data.token);
  if (data.refreshToken) authStorage.setItem('cashly_pos_refresh_token', data.refreshToken);
  authStorage.setItem('cashly_pos_user', JSON.stringify(data.user));
}

function clearSession() {
  authStorage.removeItem('cashly_pos_token');
  authStorage.removeItem('cashly_pos_refresh_token');
  authStorage.removeItem('cashly_pos_user');
}

// The access token is short-lived (2h) on purpose — this is what keeps a shift-long
// session alive without kicking the cashier back to the PIN screen mid-order. Concurrent
// 401s share one in-flight refresh call instead of each firing their own.
let refreshInFlight: Promise<string | null> | null = null;

async function tryRefreshToken(): Promise<string | null> {
  const storedRefreshToken = authStorage.getItem('cashly_pos_refresh_token');
  if (!storedRefreshToken) return null;
  if (!refreshInFlight) {
    refreshInFlight = api
      .post<LoginResponse>('/api/auth/refresh', { refreshToken: storedRefreshToken })
      .then((res) => {
        if (!res.data.token) return null;
        authStorage.setItem('cashly_pos_token', res.data.token);
        if (res.data.refreshToken) authStorage.setItem('cashly_pos_refresh_token', res.data.refreshToken);
        authStorage.setItem('cashly_pos_user', JSON.stringify(res.data.user));
        return res.data.token;
      })
      .catch(() => null)
      .finally(() => { refreshInFlight = null; });
  }
  return refreshInFlight;
}

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    // Every /api/* endpoint except the public ones above now requires a valid JWT.
    // A 401 therefore means the session is invalid or expired.
    if (error.response?.status === 401 && !isPublicEndpoint(error.config?.url)) {
      // Only act when a token was actually sent. A 401 on a request that carried no
      // token just means we're not signed in yet (e.g. the setup wizard probing
      // tenants) — tearing down there would eject the user from the installation flow.
      const sentToken = !!error.config?.headers?.Authorization;
      if (sentToken && !error.config?._retriedAfterRefresh) {
        const newToken = await tryRefreshToken();
        if (newToken) {
          error.config._retriedAfterRefresh = true;
          error.config.headers.Authorization = `Bearer ${newToken}`;
          return api.request(error.config);
        }
      }
      if (sentToken) {
        // Refresh failed too (or there was nothing to refresh) — the session is
        // genuinely over. Clear the raw keys first so the request interceptor stops
        // sending a dead token even if the handler below is not registered yet.
        clearSession();
        try {
          onUnauthorized?.();
        } catch {
          // best-effort; the login gate renders as soon as the store clears
        }
      }
    }

    // 402 is the billing ladder, not an auth failure: the session is perfectly valid, the
    // ACCOUNT is in arrears. Signing the user out here would be exactly wrong — they need to
    // stay in the app to see the message and pay. Surfaced to the shell instead.
    if (error.response?.status === 402 && error.response?.data?.billingAction) {
      try {
        onBillingRestricted?.(error.response.data.tenantStatus, error.response.data.message);
      } catch {
        // best-effort
      }
    }

    return Promise.reject(error);
  }
);

/**
 * Registered by App.tsx so a 402 can raise the billing banner without api.ts importing
 * the store (which imports api.ts — same cycle the 401 handler avoids).
 */
let onBillingRestricted: ((status: string, message: string) => void) | null = null;
export function registerBillingHandler(handler: (status: string, message: string) => void) {
  onBillingRestricted = handler;
}

interface DailySalesRow {
  id: string;
  orderNumber: string;
  cashierName?: string | null;
  tableNumber?: string | null;
  branchName?: string | null;
  totalPKR: number;
  amountPaidPKR: number;
  createdAt: string;
  paidAt?: string | null;
}

interface DailySalesReport<Row> {
  date: string;
  timeZoneId?: string;
  orderCount: number;
  orders: Row[];
}

interface DailyCashSales extends DailySalesReport<DailySalesRow & { changeDuePKR: number }> {
  totalCashSalesPKR: number;
}

interface DailyCardSales extends DailySalesReport<DailySalesRow & { paymentMethod: string }> {
  totalCardSalesPKR: number;
  byMethod: { method: string; count: number; total: number }[];
}

interface CashTally {
  shiftId: string;
  openingFloat: number;
  cashSales: number;
  cashReceived: number;
  cashPaidOut: number;
  expectedCash: number;
  entries: {
    id: string;
    entryType: 'PaidOut' | 'Received';
    description: string;
    recipientOrSource?: string | null;
    createdAt: string;
    amountPKR: number;
  }[];
}

export const posApi = {
  // Auth — the way Toast does it: PIN only on a paired till, email + password in the back office,
  // and restaurant + username + PIN as the fallback for staff with no email.
  /**
   * `branchId` is the branch this till is paired to. Staff who cover more than one branch are
   * signed in THERE, so the sale lands at the till's branch; staff not set up for it are refused.
   * `restaurant` is the restaurant's name (or ID) — every business can have its own "admin".
   */
  login: async (username: string, pinCode: string, branchId?: string | null, restaurant?: string | null) => {
    const res = await api.post<LoginResponse>('/api/auth/login', {
      username, pinCode, branchId: branchId || undefined, tenantSlug: restaurant || undefined
    });
    storeSession(res.data);
    return res.data;
  },
  /** A paired till: the PIN alone. The device's licence says which business and branch it is. */
  pinLogin: async (pinCode: string, license: string, deviceFingerprint: string) => {
    const res = await api.post<LoginResponse>('/api/auth/pin-login', { pinCode, license, deviceFingerprint }, { timeout: 4000 });
    storeSession(res.data);
    return res.data;
  },
  /** The back office: email + password. The branch is chosen afterwards. With 2-step sign-in on,
   *  the answer is `twoFactorRequired` + a `challenge` for verifyTwoFactor instead of a session. */
  emailLogin: async (email: string, password: string, restaurant?: string | null) => {
    const res = await api.post<LoginResponse>('/api/auth/email-login', { email, password, restaurant: restaurant || undefined });
    storeSession(res.data);
    return res.data;
  },
  /** Registration's live check: is this web name (sign-in address) free and valid? */
  checkWebName: async (name: string) => {
    const res = await api.get<{ name: string; available: boolean; problem: string | null; alternative: string | null }>(
      '/api/public/web-names/check', { params: { name } });
    return res.data;
  },
  /** Whose sign-in address this is — the restaurant's name for the page heading. */
  getRestaurantByWebName: async (webName: string) => {
    const res = await api.get<{ webName: string; name: string; product?: string }>(`/api/public/restaurants/${encodeURIComponent(webName)}`);
    return res.data;
  },
  /** The second step: a code from the authenticator app, or a recovery code. */
  verifyTwoFactor: async (challenge: string, code: string) => {
    const res = await api.post<LoginResponse>('/api/auth/2fa/verify', { challenge, code });
    storeSession(res.data);
    return res.data;
  },
  /** Emails a one-time link to set a new password (when this server can send email). */
  forgotPassword: async (email: string) => {
    const res = await api.post<{ emailEnabled: boolean; message?: string }>('/api/auth/forgot-password', { email });
    return res.data;
  },
  resetPassword: async (token: string, newPassword: string) => {
    const res = await api.post<{ message: string; email?: string }>('/api/auth/reset-password', { token, newPassword });
    return res.data;
  },
  /** Opens the link from a "confirm your email" message. Works signed in or not. */
  confirmEmail: async (token: string) => {
    const res = await api.post<{ message: string; email?: string }>('/api/auth/confirm-email', { token });
    return res.data;
  },
  // The signed-in person's own sign-in settings.
  getMySecurity: async () => {
    const res = await api.get<AccountSecurity>('/api/auth/security');
    return res.data;
  },
  changeMyPassword: async (currentPassword: string, newPassword: string) => {
    const refreshToken = authStorage.getItem('cashly_pos_refresh_token');
    const res = await api.post<{ message: string; signedOutSessions: number }>('/api/auth/security/password', { currentPassword, newPassword, refreshToken });
    return res.data;
  },
  setupTwoFactor: async () => {
    const res = await api.post<{ secret: string; otpauthUri: string }>('/api/auth/security/2fa/setup');
    return res.data;
  },
  enableTwoFactor: async (code: string) => {
    const res = await api.post<{ recoveryCodes: string[] }>('/api/auth/security/2fa/enable', { code });
    return res.data;
  },
  disableTwoFactor: async (code: string) => {
    const res = await api.post<{ message: string }>('/api/auth/security/2fa/disable', { code });
    return res.data;
  },
  renewRecoveryCodes: async (code: string) => {
    const res = await api.post<{ recoveryCodes: string[] }>('/api/auth/security/2fa/recovery-codes', { code });
    return res.data;
  },
  /** Move this session to another branch the user covers, without signing out. */
  switchBranch: async (branchId: string) => {
    const refreshToken = authStorage.getItem('cashly_pos_refresh_token');
    const res = await api.post<LoginResponse>('/api/auth/switch-branch', { branchId, refreshToken });
    if (res.data.token) {
      authStorage.setItem('cashly_pos_token', res.data.token);
      if (res.data.refreshToken) authStorage.setItem('cashly_pos_refresh_token', res.data.refreshToken);
      authStorage.setItem('cashly_pos_user', JSON.stringify(res.data.user));
    }
    return res.data;
  },
  /** The branches the signed-in user may work at. */
  getMyBranches: async () => {
    const res = await api.get<MyBranch[]>('/api/auth/my-branches');
    return res.data;
  },
  logout: () => {
    const refreshToken = authStorage.getItem('cashly_pos_refresh_token');
    clearSession();
    if (refreshToken) {
      // Best-effort — revokes the refresh token server-side so a copy of it left in an
      // old browser tab or a stolen device can't silently mint new access tokens later.
      api.post('/api/auth/logout', { refreshToken }).catch(() => {});
    }
  },

  /**
   * Manager Override: a logged-in user who lacks `requiredPermission` asks another
   * user (typically a manager) to authorize a single action with their PIN — no
   * session switch. The backend re-checks the permission; a true here only unlocks UI.
   */
  verifyManagerPin: async (
    username: string,
    pinCode: string,
    requiredPermission: OverridePermissionKey | null
  ) => {
    const res = await api.post<VerifyPinResponse>('/api/auth/verify-pin', {
      username,
      pinCode,
      requiredPermission
    });
    return res.data;
  },

  // Tenancy
  getTenants: async () => {
    const res = await api.get<Tenant[]>('/api/tenants', { timeout: 5000 });
    return res.data;
  },
  getBranches: async (tenantId?: string) => {
    const res = await api.get<Branch[]>('/api/branches', { params: { tenantId } });
    return res.data;
  },
  updateBranch: async (id: string, data: {
    timeZoneId?: string;
    name?: string;
    city?: string;
    address?: string;
    phone?: string;
    /** TaxJurisdiction regionCode, e.g. "PK-PB" */
    regionCode?: string | null;
    locationType?: LocationType;
    canSell?: boolean;
    holdsStock?: boolean;
    companyId?: string;
    /** A region's id; the empty GUID removes the location from its region. */
    regionId?: string;
    /** The branch's POS version; only head office may change it. */
    posEdition?: SubscriptionTier;
  }) => {
    const res = await api.put<Branch>(`/api/branches/${id}`, data);
    return res.data;
  },
  /** Add a selling branch or a warehouse (the head office is set up with enableHeadOffice). */
  createBranch: async (data: {
    timeZoneId?: string;
    name: string;
    code?: string;
    city?: string;
    address?: string;
    phone?: string;
    stateCode?: string;
    locationType?: Exclude<LocationType, 'HeadOffice'>;
    canSell?: boolean;
    holdsStock?: boolean;
    companyId?: string;
    regionId?: string;
    /** The branch's POS version (tills, tablets, kitchen screens). */
    posEdition?: SubscriptionTier;
  }) => {
    const res = await api.post('/api/branches', data);
    return res.data;
  },
  /** Open a separate head office. The shop that has been trading carries on as a branch. */
  enableHeadOffice: async (data?: SetupHeadOfficePayload) => {
    const res = await api.post<{ message: string; alreadyEnabled?: boolean; headOfficeBranchId?: string }>(
      '/api/organization/enable-hq', data ?? {});
    return res.data;
  },

  // Organisation: legal entities, regions and business policies
  getCompanies: async () => {
    const res = await api.get<Company[]>('/api/companies');
    return res.data;
  },
  createCompany: async (data: SetupCompanyPayload & { legalName: string }) => {
    const res = await api.post<Company>('/api/companies', data);
    return res.data;
  },
  updateCompany: async (id: string, data: SetupCompanyPayload) => {
    const res = await api.put<Company>(`/api/companies/${id}`, data);
    return res.data;
  },
  getRegions: async () => {
    const res = await api.get<Region[]>('/api/regions');
    return res.data;
  },
  createRegion: async (data: { name: string; code?: string }) => {
    const res = await api.post<Region>('/api/regions', data);
    return res.data;
  },
  updateRegion: async (id: string, data: { name?: string; code?: string }) => {
    const res = await api.put<Region>(`/api/regions/${id}`, data);
    return res.data;
  },
  deleteRegion: async (id: string) => {
    const res = await api.delete<{ message: string }>(`/api/regions/${id}`);
    return res.data;
  },
  getPolicies: async () => {
    const res = await api.get<BusinessPolicies>('/api/settings/policies');
    return res.data;
  },
  updatePolicies: async (data: Partial<BusinessPolicies>) => {
    const res = await api.put<BusinessPolicies>('/api/settings/policies', data);
    return res.data;
  },

  // Catalog
  getCategories: async (tenantId?: string) => {
    const res = await api.get<Category[]>('/api/catalog/categories', { params: { tenantId } });
    return res.data;
  },
  /** With `branchId`, what that branch sells at the prices it charges; without, the company catalogue. */
  getProducts: async (params?: { tenantId?: string; categoryId?: string; search?: string; barcode?: string; branchId?: string }) => {
    const res = await api.get<Product[]>('/api/catalog/products', { params });
    return res.data;
  },
  getBranchPrices: async (productId: string) => {
    const res = await api.get<BranchPriceInfo>(`/api/catalog/products/${productId}/branch-prices`);
    return res.data;
  },
  /** A null price means "the company price"; isAvailable false withdraws the item at that branch. */
  setBranchPrices: async (productId: string, rows: { branchId: string; sellingPricePKR: number | null; isAvailable: boolean }[]) => {
    const res = await api.put(`/api/catalog/products/${productId}/branch-prices`, rows);
    return res.data;
  },
  createProduct: async (productData: any) => {
    const res = await api.post<Product>('/api/catalog/products', productData);
    return res.data;
  },
  updateProduct: async (id: string, productData: any) => {
    const res = await api.put<Product>(`/api/catalog/products/${id}`, productData);
    return res.data;
  },
  deleteProduct: async (id: string) => {
    const res = await api.delete(`/api/catalog/products/${id}`);
    return res.data;
  },
  // An item's photo (made by AI in the background, uploaded, a link, or none).
  getAiPhotoAvailability: async () =>
    (await api.get<{ available: boolean }>('/api/catalog/photos/ai')).data.available,
  /** A new AI photo for one item; it appears when ready (photoStatus goes back to null). */
  makeAiPhoto: async (id: string) =>
    (await api.post<Product>(`/api/catalog/products/${id}/photo/ai`)).data,
  /** AI photos for every item that has none. */
  fillAiPhotos: async () =>
    (await api.post<{ queued: number }>('/api/catalog/products/photos/fill')).data.queued,
  /** The owner's own photo (already shrunk — utils/mediaUrl.ts shrinkPhoto). */
  uploadProductPhoto: async (id: string, photo: Blob) =>
    (await api.put<Product>(`/api/catalog/products/${id}/photo`, photo, { headers: { 'Content-Type': photo.type || 'image/jpeg' } })).data,
  setProductPhotoLink: async (id: string, url: string) =>
    (await api.put<Product>(`/api/catalog/products/${id}/photo`, { url })).data,
  removeProductPhoto: async (id: string) =>
    (await api.delete<Product>(`/api/catalog/products/${id}/photo`)).data,
  createCategory: async (categoryData: any) => {
    const res = await api.post<Category>('/api/catalog/categories', categoryData);
    return res.data;
  },
  updateCategory: async (id: string, categoryData: any) => {
    const res = await api.put<Category>(`/api/catalog/categories/${id}`, categoryData);
    return res.data;
  },
  deleteCategory: async (id: string) => {
    const res = await api.delete(`/api/catalog/categories/${id}`);
    return res.data;
  },

  // Dining Tables & Floor Sections
  getTables: async (branchId: string) => {
    const res = await api.get<DiningTable[]>('/api/tables', { params: { branchId } });
    return res.data;
  },
  createTable: async (data: { branchId: string; tableNumber: string; section?: string; capacity: number }) => {
    const res = await api.post<DiningTable>('/api/tables', data);
    return res.data;
  },
  updateTable: async (id: string, data: { tableNumber?: string; section?: string; capacity?: number; isOccupied?: boolean }) => {
    const res = await api.put<DiningTable>(`/api/tables/${id}`, data);
    return res.data;
  },
  deleteTable: async (id: string) => {
    const res = await api.delete(`/api/tables/${id}`);
    return res.data;
  },

  // Mode 1 Parallel Order Dispatch
  createOrder: async (orderData: CreateOrderPayload) => {
    const res = await api.post('/api/orders', orderData, { timeout: 8000 });
    if (typeof res.data?.orderId !== 'string' || typeof res.data?.orderNumber !== 'string') {
      throw new axios.AxiosError('The server did not confirm the sale.', 'CASHLY_ORDER_UNCONFIRMED');
    }
    return res.data;
  },

  getOrders: async (branchId: string, status?: string, limit?: number) => {
    const res = await api.get<Order[]>('/api/orders', { params: { branchId, status, limit } });
    return res.data;
  },

  voidOrder: async (orderId: string, reason?: string) => {
    const res = await api.post(`/api/orders/${orderId}/void`, { reason });
    return res.data;
  },
  /** Take payment for an order placed unpaid (waiter tablet, QR code, pickup link). */
  settleOrder: async (orderId: string, data: { paymentMethod: PaymentMethod; amountPaidPKR?: number; terminalId?: string }) => {
    const res = await api.post<{
      id: string; orderNumber: string; totalPKR: number; amountPaidPKR: number; changeDuePKR: number;
      paymentMethod: string; fiscalInvoiceNumber?: string | null; fiscalQrPayload?: string | null;
    }>(`/api/orders/${orderId}/settle`, data);
    return res.data;
  },

  // QR & online ordering
  createTableQr: async (tableId: string, regenerate = false) => {
    const res = await api.post<{ tableId: string; tableNumber: string; qrToken: string }>(
      `/api/tables/${tableId}/qr`, null, { params: { regenerate: regenerate || undefined } });
    return res.data;
  },
  getOnlineOrdering: async (branchId: string) => {
    const res = await api.get<{ branchId: string; hasAddOn: boolean; pickupToken: string | null }>(`/api/branches/${branchId}/online-ordering`);
    return res.data;
  },
  createPickupLink: async (branchId: string, regenerate = false) => {
    const res = await api.post<{ branchId: string; pickupToken: string }>(
      `/api/branches/${branchId}/online-ordering/link`, null, { params: { regenerate: regenerate || undefined } });
    return res.data;
  },
  /** Anonymous: what a guest sees after scanning a table's QR code or opening a pickup link. */
  getPublicMenu: async (token: string) => {
    const res = await api.get<PublicMenu>(`/api/public/order/${encodeURIComponent(token)}`);
    return res.data;
  },
  placePublicOrder: async (token: string, data: {
    items: { productId: string; quantity: number; notes?: string }[];
    customerName?: string;
    customerPhone?: string;
  }) => {
    const res = await api.post<PublicOrderResult>(`/api/public/order/${encodeURIComponent(token)}`, data);
    return res.data;
  },

  // Fiscal invoicing (FBR / PRA / SRB / KPRA), one connection per shop
  getFiscalConnections: async () => {
    const res = await api.get<FiscalConnections>('/api/fiscal/connections');
    return res.data;
  },
  saveFiscalConnection: async (branchId: string, data: {
    authority: FiscalAuthority;
    environment: FiscalEnvironment;
    posId?: string;
    /** Only sent when replacing it; the saved token is never shown again. */
    accessToken?: string;
    apiUrl?: string;
    defaultPctCode?: string;
    isEnabled: boolean;
  }) => {
    const res = await api.put<{ message: string }>(`/api/fiscal/connections/${branchId}`, data);
    return res.data;
  },
  retryFiscalReports: async (branchId: string) => {
    const res = await api.post<{ reported: number; stillPending: number; lastError?: string | null }>(`/api/fiscal/connections/${branchId}/retry`);
    return res.data;
  },

  // Billing
  /** The business's own charges: Head Office ERP, each shop's POS version, add-ons, WhatsApp usage. */
  getMyCharges: async () => {
    const res = await api.get<MyCharges>('/api/billing/my-charges');
    return res.data;
  },
  /** Platform admin: what a business would be invoiced. */
  getBillingQuote: async (tenantId: string, annual = false) => {
    const res = await api.get<{ tenantId: string; annual: boolean; hasHeadOffice: boolean; lines: BillingLine[]; totalPKR: number }>(
      `/api/admin/tenants/${tenantId}/billing-quote`, { params: { annual } });
    return res.data;
  },
  /** Change a restaurant's web name (platform admin). Old bookmarks of its address stop working. */
  changeTenantWebName: async (tenantId: string, webName: string) => {
    const res = await api.put<{ webName: string }>(`/api/admin/tenants/${tenantId}/web-name`, { webName });
    return res.data;
  },
  /** A business's owner accounts and how each signs in (platform admin). */
  getTenantOwners: async (tenantId: string) => {
    const res = await api.get<TenantOwnerAccount[]>(`/api/admin/tenants/${tenantId}/owners`);
    return res.data;
  },
  /** Sets a one-time temporary back-office password, unlocks the account and signs it out everywhere. */
  resetOwnerPassword: async (tenantId: string, userId: string, email?: string, disableTwoFactor = false) => {
    const res = await api.post<{ email: string; temporaryPassword: string; signedOutSessions: number; twoFactorTurnedOff: boolean }>(
      `/api/admin/tenants/${tenantId}/users/${userId}/reset-password`, { email: email || undefined, disableTwoFactor });
    return res.data;
  },
  /** Support sets a new 6-digit PIN for an owner who forgot theirs (Cashly POS alone signs in by PIN). Shown once. */
  resetOwnerPin: async (tenantId: string, userId: string) => {
    const res = await api.post<{ pin: string; signedOutSessions: number }>(`/api/admin/tenants/${tenantId}/users/${userId}/reset-pin`, {});
    return res.data;
  },
  getPlatformPrices: async () => {
    const res = await api.get<PlatformPrice[]>('/api/admin/platform-prices');
    return res.data;
  },
  updatePlatformPrice: async (key: string, data: { monthlyPricePKR?: number; yearlyPricePKR?: number; includedWhatsAppMessages?: number }) => {
    const res = await api.put<PlatformPrice>(`/api/admin/platform-prices/${key}`, data);
    return res.data;
  },

  // Returns — part of a paid sale coming back, as its own document
  getOrderReturns: async (orderId: string) => {
    const res = await api.get<ReturnableOrder>(`/api/orders/${orderId}/returns`);
    return res.data;
  },
  createOrderReturn: async (orderId: string, data: {
    lines: { orderItemId: string; quantity: number }[];
    refundMethod?: PaymentMethod;
    restock?: boolean;
    reason?: string;
    terminalId?: string;
    externalRefundReference?: string;
  }) => {
    const res = await api.post<{
      id: string;
      returnNumber: string;
      refundMethod: string;
      totalRefundedPKR: number;
      restocked: boolean;
      orderRefundedPKR: number;
    }>(`/api/orders/${orderId}/returns`, data);
    return res.data;
  },
  getReturns: async (branchId: string, from?: string, to?: string) => {
    const res = await api.get<{
      totalRefundedPKR: number;
      count: number;
      returns: {
        id: string;
        returnNumber: string;
        orderId: string;
        orderNumber: string;
        refundMethod: string;
        totalRefundedPKR: number;
        restocked: boolean;
        reason?: string | null;
        createdBy: string;
        createdAt: string;
        items: number;
      }[];
    }>('/api/returns', { params: { branchId, from, to } });
    return res.data;
  },

  // Kitchen KDS
  getKitchenTickets: async (branchId: string, station?: string) => {
    const res = await api.get<KitchenTicket[]>('/api/kitchen/tickets', { params: { branchId, station } });
    return res.data;
  },
  updateTicketStatus: async (ticketId: string, status: string) => {
    const res = await api.post(`/api/kitchen/tickets/${ticketId}/status`, { status });
    return res.data;
  },

  // Delivery Board
  getDeliveryBoard: async (branchId: string) => {
    const res = await api.get<{
      inKitchen: Order[];
      readyForDispatch: Order[];
      outForDelivery: Order[];
      completed: Order[];
    }>('/api/delivery/board', { params: { branchId } });
    return res.data;
  },
  assignRider: async (orderId: string, riderId: string) => {
    const res = await api.post('/api/delivery/assign-rider', { orderId, riderId });
    return res.data;
  },
  markDelivered: async (orderId: string) => {
    const res = await api.post(`/api/delivery/mark-delivered?orderId=${orderId}`);
    return res.data;
  },

  // Riders & COD Settlement
  getRiders: async (branchId: string) => {
    const res = await api.get<Rider[]>('/api/riders', { params: { branchId } });
    return res.data;
  },
  saveRider: async (id: string | undefined, data: Pick<Rider, 'branchId' | 'name' | 'phone' | 'vehicleNumber' | 'isActive'>) => {
    const result = id ? await api.put<Rider>('/api/riders/' + id, data) : await api.post<Rider>('/api/riders', data);
    return result.data;
  },
  getRiderPendingCOD: async (riderId: string) => {
    const res = await api.get<{
      riderId: string;
      riderName: string;
      phone: string;
      vehicle: string;
      totalOrders: number;
      completedOrders: number;
      pendingOrders: number;
      expectedCODPKR: number;
      orders: { id: string; orderNumber: string }[];
      historicalReview: string[];
    }>(`/api/riders/${riderId}/pending-cod`);
    return res.data;
  },
  settleRiderCOD: async (data: {
    riderId: string;
    orderIds: string[];
    cashCollectedPKR: number;
  }) => {
    const res = await api.post('/api/riders/settle', data);
    return res.data;
  },

  // Call Order Lookup
  lookupCustomerPhone: async (phone: string) => {
    const res = await api.get<{
      found: boolean;
      name?: string;
      phone: string;
      lastAddress?: string;
      totalPastOrders?: number;
      favoriteItems?: string[];
      recentOrders?: any[];
    }>('/api/call-order/lookup', { params: { phone } });
    return res.data;
  },

  // Director KPIs
  getDirectorKPIs: async (tenantId?: string, branchId?: string) => {
    const res = await api.get<DirectorKPIs>('/api/director/kpis', { params: { tenantId, branchId } });
    return res.data;
  },

  // Super Admin
  updateBranchLimits: async (data: {
    branchId: string;
    allowedCounters: number;
    allowedOrderTabs: number;
    tier?: string;
  }) => {
    const res = await api.post('/api/super-admin/update-limits', data);
    return res.data;
  },

  // Terminal Device Management
  getTerminals: async (branchId?: string) => {
    const params = branchId ? `?branchId=${branchId}` : '';
    const res = await api.get(`/api/terminals${params}`);
    return res.data;
  },
  updateTerminal: async (id: string, data: { terminalName?: string; isActive?: boolean }) => {
    const res = await api.put(`/api/terminals/${id}`, data);
    return res.data;
  },
  /**
   * Retire a device (frees its slot after a cooldown), or `revoke` it outright for a lost or
   * stolen machine, which kills the licence and frees the slot immediately.
   */
  retireTerminal: async (id: string, opts?: { revoke?: boolean; reason?: string }) => {
    const params = new URLSearchParams();
    if (opts?.revoke) params.set('revoke', 'true');
    if (opts?.reason) params.set('reason', opts.reason);
    const qs = params.toString();
    const res = await api.delete(`/api/terminals/${id}${qs ? `?${qs}` : ''}`);
    return res.data;
  },

  // --- Device activation & licensing ---
  /** How many device slots of each class are used at a branch, and whether another fits. */
  getDeviceCapacity: async (branchId: string) => {
    const res = await api.get<DeviceCapacity[]>('/api/devices/capacity', { params: { branchId } });
    return res.data;
  },
  /** Mint a one-time pairing code. The raw code is returned once and never again. */
  createPairingCode: async (data: { branchId: string; terminalType: number; terminalName?: string }) => {
    const res = await api.post<PairingCodeResponse>('/api/devices/pairing-codes', data);
    return res.data;
  },
  listPairingCodes: async (branchId: string) => {
    const res = await api.get<PendingPairingCode[]>('/api/devices/pairing-codes', { params: { branchId } });
    return res.data;
  },
  cancelPairingCode: async (id: string) => {
    const res = await api.delete(`/api/devices/pairing-codes/${id}`);
    return res.data;
  },
  /** Redeem a pairing code on this device. Returns the signed licence it then lives on. */
  activateDevice: async (pairingCode: string, deviceFingerprint: string, deviceInfo?: string) => {
    const res = await api.post<DeviceActivationResponse>('/api/devices/activate', {
      pairingCode, deviceFingerprint, deviceInfo
    });
    return res.data;
  },
  /** Renew the licence. This is also where revocations, downgrades and suspensions land. */
  terminalHeartbeat: async (license: string, deviceFingerprint: string) => {
    const res = await api.post<HeartbeatResponse>('/api/terminals/heartbeat', { license, deviceFingerprint }, { timeout: 4000 });
    return res.data;
  },

  // Stock Requests (Branch Manager -> Owner/Vendor/HQ)
  getStockRequests: async (branchId?: string, status?: string) => {
    const params: Record<string, string | number | boolean> = {};
    if (branchId) params.branchId = branchId;
    if (status) params.status = status;
    const res = await api.get('/api/stock-requests', { params });
    return res.data;
  },
  createStockRequest: async (data: {
    branchId: string;
    requestType: string;
    vendorName?: string;
    notes?: string;
    createdBy: string;
    createdByUserId?: string;
    items: { ingredientId: string; ingredientName: string; unit: string; quantityRequested: number; currentStock: number; unitCostPKR: number }[];
  }) => {
    const res = await api.post('/api/stock-requests', data);
    return res.data;
  },
  reviewStockRequest: async (id: string, data: { status: string; reviewedBy: string; reviewNotes?: string }) => {
    const res = await api.put(`/api/stock-requests/${id}/review`, data);
    return res.data;
  },
  /** Head office answers an outlet's request: a transfer from sourceBranchId to that outlet. */
  sendStockRequest: async (id: string, sourceBranchId: string, notes?: string) => {
    const res = await api.post<{ transferId: string; transferNumber: string }>(`/api/stock-requests/${id}/send`, { sourceBranchId, notes });
    return res.data;
  },
  deleteStockRequest: async (id: string) => {
    const res = await api.delete(`/api/stock-requests/${id}`);
    return res.data;
  },

  // Offline Batch Sync
  syncOfflineBatch: async (orders: CreateOrderPayload[]) => {
    const res = await api.post('/api/sync/offline-batch', orders);
    return res.data;
  },

  // Cash Shifts
  getCashShifts: async (branchId: string) => {
    const res = await api.get<Array<{ id: string; terminalId?: string | null; terminalName: string; openingFloatPKR: number; isClosed: boolean }>>('/api/cash-shifts', { params: { branchId } });
    return res.data;
  },
  openCashShift: async (data: { branchId: string; terminalId?: string; terminalName: string; cashierName: string; openingFloatPKR: number }) => {
    const res = await api.post('/api/cash-shifts/open', data);
    return res.data;
  },
  closeCashShift: async (shiftId: string, data: { actualCashCounted: number; notes?: string }) => {
    const res = await api.post(`/api/cash-shifts/${shiftId}/close`, data);
    return res.data;
  },

  // Cash Entries (Paid Out / Received)
  getCashEntries: async (shiftId: string) => {
    const res = await api.get(`/api/cash-shifts/${shiftId}/entries`);
    return res.data;
  },
  addCashEntry: async (shiftId: string, data: {
    entryType: string;
    amountPKR: number;
    description: string;
    recipientOrSource?: string;
    createdBy: string;
  }) => {
    const res = await api.post(`/api/cash-shifts/${shiftId}/entries`, data);
    return res.data;
  },
  deleteCashEntry: async (shiftId: string, entryId: string) => {
    const res = await api.delete(`/api/cash-shifts/${shiftId}/entries/${entryId}`);
    return res.data;
  },
  getCashTally: async (shiftId: string) => {
    const res = await api.get<CashTally>(`/api/cash-shifts/${shiftId}/tally`);
    return res.data;
  },

  // Reports - Cash & Card Sales
  getCashSalesReport: async (branchId: string, date?: string) => {
    const res = await api.get<DailyCashSales>('/api/reports/cash-sales', { params: { ...reportLocation(branchId), date } });
    return res.data;
  },
  getCardSalesReport: async (branchId: string, date?: string) => {
    const res = await api.get<DailyCardSales>('/api/reports/card-sales', { params: { ...reportLocation(branchId), date } });
    return res.data;
  },

  // Inventory Management
  getOutletStockReconciliation: async (branchId: string, search: string, page: number) => {
    const result = await api.get<{
      rows: { productId: string; productName: string; sku: string; reportedQuantity: number | null; reportedAt: string | null; recordedQuantity: number | null }[];
      hasNext: boolean;
    }>('/api/inventory/outlet-reconciliation', { params: { branchId, search, page } });
    return result.data;
  },
  getInventory: async (branchId: string) => {
    const res = await api.get<BranchStockItem[]>('/api/inventory', { params: { branchId } });
    return res.data;
  },
  addStockIn: async (data: {
    branchId: string;
    productId: string;
    quantity: number;
    supplierName?: string;
    costPricePKR?: number;
    batchNumber?: string;
    expiryDate?: string;
    /** Free units from the distributor (10 + 1): received, not paid for. */
    bonusQuantity?: number;
    /** The retail price printed on this batch's pack. */
    retailPricePKR?: number;
  }) => {
    const res = await api.post('/api/inventory/stock-in', data);
    return res.data;
  },
  /** One location's batches with stock, earliest expiry first. */
  getStockBatches: async (branchId: string, productId?: string) => {
    const res = await api.get<StockBatch[]>('/api/inventory/batches', { params: { branchId, productId } });
    return res.data;
  },
  // --- Tax Setup (pages/TaxConfiguration.tsx) ---
  getTaxSetup: async () => (await api.get<TaxSetup>('/api/tax/setup')).data,
  saveTaxSetup: async (data: SaveTaxSetup) => (await api.put<{ message: string }>('/api/tax/setup', data)).data,
  /** Each category's tax mix, and the items not taxed at the standard rate. */
  getTaxItems: async () => (await api.get<TaxItems>('/api/tax/items')).data,
  /** Every item in a category taxed one way (applies at once). */
  applyCategoryTax: async (categoryId: string, taxTreatment: TaxTreatment, taxRatePercent?: number) =>
    (await api.post<{ message: string; count: number }>(`/api/tax/categories/${categoryId}/apply`, { taxTreatment, taxRatePercent })).data,
  /** Tax by rate over a span of days (Reports → Tax & Compliance). */
  getTaxByRate: async (branchId: string, from?: string, to?: string) =>
    (await api.get<TaxByRateReport>('/api/reports/tax-by-rate', { params: { ...reportLocation(branchId), from, to } })).data,
  /** What the till taxes at, at this branch: the same rates the server charges. */
  getBranchTax: async (branchId: string) => (await api.get<BranchTax>('/api/tax/branch-rates', { params: { branchId } })).data,
  /** One controlled medicine's register at a location: every movement with its running balance. */
  getControlledRegister: async (params: { branchId: string; productId: string; from?: string; to?: string }) => {
    const res = await api.get<ControlledRegister>('/api/pharmacy/controlled-register', { params });
    return res.data;
  },
  // --- Pharmacy reports (pages/PharmacyReports.tsx); one location each. ---
  /** Batches expired or expiring within `days`, earliest first. */
  getExpiryReport: async (branchId: string, days: number) => {
    const res = await api.get<ExpiryReportRow[]>('/api/pharmacy/reports/expiry', { params: { branchId, days } });
    return res.data;
  },
  /** Stock out of one batch without a sale: back to the distributor, or written off. Quantity in stock units. */
  removeBatchStock: async (batchId: string, data: { kind: 'Return' | 'WriteOff'; quantity: number; supplierName?: string; reference?: string; reason?: string }) => {
    const res = await api.post<{ message: string; quantityOnHand: number }>(`/api/pharmacy/batches/${batchId}/remove`, data);
    return res.data;
  },
  getStockRemovals: async (branchId: string, from: string, to: string) => {
    const res = await api.get<{ from: string; to: string; rows: StockRemovalRow[] }>('/api/pharmacy/reports/removals', { params: { branchId, from, to } });
    return res.data;
  },
  getPrescriptionSales: async (branchId: string, from: string, to: string) => {
    const res = await api.get<{ from: string; to: string; rows: PrescriptionSaleRow[]; doctors: { doctorName: string; prescriptions: number }[] }>(
      '/api/pharmacy/reports/prescriptions', { params: { branchId, from, to } });
    return res.data;
  },
  getSlowMovers: async (branchId: string, days: number) => {
    const res = await api.get<{ days: number; rows: SlowMoverRow[] }>('/api/pharmacy/reports/slow-movers', { params: { branchId, days } });
    return res.data;
  },
  getMarginByCompany: async (branchId: string, from: string, to: string) => {
    const res = await api.get<{ from: string; to: string; rows: CompanyMarginRow[] }>('/api/pharmacy/reports/margin-by-company', { params: { branchId, from, to } });
    return res.data;
  },
  /** A prescription's photo, as a blob (an <img> cannot send the sign-in token itself). */
  getPrescriptionPhoto: async (prescriptionId: string) => {
    const res = await api.get<Blob>(`/api/pharmacy/prescriptions/${prescriptionId}/photo`, { responseType: 'blob' });
    return res.data;
  },
  /** For the till: per product with batches, what is sellable and what has expired. */
  getExpirySummary: async (branchId: string) => {
    const res = await api.get<ExpirySummary[]>('/api/pos/expiry-summary', { params: { branchId } });
    return res.data;
  },
  adjustStock: async (data: {
    branchId: string;
    productId: string;
    adjustmentQty: number;
    reason: string;
  }) => {
    const res = await api.post('/api/inventory/adjust', data);
    return res.data;
  },

  // Reports Engine
  // Reports Engine. branchId is one location, or ALL_LOCATIONS for the whole business.
  getZReport: async (branchId: string, date?: string) => {
    const res = await api.get<ZReportSummary>('/api/reports/daily-z', { params: { ...reportLocation(branchId), date } });
    return res.data;
  },
  getCategorySalesReport: async (branchId: string, days?: number) => {
    const res = await api.get<CategorySalesReport[]>('/api/reports/sales-by-category', { params: { ...reportLocation(branchId), days } });
    return res.data;
  },
  getItemPerformanceReport: async (branchId: string, days?: number) => {
    const res = await api.get<ItemPerformanceReport[]>('/api/reports/item-performance', { params: { ...reportLocation(branchId), days } });
    return res.data;
  },
  getTaxAuditReport: async (branchId: string, days?: number, startDate?: string, endDate?: string) => {
    const res = await api.get<TaxAuditReport>('/api/reports/tax-audit', { params: { ...reportLocation(branchId), days, startDate, endDate } });
    return res.data;
  },
  getPaymentMethodsReport: async (branchId: string, days?: number) => {
    const res = await api.get<PaymentMethodsReport>('/api/reports/payment-methods', { params: { ...reportLocation(branchId), days } });
    return res.data;
  },
  getConsolidatedFinancials: async (tenantId: string, days?: number) => {
    const res = await api.get<ConsolidatedFinancialReport>('/api/reports/consolidated', { params: { tenantId, days } });
    return res.data;
  },

  // Raw Ingredients & Recipe (BOM)
  getRawIngredients: async (branchId: string) => {
    const res = await api.get<RawIngredient[]>('/api/inventory/ingredients', { params: { branchId } });
    return res.data;
  },
  restockIngredient: async (data: {
    branchId: string;
    ingredientId: string;
    quantityReceived: number;
    newCostPerUnitPKR?: number;
    supplierName?: string;
  }) => {
    const res = await api.post('/api/inventory/ingredients/stock-in', data);
    return res.data;
  },
  createIngredient: async (data: {
    branchId: string;
    tenantId: string;
    name: string;
    category?: string;
    unit?: string;
    costPerUnitPKR: number;
    initialStock: number;
    minAlertLevel: number;
    supplierName?: string;
  }) => {
    const res = await api.post('/api/inventory/ingredients', data);
    return res.data;
  },
  getProductRecipe: async (productId: string) => {
    const res = await api.get<ProductRecipeItem[]>(`/api/recipes/${productId}`);
    return res.data;
  },
  saveProductRecipe: async (productId: string, items: {
    ingredientId: string;
    quantityRequired: number;
    unit?: string;
  }[]) => {
    const res = await api.post(`/api/recipes/${productId}`, items);
    return res.data;
  },

  // Users & Role Permissions
  getUsers: async (tenantId: string, branchId?: string) => {
    const res = await api.get<AppUser[]>('/api/users', { params: { tenantId, branchId } });
    return res.data;
  },
  createUser: async (data: {
    tenantId: string;
    branchId?: string;
    fullName: string;
    username: string;
    pinCode?: string;
    role: number;
    canViewFinancialReports: boolean;
    canManageInventory: boolean;
    canManageMenuAndTax: boolean;
    canGiveDiscounts: boolean;
    canVoidOrders: boolean;
    /** Optional back-office sign-in. */
    email?: string;
    password?: string;
  }) => {
    const res = await api.post<AppUser>('/api/users', data);
    return res.data;
  },
  updateUser: async (id: string, data: any) => {
    const res = await api.put<AppUser>(`/api/users/${id}`, data);
    return res.data;
  },
  deleteUser: async (id: string) => {
    const res = await api.delete(`/api/users/${id}`);
    return res.data;
  },
  /** The other branches a branch-based user may sign in at, besides their own. */
  getUserBranchAccess: async (userId: string) => {
    const res = await api.get<{ userId: string; homeBranchId: string | null; branchIds: string[] }>(`/api/users/${userId}/branch-access`);
    return res.data;
  },
  setUserBranchAccess: async (userId: string, branchIds: string[]) => {
    const res = await api.put<{ userId: string; homeBranchId: string | null; branchIds: string[] }>(`/api/users/${userId}/branch-access`, { branchIds });
    return res.data;
  },

  // Inter-Branch Stock Transfers
  getTransferOrders: async (tenantId?: string, branchId?: string) => {
    const res = await api.get<StockTransferOrder[]>('/api/transfers', { params: { tenantId, branchId } });
    return res.data;
  },
  createTransferOrder: async (data: {
    tenantId: string;
    sourceBranchId: string;
    destinationBranchId: string;
    vehicleOrDriver?: string;
    notes?: string;
    /** Each line moves an ingredient (ingredientId) or a finished product (productId). */
    items: { ingredientId?: string; productId?: string; ingredientName?: string; quantityRequested: number; unit?: string; }[];
  }) => {
    const res = await api.post<StockTransferOrder>('/api/transfers', data);
    return res.data;
  },
  dispatchTransferOrder: async (id: string, data: { dispatchedBy?: string; vehicleOrDriver?: string; notes?: string; }) => {
    const res = await api.post<StockTransferOrder>(`/api/transfers/${id}/dispatch`, data);
    return res.data;
  },
  receiveTransferOrder: async (id: string, data: { receivedBy?: string; notes?: string; requestId?: string; lines?: { itemId: string; quantityReceived: number }[] }) => {
    const res = await api.post<StockTransferOrder>(`/api/transfers/${id}/receive`, data);
    return res.data;
  },
  cancelTransferOrder: async (id: string) => {
    const res = await api.post(`/api/transfers/${id}/cancel`);
    return res.data;
  },

  // Vendor Purchase Orders
  getPurchaseOrders: async (tenantId?: string, branchId?: string) => {
    const res = await api.get<PurchaseOrder[]>('/api/procurement/purchase-orders', { params: { tenantId, branchId } });
    return res.data;
  },
  createPurchaseOrder: async (data: {
    tenantId: string;
    branchId: string;
    supplierName: string;
    supplierId?: string;
    notes?: string;
    /** Each line buys an ingredient (ingredientId) or goods to resell (productId). */
    items: { ingredientId?: string; productId?: string; ingredientName: string; quantity: number; unit?: string; unitCostPKR: number; }[];
  }) => {
    const res = await api.post<PurchaseOrder>('/api/procurement/purchase-orders', data);
    return res.data;
  },
  receivePurchaseOrder: async (id: string, data: {
    receivedBy?: string;
    notes?: string;
    requestId?: string;
    /** Each product line's batch, expiry and bonus, for a business whose stock has batches. */
    lines?: { itemId: string; batchNumber?: string; expiryDate?: string; bonusQuantity?: number; retailPricePKR?: number; quantityReceived?: number }[];
  }) => {
    const res = await api.post<PurchaseOrder>(`/api/procurement/purchase-orders/${id}/receive`, data);
    return res.data;
  },
  cancelPurchaseOrder: async (id: string) => {
    const res = await api.post(`/api/procurement/purchase-orders/${id}/cancel`);
    return res.data;
  },

  // Suppliers
  getSuppliers: async (tenantId?: string, activeOnly?: boolean) => {
    const res = await api.get<Supplier[]>('/api/suppliers', { params: { tenantId, activeOnly } });
    return res.data;
  },
  createSupplier: async (data: {
    tenantId?: string;
    name: string;
    contactName?: string;
    phone?: string;
    email?: string;
    address?: string;
    taxNumber?: string;
    paymentTerms?: string;
    openingBalancePKR?: number;
  }) => {
    const res = await api.post<Supplier>('/api/suppliers', data);
    return res.data;
  },
  updateSupplier: async (id: string, data: Partial<Pick<Supplier, 'name' | 'contactName' | 'phone' | 'email' | 'address' | 'taxNumber' | 'paymentTerms' | 'isActive'>>) => {
    const res = await api.put<Supplier>(`/api/suppliers/${id}`, data);
    return res.data;
  },
  getSupplierPayments: async (supplierId: string) => {
    const res = await api.get(`/api/suppliers/${supplierId}/payments`);
    return res.data;
  },
  recordSupplierPayment: async (supplierId: string, data: { amountPKR: number; paymentMethod?: string; referenceNumber?: string; notes?: string }) => {
    const res = await api.post(`/api/suppliers/${supplierId}/payments`, data);
    return res.data;
  },

  // ── Customer payments (AR)
  getCustomerPayments: async (customerId: string) => {
    const res = await api.get<CustomerPayment[]>(`/api/customers/${customerId}/payments`);
    return res.data;
  },
  recordCustomerPayment: async (customerId: string, data: { amountPKR: number; paymentMethod?: string; referenceNumber?: string; notes?: string }) => {
    const res = await api.post(`/api/customers/${customerId}/payments`, data);
    return res.data;
  },

  // ── HR: Departments, Designations, Leave
  getDepartments: async (tenantId?: string) => {
    const res = await api.get<Department[]>('/api/hr/departments', { params: { tenantId } });
    return res.data;
  },
  createDepartment: async (data: { tenantId?: string; name: string }) => {
    const res = await api.post<Department>('/api/hr/departments', data);
    return res.data;
  },
  updateDepartment: async (id: string, data: { name?: string; isActive?: boolean }) => {
    const res = await api.put<Department>(`/api/hr/departments/${id}`, data);
    return res.data;
  },
  getDesignations: async (tenantId?: string, departmentId?: string) => {
    const res = await api.get<Designation[]>('/api/hr/designations', { params: { tenantId, departmentId } });
    return res.data;
  },
  createDesignation: async (data: { tenantId?: string; name: string; departmentId?: string }) => {
    const res = await api.post<Designation>('/api/hr/designations', data);
    return res.data;
  },
  updateDesignation: async (id: string, data: { name?: string; departmentId?: string; isActive?: boolean }) => {
    const res = await api.put<Designation>(`/api/hr/designations/${id}`, data);
    return res.data;
  },
  getLeaveRequests: async (params?: { userId?: string; branchId?: string; status?: string }) => {
    const res = await api.get<LeaveRequest[]>('/api/hr/leave-requests', { params });
    return res.data;
  },
  createLeaveRequest: async (data: { branchId?: string; userId: string; leaveType: LeaveType; startDate: string; endDate: string; daysRequested?: number; reason?: string }) => {
    const res = await api.post<LeaveRequest>('/api/hr/leave-requests', data);
    return res.data;
  },
  approveLeaveRequest: async (id: string, notes?: string) => {
    const res = await api.post<LeaveRequest>(`/api/hr/leave-requests/${id}/approve`, { notes });
    return res.data;
  },
  rejectLeaveRequest: async (id: string, notes?: string) => {
    const res = await api.post<LeaveRequest>(`/api/hr/leave-requests/${id}/reject`, { notes });
    return res.data;
  },

  // ── Accounting periods
  getAccountingPeriods: async (tenantId?: string) => {
    const res = await api.get<AccountingPeriod[]>('/api/accounting/periods', { params: { tenantId } });
    return res.data;
  },
  createAccountingPeriod: async (data: { tenantId?: string; periodStart: string; periodEnd: string }) => {
    const res = await api.post<AccountingPeriod>('/api/accounting/periods', data);
    return res.data;
  },
  closeAccountingPeriod: async (id: string, confirmStillActive?: boolean) => {
    const res = await api.post<AccountingPeriod>(`/api/accounting/periods/${id}/close`, null, { params: confirmStillActive ? { confirmStillActive: true } : undefined });
    return res.data;
  },

  // ── Bank reconciliation
  getUnreconciledLines: async (accountCode: string, tenantId?: string) => {
    const res = await api.get<UnreconciledReport>('/api/accounting/reconciliation/unreconciled', { params: { accountCode, tenantId } });
    return res.data;
  },
  createBankReconciliation: async (data: { tenantId?: string; accountCode: string; statementDate: string; statementBalancePKR: number; lineIds: string[] }) => {
    const res = await api.post('/api/accounting/reconciliation', data);
    return res.data;
  },
  getReconciliationHistory: async (accountCode: string, tenantId?: string) => {
    const res = await api.get<BankReconciliation[]>('/api/accounting/reconciliation/history', { params: { accountCode, tenantId } });
    return res.data;
  },

  // Stock Ledger (real movement history behind Ingredient.currentStock)
  getStockLedger: async (branchId?: string, ingredientId?: string, days?: number, productId?: string) => {
    const res = await api.get<StockLedgerEntry[]>('/api/inventory/stock-ledger', { params: { branchId, ingredientId, days, productId } });
    return res.data;
  },
  /** The company-wide ingredient list, with what each location holds of each. */
  getIngredientMaster: async () => {
    const res = await api.get<IngredientMasterRow[]>('/api/inventory/ingredient-master');
    return res.data;
  },
  /** Rename or recategorise an ingredient everywhere at once. */
  updateIngredientMaster: async (id: string, data: { name?: string; category?: string; unit?: string; minAlertLevel?: number }) => {
    const res = await api.put(`/api/inventory/ingredient-master/${id}`, data);
    return res.data;
  },
  createStockAdjustment: async (data: {
    tenantId?: string;
    branchId: string;
    ingredientId: string;
    movementType: 'Adjustment' | 'Waste' | 'StockCount';
    quantityChange: number;
    reason?: string;
  }) => {
    const res = await api.post('/api/inventory/stock-adjustment', data);
    return res.data;
  },

  // Rider Settlement History
  getDeliverySettlements: async (branchId: string) => {
    const res = await api.get<RiderSettlementRecord[]>('/api/delivery/settlements', { params: { branchId } });
    return res.data;
  },

  // First-Run Setup & Installation Wizard
  createHostEnrollment: async (branchId: string) => {
    const res = await api.post<{ businessId: string; enrollmentCode: string; enrollmentExpiresAt: string; branchName: string }>('/api/host/register', { branchId, forEnrollment: true });
    return res.data;
  },
  getBusinessHosts: async () => {
    const res = await api.get<Array<{ id: string; branchId: string; branchName: string; syncHealth: string; lastSeenAt: string; lastSyncedAt?: string }>>('/api/host/list');
    return res.data;
  },
  attachBranchHost: async (data: { cloudUrl: string; businessId: string; enrollmentCode: string; fullName: string; username: string; pin: string }) => {
    const res = await api.post<{ outlet: string; catalogueSynced: boolean }>('/api/setup/attach-host', data);
    return res.data;
  },
  getSetupStatus: async () => {
    const res = await api.get<SetupStatusResponse>('/api/setup/status', { timeout: 4000 });
    return res.data;
  },
  initializeSetup: async (data: SetupInitPayload, serverUrl: string) => {
    const res = await axios.post<{
      success: boolean;
      message: string;
      tenantId: string;
      tenantName: string;
      deploymentMode: string;
      businessStructure?: BusinessStructure;
      branches: Array<{ id: string; name: string; code: string; city: string; isHeadOffice: boolean; locationType?: LocationType; canSell?: boolean }>;
    }>('/api/setup/initialize', data, { baseURL: serverUrl.trim() || api.defaults.baseURL });
    return res.data;
  },

  // Offline Batch Orders Sync
  syncBatchOrders: async (orders: CreateOrderPayload[]) => {
    const res = await api.post<{ count: number; orders: OfflineOrderAcknowledgement[] }>('/api/sync/batch-orders', orders, { timeout: 20000 });
    return res.data;
  },

  // --- Vertical packs (which business sector this tenant runs) ---
  getVerticalPackCatalog: async () => {
    const res = await api.get<VerticalPackInfo[]>('/api/public/vertical-packs');
    return res.data;
  },
  setVerticalPacks: async (packKeys: string[], primaryPackKey?: string) => {
    const res = await api.put('/api/tenant/vertical-packs', { packKeys, primaryPackKey });
    return res.data;
  },

  // --- Platform console: lifecycle, grants, provisioning, support ---
  getTenantOverview: async (tenantId: string) => {
    const res = await api.get<TenantOverview>(`/api/admin/tenants/${tenantId}/overview`);
    return res.data;
  },
  previewPlanChange: async (tenantId: string, tier: string) => {
    const res = await api.get<PlanChangePreview>(`/api/admin/tenants/${tenantId}/plan-change-preview`, { params: { tier } });
    return res.data;
  },
  setTenantStatus: async (tenantId: string, status: string, reason: string) => {
    const res = await api.put(`/api/admin/tenants/${tenantId}/status`, { status, reason });
    return res.data;
  },
  getTenantOverrides: async (tenantId: string) => {
    const res = await api.get(`/api/admin/tenants/${tenantId}/overrides`);
    return res.data;
  },
  grantOverride: async (tenantId: string, data: { key: string; value: string; expiresAt?: string; reason: string }) => {
    const res = await api.post(`/api/admin/tenants/${tenantId}/overrides`, data);
    return res.data;
  },
  revokeOverride: async (overrideId: string) => {
    const res = await api.delete(`/api/admin/overrides/${overrideId}`);
    return res.data;
  },
  extendTrial: async (tenantId: string, days: number, reason?: string) => {
    const res = await api.post(`/api/admin/tenants/${tenantId}/extend-trial`, { days, reason });
    return res.data;
  },
  provisionTenant: async (data: Record<string, unknown>) => {
    const res = await api.post('/api/admin/tenants/provision', data);
    return res.data;
  },
  enableTenantHQ: async (tenantId: string) => {
    const res = await api.post(`/api/admin/tenants/${tenantId}/enable-hq`);
    return res.data;
  },
  createTenantBranch: async (tenantId: string, data: {
    name: string; code?: string; city?: string; address?: string; phone?: string; stateCode?: string;
    locationType?: 'Branch' | 'Warehouse'; posEdition?: string;
  }) => {
    const res = await api.post(`/api/admin/tenants/${tenantId}/branches`, data);
    return res.data;
  },
  impersonateTenant: async (tenantId: string, reason: string, allowWrites = false) => {
    const res = await api.post<SupportSessionStart>(`/api/admin/tenants/${tenantId}/impersonate`, { reason, allowWrites });
    return res.data;
  },
  getDeviceHealth: async (staleHours = 24) => {
    const res = await api.get<DeviceHealthReport>('/api/admin/device-health', { params: { staleHours } });
    return res.data;
  },
  redeemOwnerInvite: async (data: { inviteToken: string; username: string; pin: string; fullName?: string }) => {
    const res = await api.post('/api/auth/redeem-invite', data);
    return res.data;
  },

  // SAAS — Public Signup
  signup: async (data: {
    restaurantName: string;
    contactName: string;
    /** A head office's back-office sign-in. Cashly POS alone sends none: its owner signs in by username + 6-digit PIN. */
    email?: string;
    phone: string;
    city?: string;
    address?: string;
    country?: string;
    stateCode?: string;
    stateName?: string;
    adminUsername: string;
    adminPin: string;
    /** The owner's back-office password (signs in with the email above). */
    adminPassword?: string;
    /** The restaurant's web name — its own sign-in address. */
    webName?: string;
    businessType?: BusinessType;
    packageKey?: string;
    /** Which sector pack this business runs — decides its POS layout and item model. */
    verticalPack?: string;
    /** 'Standalone' (one shop) or 'MultiBranch' (head office with outlets under it). */
    deploymentMode?: string;
    /** Outlets to create beneath the head office. Read only for MultiBranch, and validated
     *  server-side against the chosen plan's multi-branch flag and branch allowance. */
    branches?: { name: string; code?: string; city?: string; address?: string; phone?: string; stateCode?: string; posEdition?: SubscriptionTier }[];
    /** The three-way answer; wins over deploymentMode when sent. */
    businessStructure?: BusinessStructure;
    company?: SetupCompanyPayload;
    headOffice?: SetupHeadOfficePayload;
    policies?: Partial<BusinessPolicies>;
    setUpAccounting?: boolean;
    installationType?: string;
    appSurface?: string;
    /** The owner's mobile number. One free trial per number. */
    ownerMobile?: string;
    /** Start with a few sample items, to ring up a test sale straight away. */
    seedSampleMenu?: boolean;
    /** The owner agreed to the Terms of Service and Privacy Policy (the server refuses without it). */
    acceptedTerms?: boolean;
    /** Which edition of those documents was shown. */
    termsVersion?: string;
  }) => {
    const res = await api.post<{
      tenant: { id: string; name: string; slug: string };
      admin: { id: string; username: string };
      branches: { id: string; name: string; canSell: boolean }[];
      confirmationEmailSent: boolean;
    }>('/api/auth/signup', data);
    return res.data;
  },
  getCountries: async (verticalPack?: string) => {
    const res = await api.get<CountryProfile[]>('/api/public/countries', {
      params: verticalPack ? { verticalPack } : undefined
    });
    return res.data;
  },

  // SAAS — Super Admin Login
  superAdminLogin: async (username: string, pinCode: string) => {
    const res = await api.post<LoginResponse>('/api/auth/super-admin-login', { username, pinCode });
    if (res.data.token) {
      authStorage.setItem('cashly_pos_token', res.data.token);
      if (res.data.refreshToken) authStorage.setItem('cashly_pos_refresh_token', res.data.refreshToken);
      authStorage.setItem('cashly_pos_user', JSON.stringify(res.data.user));
    }
    return res.data;
  },

  // SAAS — Admin: List all tenants
  getAdminTenants: async () => {
    const res = await api.get<AdminTenantRow[]>('/api/admin/tenants');
    return res.data;
  },

  // SAAS — Admin: Toggle tenant active
  toggleTenantActive: async (tenantId: string) => {
    const res = await api.put(`/api/admin/tenants/${tenantId}/toggle-active`);
    return res.data;
  },

  // SAAS — Admin: Change tier. `force` moves a tenant onto a smaller plan even when they
  // are over its limits — devices beyond the new allowance stop selling at next heartbeat.
  changeTenantTier: async (tenantId: string, tier: string, paidUntil?: string, force?: boolean) => {
    const res = await api.put(`/api/admin/tenants/${tenantId}/change-tier`, { tier, paidUntil, force });
    return res.data;
  },

  // SAAS — Admin: Dashboard stats
  getAdminStats: async () => {
    const res = await api.get<AdminPlatformStats>('/api/admin/stats');
    return res.data;
  },

  // Renewals per part: the ERP, each outlet's POS and each extra tablet renew on their own dates.
  getRenewals: async () => {
    const res = await api.get<SubscriptionPartRow[]>('/api/admin/renewals');
    return res.data;
  },
  getRenewalsSummary: async () => {
    const res = await api.get<RenewalsSummary>('/api/admin/renewals/summary');
    return res.data;
  },
  getTenantSubscriptionParts: async (tenantId: string) => {
    const res = await api.get<SubscriptionPartRow[]>(`/api/admin/tenants/${tenantId}/subscription-parts`);
    return res.data;
  },
  /** An invoice for one part's next period(s), from the end of what it already covers. */
  invoiceSubscriptionPart: async (partId: string, data: { periods?: number; annual?: boolean; notes?: string }) => {
    const res = await api.post<SubscriptionInvoice>(`/api/admin/subscription-parts/${partId}/invoice`, data);
    return res.data;
  },
  /** Money received for one part: its open invoice (or a new one) is paid, and the part moves on. */
  recordSubscriptionPartPayment: async (partId: string, data: {
    periods?: number; annual?: boolean; amountPKR?: number; agreedPricePKR?: number;
    method: string; reference?: string; receivedAt?: string; notes?: string;
  }) => {
    const res = await api.post<SubscriptionInvoice>(`/api/admin/subscription-parts/${partId}/record-payment`, data);
    return res.data;
  },
  /** Sets the date a part is covered to, with no payment — a correction or a free period. */
  setSubscriptionPartPaidUntil: async (partId: string, paidUntil: string, reason?: string) => {
    const res = await api.post<SubscriptionPartRow>(`/api/admin/subscription-parts/${partId}/paid-until`, { paidUntil, reason });
    return res.data;
  },
  /** Stops one part for not being paid, or lets it run again. */
  setSubscriptionPartStopped: async (partId: string, stopped: boolean, reason: string) => {
    const res = await api.post<SubscriptionPartRow>(`/api/admin/subscription-parts/${partId}/stopped`, { stopped, reason });
    return res.data;
  },
  /** The signed-in business's own parts and when each renews. */
  getMySubscriptions: async () => {
    const res = await api.get<SubscriptionPartRow[]>('/api/tenant/my-subscriptions');
    return res.data;
  },
  /** The owner asks for an invoice to renew one part now (returns the open one if there is one). */
  renewMyPart: async (partId: string, annual?: boolean) => {
    const res = await api.post<SubscriptionInvoice>(`/api/subscription/parts/${partId}/renew`, { annual });
    return res.data;
  },
  /** Who bills the business and how to pay — printed on its invoices. */
  getBillingDetails: async () => {
    const res = await api.get<BillingDetails>('/api/subscription/billing-details');
    return res.data;
  },
  getMySubscriptionInvoice: async (id: string) => {
    const res = await api.get<SubscriptionInvoiceDetail>(`/api/subscription/invoices/${id}`);
    return res.data;
  },

  // ── Platform: team, activity, notes, announcements, revenue
  getPlatformLoginMode: async () => {
    const res = await api.get<{ setupPinAllowed: boolean }>('/api/auth/platform-login-mode');
    return res.data;
  },
  platformLogin: async (email: string, password: string) => {
    const res = await api.post<LoginResponse>('/api/auth/platform-login', { email, password });
    if (res.data.token && res.data.refreshToken) authStorage.setItem('cashly_pos_refresh_token', res.data.refreshToken);
    return res.data;
  },
  getTeam: async () => (await api.get<TeamMember[]>('/api/admin/team')).data,
  addTeamMember: async (data: { fullName: string; email: string; platformRole: PlatformRole }) =>
    (await api.post<{ member: TeamMember; temporaryPassword: string }>('/api/admin/team', data)).data,
  updateTeamMember: async (id: string, data: { fullName?: string; platformRole?: PlatformRole; isActive?: boolean }) =>
    (await api.put<TeamMember>(`/api/admin/team/${id}`, data)).data,
  resetTeamMember: async (id: string, turnOffTwoStep: boolean) =>
    (await api.post<{ temporaryPassword: string; signedOutSessions: number; twoStepOff: boolean }>(`/api/admin/team/${id}/reset`, { turnOffTwoStep })).data,
  getPlatformActivity: async (params: { actorId?: string; tenantId?: string; action?: string; search?: string; page?: number; pageSize?: number }) =>
    (await api.get<ActivityPage>('/api/admin/activity', { params })).data,
  getTenantNotes: async (tenantId: string) => (await api.get<TenantNote[]>(`/api/admin/tenants/${tenantId}/notes`)).data,
  addTenantNote: async (tenantId: string, data: { kind: TenantNoteKind; body: string; followUpAt?: string; promisedAmountPKR?: number }) =>
    (await api.post<TenantNote>(`/api/admin/tenants/${tenantId}/notes`, data)).data,
  updateTenantNote: async (noteId: string, data: { done?: boolean; followUpAt?: string; clearFollowUp?: boolean }) =>
    (await api.put<TenantNote>(`/api/admin/notes/${noteId}`, data)).data,
  deleteTenantNote: async (noteId: string) => (await api.delete(`/api/admin/notes/${noteId}`)).data,
  getFollowUps: async (days = 7) => (await api.get<FollowUp[]>('/api/admin/follow-ups', { params: { days } })).data,
  getAnnouncements: async () => (await api.get<Announcement[]>('/api/admin/announcements')).data,
  saveAnnouncement: async (data: Partial<Announcement> & { title: string; body: string }, id?: string) =>
    (id ? await api.put<Announcement>(`/api/admin/announcements/${id}`, data) : await api.post<Announcement>('/api/admin/announcements', data)).data,
  deleteAnnouncement: async (id: string) => (await api.delete(`/api/admin/announcements/${id}`)).data,
  /** What the signed-in business should see now, as banners. */
  getActiveAnnouncements: async () =>
    (await api.get<Pick<Announcement, 'id' | 'title' | 'body' | 'tone' | 'startsAt' | 'endsAt'>[]>('/api/announcements/active')).data,
  getRevenueReport: async (months = 12) => (await api.get<RevenueReport>('/api/admin/reports/revenue', { params: { months } })).data,

  // ── Platform: settings, messages, billing automation
  getPlatformSettings: async () => (await api.get<{ settings: PlatformSettingsData; emailReady: boolean }>('/api/admin/platform-settings')).data,
  savePlatformSettings: async (data: Partial<PlatformSettingsData> & { whatsAppApiKey?: string; whatsAppApiSecret?: string; whatsAppAccessToken?: string }) =>
    (await api.put<{ settings: PlatformSettingsData }>('/api/admin/platform-settings', data)).data,
  sendPlatformTestMessage: async (phone?: string, email?: string) =>
    (await api.post<PlatformMessageRow[]>('/api/admin/platform-settings/test-message', { phone, email })).data,
  getPlatformMessages: async (params: { tenantId?: string; channel?: string; status?: string; kind?: string; page?: number; pageSize?: number }) =>
    (await api.get<PlatformMessagePage>('/api/admin/platform-messages', { params })).data,
  sendTenantMessage: async (tenantId: string, subject: string, text: string) =>
    (await api.post<{ sent: number; notSent: number }>(`/api/admin/tenants/${tenantId}/message`, { subject, text })).data,
  runBillingAutomation: async () => (await api.post<AutomationReport>('/api/admin/billing/run')).data,
  getBillingSummary: async () => (await api.get<BillingSummary>('/api/admin/billing/summary')).data,

  // ── Platform: a business's locations and devices
  setOutletPosEdition: async (tenantId: string, branchId: string, posEdition: string) =>
    (await api.put(`/api/admin/tenants/${tenantId}/branches/${branchId}/pos-edition`, { posEdition })).data,
  blockTenantDevice: async (tenantId: string, terminalId: string, reason: string) =>
    (await api.post<{ message: string }>(`/api/admin/tenants/${tenantId}/devices/${terminalId}/block`, { reason })).data,
  issueOwnerInvite: async (tenantId: string) =>
    (await api.post<{ ownerInviteToken: string; ownerInviteExpiresAt: string; slug: string }>(`/api/admin/tenants/${tenantId}/invite`)).data,
  /** A business's data as spreadsheets in one ZIP, saved through the browser. */
  exportTenantData: async (tenantId: string) => {
    const res = await api.get(`/api/admin/tenants/${tenantId}/export`, { responseType: 'blob' });
    const disposition = String(res.headers['content-disposition'] ?? '');
    const name = /filename="?([^";]+)"?/.exec(disposition)?.[1] ?? 'business-data.zip';
    const url = URL.createObjectURL(res.data as Blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  },
  getAddOnKeys: async () => (await api.get<AddOnKeyOption[]>('/api/admin/addons/keys')).data,
  getAddOnHolders: async () => (await api.get<AddOnHolder[]>('/api/admin/addons/holders')).data,

  // SAAS — WhatsApp Config
  // tenantId is only sent by the platform console; a tenant caller's own JWT scopes the request.
  getWhatsAppConfig: async (tenantId?: string) => {
    const res = await api.get('/api/whatsapp/config', { params: { tenantId } });
    return res.data;
  },
  saveWhatsAppConfig: async (data: {
    provider: string; apiKey?: string; apiSecret?: string;
    phoneNumberId?: string; accessToken?: string; webhookUrl?: string;
    isEnabled: boolean; autoSendOrderUpdates: boolean; autoSendReceipt: boolean;
  }, tenantId?: string) => {
    const res = await api.post('/api/whatsapp/config', data, { params: { tenantId } });
    return res.data;
  },
  getWhatsAppLogs: async (limit?: number, tenantId?: string) => {
    const res = await api.get('/api/whatsapp/logs', { params: { limit, tenantId } });
    return res.data;
  },
  sendWhatsAppTest: async (phoneNumber: string, restaurantName: string, tenantId?: string) => {
    const res = await api.post('/api/whatsapp/test', { phoneNumber, restaurantName }, { params: { tenantId } });
    return res.data;
  },
  sendOrderNotification: async (data: {
    tenantId: string; orderId?: string; orderNumber: string;
    phoneNumber: string; messageType: string; itemSummary: string;
    totalPKR: number; paymentMethod: string; deliveryAddress?: string;
    packageTier: string; customMessage?: string;
  }) => {
    const res = await api.post('/api/whatsapp/send-order-update', data);
    return res.data;
  },

  // SAAS — Package Config (Platform Admin)
  getPackages: async () => {
    const res = await api.get<PlanOption[]>('/api/admin/packages');
    return res.data;
  },
  getPublicPackages: async () => {
    const res = await api.get<PublicPackage[]>('/api/public/packages');
    return res.data;
  },
  /** How to reach Cashly (Platform Settings contact details), for the sign-in page's Support panel. */
  getPublicSupport: async () => {
    const res = await api.get<{ companyName: string; phone?: string | null; email?: string | null; website?: string | null; city?: string | null }>('/api/public/support');
    return res.data;
  },
  /** The "Watch demo" steps the platform changed, per kind of business (others play the app's own). */
  getPublicDemoVideos: async () => (await api.get<Record<string, DemoVideoStep[]>>('/api/public/demo-videos')).data,
  /** One kind's steps; null puts that kind back to the app's own videos. */
  saveDemoVideos: async (kind: string, steps: DemoVideoStep[] | null) =>
    (await api.put<Record<string, DemoVideoStep[]>>('/api/admin/demo-videos', { kind, steps })).data,
  /** Platform → Settings → AI photos. */
  getAiPhotoSettings: async () => (await api.get<AiPhotoSettings>('/api/admin/ai-photos')).data,
  /** apiKey: blank keeps the saved key, "-" removes it. */
  saveAiPhotoSettings: async (data: { enabled?: boolean; apiKey?: string; model?: string; quality?: string }) =>
    (await api.put<AiPhotoSettings>('/api/admin/ai-photos', data)).data,
  /** One photo made now, to check the key and the look: a data: URL. */
  testAiPhoto: async (name: string, kind: string) =>
    (await api.post<{ image: string }>('/api/admin/ai-photos/test', { name, kind }, { timeout: 240000 })).data.image,
  /** The platform's own prices (the Head Office ERP), as anyone registering sees them. */
  getPublicPlatformPrices: async () => {
    const res = await api.get<PlatformPrice[]>('/api/public/platform-prices');
    return res.data;
  },
  createPackage: async (data: any) => {
    const res = await api.post('/api/admin/packages', data);
    return res.data;
  },
  updatePackage: async (id: string, data: any) => {
    const res = await api.put(`/api/admin/packages/${id}`, data);
    return res.data;
  },
  deletePackage: async (id: string) => {
    const res = await api.delete(`/api/admin/packages/${id}`);
    return res.data;
  },
  getMyPackage: async () => {
    const res = await api.get<MyPackageInfo>('/api/tenant/my-package');
    return res.data;
  },

  // SAAS — Module Permissions
  getModuleCatalog: async () => {
    const res = await api.get('/api/permissions/modules');
    return res.data;
  },
  getUserPermissions: async (userId: string) => {
    const res = await api.get(`/api/permissions/${userId}`);
    return res.data;
  },
  updateUserPermissions: async (userId: string, permissions: Array<{
    moduleKey: string; subModuleKey: string;
    canView: boolean; canEdit: boolean; canDelete: boolean; canExport: boolean;
  }>) => {
    const res = await api.put(`/api/permissions/${userId}`, permissions);
    return res.data;
  },
  getMyPermissions: async () => {
    const res = await api.get<ModulePermission[]>('/api/permissions/my');
    return res.data;
  },

  // Provincial / Regional Tax Jurisdictions (PRA, SRB, KPRA, BRA, FBR)
  getTaxJurisdictions: async () => {
    const res = await api.get<{ disclaimer: string; jurisdictions: TaxJurisdiction[] }>('/api/settings/tax-jurisdictions');
    return res.data.jurisdictions;
  },
  updateTaxJurisdiction: async (id: string, data: {
    authorityName?: string;
    cashTaxRate?: number;
    digitalTaxRate?: number;
    isActive?: boolean;
  }) => {
    const res = await api.put<TaxJurisdiction>(`/api/settings/tax-jurisdictions/${id}`, data);
    return res.data;
  },

  getAlerts: async (unreadOnly?: boolean) => {
    const res = await api.get('/api/alerts', { params: { unreadOnly } });
    return res.data;
  },
  markAlertRead: async (id: string) => {
    const res = await api.put(`/api/alerts/${id}/read`);
    return res.data;
  },
  dismissAlert: async (id: string) => {
    const res = await api.put(`/api/alerts/${id}/dismiss`);
    return res.data;
  },
  dismissAllAlerts: async () => {
    const res = await api.put('/api/alerts/dismiss-all');
    return res.data;
  },
  generateAlerts: async () => {
    const res = await api.post('/api/alerts/generate');
    return res.data;
  },
  getSmartAnalytics: async (days?: number) => {
    const res = await api.get<SmartAnalyticsData>('/api/analytics/smart', { params: { days } });
    return res.data;
  },

  // Tenant Settings
  getTenantSettings: async (tenantId: string) => {
    const res = await api.get('/api/tenant/settings', { params: { tenantId } });
    return res.data;
  },
  updateTenantSettings: async (tenantId: string, settings: any) => {
    const res = await api.put('/api/tenant/settings', settings, { params: { tenantId } });
    return res.data;
  },

  // ── CRM — Customer profiles
  getCustomers: async (search?: string) => {
    const res = await api.get<Customer[]>('/api/customers', { params: { search } });
    return res.data;
  },
  /** Phone lookup used at checkout. Returns null when no profile exists yet. */
  lookupCustomer: async (phone: string) => {
    const res = await api.get<Customer | null>('/api/customers/lookup', { params: { phone } });
    return res.data || null;
  },
  createCustomer: async (data: { fullName: string; phone: string; email?: string }) => {
    const res = await api.post<Customer>('/api/customers', data);
    return res.data;
  },
  updateCustomer: async (id: string, data: { fullName?: string; phone?: string; email?: string }) => {
    const res = await api.put<Customer>(`/api/customers/${id}`, data);
    return res.data;
  },

  // ── Loyalty program
  getLoyaltyConfig: async () => {
    const res = await api.get<LoyaltyProgramConfig>('/api/loyalty/config');
    return res.data;
  },
  updateLoyaltyConfig: async (data: {
    isEnabled: boolean;
    pointsPerPKRSpent: number;
    pkrValuePerPoint: number;
    minRedeemPoints: number;
  }) => {
    const res = await api.put<LoyaltyProgramConfig>('/api/loyalty/config', data);
    return res.data;
  },
  /**
   * PREVIEW ONLY — tells you what `pointsToRedeem` would be worth. Points are
   * actually burned when the order carrying them is submitted.
   */
  previewLoyaltyRedemption: async (customerId: string, pointsToRedeem: number) => {
    const res = await api.post<LoyaltyRedeemPreview>('/api/loyalty/redeem', { customerId, pointsToRedeem });
    return res.data;
  },

  // ── Gift cards
  issueGiftCard: async (data: {
    initialBalancePKR: number;
    issuedToCustomerId?: string;
    expiresAt?: string;
  }) => {
    const res = await api.post<GiftCard>('/api/gift-cards/issue', data);
    return res.data;
  },
  getGiftCardBalance: async (code: string) => {
    const res = await api.get<GiftCard>(`/api/gift-cards/${encodeURIComponent(code)}/balance`);
    return res.data;
  },
  /** Optional listing — the backend may not expose it; callers should tolerate a 404. */
  getGiftCards: async () => {
    const res = await api.get<GiftCard[]>('/api/gift-cards');
    return res.data;
  },

  // ── Promo codes
  getPromoCodes: async () => {
    const res = await api.get<PromoCode[]>('/api/promo-codes');
    return res.data;
  },
  createPromoCode: async (data: {
    code: string;
    discountType: PromoDiscountType;
    discountValue: number;
    minOrderAmountPKR: number;
    maxUsesTotal?: number | null;
    maxUsesPerCustomer?: number | null;
    validFrom: string;
    validUntil?: string | null;
    isActive: boolean;
  }) => {
    const res = await api.post<PromoCode>('/api/promo-codes', data);
    return res.data;
  },
  updatePromoCode: async (id: string, data: Partial<{
    code: string;
    discountType: PromoDiscountType;
    discountValue: number;
    minOrderAmountPKR: number;
    maxUsesTotal?: number | null;
    maxUsesPerCustomer?: number | null;
    validFrom: string;
    validUntil?: string | null;
    isActive: boolean;
  }>) => {
    const res = await api.put<PromoCode>(`/api/promo-codes/${id}`, data);
    return res.data;
  },
  deletePromoCode: async (id: string) => {
    const res = await api.delete(`/api/promo-codes/${id}`);
    return res.data;
  },

  // ── Payment gateway layer (server-configured credentials)
  initiatePayment: async (orderId: string, provider: PaymentProvider) => {
    const res = await api.post<PaymentInitiateResponse>('/api/payments/initiate', { orderId, provider });
    return res.data;
  },
  getPaymentStatus: async (orderId: string) => {
    const res = await api.get<PaymentStatusResponse>(`/api/payments/${orderId}/status`);
    return res.data;
  },
  /**
   * Optional: some builds expose which providers have server credentials wired.
   * There is no contract guarantee for this route, so PaymentSettings falls back
   * to a static "configure via server environment" note when it 404s.
   */
  getPaymentProviderStatus: async () => {
    const res = await api.get<Array<{ provider: PaymentProvider; isConfigured: boolean; note?: string }>>(
      '/api/payments/providers'
    );
    return res.data;
  },

  // ── Delivery platform integrations
  getDeliveryIntegrationConfig: async (platform: string) => {
    const res = await api.get<DeliveryIntegrationConfig>(`/api/integrations/delivery/${platform}/config`);
    return res.data;
  },
  updateDeliveryIntegrationConfig: async (platform: string, config: DeliveryIntegrationConfig) => {
    const res = await api.put<DeliveryIntegrationConfig>(`/api/integrations/delivery/${platform}/config`, config);
    return res.data;
  },

  // ── Labor — shift scheduling
  getShiftSchedules: async (params?: { branchId?: string; userId?: string; from?: string; to?: string }) => {
    const res = await api.get<StaffShiftSchedule[]>('/api/labor/schedules', { params });
    return res.data;
  },
  createShiftSchedule: async (data: {
    branchId: string;
    userId: string;
    scheduledStart: string;
    scheduledEnd: string;
    position: string;
    notes?: string;
  }) => {
    const res = await api.post<StaffShiftSchedule>('/api/labor/schedules', data);
    return res.data;
  },
  updateShiftSchedule: async (id: string, data: Partial<{
    branchId: string;
    userId: string;
    scheduledStart: string;
    scheduledEnd: string;
    position: string;
    notes?: string;
  }>) => {
    const res = await api.put<StaffShiftSchedule>(`/api/labor/schedules/${id}`, data);
    return res.data;
  },
  deleteShiftSchedule: async (id: string) => {
    const res = await api.delete(`/api/labor/schedules/${id}`);
    return res.data;
  },

  // ── Labor — time clock
  clockIn: async (userId: string) => {
    const res = await api.post<TimeClockEntry>('/api/labor/clock-in', { userId });
    return res.data;
  },
  clockOut: async (timeClockEntryId: string) => {
    const res = await api.post<TimeClockEntry>('/api/labor/clock-out', { timeClockEntryId });
    return res.data;
  },
  getTimesheet: async (params?: { userId?: string; branchId?: string; from?: string; to?: string }) => {
    const res = await api.get<TimeClockEntry[]>('/api/labor/timesheet', { params });
    return res.data;
  },
  /**
   * CSV export. Fetched as a blob rather than opened in a new tab so the bearer
   * token still rides along (a plain window.open would be unauthenticated).
   */
  exportTimesheetCsv: async (params?: { userId?: string; branchId?: string; from?: string; to?: string }) => {
    const res = await api.get('/api/labor/timesheet/export', { params, responseType: 'blob' });
    return res.data as Blob;
  },

  // ── Payroll
  getPayrollPeriods: async (tenantId?: string) => {
    const res = await api.get<PayrollPeriod[]>('/api/payroll/periods', { params: { tenantId } });
    return res.data;
  },
  createPayrollPeriod: async (data: { tenantId?: string; periodStart: string; periodEnd: string; notes?: string }) => {
    const res = await api.post<PayrollPeriod>('/api/payroll/periods', data);
    return res.data;
  },
  generatePayroll: async (periodId: string) => {
    const res = await api.post<PayrollPeriod>(`/api/payroll/periods/${periodId}/generate`);
    return res.data;
  },
  getPayslips: async (params?: { periodId?: string; userId?: string; branchId?: string }) => {
    const res = await api.get<Payslip[]>('/api/payroll/payslips', { params });
    return res.data;
  },
  addPayslipLine: async (payslipId: string, data: { type: PayslipLineType; description: string; amountPKR: number }) => {
    const res = await api.post<Payslip>(`/api/payroll/payslips/${payslipId}/lines`, data);
    return res.data;
  },
  finalizePayslip: async (payslipId: string) => {
    const res = await api.post<Payslip>(`/api/payroll/payslips/${payslipId}/finalize`);
    return res.data;
  },
  markPayslipPaid: async (payslipId: string, paymentMethod?: string) => {
    const res = await api.post<Payslip>(`/api/payroll/payslips/${payslipId}/mark-paid`, { paymentMethod });
    return res.data;
  },

  // ── Accounting
  getChartOfAccounts: async (tenantId?: string) => {
    const res = await api.get<Account[]>('/api/accounting/chart-of-accounts', { params: { tenantId } });
    return res.data;
  },
  createAccount: async (data: { tenantId?: string; code: string; name: string; type: AccountType; subType?: string; parentAccountId?: string }) => {
    const res = await api.post<Account>('/api/accounting/chart-of-accounts', data);
    return res.data;
  },
  updateAccount: async (id: string, data: { name?: string; subType?: string; isActive?: boolean }) => {
    const res = await api.put<Account>(`/api/accounting/chart-of-accounts/${id}`, data);
    return res.data;
  },
  getJournalEntries: async (params?: { tenantId?: string; from?: string; to?: string; referenceType?: string; companyId?: string }) => {
    const res = await api.get<JournalEntry[]>('/api/accounting/journal-entries', { params });
    return res.data;
  },
  createJournalEntry: async (data: { tenantId?: string; branchId?: string; companyId?: string; entryDate?: string; description: string; lines: { accountCode: string; debitPKR: number; creditPKR: number }[] }) => {
    const res = await api.post<JournalEntry>('/api/accounting/journal-entries', data);
    return res.data;
  },
  reverseJournalEntry: async (id: string, reason?: string) => {
    const res = await api.post<JournalEntry>(`/api/accounting/journal-entries/${id}/reverse`, { reason });
    return res.data;
  },
  // companyId: one company's books; left out, the whole business consolidated.
  getTrialBalance: async (tenantId?: string, asOf?: string, companyId?: string) => {
    const res = await api.get<TrialBalanceReport>('/api/accounting/trial-balance', { params: { tenantId, asOf, companyId } });
    return res.data;
  },
  getProfitLoss: async (params?: { tenantId?: string; from?: string; to?: string; companyId?: string }) => {
    const res = await api.get<ProfitLossReport>('/api/accounting/profit-loss', { params });
    return res.data;
  },
  getBalanceSheet: async (tenantId?: string, asOf?: string, companyId?: string) => {
    const res = await api.get<BalanceSheetReport>('/api/accounting/balance-sheet', { params: { tenantId, asOf, companyId } });
    return res.data;
  },

  // ── Audit log
  getAuditLog: async (params?: { tenantId?: string; action?: string; page?: number; pageSize?: number }) => {
    const res = await api.get<AuditLogPage>('/api/admin/audit-log', { params });
    return res.data;
  },

  // ── Add-ons
  getAddOnCatalog: async () => {
    const res = await api.get<TenantAddOnCatalogRow[]>('/api/addons/catalog');
    return res.data;
  },
  getAdminAddOnCatalog: async () => {
    const res = await api.get<AddOnCatalogItem[]>('/api/admin/addons/catalog');
    return res.data;
  },
  createAddOnCatalogItem: async (data: { key: string; displayName: string; description?: string; monthlyPricePKR: number; yearlyPricePKR: number }) => {
    const res = await api.post<AddOnCatalogItem>('/api/admin/addons/catalog', data);
    return res.data;
  },
  updateAddOnCatalogItem: async (id: string, data: { displayName?: string; description?: string; monthlyPricePKR?: number; yearlyPricePKR?: number; isActive?: boolean }) => {
    const res = await api.put<AddOnCatalogItem>(`/api/admin/addons/catalog/${id}`, data);
    return res.data;
  },
  getTenantAddOns: async (tenantId: string) => {
    const res = await api.get<AddOnSubscriptionRow[]>(`/api/admin/tenants/${tenantId}/addons`);
    return res.data;
  },
  grantTenantAddOn: async (tenantId: string, data: { addOnKey: string; pricePKR?: number; quantity?: number; branchId?: string }) => {
    const res = await api.post<AddOnSubscriptionRow>(`/api/admin/tenants/${tenantId}/addons`, data);
    return res.data;
  },
  revokeTenantAddOn: async (tenantId: string, addOnId: string) => {
    const res = await api.post<AddOnSubscriptionRow>(`/api/admin/tenants/${tenantId}/addons/${addOnId}/revoke`);
    return res.data;
  },

  // ── Warehouses
  getWarehouses: async (branchId: string) => {
    const res = await api.get<Warehouse[]>('/api/warehouses', { params: { branchId } });
    return res.data;
  },
  createWarehouse: async (data: { tenantId?: string; branchId: string; name: string; code?: string }) => {
    const res = await api.post<Warehouse>('/api/warehouses', data);
    return res.data;
  },
  updateWarehouse: async (id: string, data: { name?: string; code?: string; isActive?: boolean }) => {
    const res = await api.put<Warehouse>(`/api/warehouses/${id}`, data);
    return res.data;
  },

  // ── Self-serve purchase (owner-facing)
  getSubscription: async () => {
    const res = await api.get<MySubscriptionSummary>('/api/subscription');
    return res.data;
  },
  getPlans: async () => {
    const res = await api.get<PlanRow[]>('/api/subscription/plans');
    return res.data;
  },
  getSubscriptionQuote: async (req: CheckoutRequest) => {
    const res = await api.get<CheckoutQuote>('/api/subscription/quote', {
      params: {
        kind: req.kind,
        planCode: req.planCode,
        addOnKey: req.addOnKey,
        annual: req.annual ?? false,
        quantity: req.quantity ?? 1,
        branchId: req.branchId
      }
    });
    return res.data;
  },
  checkoutSubscription: async (req: CheckoutRequest) => {
    const res = await api.post<CheckoutResult>('/api/subscription/checkout', {
      kind: req.kind,
      planCode: req.planCode ?? null,
      addOnKey: req.addOnKey ?? null,
      annual: req.annual ?? false,
      quantity: req.quantity ?? 1,
      branchId: req.branchId ?? null
    });
    return res.data;
  },
  getMySubscriptionInvoices: async () => {
    const res = await api.get<SubscriptionInvoice[]>('/api/subscription/invoices');
    return res.data;
  },
  /**
   * Starts a gateway payment for one of this business's own invoices. It never grants anything —
   * the webhook does that — so a response here only means "the money has started moving".
   */
  paySubscriptionInvoice: async (id: string, provider: PaymentProvider) => {
    const res = await api.post<SubscriptionPayResponse>(`/api/subscription/invoices/${id}/pay`, { provider });
    return res.data;
  },

  // ── Subscription billing (platform-vendor)
  getSubscriptionInvoices: async (tenantId?: string, status?: string) => {
    const res = await api.get<SubscriptionInvoice[]>('/api/admin/subscription-invoices', { params: { tenantId, status } });
    return res.data;
  },
  getSubscriptionInvoice: async (id: string) => {
    const res = await api.get<SubscriptionInvoiceDetail>(`/api/admin/subscription-invoices/${id}`);
    return res.data;
  },
  /** An invoice for the parts named; with none named, everything due or renewing soon. */
  issueSubscriptionInvoice: async (data: {
    tenantId: string; annual?: boolean; amountPKR?: number; notes?: string;
    parts?: { partId: string; periods?: number; annual?: boolean }[];
  }) => {
    const res = await api.post<SubscriptionInvoice>('/api/admin/subscription-invoices', data);
    return res.data;
  },
  recordSubscriptionPayment: async (invoiceId: string, data: { amountPKR: number; method: string; reference?: string; receivedAt?: string; notes?: string }) => {
    const res = await api.post<{ invoice: SubscriptionInvoice; payment: SubscriptionPaymentRow }>(`/api/admin/subscription-invoices/${invoiceId}/payments`, data);
    return res.data;
  },
  recordSubscriptionRefund: async (invoiceId: string, data: { amountPKR: number; method: string; reference?: string; notes?: string }) => {
    const res = await api.post<SubscriptionPaymentRow>(`/api/admin/subscription-invoices/${invoiceId}/refunds`, data);
    return res.data;
  },
  voidSubscriptionPayment: async (paymentId: string, reason: string) => {
    const res = await api.post<SubscriptionInvoice>(`/api/admin/subscription-payments/${paymentId}/void`, { reason });
    return res.data;
  },
  /** Records the whole balance as one payment. */
  markSubscriptionInvoicePaid: async (id: string, paymentMethod?: string, reference?: string) => {
    const res = await api.post<SubscriptionInvoice>(`/api/admin/subscription-invoices/${id}/mark-paid`, { paymentMethod, reference });
    return res.data;
  },
  cancelSubscriptionInvoice: async (id: string, reason?: string) => {
    const res = await api.post<SubscriptionInvoice>(`/api/admin/subscription-invoices/${id}/cancel`, { reason });
    return res.data;
  },
  /** Sends the invoice to the business's owner on WhatsApp and email. */
  sendSubscriptionInvoice: async (id: string) => {
    const res = await api.post<{ sent: number; notSent: number }>(`/api/admin/subscription-invoices/${id}/send`);
    return res.data;
  },
  getSubscriptionPayments: async (params?: { tenantId?: string; from?: string; to?: string; take?: number }) => {
    const res = await api.get<SubscriptionPaymentRow[]>('/api/admin/subscription-payments', { params });
    return res.data;
  },

  // ── Menu engineering analytics
  getMenuEngineering: async (params?: { branchId?: string; from?: string; to?: string }) => {
    const res = await api.get<MenuEngineeringReport | any>('/api/analytics/menu-engineering', { params });
    return res.data;
  },
};


