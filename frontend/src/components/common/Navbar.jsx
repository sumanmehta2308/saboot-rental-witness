import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ShieldCheck, ArrowRight, LogOut, SearchCheck, Loader2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export default function Navbar() {
  const { user, activeMode, logout, serverWaking } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const dashboardHref =
    user?.systemRole === 'ADMIN'
      ? '/admin/verifications'
      : user?.systemRole === 'MEDIATOR'
        ? '/mediator/desk'
        : activeMode === 'OWNER'
          ? '/owner/portfolio'
          : '/tenant/dashboard';

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <header className="sticky top-0 z-40 border-b border-gray-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link to="/" className="flex items-center gap-2.5 text-[#111827]">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0F766E] text-white shadow-sm">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div className="leading-tight">
            <span className="font-display text-lg font-extrabold tracking-tight text-[#111827]">
              Saboot
            </span>
            <span className="hidden sm:inline-block ml-2 rounded-md bg-teal-50 px-2 py-0.5 text-xs font-semibold text-[#0F766E]">
              Deposit &amp; Evidence Ledger
            </span>
          </div>
        </Link>

        <nav className="flex items-center gap-2 sm:gap-3">
          {location.pathname === '/' && (
            <a
              href="#how-it-works"
              className="hidden md:inline-flex items-center rounded-lg px-3 py-2 text-sm font-medium text-gray-600 hover:bg-gray-100 hover:text-gray-900"
            >
              How It Works
            </a>
          )}

          <Link
            to="/verify"
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
              location.pathname.startsWith('/verify')
                ? 'bg-teal-50 text-[#0F766E] font-semibold'
                : 'text-gray-700 hover:bg-gray-100 hover:text-gray-900'
            }`}
          >
            <SearchCheck className="h-4 w-4" />
            <span>Verify Seal</span>
          </Link>

          {user ? (
            <>
              <Link to={dashboardHref} className="sb-btn-primary">
                <span>Open Dashboard</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                title="Sign out"
                className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 hover:text-gray-900"
              >
                <LogOut className="h-4 w-4" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            </>
          ) : (
            <>
              <Link
                to="/login"
                className="rounded-lg px-3.5 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-100"
              >
                Sign In
              </Link>
              <Link to="/login" className="sb-btn-primary">
                <span>Launch Demo</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </>
          )}
        </nav>
      </div>

      {serverWaking && (
        <div className="border-t border-amber-200 bg-amber-50 px-4 py-1.5 text-center text-xs font-medium text-amber-900 flex items-center justify-center gap-2">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-700" />
          <span>Waking up cloud backend — the first request after idle takes a few seconds.</span>
        </div>
      )}
    </header>
  );
}
