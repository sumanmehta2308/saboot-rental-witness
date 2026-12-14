import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  Building2,
  PlusCircle,
  BadgeCheck,
  Home,
  KeyRound,
  UserCheck,
  Scale,
  SearchCheck,
  UserCircle2,
  LogOut,
  Menu,
  X,
  Loader2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import NotificationBell from './NotificationBell';

export default function DashboardShell({ children }) {
  const { user, activeMode, setActiveMode, logout, serverWaking } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleSwitchMode = (mode) => {
    setActiveMode(mode);
    setMobileOpen(false);
    navigate(mode === 'OWNER' ? '/owner/portfolio' : '/tenant/dashboard');
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const ownerLinks = [
    { to: '/owner/portfolio', label: 'Properties & Flats', icon: Building2 },
    { to: '/owner/buildings/setup?tab=units', label: 'Add Unit / Template', icon: PlusCircle },
    { to: '/owner/portfolio?invite=1', label: 'Generate Invite Code', icon: KeyRound },
    { to: '/owner/kyc', label: 'Owner Verification (KYC)', icon: BadgeCheck },
  ];

  const tenantLinks = [
    { to: '/tenant/dashboard', label: 'My Tenancies', icon: Home },
    { to: '/tenant/join', label: 'Join via Invite Code', icon: KeyRound },
  ];

  const primaryLinks = activeMode === 'OWNER' ? ownerLinks : tenantLinks;

  const governanceLinks = [];
  if (user?.systemRole === 'ADMIN') {
    governanceLinks.push({
      to: '/admin/verifications',
      label: 'KYC Review Queue',
      icon: UserCheck,
    });
  }
  if (['MEDIATOR', 'ADMIN'].includes(user?.systemRole)) {
    governanceLinks.push({
      to: '/mediator/desk',
      label: 'Mediation Desk',
      icon: Scale,
    });
  }

  const roleBadge =
    user?.systemRole === 'ADMIN'
      ? 'Platform Admin'
      : user?.systemRole === 'MEDIATOR'
        ? 'Saboot Mediator'
        : activeMode === 'OWNER'
          ? 'Owner Workspace'
          : 'Tenant Workspace';

  const initials = (user?.fullName || 'U')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');

  const SidebarContent = () => (
    <div className="flex h-full flex-col justify-between bg-white">
      <div className="p-4 space-y-5">
        <div className="flex items-center justify-between">
          <Link to="/" onClick={() => setMobileOpen(false)} className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0F766E] text-white shadow-sm">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <span className="font-display text-lg font-extrabold text-[#111827]">Saboot</span>
              <p className="text-[11px] font-medium text-gray-500 -mt-0.5">Rental Witness</p>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Workspace Mode Switcher */}
        <div>
          <p className="mb-1.5 px-1 text-xs font-semibold uppercase tracking-wider text-gray-400">
            Workspace Mode
          </p>
          <div className="grid grid-cols-2 rounded-lg border border-gray-200 bg-gray-100 p-1">
            <button
              type="button"
              onClick={() => handleSwitchMode('OWNER')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-all ${
                activeMode === 'OWNER'
                  ? 'bg-[#111827] text-white shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <Building2 className="h-3.5 w-3.5" />
              Owner
            </button>
            <button
              type="button"
              onClick={() => handleSwitchMode('TENANT')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-all ${
                activeMode === 'TENANT'
                  ? 'bg-[#0F766E] text-white shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <Home className="h-3.5 w-3.5" />
              Tenant
            </button>
          </div>
        </div>

        {/* Main Workspace Nav */}
        <div className="space-y-1">
          <p className="mb-1.5 px-2 text-xs font-semibold uppercase tracking-wider text-gray-400">
            {activeMode === 'OWNER' ? 'Landlord Portal' : 'Tenant Portal'}
          </p>
          {primaryLinks.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-teal-50 text-[#0F766E] font-semibold'
                      : 'text-gray-700 hover:bg-gray-100 hover:text-gray-900'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </div>

        {/* Governance Nav (Admin / Mediator) */}
        {governanceLinks.length > 0 && (
          <div className="space-y-1 border-t border-gray-100 pt-4">
            <p className="mb-1.5 px-2 text-xs font-semibold uppercase tracking-wider text-gray-400">
              Governance
            </p>
            {governanceLinks.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-amber-50 text-amber-900 font-semibold'
                        : 'text-gray-700 hover:bg-gray-100 hover:text-gray-900'
                    }`
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </div>
        )}

        {/* Shared Tools */}
        <div className="space-y-1 border-t border-gray-100 pt-4">
          <p className="mb-1.5 px-2 text-xs font-semibold uppercase tracking-wider text-gray-400">
            Account &amp; Verification
          </p>
          <NavLink
            to="/verify"
            onClick={() => setMobileOpen(false)}
            className={({ isActive }) =>
              `flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-teal-50 text-[#0F766E] font-semibold'
                  : 'text-gray-700 hover:bg-gray-100 hover:text-gray-900'
              }`
            }
          >
            <SearchCheck className="h-4 w-4 shrink-0" />
            <span>Public Hash Verifier</span>
          </NavLink>
          <NavLink
            to="/profile"
            onClick={() => setMobileOpen(false)}
            className={({ isActive }) =>
              `flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-teal-50 text-[#0F766E] font-semibold'
                  : 'text-gray-700 hover:bg-gray-100 hover:text-gray-900'
              }`
            }
          >
            <UserCircle2 className="h-4 w-4 shrink-0" />
            <span>Profile &amp; Security</span>
          </NavLink>
        </div>
      </div>

      {/* Bottom User Card */}
      <div className="border-t border-gray-200 p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gray-900 text-sm font-bold text-white">
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-gray-900">{user?.fullName}</p>
            <p className="truncate text-xs text-gray-500">{roleBadge}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 hover:text-gray-900"
        >
          <LogOut className="h-4 w-4" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F4F5F7] lg:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-60 lg:border-r lg:border-gray-200 lg:bg-white">
        <SidebarContent />
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-gray-900/40 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[85vw] border-r border-gray-200 bg-white shadow-xl">
            <SidebarContent />
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-h-screen flex-1 flex-col lg:pl-60">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-gray-200 bg-white/95 px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg border border-gray-200 p-2 text-gray-700 hover:bg-gray-50 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center rounded-md bg-teal-50 px-2.5 py-1 text-xs font-semibold text-[#0F766E]">
                {roleBadge}
              </span>
              {serverWaking && (
                <span className="inline-flex items-center gap-1.5 rounded-md bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Waking cloud server...
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <NotificationBell />
            <Link
              to="/verify"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              <SearchCheck className="h-4 w-4 text-[#0F766E]" />
              <span>Verify Seal</span>
            </Link>
            <Link
              to="/profile"
              className="inline-flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-100"
            >
              <UserCircle2 className="h-4 w-4 text-gray-500" />
              <span className="hidden sm:inline">{user?.fullName}</span>
            </Link>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 sm:px-6 sm:py-6">
          {children}
        </main>
      </div>
    </div>
  );
}
