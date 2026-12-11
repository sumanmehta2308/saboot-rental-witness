import { Link, useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  LogOut,
  Building2,
  Home,
  Scale,
  UserCheck,
  SearchCheck,
  UserCircle2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export default function Navbar() {
  const { user, activeMode, setActiveMode, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const handleSwitchMode = (mode) => {
    setActiveMode(mode);
    navigate(mode === 'OWNER' ? '/owner/portfolio' : '/tenant/dashboard');
  };

  const activeBadgeLabel =
    user?.systemRole === 'ADMIN'
      ? 'Admin'
      : user?.systemRole === 'MEDIATOR'
        ? 'Mediator'
        : activeMode === 'OWNER'
          ? 'Owner Mode'
          : 'Tenant Mode';

  return (
    <nav className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <Link to="/" className="flex items-center gap-2 font-bold text-slate-900">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0F172A] text-white">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <span className="text-lg tracking-tight">Saboot</span>
          <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 ring-1 ring-blue-100">
            Witness Ledger
          </span>
        </Link>

        <div className="flex flex-wrap items-center gap-2.5 text-sm">
          <Link
            to="/verify"
            className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100"
          >
            <SearchCheck className="h-4 w-4" />
            Public Verify
          </Link>

          {user ? (
            <>
              
              <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-100 p-0.5 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => handleSwitchMode('OWNER')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 transition ${
                    activeMode === 'OWNER'
                      ? 'bg-[#0F172A] text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Building2 className="h-3.5 w-3.5" />
                  Owner Mode
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchMode('TENANT')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 transition ${
                    activeMode === 'TENANT'
                      ? 'bg-blue-700 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Home className="h-3.5 w-3.5" />
                  Tenant Mode
                </button>
              </div>

              {user.systemRole === 'ADMIN' && (
                <Link
                  to="/admin/verifications"
                  className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 ring-1 ring-amber-200 hover:bg-amber-100"
                >
                  <UserCheck className="h-3.5 w-3.5" />
                  Admin KYC
                </Link>
              )}

              {['MEDIATOR', 'ADMIN'].includes(user.systemRole) && (
                <Link
                  to="/mediator/desk"
                  className="inline-flex items-center gap-1 rounded-lg bg-purple-50 px-2.5 py-1.5 text-xs font-semibold text-purple-800 ring-1 ring-purple-200 hover:bg-purple-100"
                >
                  <Scale className="h-3.5 w-3.5" />
                  Mediator Desk
                </Link>
              )}

              <Link
                to="/profile"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-100"
              >
                <UserCircle2 className="h-4 w-4 text-blue-700" />
                <span className="max-w-[120px] truncate">{user.fullName}</span>
                <span className="rounded-md bg-blue-100 px-1.5 py-0.5 text-[10px] font-bold text-blue-800">
                  {activeBadgeLabel}
                </span>
              </Link>

              <button
                onClick={handleLogout}
                className="flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <LogOut className="h-3.5 w-3.5" />
                Logout
              </button>
            </>
          ) : (
            <Link
              to="/login"
              className="rounded-xl bg-blue-700 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-800"
            >
              Login / Demo Access
            </Link>
          )}
        </div>
      </div>
    </nav>
  );
}
