import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import BeforeAfterSlider from '../../components/camera/BeforeAfterSlider';
import FairDeductionMeter from '../../components/inspection/FairDeductionMeter';
import StatusBadge from '../../components/common/StatusBadge';
import ConfirmModal from '../../components/common/ConfirmModal';
import { PageSkeleton } from '../../components/common/SkeletonLoader';

export default function DisputeMediationPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [workspace, setWorkspace] = useState(null);
  const [selectedItemId, setSelectedItemId] = useState('');
  const [reason, setReason] = useState('');
  const [claimedAmount, setClaimedAmount] = useState('');
  const [claimsDraft, setClaimsDraft] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [escalateConfirmOpen, setEscalateConfirmOpen] = useState(false);

  const load = async () => {
    try {
      const { data } = await axiosClient.get(`/tenancies/${id}`);
      setWorkspace(data);
      const firstItem = data.inspections?.[0]?.items?.[0]?.itemId || '';
      if (!selectedItemId && firstItem) setSelectedItemId(firstItem);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [id]);

  if (loading || !workspace) return <PageSkeleton />;

  const { tenancy, inspections, dispute } = workspace;
  const isOwner = String(tenancy.ownerId?._id || tenancy.ownerId) === String(user?.id);
  const moveIn = inspections.find((i) => i.type === 'MOVE_IN');
  const moveOut = inspections.find((i) => i.type === 'MOVE_OUT');

  const moveInByItem = new Map((moveIn?.items || []).map((i) => [i.itemId, i]));
  const moveOutByItem = new Map((moveOut?.items || []).map((i) => [i.itemId, i]));

  const addDraftClaim = (e) => {
    e.preventDefault();
    setClaimsDraft([
      ...claimsDraft,
      { linkedItemId: selectedItemId, reason, claimedAmount: Number(claimedAmount) },
    ]);
    setReason('');
    setClaimedAmount('');
  };

  const submitClaims = async () => {
    setSubmitting(true);
    try {
      await axiosClient.post(`/tenancies/${id}/disputes/claims`, {
        claimedDeductions: claimsDraft,
      });
      setClaimsDraft([]);
      showToast('Deduction claims submitted to Tenant', 'success');
      load();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to submit claims', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const respondClaim = async (linkedItemId, tenantStatus) => {
    await axiosClient.patch(`/tenancies/${id}/disputes/respond`, {
      responses: [{ linkedItemId, tenantStatus }],
    });
    showToast(`Claim marked as ${tenantStatus}`, 'success');
    load();
  };

  const executeEscalateMediation = async () => {
    setSubmitting(true);
    try {
      await axiosClient.post(`/disputes/${dispute._id}/escalate`);
      setEscalateConfirmOpen(false);
      showToast('Case escalated to Free Saboot Mediator Desk', 'info');
      load();
    } catch (err) {
      showToast(err.response?.data?.message || 'Escalation failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold text-[#0F172A]">
          Before/After Comparison &amp; Deductions
        </h1>
        <Link to={`/tenancies/${id}`} className="text-xs font-semibold text-blue-700 hover:underline">
          ← Back to Workspace
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {(moveIn?.items || []).map((mIn) => {
          const mOut = moveOutByItem.get(mIn.itemId);
          return (
            <div
              key={mIn.itemId}
              className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm"
            >
              <BeforeAfterSlider
                beforeUrl={mIn.media?.[0]?.watermarkedUrl || mIn.media?.[0]?.rawUrl}
                afterUrl={mOut?.media?.[0]?.watermarkedUrl || mOut?.media?.[0]?.rawUrl}
                label={`${mIn.roomName} — ${mIn.itemName}`}
              />
            </div>
          );
        })}
      </div>

      
      {isOwner && (!dispute || dispute.status === 'NEGOTIATING') && (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm space-y-4">
          <h2 className="text-base font-bold text-slate-900">Submit Damage Deduction Claims</h2>
          <form onSubmit={addDraftClaim} className="grid gap-3 text-xs sm:grid-cols-4 items-end">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700">
                Affected Item
              </label>
              <select
                value={selectedItemId}
                onChange={(e) => setSelectedItemId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-2.5 py-2"
              >
                {(moveIn?.items || []).map((i) => (
                  <option key={i.itemId} value={i.itemId}>
                    {i.roomName} — {i.itemName}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-700">
                Damage Reason
              </label>
              <input
                required
                placeholder="e.g. Broken wardrobe hinge"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700">
                Claimed Deduction (₹)
              </label>
              <input
                type="number"
                min={0}
                required
                placeholder="e.g. 500"
                value={claimedAmount}
                onChange={(e) => setClaimedAmount(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>
            <button className="rounded-xl bg-[#0F172A] py-2.5 font-semibold text-white sm:col-span-4">
              + Add Claim to List
            </button>
          </form>

          {claimsDraft.length > 0 && (
            <div className="space-y-2 text-xs">
              {claimsDraft.map((c, idx) => (
                <p key={idx} className="rounded-lg bg-slate-50 p-2.5">
                  {c.reason} — ₹{c.claimedAmount}
                </p>
              ))}
              <button
                disabled={submitting}
                onClick={submitClaims}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-4 py-2 font-semibold text-white disabled:opacity-60"
              >
                {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Send Claims to Tenant
              </button>
            </div>
          )}
        </div>
      )}

      
      {dispute && (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-slate-900">
                Deduction Settlement (Pre-agreed Cleaning: ₹{dispute.preAgreedCleaningCharge})
              </h2>
              <StatusBadge status={dispute.status} />
            </div>
            {dispute.status === 'NEGOTIATING' && !dispute.mediationEscalated && (
              <button
                onClick={() => setEscalateConfirmOpen(true)}
                className="rounded-xl bg-purple-700 px-4 py-2 text-xs font-semibold text-white hover:bg-purple-800"
              >
                Escalate to Free Saboot Mediator
              </button>
            )}
          </div>

          {dispute.claimedDeductions.map((claim) => {
            const refItem = moveInByItem.get(claim.linkedItemId);
            return (
              <div
                key={claim.linkedItemId}
                className="space-y-2 rounded-xl border border-slate-200 p-4 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-bold text-slate-900">
                    {claim.itemName} — {claim.reason}
                  </p>
                  <StatusBadge status={claim.tenantStatus} />
                </div>
                <FairDeductionMeter
                  fairnessRating={claim.fairnessRating}
                  approxAgeYears={refItem?.approxAgeYears || 0}
                  claimedAmount={claim.claimedAmount}
                />
                {!isOwner &&
                  dispute.status === 'NEGOTIATING' &&
                  claim.tenantStatus === 'PENDING' && (
                    <div className="flex gap-2">
                      <button
                        onClick={() => respondClaim(claim.linkedItemId, 'ACCEPTED')}
                        className="rounded-lg bg-emerald-600 px-3 py-1 font-semibold text-white"
                      >
                        Accept
                      </button>
                      <button
                        onClick={() => respondClaim(claim.linkedItemId, 'DISPUTED')}
                        className="rounded-lg bg-rose-600 px-3 py-1 font-semibold text-white"
                      >
                        Dispute
                      </button>
                    </div>
                  )}
              </div>
            );
          })}

          {dispute.status === 'RESOLVED' && (
            <div className="rounded-xl bg-emerald-50 p-4 text-xs text-emerald-900">
              <p className="font-bold">Final Approved Deduction: ₹{dispute.finalApprovedDeduction}</p>
              {dispute.mediatorDecisionNote && (
                <p className="mt-1">Mediator Note: {dispute.mediatorDecisionNote}</p>
              )}
            </div>
          )}
        </div>
      )}

      <ConfirmModal
        isOpen={escalateConfirmOpen}
        variant="primary"
        title="Escalate Dispute to Free Saboot Mediator?"
        message="Each tenancy allows up to 1 free mediation escalation. A neutral Mediator will review sealed Move-In/Out evidence, mid-stay incidents, and item depreciation to publish a binding settlement."
        confirmLabel="Escalate to Mediator"
        loading={submitting}
        onConfirm={executeEscalateMediation}
        onClose={() => setEscalateConfirmOpen(false)}
      />
    </div>
  );
}
