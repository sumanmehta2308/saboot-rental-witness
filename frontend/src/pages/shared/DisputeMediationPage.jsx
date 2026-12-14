import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Camera, Loader2 } from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useCloudinaryUpload } from '../../hooks/useCloudinaryUpload';
import BeforeAfterSlider from '../../components/camera/BeforeAfterSlider';
import FairDeductionMeter from '../../components/inspection/FairDeductionMeter';
import StatusBadge from '../../components/common/StatusBadge';
import ConfirmModal from '../../components/common/ConfirmModal';
import EvidenceLightboxModal from '../../components/common/EvidenceLightboxModal';
import { PageSkeleton } from '../../components/common/SkeletonLoader';

export default function DisputeMediationPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const { showToast } = useToast();
  const { uploadFile, uploading } = useCloudinaryUpload();

  const [workspace, setWorkspace] = useState(null);
  const [selectedItemId, setSelectedItemId] = useState('');
  const [reason, setReason] = useState('');
  const [claimedAmount, setClaimedAmount] = useState('');
  const [evidencePhotoUrl, setEvidencePhotoUrl] = useState('');
  const [claimsDraft, setClaimsDraft] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [escalateConfirmOpen, setEscalateConfirmOpen] = useState(false);
  const [lightbox, setLightbox] = useState({ open: false, url: '', title: '' });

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
  const isArchived = tenancy.status === 'SETTLED_CLOSED';
  const moveIn = inspections.find((i) => i.type === 'MOVE_IN');
  const moveOut = inspections.find((i) => i.type === 'MOVE_OUT');

  const moveInByItem = new Map((moveIn?.items || []).map((i) => [i.itemId, i]));
  const moveOutByItem = new Map((moveOut?.items || []).map((i) => [i.itemId, i]));

  const handleUploadEvidence = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const up = await uploadFile(file, 'dispute');
      setEvidencePhotoUrl(up.rawUrl);
      showToast('Damage photo attached', 'success');
    } catch (err) {
      showToast(err.response?.data?.message || 'Upload failed', 'error');
    }
  };

  const addDraftClaim = (e) => {
    e.preventDefault();
    setClaimsDraft([
      ...claimsDraft,
      {
        linkedItemId: selectedItemId,
        reason,
        claimedAmount: Number(claimedAmount),
        ...(evidencePhotoUrl ? { evidencePhotoUrl } : {}),
      },
    ]);
    setReason('');
    setClaimedAmount('');
    setEvidencePhotoUrl('');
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
    try {
      await axiosClient.patch(`/tenancies/${id}/disputes/respond`, {
        responses: [{ linkedItemId, tenantStatus }],
      });
      showToast(`Claim marked as ${tenantStatus}`, 'success');
      load();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to respond to claim', 'error');
    }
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
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="font-display text-2xl font-extrabold text-[#111827]">
          Before/After Comparison &amp; Deductions
        </h1>
        <Link
          to={`/tenancies/${id}`}
          className="text-sm font-semibold text-[#0F766E] hover:underline"
        >
          ← Back to Workspace
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {(moveIn?.items || []).map((mIn) => {
          const mOut = moveOutByItem.get(mIn.itemId);
          return (
            <div key={mIn.itemId} className="sb-card p-4">
              <BeforeAfterSlider
                beforeUrl={mIn.media?.[0]?.watermarkedUrl || mIn.media?.[0]?.rawUrl}
                afterUrl={mOut?.media?.[0]?.watermarkedUrl || mOut?.media?.[0]?.rawUrl}
                label={`${mIn.roomName} — ${mIn.itemName}`}
              />
            </div>
          );
        })}
      </div>

      {!isArchived && isOwner && (!dispute || dispute.status === 'NEGOTIATING') && (
        <div className="sb-card p-5 space-y-4">
          <h2 className="font-display text-lg font-bold text-gray-900">
            Submit Damage Deduction Claims
          </h2>
          <form onSubmit={addDraftClaim} className="grid gap-3 text-sm sm:grid-cols-5 items-end">
            <div>
              <label className="sb-label">Affected Item</label>
              <select
                value={selectedItemId}
                onChange={(e) => setSelectedItemId(e.target.value)}
                className="sb-input"
              >
                {(moveIn?.items || []).map((i) => (
                  <option key={i.itemId} value={i.itemId}>
                    {i.roomName} — {i.itemName}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="sb-label">Damage Reason</label>
              <input
                required
                placeholder="e.g. Broken wardrobe hinge"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="sb-input"
              />
            </div>
            <div>
              <label className="sb-label">Claimed (₹)</label>
              <input
                type="number"
                min={0}
                required
                placeholder="e.g. 500"
                value={claimedAmount}
                onChange={(e) => setClaimedAmount(e.target.value)}
                className="sb-input"
              />
            </div>
            <div>
              <label className="sb-label">Damage Photo</label>
              <label className="sb-btn-secondary w-full cursor-pointer py-2 text-xs">
                <Camera className="h-3.5 w-3.5 text-[#0F766E]" />
                <span>{evidencePhotoUrl ? 'Attached ✓' : uploading ? 'Uploading...' : 'Attach'}</span>
                <input type="file" accept="image/*" onChange={handleUploadEvidence} className="hidden" />
              </label>
            </div>
            <button className="rounded-lg bg-[#111827] py-2 text-sm font-semibold text-white hover:bg-gray-800 sm:col-span-5">
              + Add Claim to List
            </button>
          </form>

          {claimsDraft.length > 0 && (
            <div className="space-y-2 text-sm">
              {claimsDraft.map((c, idx) => (
                <p key={idx} className="rounded-lg bg-gray-50 p-3 border border-gray-200">
                  {c.reason} — <strong>₹{c.claimedAmount}</strong>{' '}
                  {c.evidencePhotoUrl ? '• Photo attached ✓' : ''}
                </p>
              ))}
              <button disabled={submitting} onClick={submitClaims} className="sb-btn-primary">
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Send Claims to Tenant</span>
              </button>
            </div>
          )}
        </div>
      )}

      {dispute && (
        <div className="sb-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-lg font-bold text-gray-900">
                Deduction Settlement (Pre-agreed Cleaning: ₹{dispute.preAgreedCleaningCharge})
              </h2>
              <StatusBadge status={dispute.status} />
            </div>
            {!isArchived && dispute.status === 'NEGOTIATING' && !dispute.mediationEscalated && (
              <button
                onClick={() => setEscalateConfirmOpen(true)}
                className="rounded-lg bg-purple-700 px-3.5 py-2 text-sm font-semibold text-white hover:bg-purple-800"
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
                className="space-y-2.5 rounded-xl border border-gray-200 p-4 text-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-bold text-gray-900">
                    {claim.itemName} — {claim.reason}
                  </p>
                  <StatusBadge status={claim.tenantStatus} />
                </div>
                {claim.evidencePhotoUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      setLightbox({
                        open: true,
                        url: claim.evidencePhotoUrl,
                        title: `Damage Proof — ${claim.itemName}`,
                        subtitle: claim.reason,
                      })
                    }
                    className="inline-block rounded-lg border border-gray-200 overflow-hidden hover:opacity-90"
                  >
                    <img
                      src={claim.evidencePhotoUrl}
                      alt={claim.reason}
                      className="h-24 w-36 object-cover"
                    />
                  </button>
                )}
                <FairDeductionMeter
                  fairnessRating={claim.fairnessRating}
                  approxAgeYears={refItem?.approxAgeYears || 0}
                  claimedAmount={claim.claimedAmount}
                />
                {!isArchived &&
                  !isOwner &&
                  dispute.status === 'NEGOTIATING' &&
                  claim.tenantStatus === 'PENDING' && (
                    <div className="flex gap-2">
                      <button
                        onClick={() => respondClaim(claim.linkedItemId, 'ACCEPTED')}
                        className="rounded-lg bg-emerald-700 px-3.5 py-1.5 text-sm font-semibold text-white"
                      >
                        Accept
                      </button>
                      <button
                        onClick={() => respondClaim(claim.linkedItemId, 'DISPUTED')}
                        className="rounded-lg bg-rose-600 px-3.5 py-1.5 text-sm font-semibold text-white"
                      >
                        Dispute
                      </button>
                    </div>
                  )}
              </div>
            );
          })}

          {dispute.status === 'RESOLVED' && (
            <div className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-950 border border-emerald-200">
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

      <EvidenceLightboxModal
        isOpen={lightbox.open}
        onClose={() => setLightbox({ open: false, url: '', title: '' })}
        url={lightbox.url}
        title={lightbox.title}
        subtitle={lightbox.subtitle}
      />
    </div>
  );
}
