import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Calculator,
  CheckCircle2,
  Camera,
  Loader2,
  KeyRound,
  Archive,
  Scale,
  Download,
  RefreshCw,
} from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import { useToast } from '../../context/ToastContext';
import { useCloudinaryUpload } from '../../hooks/useCloudinaryUpload';
import StatusBadge from '../common/StatusBadge';

function computeClientSplits(totalDeposit, totalDeduction, tenants = []) {
  const capped = Math.min(Math.max(0, totalDeduction), totalDeposit);
  const netPool = Math.max(0, totalDeposit - capped);

  const sharesSum = tenants.reduce((s, t) => s + Number(t.depositShareAmount || 0), 0);
  if (sharesSum <= 0 || tenants.length === 0) return [];

  let allocatedDeduction = 0;
  const rows = tenants.map((t, idx) => {
    const uid = String(t.userId?._id || t.userId);
    const share = Number(t.depositShareAmount || 0);
    const rawDed = (capped * share) / sharesSum;
    const ded = idx === 0 ? 0 : Math.floor(rawDed);
    allocatedDeduction += ded;
    return {
      uid,
      name: t.userId?.fullName || 'Roommate',
      isPrimary: Boolean(t.isPrimary),
      share,
      deductionShare: ded,
      refundableAmount: Math.max(0, share - ded),
      refundStatus: t.refundRecord?.status || 'NOT_INITIATED',
      utrNumber: t.refundRecord?.utrNumber || null,
    };
  });

  if (rows.length > 0) {
    const primaryDed = Math.max(0, capped - allocatedDeduction);
    rows[0].deductionShare = primaryDed;
    rows[0].refundableAmount = Math.max(0, rows[0].share - primaryDed);
  }

  return rows;
}

export default function SettlementCalculatorCard({
  tenancy,
  moveIn,
  dispute,
  isOwner,
  currentUserId,
  onWorkspaceUpdated,
  onOpenRefundOtpModal,
}) {
  const { showToast } = useToast();
  const { uploadFile, uploading } = useCloudinaryUpload();

  const [showDamageForm, setShowDamageForm] = useState(false);
  const [damageItemId, setDamageItemId] = useState(moveIn?.items?.[0]?.itemId || '');
  const [damageReason, setDamageReason] = useState('');
  const [damageAmount, setDamageAmount] = useState('');
  const [damagePhotoUrl, setDamagePhotoUrl] = useState('');
  const [submittingDamage, setSubmittingDamage] = useState(false);

  const [refundInputs, setRefundInputs] = useState({});
  const [busyUid, setBusyUid] = useState(null);
  const [downloadingReceipt, setDownloadingReceipt] = useState(false);

  if (
    !['MOVEOUT_NOTICE_GIVEN', 'DISPUTE_OPEN', 'SETTLED_CLOSED'].includes(tenancy?.status)
  ) {
    return null;
  }

  const totalDeposit = Number(tenancy.unitId?.securityDepositAmount || 0);
  const cleaningCharge = Number(tenancy.unitId?.preAgreedCleaningCharge || 0);

  let damageDeduction = 0;
  if (dispute) {
    if (dispute.status === 'RESOLVED') {
      damageDeduction = Math.max(0, Number(dispute.finalApprovedDeduction || 0) - cleaningCharge);
    } else {
      damageDeduction = (dispute.claimedDeductions || []).reduce(
        (sum, c) => sum + Number(c.claimedAmount || 0),
        0
      );
    }
  }

  const totalDeduction = Math.min(totalDeposit, cleaningCharge + damageDeduction);
  const netRefundable = Math.max(0, totalDeposit - totalDeduction);
  const splits = computeClientSplits(totalDeposit, totalDeduction, tenancy.tenants);

  const disputeBlockingRefund = dispute && dispute.status !== 'RESOLVED';
  const isArchived = tenancy.status === 'SETTLED_CLOSED';

  const handleDamagePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const up = await uploadFile(file, 'dispute');
      setDamagePhotoUrl(up.rawUrl);
      showToast('Damage evidence photo uploaded', 'success');
    } catch (err) {
      showToast(err.response?.data?.message || 'Photo upload failed', 'error');
    }
  };

  const handleAddDamageDeduction = async (e) => {
    e.preventDefault();
    if (!damagePhotoUrl) {
      showToast('Damage deduction requires supporting photo proof', 'error');
      return;
    }
    setSubmittingDamage(true);
    try {
      await axiosClient.post(`/tenancies/${tenancy._id}/disputes/claims`, {
        claimedDeductions: [
          {
            linkedItemId: damageItemId || moveIn?.items?.[0]?.itemId || 'general',
            reason: damageReason.trim(),
            evidencePhotoUrl: damagePhotoUrl,
            claimedAmount: Number(damageAmount),
          },
        ],
      });
      setShowDamageForm(false);
      setDamageReason('');
      setDamageAmount('');
      setDamagePhotoUrl('');
      showToast('Damage claim sent to tenant for transparent review', 'success');
      onWorkspaceUpdated?.();
    } catch (err) {
      showToast(err.response?.data?.message || 'Could not submit damage claim', 'error');
    } finally {
      setSubmittingDamage(false);
    }
  };

  const handleUploadRefundScreenshot = async (uid, file) => {
    try {
      const up = await uploadFile(file, 'refund');
      setRefundInputs((prev) => ({
        ...prev,
        [uid]: { ...prev[uid], screenshotUrl: up.rawUrl, publicId: up.publicId },
      }));
      showToast('Refund transfer proof uploaded', 'info');
    } catch (err) {
      showToast(err.response?.data?.message || 'Upload failed', 'error');
    }
  };

  const handleConfirmRefundSendOtp = async (uid) => {
    const entry = refundInputs[uid];
    if (!entry?.utrNumber || !entry?.screenshotUrl) return;
    setBusyUid(uid);
    try {
      const { data } = await axiosClient.post(`/tenancies/${tenancy._id}/refund/initiate`, {
        tenantUserId: uid,
        screenshotUrl: entry.screenshotUrl,
        publicId: entry.publicId,
        utrNumber: entry.utrNumber,
      });
      showToast(
        data.devOtpPreview ? `${data.message} (Dev OTP: ${data.devOtpPreview})` : data.message,
        'success'
      );
      onWorkspaceUpdated?.();
    } catch (err) {
      showToast(err.response?.data?.message || 'Could not initiate refund', 'error');
    } finally {
      setBusyUid(null);
    }
  };

  const handleResendOwnerRefundOtp = async (uid) => {
    setBusyUid(`resend-${uid}`);
    try {
      const { data } = await axiosClient.post(`/tenancies/${tenancy._id}/refund/resend-otp`, {
        tenantUserId: uid,
      });
      showToast(
        data.devOtpPreview
          ? `${data.message} (Dev OTP: ${data.devOtpPreview})`
          : data.message,
        'success'
      );
    } catch (err) {
      showToast(err.response?.data?.message || 'Could not resend OTP', 'error');
    } finally {
      setBusyUid(null);
    }
  };

  const handleDownloadSettlementReceipt = async () => {
    setDownloadingReceipt(true);
    try {
      const res = await axiosClient.get(`/tenancies/${tenancy._id}/settlement-receipt`, {
        responseType: 'blob',
      });
      const blobUrl = URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = `saboot-settlement-${tenancy.unitId?.unitNumber || tenancy._id}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(blobUrl);
      showToast('Final Settlement Receipt PDF downloaded', 'success');
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to download receipt PDF', 'error');
    } finally {
      setDownloadingReceipt(false);
    }
  };

  return (
    <div className="sb-card p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Calculator className="h-5 w-5 text-[#0F766E]" />
          <h2 className="font-display text-lg font-bold text-gray-900">
            Deposit Settlement Calculator
          </h2>
        </div>
        {isArchived ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-200">
              <Archive className="h-3.5 w-3.5" />
              Settled &amp; Archived • Unit Vacant
            </span>
            <button
              type="button"
              disabled={downloadingReceipt}
              onClick={handleDownloadSettlementReceipt}
              className="sb-btn-primary py-1.5 text-xs"
            >
              {downloadingReceipt ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              <span>Download Settlement Receipt (PDF)</span>
            </button>
          </div>
        ) : (
          <StatusBadge status={tenancy.status} />
        )}
      </div>

      {/* Exact Breakdown Formula */}
      <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 space-y-2 text-sm">
        <div className="flex items-center justify-between text-gray-700">
          <span>Total Verified Security Deposit</span>
          <span className="font-semibold text-gray-900">₹{totalDeposit.toLocaleString('en-IN')}</span>
        </div>
        <div className="flex items-center justify-between text-gray-700">
          <span>Less: Pre-agreed Cleaning Charge (capped ≤ ₹500)</span>
          <span className="font-semibold text-amber-800">
            - ₹{cleaningCharge.toLocaleString('en-IN')}
          </span>
        </div>
        <div className="flex items-center justify-between text-gray-700">
          <span>
            Less: Damage Deduction{' '}
            {dispute ? `(${dispute.status.replace(/_/g, ' ')})` : '(Optional — none claimed)'}
          </span>
          <span className="font-semibold text-rose-700">
            - ₹{damageDeduction.toLocaleString('en-IN')}
          </span>
        </div>
        <div className="flex items-center justify-between border-t border-gray-200 pt-2.5 text-base font-bold text-[#111827]">
          <span>Net Refundable Amount</span>
          <span className="text-[#0F766E]">₹{netRefundable.toLocaleString('en-IN')}</span>
        </div>
      </div>

      {/* Owner Optional Damage Deduction Trigger */}
      {isOwner && !isArchived && !dispute && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-gray-600">
              Any physical damage beyond normal wear? Damage claims require an Owner note + photo
              proof.
            </p>
            <button
              type="button"
              onClick={() => setShowDamageForm((v) => !v)}
              className="sb-btn-secondary px-3 py-1.5 text-xs"
            >
              {showDamageForm ? 'Cancel Damage Claim' : '+ Add Optional Damage Deduction'}
            </button>
          </div>

          {showDamageForm && (
            <form
              onSubmit={handleAddDamageDeduction}
              className="rounded-xl border border-amber-200 bg-amber-50/50 p-4 space-y-3 text-sm"
            >
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="sb-label">Damaged Item</label>
                  <select
                    value={damageItemId}
                    onChange={(e) => setDamageItemId(e.target.value)}
                    className="sb-input"
                  >
                    {(moveIn?.items || []).map((item) => (
                      <option key={item.itemId} value={item.itemId}>
                        {item.roomName} — {item.itemName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="sb-label">Damage Amount (₹)</label>
                  <input
                    type="number"
                    min={1}
                    max={totalDeposit}
                    required
                    placeholder="e.g. 1200"
                    value={damageAmount}
                    onChange={(e) => setDamageAmount(e.target.value)}
                    className="sb-input"
                  />
                </div>
                <div>
                  <label className="sb-label">Photo Proof (Required)</label>
                  <label className="sb-btn-secondary w-full cursor-pointer py-2 text-xs">
                    <Camera className="h-3.5 w-3.5 text-[#0F766E]" />
                    <span>{damagePhotoUrl ? 'Photo Attached ✓' : uploading ? 'Uploading...' : 'Upload Photo'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleDamagePhotoUpload}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
              <div>
                <label className="sb-label">Owner Damage Note</label>
                <input
                  type="text"
                  required
                  placeholder="Describe exact damage vs sealed Move-In condition"
                  value={damageReason}
                  onChange={(e) => setDamageReason(e.target.value)}
                  className="sb-input"
                />
              </div>
              <button
                type="submit"
                disabled={submittingDamage || uploading || !damagePhotoUrl}
                className="sb-btn-primary"
              >
                {submittingDamage && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Submit Damage Claim for Tenant Review</span>
              </button>
            </form>
          )}
        </div>
      )}

      {disputeBlockingRefund && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-950">
          <div className="flex items-center gap-2">
            <Scale className="h-4 w-4 shrink-0 text-amber-700" />
            <span>
              Damage deduction claim is awaiting Tenant review / Mediator resolution before refund
              dispatch.
            </span>
          </div>
          <Link
            to={`/tenancies/${tenancy._id}/disputes`}
            className="font-semibold text-[#0F766E] underline"
          >
            Review Deductions →
          </Link>
        </div>
      )}

      {/* Roommate Proportional Breakdown & Refund Confirmation */}
      <div className="space-y-2.5">
        <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500">
          Proportional Roommate Refund Breakdown
        </h3>

        {splits.map((row) => (
          <div
            key={row.uid}
            className="rounded-xl border border-gray-200 bg-white p-3.5 text-sm space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-bold text-gray-900">
                  {row.name} {row.isPrimary ? '(Primary)' : ''}
                </p>
                <p className="text-xs text-gray-600">
                  Deposit: ₹{row.share} • Deduction Share: -₹{row.deductionShare} •{' '}
                  <strong className="text-[#0F766E]">Net Refund: ₹{row.refundableAmount}</strong>
                </p>
              </div>
              <div className="flex items-center gap-2">
                {isOwner && !isArchived && row.refundStatus === 'OTP_SENT' && (
                  <button
                    type="button"
                    disabled={busyUid === `resend-${row.uid}`}
                    onClick={() => handleResendOwnerRefundOtp(row.uid)}
                    className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1 text-xs font-semibold text-gray-700 hover:bg-gray-100"
                  >
                    <RefreshCw
                      className={`h-3 w-3 ${busyUid === `resend-${row.uid}` ? 'animate-spin' : ''}`}
                    />
                    <span>Resend OTP</span>
                  </button>
                )}
                <StatusBadge status={row.refundStatus} />
              </div>
            </div>

            {isOwner &&
              !isArchived &&
              !disputeBlockingRefund &&
              row.refundStatus !== 'VERIFIED_CLOSED' && (
                <div className="flex flex-wrap items-center gap-2 border-t border-gray-100 pt-2.5">
                  <input
                    type="text"
                    placeholder="Refund UTR / Ref #"
                    value={refundInputs[row.uid]?.utrNumber || ''}
                    onChange={(e) =>
                      setRefundInputs((prev) => ({
                        ...prev,
                        [row.uid]: { ...prev[row.uid], utrNumber: e.target.value },
                      }))
                    }
                    className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs"
                  />
                  <label className="sb-btn-secondary cursor-pointer py-1.5 text-xs">
                    <Camera className="h-3.5 w-3.5 text-[#0F766E]" />
                    <span>
                      {refundInputs[row.uid]?.screenshotUrl
                        ? 'Proof Attached ✓'
                        : 'Upload Refund Proof'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) =>
                        e.target.files?.[0] &&
                        handleUploadRefundScreenshot(row.uid, e.target.files[0])
                      }
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    disabled={
                      uploading ||
                      busyUid === row.uid ||
                      !refundInputs[row.uid]?.utrNumber ||
                      !refundInputs[row.uid]?.screenshotUrl
                    }
                    onClick={() => handleConfirmRefundSendOtp(row.uid)}
                    className="sb-btn-primary py-1.5 text-xs"
                  >
                    {busyUid === row.uid ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    )}
                    <span>Confirm Refund &amp; Send Move-Out OTP</span>
                  </button>
                </div>
              )}

            {!isOwner &&
              String(row.uid) === String(currentUserId) &&
              row.refundStatus === 'OTP_SENT' && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-teal-50 p-2.5 border border-teal-200">
                  <span className="text-xs font-medium text-teal-950">
                    Landlord uploaded refund proof (UTR: {row.utrNumber}). Verify in your bank app,
                    then enter your 6-digit Email OTP to close Move-Out.
                  </span>
                  <button
                    type="button"
                    onClick={onOpenRefundOtpModal}
                    className="sb-btn-primary py-1.5 text-xs"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    <span>Confirm Refund &amp; Complete Move-Out</span>
                  </button>
                </div>
              )}
          </div>
        ))}
      </div>
    </div>
  );
}
