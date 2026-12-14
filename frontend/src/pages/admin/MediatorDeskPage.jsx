import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import FairDeductionMeter from '../../components/inspection/FairDeductionMeter';
import { PageSkeleton } from '../../components/common/SkeletonLoader';

export default function MediatorDeskPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [queue, setQueue] = useState([]);
  const [decisions, setDecisions] = useState({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);

  const load = async () => {
    try {
      const { data } = await axiosClient.get('/disputes/mediator/queue');
      setQueue(data.disputes);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!user?.id) return;
    load();
  }, [user?.id]);

  const handleResolve = async (disputeId) => {
    const d = decisions[disputeId] || {};
    setBusyId(disputeId);
    try {
      await axiosClient.patch(`/disputes/${disputeId}/resolve`, {
        finalApprovedDeduction: Number(d.amount || 0),
        mediatorDecisionNote:
          d.note || 'Resolved fairly based on Move-In/Out sealed evidence & item age.',
      });
      showToast('Binding settlement published & roommate refunds updated', 'success');
      await load();
    } catch (err) {
      showToast(err.response?.data?.message || 'Resolution failed', 'error');
    } finally {
      setBusyId(null);
    }
  };

  if (loading) return <PageSkeleton />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-extrabold text-[#111827]">
          Saboot Mediator Desk
        </h1>
        <p className="mt-1 text-sm text-gray-600">
          Review escalated deposit deduction disputes using sealed Move-In/Move-Out evidence and
          age-aware fair claim indicators.
        </p>
      </div>

      {queue.length === 0 ? (
        <div className="sb-card p-8 text-center text-sm text-gray-500">
          No escalated disputes in queue.
        </div>
      ) : (
        <div className="space-y-4">
          {queue.map((d) => (
            <div key={d._id} className="sb-card p-6 space-y-4 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-base font-bold text-gray-900">
                    {d.tenancyId?.buildingId?.buildingName} — {d.tenancyId?.unitId?.unitNumber}
                  </p>
                  <p className="text-gray-600">
                    Deposit: ₹{d.tenancyId?.unitId?.securityDepositAmount} • Cleaning Cap: ₹
                    {d.preAgreedCleaningCharge}
                  </p>
                </div>
                <Link
                  to={`/tenancies/${d.tenancyId?._id}/disputes`}
                  className="sb-btn-secondary"
                >
                  Inspect Before/After Photos
                </Link>
              </div>

              {d.claimedDeductions.map((c) => (
                <FairDeductionMeter
                  key={c.linkedItemId}
                  fairnessRating={c.fairnessRating}
                  claimedAmount={c.claimedAmount}
                />
              ))}

              <div className="grid gap-3 pt-2 sm:grid-cols-3">
                <input
                  type="number"
                  min={0}
                  placeholder="Final Approved Deduction (₹)"
                  onChange={(e) =>
                    setDecisions({
                      ...decisions,
                      [d._id]: { ...decisions[d._id], amount: e.target.value },
                    })
                  }
                  className="sb-input"
                />
                <input
                  type="text"
                  placeholder="Mediator decision note"
                  onChange={(e) =>
                    setDecisions({
                      ...decisions,
                      [d._id]: { ...decisions[d._id], note: e.target.value },
                    })
                  }
                  className="sb-input sm:col-span-2"
                />
                <button
                  type="button"
                  disabled={busyId === d._id}
                  onClick={() => handleResolve(d._id)}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-purple-700 py-2.5 text-sm font-semibold text-white hover:bg-purple-800 disabled:opacity-60 sm:col-span-3"
                >
                  {busyId === d._id && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Publish Binding Settlement &amp; Compute Roommate Split</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
