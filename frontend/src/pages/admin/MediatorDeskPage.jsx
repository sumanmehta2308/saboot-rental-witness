import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import axiosClient from '../../api/axiosClient';
import { useToast } from '../../context/ToastContext';
import FairDeductionMeter from '../../components/inspection/FairDeductionMeter';
import { PageSkeleton } from '../../components/common/SkeletonLoader';

export default function MediatorDeskPage() {
  const { showToast } = useToast();
  const [queue, setQueue] = useState([]);
  const [decisions, setDecisions] = useState({});
  const [loading, setLoading] = useState(true);

  const load = async () => {
    try {
      const { data } = await axiosClient.get('/disputes/mediator/queue');
      setQueue(data.disputes);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleResolve = async (disputeId) => {
    const d = decisions[disputeId] || {};
    await axiosClient.patch(`/disputes/${disputeId}/resolve`, {
      finalApprovedDeduction: Number(d.amount || 0),
      mediatorDecisionNote:
        d.note || 'Resolved fairly based on Move-In/Out sealed evidence & item age.',
    });
    showToast('Binding settlement published & roommate refunds updated', 'success');
    load();
  };

  if (loading) return <PageSkeleton />;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 space-y-5">
      <h1 className="text-2xl font-bold text-[#0F172A]">Saboot Mediator Desk (Free MVP)</h1>

      {queue.length === 0 ? (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-8 text-center text-sm text-slate-500 shadow-sm">
          No escalated disputes in queue.
        </div>
      ) : (
        <div className="space-y-4">
          {queue.map((d) => (
            <div
              key={d._id}
              className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm space-y-3 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-slate-900">
                    {d.tenancyId?.buildingId?.buildingName} — {d.tenancyId?.unitId?.unitNumber}
                  </p>
                  <p className="text-slate-600">
                    Deposit: ₹{d.tenancyId?.unitId?.securityDepositAmount} • Cleaning Cap: ₹
                    {d.preAgreedCleaningCharge}
                  </p>
                </div>
                <Link
                  to={`/tenancies/${d.tenancyId?._id}/disputes`}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 font-semibold text-slate-800 hover:bg-slate-50"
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

              <div className="grid gap-2 pt-2 sm:grid-cols-3">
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
                  className="rounded-lg border border-slate-300 px-3 py-2"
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
                  className="rounded-lg border border-slate-300 px-3 py-2 sm:col-span-2"
                />
                <button
                  onClick={() => handleResolve(d._id)}
                  className="rounded-xl bg-purple-700 py-2 font-semibold text-white hover:bg-purple-800 sm:col-span-3"
                >
                  Publish Binding Settlement &amp; Compute Roommate Split
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
