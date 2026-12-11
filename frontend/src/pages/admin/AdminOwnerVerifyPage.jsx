import { useEffect, useState } from 'react';
import axiosClient from '../../api/axiosClient';
import { useToast } from '../../context/ToastContext';
import { PageSkeleton } from '../../components/common/SkeletonLoader';

export default function AdminOwnerVerifyPage() {
  const { showToast } = useToast();
  const [list, setList] = useState([]);
  const [reasons, setReasons] = useState({});
  const [loading, setLoading] = useState(true);

  const load = async () => {
    try {
      const { data } = await axiosClient.get('/admin/verifications');
      setList(data.verifications);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleDecision = async (userId, decision) => {
    await axiosClient.patch(`/admin/verifications/${userId}`, {
      decision,
      rejectionReason: reasons[userId] || '',
    });
    showToast(`Owner verification marked ${decision}`, 'success');
    load();
  };

  if (loading) return <PageSkeleton />;

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-[#0F172A]">Admin Owner KYC Verification Panel</h1>
        <p className="text-xs text-slate-600">
          Inspect owner electricity bills / property tax receipts via 10-minute expiring signed URLs.
        </p>
      </div>

      {list.length === 0 ? (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-8 text-center text-sm text-slate-500 shadow-sm">
          No pending KYC verifications.
        </div>
      ) : (
        <div className="space-y-4">
          {list.map((owner) => (
            <div
              key={owner._id}
              className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm space-y-3 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-slate-900">{owner.fullName}</p>
                  <p className="text-slate-600">
                    {owner.email} • {owner.phone} • Doc: {owner.ownerVerification?.documentType}
                  </p>
                </div>
                {owner.signedDocumentUrl && (
                  <a
                    href={owner.signedDocumentUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-lg bg-[#0F172A] px-3 py-1.5 font-semibold text-white"
                  >
                    View Private Document (10m URL)
                  </a>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => handleDecision(owner._id, 'VERIFIED')}
                  className="rounded-lg bg-emerald-600 px-4 py-1.5 font-semibold text-white hover:bg-emerald-700"
                >
                  Approve (Verified Owner ✓)
                </button>
                <input
                  type="text"
                  placeholder="Rejection reason (if rejecting)"
                  value={reasons[owner._id] || ''}
                  onChange={(e) => setReasons({ ...reasons, [owner._id]: e.target.value })}
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5"
                />
                <button
                  onClick={() => handleDecision(owner._id, 'REJECTED')}
                  className="rounded-lg bg-rose-600 px-4 py-1.5 font-semibold text-white hover:bg-rose-700"
                >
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
