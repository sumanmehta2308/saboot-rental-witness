import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Home, KeyRound } from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import { useAuth } from '../../context/AuthContext';
import VerifiedOwnerBadge from '../../components/common/VerifiedOwnerBadge';
import StatusBadge from '../../components/common/StatusBadge';
import { PageSkeleton } from '../../components/common/SkeletonLoader';

export default function TenantDashboard() {
  const { user } = useAuth();
  const [tenancies, setTenancies] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    axiosClient
      .get('/tenancies?limit=20')
      .then(({ data }) => {
        setTenancies(
          (data.tenancies || []).filter((t) =>
            t.tenants?.some((p) => String(p.userId?._id || p.userId) === String(user?.id))
          )
        );
      })
      .finally(() => setLoading(false));
  }, [user?.id]);

  if (loading) return <PageSkeleton />;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#0F172A]">Tenant Dashboard</h1>
          <p className="text-xs text-slate-600">
            Manage your flat deposit proof, room inspections, mid-stay incidents, and refund OTP.
          </p>
        </div>
        <Link
          to="/tenant/join"
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-800"
        >
          <KeyRound className="h-4 w-4" />
          Join Flat via Invite Code
        </Link>
      </div>

      {tenancies.length === 0 ? (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-8 shadow-sm space-y-4">
          <div className="flex items-center gap-2.5">
            <Home className="h-6 w-6 text-blue-700" />
            <h2 className="text-lg font-bold text-slate-900">3-Step Quick Start for Tenants</h2>
          </div>
          <div className="grid gap-3 sm:grid-cols-3 text-xs">
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="font-bold text-slate-900">1. Get SBT-XXXXXX Invite Code</p>
              <p className="mt-1 text-slate-600">
                Ask your landlord to generate a 48-hour invite code from their Owner Portfolio.
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="font-bold text-slate-900">2. Join Flat &amp; Share Deposit</p>
              <p className="mt-1 text-slate-600">
                Enter the code and declare your personal security deposit share.
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="font-bold text-slate-900">3. Upload UTR &amp; Move-In Photos</p>
              <p className="mt-1 text-slate-600">
                Upload your UPI/Bank transfer screenshot and seal room evidence with SHA-256.
              </p>
            </div>
          </div>
          <Link
            to="/tenant/join"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-800"
          >
            <KeyRound className="h-4 w-4" />
            Join Flat via Invite Code
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {tenancies.map((t) => (
            <div
              key={t._id}
              className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    {t.buildingId?.buildingName} — {t.unitId?.unitNumber}
                  </h2>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span>Owner: {t.ownerId?.fullName}</span>
                    <StatusBadge status={t.status} />
                  </div>
                </div>
                <VerifiedOwnerBadge status={t.ownerId?.ownerVerification?.status} />
              </div>

              <VerifiedOwnerBadge
                status={t.ownerId?.ownerVerification?.status}
                showBannerWhenUnverified={t.ownerId?.ownerVerification?.status !== 'VERIFIED'}
              />

              <div className="flex justify-end">
                <Link
                  to={`/tenancies/${t._id}`}
                  className="rounded-xl bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  Open Flat Workspace →
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
