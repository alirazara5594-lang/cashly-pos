import { useEffect, useState, lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Sidebar } from './components/Sidebar';
import { TopHeader } from './components/TopHeader';
import { CallOrderModal } from './components/CallOrderModal';
import { PosTerminal } from './pages/PosTerminal';
import { LoginGate } from './components/LoginGate';
import { RequireModule } from './components/RequireModule';
import { RequireFeature } from './components/RequireFeature';
import { RequireSector } from './components/RequireSector';
import { usePosStore, normalizeRole } from './store/posStore';
import { getApiServer, isApiReachable, posApi, registerAuthRedirect, registerBillingHandler } from './services/api';
import { AccountStatusBanner } from './components/AccountStatusBanner';
import { AnnouncementBanner } from './components/AnnouncementBanner';
import { getCachedStatus, heartbeat, isActivated, type DeviceStatus } from './services/deviceLicense';
import { webNameFromPath } from './services/restaurantAddress';
import { OFFLINE_SESSION_TOKEN } from './services/offlineStaff';
import { getSetting, offlineDb, saveSetting } from './services/offlineDb';
import { endSupportSession, getSupportSession } from './services/supportSession';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ToastProvider, useToast } from './components/Toast';
import type { Tenant } from './types';

// PosTerminal is the "/" landing route — loaded eagerly so the first screen after
// login never shows a loading flash. Every other page is code-split: each becomes
// its own chunk fetched on navigation instead of bloating the initial bundle
// (this is what the "chunks are larger than 500kB" build warning was pointing at).
const KitchenDisplay = lazy(() => import('./pages/KitchenDisplay').then(m => ({ default: m.KitchenDisplay })));
const OrderTab = lazy(() => import('./pages/OrderTab').then(m => ({ default: m.OrderTab })));
const DeliveryBoard = lazy(() => import('./pages/DeliveryBoard').then(m => ({ default: m.DeliveryBoard })));
const MenuManagement = lazy(() => import('./pages/MenuManagement').then(m => ({ default: m.MenuManagement })));
const TaxConfiguration = lazy(() => import('./pages/TaxConfiguration').then(m => ({ default: m.TaxConfiguration })));
const AccountingManagement = lazy(() => import('./pages/AccountingManagement').then(m => ({ default: m.AccountingManagement })));
const AuditLog = lazy(() => import('./pages/AuditLog').then(m => ({ default: m.AuditLog })));
const DirectorDashboard = lazy(() => import('./pages/DirectorDashboard').then(m => ({ default: m.DirectorDashboard })));
const SuperAdmin = lazy(() => import('./pages/SuperAdmin').then(m => ({ default: m.SuperAdmin })));
const InventoryManagement = lazy(() => import('./pages/InventoryManagement').then(m => ({ default: m.InventoryManagement })));
const ControlledRegister = lazy(() => import('./pages/ControlledRegister').then(m => ({ default: m.ControlledRegister })));
const PharmacyReports = lazy(() => import('./pages/PharmacyReports').then(m => ({ default: m.PharmacyReports })));
const SupplyChainManagement = lazy(() => import('./pages/SupplyChainManagement').then(m => ({ default: m.SupplyChainManagement })));
const ReportsManagement = lazy(() => import('./pages/ReportsManagement').then(m => ({ default: m.ReportsManagement })));
const UserManagement = lazy(() => import('./pages/UserManagement').then(m => ({ default: m.UserManagement })));
const FloorManagement = lazy(() => import('./pages/FloorManagement').then(m => ({ default: m.FloorManagement })));
const InstallationWizard = lazy(() => import('./pages/InstallationWizard').then(m => ({ default: m.InstallationWizard })));
const Register = lazy(() => import('./pages/register/Register').then(m => ({ default: m.Register })));
const SettingsManagement = lazy(() => import('./pages/SettingsManagement').then(m => ({ default: m.SettingsManagement })));
const StockRequests = lazy(() => import('./pages/StockRequests').then(m => ({ default: m.StockRequests })));
const WhatsAppConfig = lazy(() => import('./pages/WhatsAppConfig').then(m => ({ default: m.WhatsAppConfig })));
const PricingAdmin = lazy(() => import('./pages/PricingAdmin').then(m => ({ default: m.PricingAdmin })));
const ModulePermissions = lazy(() => import('./pages/ModulePermissions').then(m => ({ default: m.ModulePermissions })));
const SmartAnalytics = lazy(() => import('./pages/SmartAnalytics').then(m => ({ default: m.SmartAnalytics })));
const CustomerManagement = lazy(() => import('./pages/CustomerManagement').then(m => ({ default: m.CustomerManagement })));
const LoyaltyGiftCards = lazy(() => import('./pages/LoyaltyGiftCards').then(m => ({ default: m.LoyaltyGiftCards })));
const PromoCodes = lazy(() => import('./pages/PromoCodes').then(m => ({ default: m.PromoCodes })));
const LaborManagement = lazy(() => import('./pages/LaborManagement').then(m => ({ default: m.LaborManagement })));
const MenuEngineering = lazy(() => import('./pages/MenuEngineering').then(m => ({ default: m.MenuEngineering })));
const PaymentSettings = lazy(() => import('./pages/PaymentSettings').then(m => ({ default: m.PaymentSettings })));
const DeliveryIntegrationSettings = lazy(() => import('./pages/DeliveryIntegrationSettings').then(m => ({ default: m.DeliveryIntegrationSettings })));
const MyAddOns = lazy(() => import('./pages/MyAddOns').then(m => ({ default: m.MyAddOns })));
const LocationsManagement = lazy(() => import('./pages/LocationsManagement').then(m => ({ default: m.LocationsManagement })));
const ReturnsManagement = lazy(() => import('./pages/ReturnsManagement').then(m => ({ default: m.ReturnsManagement })));
const OpenOrders = lazy(() => import('./pages/OpenOrders').then(m => ({ default: m.OpenOrders })));
const PublicOrder = lazy(() => import('./pages/PublicOrder').then(m => ({ default: m.PublicOrder })));
const ConnectDevice = lazy(() => import('./pages/ConnectDevice').then(m => ({ default: m.ConnectDevice })));
const ResetPassword = lazy(() => import('./pages/ResetPassword').then(m => ({ default: m.ResetPassword })));
const ConfirmEmail = lazy(() => import('./pages/ConfirmEmail').then(m => ({ default: m.ConfirmEmail })));
const RedeemInvite = lazy(() => import('./pages/RedeemInvite').then(m => ({ default: m.RedeemInvite })));

/** The only screens of the platform admin, who owns no restaurant. */
const PLATFORM_ADMIN_PATHS = ['/super-admin', '/pricing-admin'];

/** Shown while a lazily-loaded route's chunk is being fetched — brief on a normal
 * connection, but real on a slow one, so it's a spinner, not a blank screen. */
function RouteLoadingFallback() {
  return (
    <div className="flex-1 flex items-center justify-center h-full min-h-[50vh]">
      <div className="w-8 h-8 border-3 border-teal-200 border-t-teal-500 rounded-full animate-spin" />
    </div>
  );
}

function MainLayoutInner() {
  const location = useLocation();
  const navigate = useNavigate();
  const {
    setTenants,
    theme,
    isOnline,
    setIsOnline,
    refreshOfflineCount,
    checkInstallationStatus,
    canInitialize,
    syncPendingOrders,
    currentUser,
    token,
    logout,
    loadMyModulePermissions,
    loadMyPackageFeatures,
    packageInfo
  } = usePosStore();
  const { addToast } = useToast();
  const [isCallOrderOpen, setIsCallOrderOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isCheckingSetup, setIsCheckingSetup] = useState(true);
  const [deviceStatus, setDeviceStatus] = useState<DeviceStatus | null>(() => isActivated() ? getCachedStatus() : null);
  /** Head office of a chain: back office only, no till anywhere. Resolved server-side. */
  // ERP-only when EITHER this machine was activated as a back-office workstation, or the
  // tenant's shape puts this session at a chain's head office. The device wins, which is how a
  // single restaurant runs a till downstairs and the accounts PC upstairs off one account.
  const isErpOnly = deviceStatus?.appSurface === 'Erp' || packageInfo?.appSurface === 'Erp';

  /**
   * The platform vendor, not a customer. They own no tenant, so every tenant-scoped screen is
   * meaningless to them — and worse than meaningless: those screens fetch with whatever tenant
   * happens to be selected, and before the tenant list resolves that is nothing at all. An
   * unscoped catalogue request 401s, the response interceptor reads that as a dead session, and
   * the platform admin is thrown straight back to the login card.
   *
   * The sidebar already hides every tenant screen from this role; the router has to agree.
   */
  const isPlatformSuperAdmin = normalizeRole(currentUser?.role) === 'SuperAdmin';

  const isAuthenticated = !!currentUser && !!token;
  const offlineSession = token === OFFLINE_SESSION_TOKEN;
  /** The platform admin inside a restaurant ("View as customer"), when one is open. */
  const supportSession = isAuthenticated ? getSupportSession() : null;

  // Teach the axios 401 handler how to end the session and return to the gate.
  useEffect(() => {
    registerAuthRedirect(() => {
      // A support session that ran out goes back to the platform admin, not to the sign-in page.
      if (getSupportSession()) {
        endSupportSession();
        return;
      }
      usePosStore.getState().logout();
      navigate('/', { replace: true });
    });
    return () => registerAuthRedirect(null);
  }, [navigate]);

  // A 402 means the ACCOUNT is in arrears, not that the session is bad — so this refreshes the
  // billing state and surfaces it, rather than signing anybody out.
  useEffect(() => {
    registerBillingHandler((_status, message) => {
      addToast(message, 'error', 8000);
      loadMyPackageFeatures();
    });
    return () => registerBillingHandler(() => {});
  }, [addToast, loadMyPackageFeatures]);

  /**
   * Device licence heartbeat.
   *
   * Runs once on mount and then hourly. A licence lasts 26 hours with a 14-day grace window, so
   * this is deliberately unhurried: the point is to catch a revocation or a plan change within a
   * day, not to poll. Failure here is not treated as a licence problem — an unreachable server
   * leaves the device on its cached verdict and it carries on selling.
   */
  useEffect(() => {
    let cancelled = false;
    const beat = async () => {
      const status = isActivated() ? (isOnline ? await heartbeat() : undefined) : null;
      if (!cancelled && status !== undefined) setDeviceStatus(status);
    };

    const first = window.setTimeout(beat, 0);
    const timer = window.setInterval(beat, 60 * 60 * 1000);
    return () => { cancelled = true; window.clearTimeout(first); window.clearInterval(timer); };
  }, [isAuthenticated, isOnline]);

  // Refresh module permissions whenever a session becomes active (e.g. after a
  // reload that restored the token from the session store). Sales made while the till was
  // offline go up too: a till signed in offline is asked for its PIN again once the internet
  // is back, and this is the moment they can be sent.
  useEffect(() => {
    if (isAuthenticated) {
      loadMyModulePermissions();
      loadMyPackageFeatures();
    }
  }, [isAuthenticated, isOnline, currentUser?.id, token, loadMyModulePermissions, loadMyPackageFeatures]);

  // Tenants / branches now require a bearer token, so they load only once a
  // session exists — not during the pre-login setup check.
  useEffect(() => {
    if (!currentUser || !isAuthenticated || isPlatformSuperAdmin) return;
    const { tenantId } = currentUser;
    if (!tenantId) return;
    const cacheKey = `tenant:${getApiServer()}:${tenantId}`;
    let cancelled = false;
    const loadTenantData = async () => {
      const cached = (await getSetting<Tenant>(cacheKey).catch(() => null))
        ?? await offlineDb.tenants.get(tenantId).catch(() => undefined);
      if (cancelled) return;
      if (cached && usePosStore.getState().selectedTenant?.id !== tenantId) setTenants([cached]);
      void usePosStore.getState().loadTenantSettings();
      if (isOnline && !offlineSession) {
        try {
          const tenants = await posApi.getTenants();
          if (cancelled) return;
          setTenants(tenants);
          const ownTenant = tenants.find(t => t.id === tenantId);
          if (ownTenant) void saveSetting(cacheKey, ownTenant).catch(() => {});
          void usePosStore.getState().loadTenantSettings();
        } catch (err) {
          console.error('Failed to load tenant data:', err);
        }
        if (cancelled) return;
        const synced = await syncPendingOrders();
        if (!cancelled && synced > 0) addToast(`Synced ${synced} offline sale${synced === 1 ? '' : 's'}`, 'success', 6000);
      }
    };
    void loadTenantData();
    return () => { cancelled = true; };
  }, [isAuthenticated, currentUser, isOnline, offlineSession, isPlatformSuperAdmin, setTenants, syncPendingOrders, addToast]);

  useEffect(() => {
    let cancelled = false;
    const initializeData = async () => {
      try {
        // Public endpoint — must run before any login so first-run setup works.
        await Promise.all([checkInstallationStatus(), refreshOfflineCount()]);
      } catch (err) {
        console.error('Failed to load initial data:', err);
      } finally {
        if (!cancelled) setIsCheckingSetup(false);
      }
    };

    void initializeData();
    return () => { cancelled = true; };
  }, [refreshOfflineCount, checkInstallationStatus]);

  useEffect(() => {
    let disposed = false;
    let probe: AbortController | undefined;
    const check = async () => {
      if (probe) return;
      probe = new AbortController();
      const timeout = window.setTimeout(() => probe?.abort(), 3000);
      const server = getApiServer();
      const reachable = await isApiReachable(probe.signal);
      window.clearTimeout(timeout);
      probe = undefined;
      if (disposed || server !== getApiServer() || reachable === usePosStore.getState().isOnline) return;
      setIsOnline(reachable);
    };
    void check();
    const timer = window.setInterval(check, 10000);
    window.addEventListener('online', check);
    window.addEventListener('offline', check);
    window.addEventListener('focus', check);
    return () => {
      disposed = true;
      probe?.abort();
      window.clearInterval(timer);
      window.removeEventListener('online', check);
      window.removeEventListener('offline', check);
      window.removeEventListener('focus', check);
    };
  }, [setIsOnline]);

  // A guest ordering from a table QR code or a pickup link: no installation check, no sign-in.
  if (location.pathname.startsWith('/order/')) {
    return (
      <Suspense fallback={<RouteLoadingFallback />}>
        <Routes>
          <Route path="/order/:token" element={<PublicOrder />} />
        </Routes>
      </Suspense>
    );
  }

  // A restaurant's own sign-in link (<site>/r/<webName>): signed out, the link stays in the address
  // bar and the sign-in below is that restaurant's (username + PIN). Nothing is remembered, so
  // opening Cashly without the link always shows the main sign-in. Once signed in, on to the app.
  // (With a domain, the subdomain says which restaurant.)
  const linkWebName = webNameFromPath(location.pathname);
  if (linkWebName && isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  // The link from a "forgot password" email. Reachable signed out, like /signup.
  if (location.pathname === '/reset-password') {
    return (
      <Suspense fallback={<RouteLoadingFallback />}>
        <ResetPassword />
      </Suspense>
    );
  }

  // The link from a "confirm your email" message. Reachable signed in or out.
  if (location.pathname === '/confirm-email') {
    return (
      <Suspense fallback={<RouteLoadingFallback />}>
        <ConfirmEmail />
      </Suspense>
    );
  }

  // A business set up by Cashly: the owner's invite link opens here to choose a username and PIN.
  if (location.pathname === '/invite') {
    return (
      <Suspense fallback={<RouteLoadingFallback />}>
        <RedeemInvite />
      </Suspense>
    );
  }

  // Pairing a till, tablet, kitchen screen or office PC with a code from its manager.
  if (location.pathname === '/connect') {
    return (
      <Suspense fallback={<RouteLoadingFallback />}>
        <ConnectDevice />
      </Suspense>
    );
  }

  // Registering a new business: reachable without a session. Its own page (pages/register): Cashly
  // POS or Cashly POS + ERP first, then that product's own short path. The /setup wizard is for
  // setting up a business server on a PC, not for registering.
  if (location.pathname === '/signup') {
    return (
      <Suspense fallback={<RouteLoadingFallback />}>
        <Register />
      </Suspense>
    );
  }

  // Hold the route tree back until the setup check resolves, so an unauthenticated
  // user never sees application screens flash before the gate.
  if (isCheckingSetup) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white">
        <div className="flex flex-col items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-teal-700 flex items-center justify-center text-white font-bold text-xl shadow-lg shadow-teal-700/25 animate-pulse">
            C
          </div>
          <p className="text-xs text-slate-500 font-semibold">Starting Cashly POS…</p>
        </div>
      </div>
    );
  }

  if (location.pathname === '/setup') {
    return isAuthenticated || canInitialize ? <InstallationWizard /> : <Navigate to="/" replace />;
  }
  if (!isAuthenticated && canInitialize) return <Navigate to="/setup" replace />;

  // MANDATORY LOGIN GATE — runs after installation checks, before the route tree.
  // No application screen is reachable by URL without an authenticated session.
  if (!isAuthenticated) {
    return <LoginGate />;
  }

  if (offlineSession && location.pathname !== '/') return <Navigate to="/" replace />;

  // The platform admin owns no restaurant: a restaurant screen would ask the server for "this
  // restaurant", be refused with a 401, and sign them out. Any address other than the platform
  // screens goes to Tenant Management instead (View as customer is the way into a restaurant).
  if (isPlatformSuperAdmin && !PLATFORM_ADMIN_PATHS.includes(location.pathname)) {
    return <Navigate to="/super-admin" replace />;
  }

  return (
    <div className={`min-h-screen flex flex-col bg-mesh selection:bg-teal-500 selection:text-slate-950 font-sans transition-colors duration-200 ${
      theme === 'light' ? 'theme-light' : 'theme-dark'
    }`}>
      {/* Left Side Navigation Sidebar with grouped submodules */}
      <Sidebar 
        isCollapsed={isSidebarCollapsed}
        onToggleCollapse={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
        isMobileOpen={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
      />

      {/* Main Content Area (Offset by left sidebar width) */}
      <div className={`flex-1 flex flex-col min-h-screen transition-all duration-300 ${
        isSidebarCollapsed ? 'lg:pl-18' : 'lg:pl-64'
      }`}>
        {/* Top Header Bar */}
        <TopHeader 
          onOpenCallOrder={() => setIsCallOrderOpen(true)}
          onToggleSidebar={() => setIsMobileSidebarOpen(!isMobileSidebarOpen)}
          isSidebarOpen={isMobileSidebarOpen}
          currentUser={currentUser}
          onSwitchUser={() => {
            // A support session just ends, back to the platform admin's own session.
            if (supportSession) { endSupportSession(); return; }
            // Fast cashier handoff: drop the session and fall straight back to the
            // login gate on the next render — no full page reload.
            logout();
            navigate('/', { replace: true });
          }}
          onLogout={() => {
            if (supportSession) { endSupportSession(); return; }
            logout();
            navigate('/', { replace: true });
          }}
        />

        {/* The platform admin looking inside a restaurant ("View as customer"). */}
        {supportSession && (
          <div className="px-4 py-2 bg-purple-600 text-white text-xs flex flex-wrap items-center gap-x-3 gap-y-1" role="status">
            <strong>Support session:</strong>
            <span>
              viewing {supportSession.tenantName}{supportSession.readOnly ? ' (read-only)' : ''} until{' '}
              {new Date(supportSession.expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.
              Recorded in their audit log.
            </span>
            <button
              onClick={endSupportSession}
              className="ml-auto px-3 py-1 rounded-lg bg-white text-purple-700 font-bold hover:bg-purple-50 transition"
            >
              End support session
            </button>
          </div>
        )}

        {/* Account and device state, above everything. Graduated, never a hard block. */}
        <AccountStatusBanner packageInfo={packageInfo} deviceStatus={deviceStatus} />

        {/* Messages from Cashly to every business (or some), until closed. */}
        {isOnline && !offlineSession && !supportSession && <AnnouncementBanner tenantId={currentUser?.tenantId && currentUser.tenantId !== '00000000-0000-0000-0000-000000000000' ? currentUser.tenantId : null} />}
        {offlineSession && isOnline && (
          <div className="flex items-center justify-between gap-3 bg-amber-50 px-4 py-2 text-sm text-amber-900" role="status">
            Cashly is reachable. Sign in to send this till’s queued sales.
            <button className="font-semibold underline" onClick={logout}>Sign in to sync</button>
          </div>
        )}

        <main className="flex-1 flex flex-col overflow-hidden">
          <Suspense fallback={<RouteLoadingFallback />}>
          <Routes>
            {/* Operational screens — open to any signed-in active user (no module gate).
                At the head office of a chain there is no selling at all, so these routes do not
                exist: "/" becomes the executive dashboard and the till URLs redirect. Hiding the
                links alone would not be enough — a bookmarked /order-tab has to land somewhere
                sensible too. */}
            <Route path="/" element={
              isPlatformSuperAdmin ? <Navigate to="/super-admin" replace />
                : isErpOnly ? <Navigate to="/director" replace />
                : <PosTerminal />} />
            <Route path="/kitchen" element={
              isPlatformSuperAdmin ? <Navigate to="/super-admin" replace />
                : isErpOnly ? <Navigate to="/director" replace />
                : <RequireSector feature="kitchenRouting" label="The kitchen display"><RequireFeature flag="hasKitchenDisplay" label="Kitchen Display (KDS)"><KitchenDisplay /></RequireFeature></RequireSector>} />
            <Route path="/order-tab" element={
              isPlatformSuperAdmin ? <Navigate to="/super-admin" replace />
                : isErpOnly ? <Navigate to="/director" replace />
                : <RequireSector feature="tableService" label="The waiter tablet"><OrderTab /></RequireSector>} />
            <Route path="/delivery" element={
              isPlatformSuperAdmin ? <Navigate to="/super-admin" replace />
                : isErpOnly ? <Navigate to="/director" replace />
                : <RequireFeature flag="hasDeliveryCOD" label="Delivery & COD Board"><DeliveryBoard /></RequireFeature>} />
            {/* Customer lookup is part of taking an order, so viewing stays open to
                any signed-in user; the page itself gates creating/editing on `admin` edit. */}
            <Route path="/customers" element={<CustomerManagement />} />
            {/* Finding a sale is open to the counter; recording the refund needs the void
                permission, which the server checks. */}
            <Route path="/returns" element={
              isPlatformSuperAdmin ? <Navigate to="/super-admin" replace />
                : isErpOnly ? <Navigate to="/director" replace />
                : <ReturnsManagement />} />
            {/* Unpaid orders (waiter tablets, QR codes, pickup links) waiting for payment. */}
            <Route path="/open-orders" element={
              isPlatformSuperAdmin ? <Navigate to="/super-admin" replace />
                : isErpOnly ? <Navigate to="/director" replace />
                : <OpenOrders />} />

            {/* Menu / catalog / pricing → `menu` module */}
            <Route path="/menu" element={<RequireModule module="menu"><MenuManagement /></RequireModule>} />
            <Route path="/tax-configuration" element={<RequireModule module="accounts"><TaxConfiguration /></RequireModule>} />
            <Route path="/accounting" element={<RequireModule module="accounts"><AccountingManagement /></RequireModule>} />
            <Route path="/audit-log" element={<RequireModule module="admin"><AuditLog /></RequireModule>} />
            <Route path="/floors" element={<RequireModule module="menu"><RequireSector feature="tableService" label="Floors & Tables"><FloorManagement /></RequireSector></RequireModule>} />

            {/* Stock → `inventory` module */}
            <Route path="/inventory" element={<RequireModule module="inventory"><InventoryManagement /></RequireModule>} />
            <Route path="/controlled-register" element={<RequireModule module="inventory"><RequireSector feature="medicines" label="The controlled-medicine register"><ControlledRegister /></RequireSector></RequireModule>} />
            <Route path="/pharmacy-reports" element={<RequireModule module="reports"><RequireSector feature="medicines" label="Pharmacy reports"><PharmacyReports /></RequireSector></RequireModule>} />
            <Route path="/stock-requests" element={<RequireModule module="inventory"><StockRequests /></RequireModule>} />

            {/* Commissary / procurement → `supplychain` module */}
            <Route path="/transfers" element={<RequireModule module="supplychain"><SupplyChainManagement /></RequireModule>} />

            {/* Reporting & analytics → `reports` module */}
            <Route path="/reports" element={<RequireModule module="reports"><ReportsManagement /></RequireModule>} />
            <Route path="/director" element={<RequireModule module="reports"><DirectorDashboard /></RequireModule>} />
            <Route path="/analytics" element={<RequireModule module="reports"><SmartAnalytics /></RequireModule>} />
            <Route path="/menu-engineering" element={<RequireModule module="reports"><RequireSector feature="recipes" label="Menu Engineering"><MenuEngineering /></RequireSector></RequireModule>} />

            {/* Staff scheduling & time clock → `labor` module (BranchManager-editable baseline) */}
            <Route path="/labor" element={<RequireModule module="labor"><LaborManagement /></RequireModule>} />

            {/* Financial settings & tax configuration → `accounts` module */}
            <Route path="/settings" element={<RequireModule module="accounts"><SettingsManagement /></RequireModule>} />

            {/* Locations, head office, legal entities and business policies → `admin` module */}
            <Route path="/locations" element={
              isPlatformSuperAdmin ? <Navigate to="/super-admin" replace />
                : <RequireModule module="admin"><LocationsManagement /></RequireModule>} />

            {/* Staff administration → `users` module */}
            <Route path="/users" element={<RequireModule module="users"><UserManagement /></RequireModule>} />
            <Route path="/permissions" element={<RequireModule module="users" action="edit"><ModulePermissions /></RequireModule>} />

            {/* Platform / super-admin surface → `admin` module */}
            <Route path="/super-admin" element={<RequireModule module="admin" superAdminOnly><SuperAdmin /></RequireModule>} />
            <Route path="/pricing-admin" element={<RequireModule module="admin" superAdminOnly><div className="p-4 lg:p-6"><PricingAdmin /></div></RequireModule>} />
            <Route path="/whatsapp-config" element={<RequireModule module="admin"><div className="p-4 lg:p-6"><WhatsAppConfig /></div></RequireModule>} />

            {/* CRM, loyalty and integration settings → `admin` module */}
            <Route path="/loyalty" element={<RequireModule module="admin"><LoyaltyGiftCards /></RequireModule>} />
            <Route path="/promo-codes" element={<RequireModule module="admin"><PromoCodes /></RequireModule>} />
            <Route path="/payment-settings" element={<RequireModule module="admin"><PaymentSettings /></RequireModule>} />
            <Route path="/delivery-integrations" element={<RequireModule module="admin"><DeliveryIntegrationSettings /></RequireModule>} />
            <Route path="/my-addons" element={<RequireModule module="admin"><MyAddOns /></RequireModule>} />

            <Route path="/signup" element={<Register />} />
            <Route path="/setup" element={<InstallationWizard />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          </Suspense>
        </main>
      </div>

      <CallOrderModal
        isOpen={isCallOrderOpen}
        onClose={() => setIsCallOrderOpen(false)}
      />
    </div>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <ToastProvider>
          <MainLayoutInner />
        </ToastProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}

export default App;

