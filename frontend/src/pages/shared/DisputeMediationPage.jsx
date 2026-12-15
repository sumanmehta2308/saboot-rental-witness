import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Loader2, Maximize2, MessageSquareWarning } from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useCloudinaryUpload } from '../../hooks/useCloudinaryUpload';
import BeforeAfterSlider from '../../components/camera/BeforeAfterSlider';
import GhostCameraCapture from '../../components/camera/GhostCameraCapture';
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
  const [lightbox, setLightbox] = useState({ open: false, url: '', title: '', subtitle: '' });

  // Tenant dispute counter-documentation state keyed by linkedItemId
  const [activeDisputeItemId, setActiveDisputeItemId] = useState(null);
  const [counterDrafts, setCounterDrafts] = useState({});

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

  const { tenancy, inspections, incidents = [], dispute } = workspace;
  const isOwner = String(tenancy.ownerId?._id || tenancy.ownerId) === String(user?.id);
  const isMediatorOrAdmin = ['MEDIATOR', 'ADMIN'].includes(user?.systemRole);
  const isArchived = tenancy.status === 'SETTLED_CLOSED';
  const moveIn = inspections.find((i) => i.type === 'MOVE_IN');
  const moveOut = inspections.find((i) => i.type === 'MOVE_OUT');

  const moveInByItem = new Map((moveIn?.items || []).map((i) => [i.itemId, i]));
  const moveOutByItem = new Map((moveOut?.items || []).map((i) => [i.itemId, i]));

  const selectedMoveInPhoto =
    moveInByItem.get(selectedItemId)?.media?.[0]?.watermarkedUrl ||
    moveInByItem.get(selectedItemId)?.media?.[0]?.rawUrl ||
    null;

  const handleUploadOwnerEvidence = async (file) => {
    if (!file) return;
    try {
      const up = await uploadFile(file, 'dispute');
      setEvidencePhotoUrl(up.rawUrl);
      showToast('Damage proof photo captured & attached', 'success');
    } catch (err) {
      showToast(err.response?.data?.message || 'Upload failed', 'error');
    }
  };

  const handleUploadTenantCounterPhoto = async (itemId, file) => {
    if (!file) return;
    try {
      const up = await uploadFile(file, 'dispute');
      setCounterDrafts((prev) => ({
        ...prev,
        [itemId]: { ...prev[itemId], photoUrl: up.rawUrl },
      }));
      showToast('Counter-evidence photo uploaded', 'success');
    } catch (err) {
      showToast(err.response?.data?.message || 'Upload failed', 'error');
    }
  };

  const addDraftClaim = (e) => {
    e.preventDefault();
    const numericClaim = Number(claimedAmount);
    if (numericClaim > 0 && !evidencePhotoUrl) {
      showToast(
        'Please attach a latest Damage Proof photo (Ghost Camera or upload) for claims above ₹0.',
        'error'
      );
      return;
    }

    setClaimsDraft([
      ...claimsDraft,
      {
        linkedItemId: selectedItemId,
        reason,
        claimedAmount: numericClaim,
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
      showToast('Deduction claims submitted to Tenant with photo proof', 'success');
      load();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to submit claims', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const respondClaim = async (linkedItemId, tenantStatus) => {
    const draft = counterDrafts[linkedItemId] || {};
    if (tenantStatus === 'DISPUTED') {
      if (!String(draft.note || '').trim() || String(draft.note || '').trim().length < 5) {
        showToast('Please explain why you dispute this deduction (min 5 characters).', 'error');
        return;
      }
      if (!draft.photoUrl) {
        showToast(
          'Please capture or upload a counter-evidence photo using Ghost Overlay before disputing.',
          'error'
        );
        return;
      }
    }

    setSubmitting(true);
    try {
      await axiosClient.patch(`/tenancies/${id}/disputes/respond`, {
        responses: [
          {
            linkedItemId,
            tenantStatus,
            ...(tenantStatus === 'DISPUTED'
              ? {
                  tenantCounterNote: draft.note.trim(),
                  tenantEvidencePhotoUrl: draft.photoUrl,
                }
              : {}),
          },
        ],
      });
      setActiveDisputeItemId(null);
      showToast(
        tenantStatus === 'DISPUTED'
          ? 'Dispute & counter-evidence submitted. You can now escalate to Mediator.'
          : 'Claim marked as ACCEPTED',
        'success'
      );
      load();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to respond to claim', 'error');
    } finally {
      setSubmitting(false);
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
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#111827]">
            Before/After Ghost Overlay &amp; Dispute Documentation
          </h1>
          <p className="mt-0.5 text-sm text-gray-600">
            Compare locked Move-In vs Move-Out photos via Slider, Ghost Overlay, or Side-by-Side
            modes.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {isMediatorOrAdmin && (
            <Link
              to="/mediator/desk"
              className="sb-btn-secondary text-xs"
            >
              ← Back to Mediator Desk
            </Link>
          )}
          <Link
            to={`/tenancies/${id}`}
            className="text-sm font-semibold text-[#0F766E] hover:underline"
          >
            ← Back to Workspace
          </Link>
        </div>
      </div>

      {/* Room-wise Move-In vs Move-Out visual comparison with Ghost Overlay */}
      <div className="grid gap-4 sm:grid-cols-2">
        {(moveIn?.items || []).map((mIn) => {
          const mOut = moveOutByItem.get(mIn.itemId);
          return (
            <div key={mIn.itemId} className="sb-card p-4 space-y-2">
              <BeforeAfterSlider
                beforeUrl={mIn.media?.[0]?.watermarkedUrl || mIn.media?.[0]?.rawUrl}
                afterUrl={mOut?.media?.[0]?.watermarkedUrl || mOut?.media?.[0]?.rawUrl}
                label={`${mIn.roomName} — ${mIn.itemName}`}
              />
              <div className="flex flex-wrap justify-between gap-2 text-xs text-gray-600 pt-1">
                <span>Move-In Condition: <strong>{mIn.condition}</strong></span>
                <span>Move-Out Condition: <strong>{mOut?.condition || 'Not Captured'}</strong></span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Owner Deduction Claim Submission with Mandatory Photo + Ghost Camera Overlay */}
      {!isArchived && isOwner && (!dispute || dispute.status === 'NEGOTIATING') && (
        <div className="sb-card p-5 space-y-4">
          <div>
            <h2 className="font-display text-lg font-bold text-gray-900">
              Submit Damage Deduction Claims (Photo Documentation Required)
            </h2>
            <p className="text-xs text-gray-600 mt-0.5">
              Use Ghost Camera Overlay against the locked Move-In photo to capture matching proof of
              damage before sending a claim to the tenant.
            </p>
          </div>

          <form onSubmit={addDraftClaim} className="space-y-4 text-sm">
            <div className="grid gap-3 sm:grid-cols-4 items-end">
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
                  placeholder="e.g. Broken wardrobe hinge or cracked bathroom mirror"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="sb-input"
                />
              </div>
              <div>
                <label className="sb-label">Claimed Deduction (₹)</label>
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
            </div>

            <div className="rounded-xl border border-teal-200 bg-teal-50/40 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wide text-[#0F766E]">
                  Damage Evidence Capture {selectedMoveInPhoto ? '(Ghost Reference Ready)' : ''}
                </span>
                {evidencePhotoUrl && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Damage photo attached
                  </span>
                )}
              </div>

              <GhostCameraCapture
                ghostPhotoUrl={selectedMoveInPhoto}
                onCaptureFile={handleUploadOwnerEvidence}
              />

              {uploading && (
                <p className="text-xs font-medium text-[#0F766E]">
                  Uploading signed damage proof to Cloudinary...
                </p>
              )}

              {evidencePhotoUrl && selectedMoveInPhoto && (
                <BeforeAfterSlider
                  beforeUrl={selectedMoveInPhoto}
                  afterUrl={evidencePhotoUrl}
                  beforeLabel="Move-In Sealed Reference"
                  afterLabel="Owner Damage Proof"
                  label="Preview Alignment Before Submitting"
                  heightClass="h-56"
                  defaultMode="ghost"
                />
              )}
            </div>

            <button className="rounded-lg bg-[#111827] px-5 py-2.5 text-sm font-semibold text-white hover:bg-gray-800">
              + Add Documented Claim to List
            </button>
          </form>

          {claimsDraft.length > 0 && (
            <div className="space-y-2 text-sm border-t border-gray-100 pt-3">
              {claimsDraft.map((c, idx) => (
                <p key={idx} className="rounded-lg bg-gray-50 p-3 border border-gray-200">
                  {c.reason} — <strong>₹{c.claimedAmount}</strong>{' '}
                  {c.evidencePhotoUrl ? '• Damage Proof Photo Attached ✓' : ''}
                </p>
              ))}
              <button disabled={submitting} onClick={submitClaims} className="sb-btn-primary">
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Send Documented Claims to Tenant</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Active Dispute Claims & Counter-Evidence Documentation */}
      {dispute && (
        <div className="sb-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-lg font-bold text-gray-900">
                Deduction Settlement (Pre-agreed Cleaning: ₹{dispute.preAgreedCleaningCharge})
              </h2>
              <StatusBadge status={dispute.status} />
            </div>
            {!isArchived &&
              !isMediatorOrAdmin &&
              dispute.status === 'NEGOTIATING' &&
              !dispute.mediationEscalated && (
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
            const moveOutItem = moveOutByItem.get(claim.linkedItemId);
            const moveInPhoto = refItem?.media?.[0]?.watermarkedUrl || refItem?.media?.[0]?.rawUrl;
            const moveOutPhoto =
              moveOutItem?.media?.[0]?.watermarkedUrl || moveOutItem?.media?.[0]?.rawUrl;
            const latestComparablePhoto =
              claim.tenantEvidencePhotoUrl || claim.evidencePhotoUrl || moveOutPhoto;
            const counterDraft = counterDrafts[claim.linkedItemId] || {};

            return (
              <div
                key={claim.linkedItemId}
                className="space-y-3 rounded-xl border border-gray-200 p-4 text-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-bold text-gray-900">
                    {claim.itemName} — {claim.reason}
                  </p>
                  <StatusBadge status={claim.tenantStatus} />
                </div>

                {/* All visual proof thumbnails for quick inspection */}
                <div className="grid gap-3 sm:grid-cols-3">
                  {moveInPhoto && (
                    <button
                      type="button"
                      onClick={() =>
                        setLightbox({
                          open: true,
                          url: moveInPhoto,
                          title: `Previous (Move-In Sealed) — ${claim.itemName}`,
                          subtitle: `Condition: ${refItem?.condition || 'GOOD'}`,
                        })
                      }
                      className="group relative overflow-hidden rounded-lg border border-emerald-200 text-left"
                    >
                      <img src={moveInPhoto} alt="Move-In Sealed" className="h-28 w-full object-cover" />
                      <span className="absolute left-2 top-2 rounded bg-emerald-900/85 px-2 py-0.5 text-[10px] font-semibold text-white">
                        Move-In (Sealed)
                      </span>
                      <Maximize2 className="absolute bottom-2 right-2 h-4 w-4 text-white drop-shadow" />
                    </button>
                  )}

                  {claim.evidencePhotoUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        setLightbox({
                          open: true,
                          url: claim.evidencePhotoUrl,
                          title: `Owner Damage Claim Proof — ${claim.itemName}`,
                          subtitle: claim.reason,
                        })
                      }
                      className="group relative overflow-hidden rounded-lg border border-amber-200 text-left"
                    >
                      <img
                        src={claim.evidencePhotoUrl}
                        alt={claim.reason}
                        className="h-28 w-full object-cover"
                      />
                      <span className="absolute left-2 top-2 rounded bg-amber-900/85 px-2 py-0.5 text-[10px] font-semibold text-white">
                        Owner Damage Proof
                      </span>
                      <Maximize2 className="absolute bottom-2 right-2 h-4 w-4 text-white drop-shadow" />
                    </button>
                  )}

                  {claim.tenantEvidencePhotoUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        setLightbox({
                          open: true,
                          url: claim.tenantEvidencePhotoUrl,
                          title: `Tenant Counter-Evidence — ${claim.itemName}`,
                          subtitle: claim.tenantCounterNote,
                        })
                      }
                      className="group relative overflow-hidden rounded-lg border border-sky-200 text-left"
                    >
                      <img
                        src={claim.tenantEvidencePhotoUrl}
                        alt="Tenant counter proof"
                        className="h-28 w-full object-cover"
                      />
                      <span className="absolute left-2 top-2 rounded bg-sky-900/85 px-2 py-0.5 text-[10px] font-semibold text-white">
                        Tenant Counter Proof
                      </span>
                      <Maximize2 className="absolute bottom-2 right-2 h-4 w-4 text-white drop-shadow" />
                    </button>
                  )}
                </div>

                {/* Interactive Ghost Overlay / Slider comparing Move-In vs Claim/Counter Proof */}
                {moveInPhoto && latestComparablePhoto && (
                  <BeforeAfterSlider
                    beforeUrl={moveInPhoto}
                    afterUrl={latestComparablePhoto}
                    beforeLabel="Previous (Move-In)"
                    afterLabel={
                      claim.tenantEvidencePhotoUrl
                        ? 'Tenant Counter Proof'
                        : claim.evidencePhotoUrl
                          ? 'Owner Damage Proof'
                          : 'Move-Out Latest'
                    }
                    label={`Dispute Ghost Overlay Comparison — ${claim.itemName}`}
                    heightClass="h-60"
                    defaultMode="ghost"
                  />
                )}

                {claim.tenantCounterNote && (
                  <div className="rounded-lg border border-sky-200 bg-sky-50/60 p-3 text-xs text-sky-950">
                    <p className="font-bold">Tenant Dispute Statement:</p>
                    <p className="mt-0.5">{claim.tenantCounterNote}</p>
                  </div>
                )}

                <FairDeductionMeter
                  fairnessRating={claim.fairnessRating}
                  approxAgeYears={refItem?.approxAgeYears || 0}
                  claimedAmount={claim.claimedAmount}
                />

                {!isArchived &&
                  !isOwner &&
                  !isMediatorOrAdmin &&
                  dispute.status === 'NEGOTIATING' &&
                  claim.tenantStatus === 'PENDING' && (
                    <div className="space-y-3 pt-1">
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => respondClaim(claim.linkedItemId, 'ACCEPTED')}
                          className="rounded-lg bg-emerald-700 px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-emerald-800"
                        >
                          Accept Claim
                        </button>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() =>
                            setActiveDisputeItemId(
                              activeDisputeItemId === claim.linkedItemId ? null : claim.linkedItemId
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-rose-700"
                        >
                          <MessageSquareWarning className="h-4 w-4" />
                          <span>Dispute with Counter-Photo</span>
                        </button>
                      </div>

                      {activeDisputeItemId === claim.linkedItemId && (
                        <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-4 space-y-3">
                          <div className="flex items-start gap-2 text-xs text-rose-900">
                            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                            <p>
                              To dispute this deduction fairly, capture a clear counter-photo using{' '}
                              <strong>Ghost Camera Overlay</strong> aligned with your Move-In proof
                              and explain the actual condition.
                            </p>
                          </div>

                          <div>
                            <label className="sb-label">Your Counter-Explanation</label>
                            <textarea
                              rows={2}
                              placeholder="e.g. Hinge was already loose at Move-In (see Move-In note) or normal wear after 4 years"
                              value={counterDraft.note || ''}
                              onChange={(e) =>
                                setCounterDrafts((prev) => ({
                                  ...prev,
                                  [claim.linkedItemId]: {
                                    ...prev[claim.linkedItemId],
                                    note: e.target.value,
                                  },
                                }))
                              }
                              className="sb-input"
                            />
                          </div>

                          <GhostCameraCapture
                            ghostPhotoUrl={moveInPhoto}
                            onCaptureFile={(file) =>
                              handleUploadTenantCounterPhoto(claim.linkedItemId, file)
                            }
                          />

                          {counterDraft.photoUrl && (
                            <div className="flex items-center gap-3">
                              <img
                                src={counterDraft.photoUrl}
                                alt="Counter proof preview"
                                className="h-16 w-24 rounded-lg border border-gray-200 object-cover"
                              />
                              <span className="text-xs font-semibold text-emerald-700">
                                Counter-evidence photo ready ✓
                              </span>
                            </div>
                          )}

                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setActiveDisputeItemId(null)}
                              className="sb-btn-secondary text-xs"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={submitting || uploading}
                              onClick={() => respondClaim(claim.linkedItemId, 'DISPUTED')}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-60"
                            >
                              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                              <span>Submit Dispute &amp; Counter Documentation</span>
                            </button>
                          </div>
                        </div>
                      )}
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

      {/* Mid-Stay Incidents Context for Transparency */}
      {incidents.length > 0 && (
        <div className="sb-card p-5 space-y-3">
          <h2 className="font-display text-base font-bold text-gray-900">
            Mid-Stay Incident Records ({incidents.length})
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {incidents.map((inc) => (
              <div key={inc._id} className="rounded-xl border border-gray-200 p-3 text-xs space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-gray-900">{inc.title}</span>
                  <StatusBadge status={inc.acknowledgmentStatus} />
                </div>
                <p className="text-gray-600">{inc.description}</p>
                {inc.mediaUrls?.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {inc.mediaUrls.map((url, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() =>
                          setLightbox({
                            open: true,
                            url,
                            title: `Mid-Stay Incident — ${inc.title}`,
                            subtitle: inc.description,
                          })
                        }
                        className="overflow-hidden rounded-lg border border-gray-200"
                      >
                        <img src={url} alt={inc.title} className="h-16 w-24 object-cover" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={escalateConfirmOpen}
        variant="primary"
        title="Escalate Dispute to Free Saboot Mediator?"
        message="Each tenancy allows up to 1 free mediation escalation. A neutral Mediator will review sealed Move-In/Out evidence, Ghost Overlay comparisons, mid-stay incidents, and item depreciation to publish a binding settlement."
        confirmLabel="Escalate to Mediator"
        loading={submitting}
        onConfirm={executeEscalateMediation}
        onClose={() => setEscalateConfirmOpen(false)}
      />

      <EvidenceLightboxModal
        isOpen={lightbox.open}
        onClose={() => setLightbox({ open: false, url: '', title: '', subtitle: '' })}
        url={lightbox.url}
        title={lightbox.title}
        subtitle={lightbox.subtitle}
      />
    </div>
  );
}
