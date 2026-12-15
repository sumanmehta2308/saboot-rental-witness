import { useEffect, useState } from 'react';
import { History, Loader2, ShieldCheck } from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import StatusBadge from '../../components/common/StatusBadge';
import { PageSkeleton } from '../../components/common/SkeletonLoader';

export default function AdminOwnerVerifyPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [tab, setTab] = useState('PENDING'); // 'PENDING' | 'HISTORY'
  const [list, setList] = useState([]);
  const [history, setHistory] = useState([]);
  const [reasons, setReasons] = useState({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);

  const load = async () => {
    try {
      const [pendingRes, historyRes] = await Promise.all([
        axiosClient.get('/admin/verifications'),
        axiosClient.get('/admin/verifications/history'),
      ]);
      setList(pendingRes.data.verifications || []);
      setHistory(historyRes.data.history || []);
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
      showToast(`Owner verification marked ${decision} & logged in Admin History`, 'success');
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#111827]">
            Admin Owner KYC Verification Panel
          </h1>
          <p className="mt-1 text-sm text-gray-600">
            Inspect owner electricity bills / property tax receipts via 10-minute expiring signed
            URLs and review audit history.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab('PENDING')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              tab === 'PENDING'
                ? 'bg-[#111827] text-white'
                : 'border border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Pending Queue ({list.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('HISTORY')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              tab === 'HISTORY'
                ? 'bg-[#0F766E] text-white'
                : 'border border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            <span>Approval History ({history.length})</span>
          </button>
        </div>
      </div>

      {tab === 'PENDING' ? (
        list.length === 0 ? (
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
                    {busyId === `${owner._id}:VERIFIED` && (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    )}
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
                    {busyId === `${owner._id}:REJECTED` && (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    )}
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : history.length === 0 ? (
        <div className="sb-card p-8 text-center text-sm text-gray-500">
          No Admin verification history recorded yet.
        </div>
      ) : (
        <div className="space-y-3">
          {history.map((entry) => (
            <div key={entry._id} className="sb-card p-4 space-y-2 text-sm">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-gray-900">
                      {entry.metadata?.ownerName || 'Property Owner'}
                    </span>
                    <StatusBadge status={entry.decision} />
                  </div>
                  <p className="text-xs text-gray-600 mt-0.5">
                    Owner Email: {entry.metadata?.ownerEmail || 'N/A'} • Doc:{' '}
                    {entry.metadata?.documentType || 'DOCUMENT'}
                  </p>
                  <p className="text-xs text-gray-700 mt-1">
                    Reviewed by Admin: <strong>{entry.actorName}</strong> ({entry.actorEmail})
                  </p>
                </div>
                <span className="text-xs text-gray-500">
                  {new Date(entry.createdAt).toLocaleString()}
                </span>
              </div>
              {entry.metadata?.rejectionReason && (
                <p className="rounded-lg bg-rose-50 px-3 py-1.5 text-xs text-rose-800 border border-rose-200">
                  Rejection Reason: {entry.metadata.rejectionReason}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
