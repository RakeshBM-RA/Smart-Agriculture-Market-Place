'use client';

import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  Users,
  Package,
  ShoppingBag,
  CreditCard,
  Layers,
  Cpu,
  Bot,
  MessageSquareWarning,
  BarChart3,
  Megaphone,
  Sliders,
  ShieldCheck,
  DatabaseBackup,
  Search,
  Bell,
  Sun,
  Moon,
  LogOut,
  Menu,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  ExternalLink,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Lock,
} from 'lucide-react';
import { adminFetch } from '@/lib/admin/clientFetch';

export interface AdminUserSummary {
  id: number;
  name: string;
  email: string;
  phone: string;
  role: 'admin';
  accountStatus: string;
  twoFactorEnabled: boolean;
  lastLoginAt: string | null;
  lastLoginIp: string | null;
}

interface AdminConsoleContextValue {
  admin: AdminUserSummary;
  sessionId: string;
  expiresAt: string;
  isDark: boolean;
  toggleTheme: () => void;
}

const AdminConsoleContext = createContext<AdminConsoleContextValue | null>(null);

export function useAdminConsole() {
  const ctx = useContext(AdminConsoleContext);
  if (!ctx) {
    throw new Error('useAdminConsole must be used inside SuperAdminShell');
  }
  return ctx;
}

interface NavGroup {
  title: string;
  items: {
    label: string;
    href: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: string;
  }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: 'Core Operations',
    items: [
      { label: 'Control Dashboard', href: '/admin', icon: LayoutDashboard },
      { label: 'Users & Governance', href: '/admin/users', icon: Users },
      { label: 'Products & Catalog', href: '/admin/products', icon: Package },
      { label: 'Orders & Logistics', href: '/admin/orders', icon: ShoppingBag },
      { label: 'Payments & Refunds', href: '/admin/payments', icon: CreditCard },
      { label: 'Blockchain Escrow', href: '/admin/blockchain', icon: Layers, badge: 'Amoy' },
    ],
  },
  {
    title: 'Infrastructure & AI',
    items: [
      { label: 'ESP32 IoT & Sensors', href: '/admin/iot', icon: Cpu },
      { label: 'AI, Gemini & Whisper', href: '/admin/ai-services', icon: Bot },
    ],
  },
  {
    title: 'Governance & Platform',
    items: [
      { label: 'Complaints & Notices', href: '/admin/complaints', icon: MessageSquareWarning },
      { label: 'Revenue & Analytics', href: '/admin/reports', icon: BarChart3 },
      { label: 'Banners & Content CMS', href: '/admin/content', icon: Megaphone },
      { label: 'Commission & Features', href: '/admin/settings', icon: Sliders },
      { label: 'Security & Audit Logs', href: '/admin/security', icon: ShieldCheck },
      { label: 'Backups & System', href: '/admin/system', icon: DatabaseBackup },
    ],
  },
];

export default function SuperAdminShell({
  admin,
  sessionId,
  expiresAt,
  children,
}: {
  admin: AdminUserSummary;
  sessionId: string;
  expiresAt: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();

  const [isDark, setIsDark] = useState(true);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  // Global search
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchResults, setSearchResults] = useState<{
    users: any[];
    products: any[];
    orders: any[];
    complaints: any[];
    auditLogs: any[];
  }>({ users: [], products: [], orders: [], complaints: [], auditLogs: [] });
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Live Alerts Drawer
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [alertsSummary, setAlertsSummary] = useState<{
    pendingFarmers: number;
    openComplaints: number;
    maintenanceEnabled: boolean;
    recentAudit: any[];
  }>({ pendingFarmers: 0, openComplaints: 0, maintenanceEnabled: false, recentAudit: [] });

  useEffect(() => {
    try {
      const saved = localStorage.getItem('sam_admin_theme');
      if (saved === 'light') setIsDark(false);
      else setIsDark(true);
    } catch {}
  }, []);

  const toggleTheme = () => {
    setIsDark((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('sam_admin_theme', next ? 'dark' : 'light');
      } catch {}
      return next;
    });
  };

  // Ensure CSRF token cookie is ready and fetch lightweight alerts badge
  useEffect(() => {
    adminFetch('/api/admin/auth/session').catch(() => {});
    adminFetch('/api/admin/overview')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.success) {
          setAlertsSummary({
            pendingFarmers: Number(d.stats?.pendingFarmerApprovals || 0),
            openComplaints: Number(d.stats?.openComplaints || 0),
            maintenanceEnabled: Boolean(d.maintenanceEnabled),
            recentAudit: Array.isArray(d.recentAudit) ? d.recentAudit.slice(0, 6) : [],
          });
        }
      })
      .catch(() => {});
  }, [pathname]);

  // Ctrl+K / Cmd+K global search shortcut
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
        setTimeout(() => searchInputRef.current?.focus(), 50);
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
        setAlertsOpen(false);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  useEffect(() => {
    if (!searchOpen) return;
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults({ users: [], products: [], orders: [], complaints: [], auditLogs: [] });
      return;
    }
    const timer = setTimeout(() => {
      setSearchLoading(true);
      adminFetch(`/api/admin/search?q=${encodeURIComponent(q)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d?.success) setSearchResults(d.results);
        })
        .catch(() => {})
        .finally(() => setSearchLoading(false));
    }, 220);
    return () => clearTimeout(timer);
  }, [searchQuery, searchOpen]);

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await adminFetch('/api/admin/auth/logout', { method: 'POST' });
    } finally {
      router.replace('/admin/login');
      router.refresh();
    }
  };

  const totalAlertCount = alertsSummary.pendingFarmers + alertsSummary.openComplaints;

  const pageBg = isDark
    ? 'bg-[#07111e] text-slate-100'
    : 'bg-slate-50 text-slate-900';
  const headerBg = isDark
    ? 'bg-[#0a1628]/95 border-slate-800 text-white'
    : 'bg-white/95 border-slate-200 text-slate-900';
  const sidebarBg = isDark
    ? 'bg-[#0a1628] border-slate-800 text-slate-200'
    : 'bg-[#0b1b30] border-slate-800 text-slate-100';

  return (
    <AdminConsoleContext.Provider value={{ admin, sessionId, expiresAt, isDark, toggleTheme }}>
      <div className={`min-h-screen flex flex-col transition-colors duration-200 ${pageBg}`} data-admin-theme={isDark ? 'dark' : 'light'}>
        {/* Mobile Backdrop */}
        {mobileOpen && (
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs z-40 lg:hidden"
            onClick={() => setMobileOpen(false)}
          />
        )}

        {/* Fixed Navy & Emerald Sidebar */}
        <aside
          className={`fixed top-0 bottom-0 left-0 z-50 flex flex-col border-r transition-all duration-300 ${sidebarBg} ${
            sidebarCollapsed ? 'lg:w-20' : 'lg:w-64'
          } w-64 ${mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
        >
          <div className="h-16 px-4 flex items-center justify-between border-b border-slate-800/90 bg-[#060f1c]">
            <Link href="/admin" className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-500 flex items-center justify-center text-slate-950 font-black shrink-0 shadow-md shadow-emerald-500/20">
                <ShieldCheck className="w-5 h-5" />
              </div>
              {!sidebarCollapsed && (
                <div className="min-w-0">
                  <div className="text-xs font-black tracking-tight text-white truncate">
                    AGRI<span className="text-emerald-400">SUPERADMIN</span>
                  </div>
                  <div className="text-[10px] font-mono text-emerald-400/80 uppercase truncate">
                    Control Console
                  </div>
                </div>
              )}
            </Link>

            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
            >
              <X className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              className="hidden lg:inline-flex p-1.5 rounded-lg text-slate-400 hover:text-emerald-400 hover:bg-slate-800/80 transition-colors"
              title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {sidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
            </button>
          </div>

          <div className="flex-1 overflow-y-auto py-4 px-2.5 space-y-5">
            {NAV_GROUPS.map((group) => (
              <div key={group.title} className="space-y-1">
                {!sidebarCollapsed && (
                  <div className="px-3 text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400/80">
                    {group.title}
                  </div>
                )}
                {group.items.map((item) => {
                  const active =
                    item.href === '/admin'
                      ? pathname === '/admin'
                      : pathname === item.href || pathname.startsWith(`${item.href}/`);
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      title={sidebarCollapsed ? item.label : undefined}
                      className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                        active
                          ? 'bg-emerald-500 text-slate-950 font-extrabold shadow-md shadow-emerald-500/20'
                          : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-slate-950' : 'text-emerald-400/90'}`} />
                        {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                      </div>
                      {!sidebarCollapsed && item.badge && (
                        <span
                          className={`text-[9px] font-mono px-1.5 py-0.5 rounded-md ${
                            active ? 'bg-slate-950/20 text-slate-950 font-bold' : 'bg-slate-800 text-emerald-300'
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            ))}
          </div>

          {/* Bottom Security Status */}
          <div className="p-3 border-t border-slate-800/90 bg-[#060f1c] text-[11px]">
            <div className="flex items-center gap-2 text-emerald-400 font-semibold">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
              {!sidebarCollapsed && (
                <span className="truncate">
                  {admin.twoFactorEnabled ? '2FA Verified Session' : 'Session Audited'}
                </span>
              )}
            </div>
            {!sidebarCollapsed && (
              <p className="text-[10px] text-slate-400 mt-0.5 truncate font-mono">
                {admin.email}
              </p>
            )}
          </div>
        </aside>

        {/* Main Viewport Shift */}
        <div
          className={`flex-1 flex flex-col min-w-0 transition-all duration-300 ${
            sidebarCollapsed ? 'lg:pl-20' : 'lg:pl-64'
          }`}
        >
          {/* Sticky Top Control Header */}
          <header className={`sticky top-0 z-30 h-16 border-b backdrop-blur-md px-4 sm:px-6 flex items-center justify-between gap-3 ${headerBg}`}>
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="lg:hidden p-2 rounded-xl border border-slate-700/40 hover:bg-emerald-500/10"
                aria-label="Open menu"
              >
                <Menu className="w-5 h-5" />
              </button>

              {/* Global Search Trigger */}
              <button
                type="button"
                onClick={() => {
                  setSearchOpen(true);
                  setTimeout(() => searchInputRef.current?.focus(), 50);
                }}
                className={`flex items-center gap-2.5 px-3.5 py-2 rounded-xl border text-xs w-48 sm:w-72 md:w-80 transition-colors ${
                  isDark
                    ? 'bg-slate-900/90 border-slate-700 text-slate-400 hover:border-emerald-500/60'
                    : 'bg-slate-100 border-slate-200 text-slate-500 hover:border-emerald-500'
                }`}
              >
                <Search className="w-4 h-4 text-emerald-500 shrink-0" />
                <span className="truncate">Search users, orders, products, audit...</span>
                <kbd className={`ml-auto text-[10px] font-mono px-1.5 py-0.5 rounded border hidden sm:inline ${
                  isDark ? 'bg-slate-800 border-slate-700 text-slate-400' : 'bg-white border-slate-200 text-slate-500'
                }`}>
                  Ctrl K
                </kbd>
              </button>

              {alertsSummary.maintenanceEnabled && (
                <Link
                  href="/admin/settings"
                  className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-500/40 text-amber-400 text-[11px] font-bold"
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>MAINTENANCE ON</span>
                </Link>
              )}
            </div>

            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              {/* Theme Toggle */}
              <button
                type="button"
                onClick={toggleTheme}
                className={`p-2 rounded-xl border transition-colors ${
                  isDark
                    ? 'bg-slate-900 border-slate-700 text-amber-300 hover:bg-slate-800'
                    : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
                }`}
                title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              >
                {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>

              {/* Notification & Alert Centre */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setAlertsOpen((o) => !o)}
                  className={`relative p-2 rounded-xl border transition-colors ${
                    isDark
                      ? 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
                      : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
                  }`}
                  title="Admin Alert Centre"
                >
                  <Bell className="w-4 h-4" />
                  {totalAlertCount > 0 && (
                    <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-emerald-500 text-slate-950 text-[10px] font-black flex items-center justify-center">
                      {totalAlertCount > 9 ? '9+' : totalAlertCount}
                    </span>
                  )}
                </button>

                {alertsOpen && (
                  <div
                    className={`absolute right-0 mt-2 w-80 rounded-2xl border shadow-2xl p-4 space-y-3 z-50 ${
                      isDark ? 'bg-[#0d192b] border-slate-700 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
                    }`}
                  >
                    <div className="flex items-center justify-between border-b border-slate-700/30 pb-2">
                      <span className="text-xs font-extrabold">Governance Alert Centre</span>
                      <button type="button" onClick={() => setAlertsOpen(false)} className="text-xs text-slate-400 hover:text-emerald-400">
                        Close
                      </button>
                    </div>
                    <div className="space-y-2 text-xs">
                      <Link
                        href="/admin/users"
                        onClick={() => setAlertsOpen(false)}
                        className="flex items-center justify-between p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 hover:border-emerald-500/50"
                      >
                        <span>Pending Farmer Verifications</span>
                        <span className="font-mono font-bold text-emerald-400">{alertsSummary.pendingFarmers}</span>
                      </Link>
                      <Link
                        href="/admin/complaints"
                        onClick={() => setAlertsOpen(false)}
                        className="flex items-center justify-between p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 hover:border-amber-500/50"
                      >
                        <span>Open Support Tickets</span>
                        <span className="font-mono font-bold text-amber-400">{alertsSummary.openComplaints}</span>
                      </Link>
                    </div>
                    <div className="pt-1">
                      <div className="text-[10px] font-mono uppercase text-slate-400 mb-1.5">Recent Audit Events</div>
                      <div className="space-y-1.5 max-h-40 overflow-y-auto">
                        {alertsSummary.recentAudit.length === 0 ? (
                          <p className="text-[11px] text-slate-400">No recent audit logs.</p>
                        ) : (
                          alertsSummary.recentAudit.map((a: any) => (
                            <div key={a.id} className="text-[11px] flex items-center justify-between gap-2 py-1 border-b border-slate-800/40">
                              <span className="truncate font-mono text-emerald-400">{a.action}</span>
                              <span className="text-[10px] text-slate-400 shrink-0">
                                {a.created_at ? new Date(a.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Public Store Link */}
              <Link
                href="/buyer"
                className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                  isDark
                    ? 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <ExternalLink className="w-3.5 h-3.5 text-emerald-500" />
                <span>Storefront</span>
              </Link>

              {/* Sign Out */}
              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-400 text-xs font-bold transition-colors disabled:opacity-50"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{loggingOut ? 'Signing Out...' : 'Sign Out'}</span>
              </button>
            </div>
          </header>

          {/* Main Content Area */}
          <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
            {children}
          </main>
        </div>

        {/* Global Search Modal */}
        {searchOpen && (
          <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-start justify-center pt-16 px-4">
            <div
              className={`w-full max-w-2xl rounded-3xl border shadow-2xl overflow-hidden ${
                isDark ? 'bg-[#0d192b] border-slate-700 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
              }`}
            >
              <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-800/50">
                <Search className="w-4 h-4 text-emerald-500 shrink-0" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search registered farmers, buyers, products, orders, tickets, or audit logs..."
                  className="flex-1 bg-transparent text-sm focus:outline-none"
                />
                {searchLoading && <Loader2 className="w-4 h-4 animate-spin text-emerald-500" />}
                <button
                  type="button"
                  onClick={() => setSearchOpen(false)}
                  className="text-xs px-2 py-1 rounded-lg bg-slate-800/60 text-slate-300"
                >
                  ESC
                </button>
              </div>

              <div className="max-h-[60vh] overflow-y-auto p-4 space-y-4 text-xs">
                {!searchQuery.trim() ? (
                  <div className="space-y-2">
                    <div className="text-[10px] font-mono uppercase text-slate-400">Quick Module Jump</div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {NAV_GROUPS.flatMap((g) => g.items).map((item) => (
                        <Link
                          key={item.href}
                          href={item.href}
                          onClick={() => setSearchOpen(false)}
                          className="p-2.5 rounded-xl border border-slate-700/40 hover:border-emerald-500 flex items-center gap-2 font-semibold"
                        >
                          <item.icon className="w-3.5 h-3.5 text-emerald-400" />
                          <span className="truncate">{item.label}</span>
                        </Link>
                      ))}
                    </div>
                  </div>
                ) : (
                  <>
                    {searchResults.users.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="text-[10px] font-mono uppercase text-emerald-400 font-bold">Users</div>
                        {searchResults.users.map((u: any) => (
                          <Link
                            key={u.id}
                            href="/admin/users"
                            onClick={() => setSearchOpen(false)}
                            className="flex items-center justify-between p-2.5 rounded-xl border border-slate-700/40 hover:border-emerald-500"
                          >
                            <span>
                              <strong>{u.name}</strong> • {u.email}
                            </span>
                            <span className="font-mono text-[10px] uppercase text-emerald-400">{u.role}</span>
                          </Link>
                        ))}
                      </div>
                    )}

                    {searchResults.products.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="text-[10px] font-mono uppercase text-emerald-400 font-bold">Products</div>
                        {searchResults.products.map((p: any) => (
                          <Link
                            key={p.id}
                            href="/admin/products"
                            onClick={() => setSearchOpen(false)}
                            className="flex items-center justify-between p-2.5 rounded-xl border border-slate-700/40 hover:border-emerald-500"
                          >
                            <span>
                              <strong>{p.name}</strong> ({p.category})
                            </span>
                            <span className="font-mono">₹{p.price}/{p.unit}</span>
                          </Link>
                        ))}
                      </div>
                    )}

                    {searchResults.orders.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="text-[10px] font-mono uppercase text-emerald-400 font-bold">Orders</div>
                        {searchResults.orders.map((o: any) => (
                          <Link
                            key={o.id}
                            href="/admin/orders"
                            onClick={() => setSearchOpen(false)}
                            className="flex items-center justify-between p-2.5 rounded-xl border border-slate-700/40 hover:border-emerald-500"
                          >
                            <span>Order #{o.id} • ₹{o.total_amount}</span>
                            <span className="font-mono text-[10px] uppercase">{o.status}</span>
                          </Link>
                        ))}
                      </div>
                    )}

                    {searchResults.users.length === 0 &&
                      searchResults.products.length === 0 &&
                      searchResults.orders.length === 0 &&
                      searchResults.complaints.length === 0 &&
                      searchResults.auditLogs.length === 0 &&
                      !searchLoading && (
                        <div className="py-8 text-center text-slate-400">
                          No matching records found for &ldquo;{searchQuery}&rdquo;.
                        </div>
                      )}
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </AdminConsoleContext.Provider>
  );
}
