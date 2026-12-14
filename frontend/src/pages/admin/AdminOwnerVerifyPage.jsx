import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { PageSkeleton } from '../../components/common/SkeletonLoader';

export default function AdminOwnerVerifyPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [list, setList] = useState([]);
  const [reasons, setReasons] = useState({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);

  const load = async () => {
    try {
      const { data } = await axiosClient.get('/admin/verifications');
      setList(data.verifications);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!user?.id) return;
    load();
  }, [user?.id]);

  const handleDecision = async (userId, decision) => {
    setBusyId(`${userId}:${decision}`);
    try {
      await axiosClient.patch(`/admin/verifications/${userId}`, {
        decision,
        rejectionReason: reasons[userId] || '',
      });
      showToast(`Owner verification marked ${decision}`, 'success');
      await load();
    } catch (err) {
      showToast(err.response?.data?.message || 'Verification action failed', 'error');
    } finally {
      setBusyId(null);
    }
  };

  if (loading) return <PageSkeleton />;

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-extrabold text-[#111827]">
          Admin Owner KYC Verification Panel
        </h1>
        <p className="mt-1 text-sm text-gray-600">
          Inspect owner electricity bills / property tax receipts via 10-minute expiring signed URLs.
        </p>
      </div>

      {list.length === 0 ? (
        <div className="sb-card p-8 text-center text-sm text-gray-500">
          No pending KYC verifications.
        </div>
      ) : (
        <div className="space-y-4">
          {list.map((owner) => (
            <div key={owner._id} className="sb-card p-5 space-y-4 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-base font-bold text-gray-900">{owner.fullName}</p>
                  <p className="text-gray-600">
                    {owner.email} • {owner.phone} • Doc: {owner.ownerVerification?.documentType}
                  </p>
                </div>
                {owner.signedDocumentUrl && (
                  <a
                    href={owner.signedDocumentUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-lg bg-[#111827] px-3.5 py-2 text-sm font-semibold text-white hover:bg-gray-800"
                  >
                    View Private Document (10m URL)
                  </a>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={busyId !== null}
                  onClick={() => handleDecision(owner._id, 'VERIFIED')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
                >
                  {busyId === `${owner._id}:VERIFIED` && <Loader2 className="h-4 w-4 animate-spin" />}
                  Approve (Verified Owner ✓)
                </button>
                <input
                  type="text"
                  placeholder="Rejection reason (if rejecting)"
                  value={reasons[owner._id] || ''}
                  onChange={(e) => setReasons({ ...reasons, [owner._id]: e.target.value })}
                  className="sb-input flex-1"
                />
                <button
                  type="button"
                  disabled={busyId !== null}
                  onClick={() => handleDecision(owner._id, 'REJECTED')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                >
                  {busyId === `${owner._id}:REJECTED` && <Loader2 className="h-4 w-4 animate-spin" />}
                  Reject
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
