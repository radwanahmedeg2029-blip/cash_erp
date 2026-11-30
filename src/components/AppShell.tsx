import React, { useState } from 'react';
import {
  ArrowDownUp,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  Users,
  X,
} from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import { getRoleLabel } from '../utils/formatters';

export type NavTabId =
  | 'overview'
  | 'collections'
  | 'disbursements'
  | 'reports'
  | 'users';

interface NavItem {
  id: NavTabId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badgeCount?: number;
}

interface AppShellProps {
  activeTab: NavTabId;
  onSelectTab: (tab: NavTabId) => void;
  canViewAnyReport: boolean;
  children: React.ReactNode;
}

export function AppShell({
  activeTab,
  onSelectTab,
  canViewAnyReport,
  children,
}: AppShellProps) {
  const { currentUser, logout, stats, toasts, dismissToast } = useAppData();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  if (!currentUser) return null;

  const isRep = currentUser.role === 'rep';
  const isAdmin = currentUser.role === 'admin';

  const navItems: NavItem[] = [];

  if (isRep) {
    navItems.push({
      id: 'overview',
      label: 'تحصيلاتي',
      icon: ClipboardList,
    });
    if (canViewAnyReport) {
      navItems.push({
        id: 'reports',
        label: 'التقارير',
        icon: BarChart3,
      });
    }
  } else {
    navItems.push({
      id: 'overview',
      label: isAdmin ? 'لوحة التحكم' : 'لوحة الخزينة',
      icon: LayoutDashboard,
    });
    navItems.push({
      id: 'collections',
      label: 'التحصيلات الواردة',
      icon: ClipboardList,
      badgeCount: stats.pendingCount > 0 ? stats.pendingCount : undefined,
    });
    navItems.push({
      id: 'disbursements',
      label: 'حركة الصرف والخزينة',
      icon: ArrowDownUp,
    });
    if (canViewAnyReport) {
      navItems.push({
        id: 'reports',
        label: 'التقارير والتصدير',
        icon: BarChart3,
      });
    }
    // Strictly Admin-only: Treasurer is completely blocked from Users & Permissions
    if (isAdmin) {
      navItems.push({
        id: 'users',
        label: 'المستخدمون والصلاحيات',
        icon: Users,
      });
    }
  }

  const activeNavLabel =
    navItems.find((item) => item.id === activeTab)?.label || navItems[0]?.label || 'خزينة الميدان';

  const handleNavigate = (tab: NavTabId) => {
    onSelectTab(tab);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Desktop Right-Side Sidebar (RTL) */}
      {navItems.length > 1 && (
        <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-white border-l border-slate-200 lg:sticky lg:top-0 lg:h-screen">
          <div className="h-16 px-5 flex items-center gap-3 border-b border-slate-200 shrink-0">
            <div className="w-9 h-9 rounded-lg bg-blue-700 text-white flex items-center justify-center shrink-0">
              <Landmark className="w-5 h-5" />
            </div>
            <span className="text-base font-bold text-slate-900 whitespace-nowrap">
              خزينة الميدان
            </span>
          </div>

          <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="القائمة الرئيسية">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigate(item.id)}
                  className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg text-sm font-semibold transition-colors min-h-[44px] ${
                    active
                      ? 'bg-blue-700 text-white'
                      : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <span className="flex items-center gap-3 whitespace-nowrap truncate">
                    <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-slate-500'}`} />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badgeCount !== undefined && (
                    <span
                      className={`text-xs font-mono num-tabular font-bold shrink-0 ${
                        active ? 'text-blue-100' : 'text-amber-700'
                      }`}
                    >
                      {item.badgeCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="p-4 border-t border-slate-200 text-xs text-slate-500 space-y-1">
            <p className="font-semibold text-slate-700 truncate">{currentUser.fullName}</p>
            <p className="truncate">{getRoleLabel(currentUser.role)}</p>
          </div>
        </aside>
      )}

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && navItems.length > 1 && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-slate-900/50 flex"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="w-72 max-w-[82vw] bg-white h-full border-l border-slate-200 flex flex-col shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-blue-700 text-white flex items-center justify-center">
                  <Landmark className="w-4 h-4" />
                </div>
                <span className="text-base font-bold text-slate-900">خزينة الميدان</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="إغلاق القائمة"
                className="p-2 text-slate-500 hover:text-slate-900 rounded-lg min-h-[40px] min-w-[40px] flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavigate(item.id)}
                    className={`w-full flex items-center justify-between gap-3 px-3.5 py-3 rounded-lg text-sm font-semibold transition-colors min-h-[46px] ${
                      active
                        ? 'bg-blue-700 text-white'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span className="flex items-center gap-3 whitespace-nowrap">
                      <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-slate-500'}`} />
                      <span>{item.label}</span>
                    </span>
                    {item.badgeCount !== undefined && (
                      <span
                        className={`text-xs font-mono num-tabular font-bold ${
                          active ? 'text-blue-100' : 'text-amber-700'
                        }`}
                      >
                        {item.badgeCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            <div className="p-4 border-t border-slate-200">
              <button
                type="button"
                onClick={logout}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 text-sm font-semibold min-h-[44px]"
              >
                <LogOut className="w-4 h-4" />
                <span>تسجيل الخروج</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar: Clean 3-Zone Institutional Header */}
        <header className="sticky top-0 z-30 h-14 sm:h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          {/* Zone 1: Menu Trigger (mobile) + Context Title */}
          <div className="flex items-center gap-3 min-w-0">
            {navItems.length > 1 ? (
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="فتح القائمة"
                className="lg:hidden p-2 -mr-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg min-h-[40px] min-w-[40px] flex items-center justify-center shrink-0"
              >
                <Menu className="w-5 h-5" />
              </button>
            ) : (
              <div className="w-8 h-8 rounded-lg bg-blue-700 text-white flex items-center justify-center shrink-0">
                <Landmark className="w-4 h-4" />
              </div>
            )}

            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold text-slate-900 truncate whitespace-nowrap">
                {navItems.length === 1 ? 'خزينة الميدان' : activeNavLabel}
              </h1>
            </div>
          </div>

          {/* Zone 2 & 3: Current User + Role & Logout Action */}
          <div className="flex items-center gap-3 sm:gap-5 shrink-0">
            <div className="text-left sm:text-right min-w-0">
              <div className="text-xs sm:text-sm font-bold text-slate-900 truncate max-w-[140px] sm:max-w-[220px]">
                {currentUser.fullName}
              </div>
              <div className="text-[11px] sm:text-xs text-slate-500 whitespace-nowrap">
                {getRoleLabel(currentUser.role)}
              </div>
            </div>

            <div className="h-6 w-px bg-slate-200 hidden sm:block" aria-hidden="true" />

            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-2 px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 bg-white border border-slate-300 hover:border-slate-400 hover:bg-slate-50 rounded-lg transition-colors min-h-[40px] whitespace-nowrap shrink-0"
            >
              <LogOut className="w-4 h-4 text-slate-500 shrink-0" />
              <span className="hidden sm:inline">تسجيل الخروج</span>
              <span className="sm:hidden">خروج</span>
            </button>
          </div>
        </header>

        {/* Page Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Live Toast Notifications */}
      {toasts.length > 0 && (
        <div
          className="fixed bottom-4 left-4 z-50 flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)]"
          aria-live="polite"
        >
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={`flex items-start justify-between gap-3 px-4 py-3 rounded-lg border shadow-md text-sm font-medium ${
                toast.tone === 'error'
                  ? 'bg-red-50 border-red-200 text-red-900'
                  : toast.tone === 'info'
                  ? 'bg-slate-900 border-slate-800 text-white'
                  : 'bg-white border-slate-200 text-slate-900'
              }`}
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <CheckCircle2
                  className={`w-4 h-4 mt-0.5 shrink-0 ${
                    toast.tone === 'error'
                      ? 'text-red-600'
                      : toast.tone === 'info'
                      ? 'text-blue-300'
                      : 'text-emerald-600'
                  }`}
                />
                <span className="leading-snug">{toast.text}</span>
              </div>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="إغلاق الإشعار"
                className="text-slate-400 hover:text-slate-600 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
