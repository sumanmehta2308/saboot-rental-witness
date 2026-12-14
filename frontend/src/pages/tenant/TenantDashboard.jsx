import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Home, KeyRound, ArrowRight, Archive } from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import { useAuth } from '../../context/AuthContext';
import VerifiedOwnerBadge from '../../components/common/VerifiedOwnerBadge';
import StatusBadge from '../../components/common/StatusBadge';
import { PageSkeleton } from '../../components/common/SkeletonLoader';

export default function TenantDashboard() {
  const { user } = useAuth();
  const [tenancies, setTenancies] = useState([]);
  const [tab, setTab] = useState('ACTIVE'); // ACTIVE | HISTORY
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    axiosClient
      .get('/tenancies?limit=50')
      .then(({ data }) => {
        if (!active) return;
        setTenancies(
          (data.tenancies || []).filter((t) =>
            t.tenants?.some((p) => String(p.userId?._id || p.userId) === String(user.id))
          )
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user?.id]);

  if (loading) return <PageSkeleton />;

  const activeTenancies = tenancies.filter((t) => t.status !== 'SETTLED_CLOSED');
  const pastTenancies = tenancies.filter((t) => t.status === 'SETTLED_CLOSED');
  const visibleTenancies = tab === 'HISTORY' ? pastTenancies : activeTenancies;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#111827]">
            Tenant Dashboard
          </h1>
          <p className="mt-1 text-sm text-gray-600">
            Manage your flat deposit proof, Move-In / Move-Out inspections, incidents, and refund
            settlement.
          </p>
        </div>
        <Link to="/tenant/join" className="sb-btn-primary">
          <KeyRound className="h-4 w-4" />
          <span>Join Flat via Invite Code</span>
        </Link>
      </div>

      {tenancies.length > 0 && (
        <div className="flex gap-2 border-b border-gray-200 pb-3">
          <button
            type="button"
            onClick={() => setTab('ACTIVE')}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
              tab === 'ACTIVE'
                ? 'bg-[#0F766E] text-white'
                : 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-50'
            }`}
          >
            Active Tenancies ({activeTenancies.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('HISTORY')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
              tab === 'HISTORY'
                ? 'bg-[#111827] text-white'
                : 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-50'
            }`}
          >
            <Archive className="h-3.5 w-3.5" />
            <span>Move-Out History ({pastTenancies.length})</span>
          </button>
        </div>
      )}

      {tenancies.length === 0 ? (
        <div className="sb-card p-6 space-y-4">
          <div className="flex items-center gap-3">
            <Home className="h-5 w-5 text-[#0F766E]" />
            <h2 className="font-display text-lg font-bold text-gray-900">
              3-Step Quick Start for Tenants
            </h2>
          </div>
          <div className="grid gap-3 sm:grid-cols-3 text-sm">
            <div className="rounded-xl border border-gray-200 bg-gray-50 p-3.5">
              <p className="font-bold text-gray-900">1. Get SBT-XXXXXX Invite Code</p>
              <p className="mt-1 text-gray-600">
                Ask your landlord to generate a 48-hour invite code from their Owner Portfolio.
              </p>
            </div>
            <div className="rounded-xl border border-gray-200 bg-gray-50 p-3.5">
              <p className="font-bold text-gray-900">2. Join Flat &amp; Share Deposit</p>
              <p className="mt-1 text-gray-600">
                Enter the code and declare your personal security deposit share.
              </p>
            </div>
            <div className="rounded-xl border border-gray-200 bg-gray-50 p-3.5">
              <p className="font-bold text-gray-900">3. Upload UTR &amp; Move-In Photos</p>
              <p className="mt-1 text-gray-600">
                Upload your UPI/Bank transfer screenshot and seal room evidence with SHA-256.
              </p>
            </div>
          </div>
          <Link to="/tenant/join" className="sb-btn-primary">
            <KeyRound className="h-4 w-4" />
            <span>Join Flat via Invite Code</span>
          </Link>
        </div>
      ) : visibleTenancies.length === 0 ? (
        <div className="sb-card p-6 text-center text-sm text-gray-500">
          {tab === 'HISTORY'
            ? 'No settled Move-Out records in your history yet.'
            : 'No active tenancies right now. Join a flat using an owner invite code.'}
        </div>
      ) : (
        <div className="space-y-4">
          {visibleTenancies.map((t) => (
            <div key={t._id} className="sb-card p-5 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-gray-900">
                    {t.buildingId?.buildingName} — {t.unitId?.unitNumber}
                  </h2>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-gray-600">
                    <span>Owner: {t.ownerId?.fullName}</span>
                    <StatusBadge status={t.status} />
                  </div>
                </div>
                <VerifiedOwnerBadge status={t.ownerId?.ownerVerification?.status} />
              </div>

              {t.ownerId?.ownerVerification?.status !== 'VERIFIED' && (
                <VerifiedOwnerBadge
                  status={t.ownerId?.ownerVerification?.status}
                  showBannerWhenUnverified
                />
              )}

              <div className="flex justify-end">
                <Link
                  to={`/tenancies/${t._id}`}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#111827] px-4 py-2 text-sm font-semibold text-white hover:bg-gray-800"
                >
                  <span>
                    {t.status === 'SETTLED_CLOSED'
                      ? 'View Settled Archive'
                      : t.status === 'ACTIVE_STAY'
                        ? 'Open Workspace / Move-Out'
                        : 'Open Flat Workspace'}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
