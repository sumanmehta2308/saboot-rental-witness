import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  Loader2,
  LogOut,
  Archive,
  FileText,
  Upload,
  Eye,
  UserMinus,
  UserCheck,
} from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import { useToast } from '../../context/ToastContext';
import { useCloudinaryUpload } from '../../hooks/useCloudinaryUpload';
import VerifiedOwnerBadge from '../../components/common/VerifiedOwnerBadge';
import TrustScorePill from '../../components/common/TrustScorePill';
import StatusBadge from '../../components/common/StatusBadge';
import ConfirmModal from '../../components/common/ConfirmModal';
import EvidenceLightboxModal from '../../components/common/EvidenceLightboxModal';
import { PageSkeleton } from '../../components/common/SkeletonLoader';
import TenancyStepper from '../../components/inspection/TenancyStepper';
import SealCertificateCard from '../../components/inspection/SealCertificateCard';
import SettlementCalculatorCard from '../../components/inspection/SettlementCalculatorCard';
import ActivityTimeline from '../../components/inspection/ActivityTimeline';
import RefundOtpModal from '../../components/modals/RefundOtpModal';
import MidStayIncidentModal from '../../components/modals/MidStayIncidentModal';

export default function TenancyWorkspacePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const socket = useSocket();
  const { showToast } = useToast();
  const { uploadFile, uploading } = useCloudinaryUpload();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState(null);
  const [depositForm, setDepositForm] = useState({
    mode: 'UPI',
    utrNumber: '',
    screenshotUrl: '',
    publicId: '',
  });
  const [rejectingTenantId, setRejectingTenantId] = useState(null);
  const [rejectionReasonInput, setRejectionReasonInput] = useState('');
  const [moveOutDate, setMoveOutDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [moveOutConfirmOpen, setMoveOutConfirmOpen] = useState(false);
  const [otpModalOpen, setOtpModalOpen] = useState(false);
  const [incidentModalOpen, setIncidentModalOpen] = useState(false);

  // Lease terms editor
  const [editingLease, setEditingLease] = useState(false);
  const [leaseForm, setLeaseForm] = useState({
    monthlyRent: '',
    leaseStartDate: '',
    leaseEndDate: '',
    noticePeriodDays: '30',
    agreementUrl: '',
    agreementPublicId: '',
  });

  // Roommate drop-out / replace state
  const [replacingUid, setReplacingUid] = useState(null);
  const [incomingEmail, setIncomingEmail] = useState('');
  const [removeConfirm, setRemoveConfirm] = useState({ isOpen: false, uid: null, name: '' });

  // Inline Evidence Lightbox
  const [lightbox, setLightbox] = useState({ open: false, url: '', title: '', subtitle: '' });

  const loadWorkspace = async () => {
    try {
      const res = await axiosClient.get(`/tenancies/${id}`);
      setData(res.data);
      const ld = res.data?.tenancy?.leaseDetails || {};
      setLeaseForm({
        monthlyRent: ld.monthlyRent != null ? String(ld.monthlyRent) : '',
        leaseStartDate: ld.leaseStartDate ? String(ld.leaseStartDate).slice(0, 10) : '',
        leaseEndDate: ld.leaseEndDate ? String(ld.leaseEndDate).slice(0, 10) : '',
        noticePeriodDays: ld.noticePeriodDays != null ? String(ld.noticePeriodDays) : '30',
        agreementUrl: ld.agreementUrl || '',
        agreementPublicId: ld.agreementPublicId || '',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadWorkspace();
  }, [id]);

  useEffect(() => {
    if (!socket) return;
    socket.emit('join:tenancy', id);

    const onSealed = (payload) => {
      showToast(
        `${payload?.type || 'Inspection'} sealed with SHA-256 & emailed to all parties`,
        'success'
      );
      loadWorkspace();
    };

    const refreshEvents = [
      'deposit:submitted',
      'deposit:verified',
      'inspection:submitted',
      'inspection:changes_requested',
      'inspection:sealing_queued',
      'incident:logged',
      'incident:updated',
      'dispute:claims_submitted',
      'dispute:escalated',
      'dispute:resolved',
      'refund:otp_sent',
      'refund:verified',
      'lease:updated',
      'roommate:updated',
    ];

    socket.on('inspection:sealed', onSealed);
    refreshEvents.forEach((ev) => socket.on(ev, loadWorkspace));
    return () => {
      socket.off('inspection:sealed', onSealed);
      refreshEvents.forEach((ev) => socket.off(ev, loadWorkspace));
      socket.emit('leave:tenancy', id);
    };
  }, [socket, id]);

  if (loading || !data) return <PageSkeleton />;

  const { tenancy, inspections, incidents, dispute } = data;
  const isOwner = String(tenancy.ownerId?._id || tenancy.ownerId) === String(user?.id);
  const myParticipant = tenancy.tenants.find(
    (t) => String(t.userId?._id || t.userId) === String(user?.id)
  );
  const moveIn = inspections.find((i) => i.type === 'MOVE_IN');
  const moveOut = inspections.find((i) => i.type === 'MOVE_OUT');
  const isArchived = tenancy.status === 'SETTLED_CLOSED';

  const handleDepositScreenshot = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const up = await uploadFile(file, 'deposit');
      setDepositForm((prev) => ({ ...prev, screenshotUrl: up.rawUrl, publicId: up.publicId }));
      showToast('Deposit screenshot uploaded', 'info');
    } catch (err) {
      showToast(err.response?.data?.message || err.message || 'Screenshot upload failed', 'error');
    }
  };

  const handleSubmitDeposit = async (e) => {
    e.preventDefault();
    setBusyKey('dep-sub');
    try {
      await axiosClient.post(`/tenancies/${id}/deposit-proof`, depositForm);
      showToast('Deposit proof submitted to Owner', 'success');
      loadWorkspace();
    } catch (err) {
      showToast(err.response?.data?.message || 'Deposit submission failed', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleConfirmDeposit = async (tenantUserId, decision, rejectionReason = '') => {
    setBusyKey(`dep-${tenantUserId}`);
    try {
      await axiosClient.post(`/tenancies/${id}/deposit-proof/confirm`, {
        tenantUserId,
        decision,
        ...(decision === 'REJECTED' ? { rejectionReason } : {}),
      });
      setRejectingTenantId(null);
      setRejectionReasonInput('');
      showToast(`Deposit ${decision.toLowerCase()}`, 'success');
      loadWorkspace();
    } catch (err) {
      showToast(err.response?.data?.message || 'Action failed', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const executeInitiateMoveOut = async () => {
    setBusyKey('moveout');
    try {
      await axiosClient.post(`/tenancies/${id}/move-out/initiate`, {
        plannedMoveOutDate: moveOutDate || new Date().toISOString().slice(0, 10),
      });
      setMoveOutConfirmOpen(false);
      showToast('Move-Out initiated and exit inspection checklist created', 'success');
      loadWorkspace();
    } catch (err) {
      showToast(err.response?.data?.message || 'Could not initiate Move-Out', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleAgreementUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const up = await uploadFile(file, 'agreement');
      setLeaseForm((prev) => ({
        ...prev,
        agreementUrl: up.rawUrl,
        agreementPublicId: up.publicId,
      }));
      showToast('Rental agreement file uploaded — click Save Lease Terms', 'info');
    } catch (err) {
      showToast(err.response?.data?.message || 'Upload failed', 'error');
    }
  };

  const handleSaveLease = async (e) => {
    e.preventDefault();
    setBusyKey('lease');
    try {
      await axiosClient.patch(`/tenancies/${id}/lease`, {
        monthlyRent: leaseForm.monthlyRent !== '' ? Number(leaseForm.monthlyRent) : null,
        leaseStartDate: leaseForm.leaseStartDate || null,
        leaseEndDate: leaseForm.leaseEndDate || null,
        noticePeriodDays: Number(leaseForm.noticePeriodDays || 30),
        agreementUrl: leaseForm.agreementUrl || null,
        agreementPublicId: leaseForm.agreementPublicId || null,
      });
      setEditingLease(false);
      showToast('Lease terms & agreement saved', 'success');
      loadWorkspace();
    } catch (err) {
      showToast(err.response?.data?.message || 'Could not save lease details', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const executeRemoveRoommate = async () => {
    setBusyKey('rm-remove');
    try {
      const { data: res } = await axiosClient.delete(
        `/tenancies/${id}/roommates/${removeConfirm.uid}`
      );
      setRemoveConfirm({ isOpen: false, uid: null, name: '' });
      showToast(res.message || 'Roommate removed', 'success');
      if (res.tenancyCancelled || (!isOwner && String(removeConfirm.uid) === String(user?.id))) {
        navigate(isOwner ? '/owner/portfolio' : '/tenant/dashboard');
        return;
      }
      loadWorkspace();
    } catch (err) {
      showToast(err.response?.data?.message || 'Could not remove roommate', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleReplaceRoommate = async (e) => {
    e.preventDefault();
    if (!replacingUid || !incomingEmail.trim()) return;
    setBusyKey('rm-replace');
    try {
      const { data: res } = await axiosClient.post(`/tenancies/${id}/roommates/replace`, {
        outgoingUserId: replacingUid,
        incomingEmail: incomingEmail.trim(),
      });
      showToast(res.message || 'Roommate slot replaced', 'success');
      setReplacingUid(null);
      setIncomingEmail('');
      loadWorkspace();
    } catch (err) {
      showToast(err.response?.data?.message || 'Replacement failed', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleLogIncident = async (payload) => {
    await axiosClient.post(`/tenancies/${id}/incidents`, payload);
    showToast('Mid-stay incident logged for acknowledgment', 'success');
    loadWorkspace();
  };

  const handleAckIncident = async (incId, decision) => {
    try {
      await axiosClient.patch(`/tenancies/${id}/incidents/${incId}/ack`, { decision });
      showToast(`Incident marked as ${decision}`, 'success');
      loadWorkspace();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to update incident', 'error');
    }
  };

  const handleVerifyRefundOtp = async (otp) => {
    await axiosClient.post(`/tenancies/${id}/refund/verify-otp`, { otp });
    showToast('Refund confirmed & Move-Out completed. Unit reset to Vacant.', 'success');
    loadWorkspace();
  };

  const handleResendRefundOtp = async () => {
    const { data: res } = await axiosClient.post(`/tenancies/${id}/refund/resend-otp`, {});
    return res;
  };

  const ld = tenancy.leaseDetails || {};

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <Link
          to={isOwner ? '/owner/portfolio' : '/tenant/dashboard'}
          className="text-sm font-semibold text-[#0F766E] hover:underline"
        >
          ← Back to {isOwner ? 'Owner Portfolio' : 'Tenant Dashboard'}
        </Link>
      </div>

      {isArchived && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-300 bg-gray-100 p-4 text-sm text-gray-800">
          <div className="flex items-center gap-2.5">
            <Archive className="h-5 w-5 text-gray-700" />
            <div>
              <p className="font-bold text-gray-900">Archived Past Tenancy (Read-Only History)</p>
              <p className="text-xs text-gray-600">
                All Move-Out settlements have been completed and this unit is reset to Vacant.
              </p>
            </div>
          </div>
          <StatusBadge status="SETTLED_CLOSED" />
        </div>
      )}

      <div className="sb-card p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-display text-2xl font-extrabold text-[#111827]">
                {tenancy.buildingId?.buildingName} — {tenancy.unitId?.unitNumber}
              </h1>
              <StatusBadge status={tenancy.status} />
            </div>
            <p className="mt-1 text-sm text-gray-600">
              Total Deposit: <strong>₹{tenancy.unitId?.securityDepositAmount}</strong> • Pre-Agreed
              Cleaning Cap: ₹{tenancy.unitId?.preAgreedCleaningCharge}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <VerifiedOwnerBadge status={tenancy.ownerId?.ownerVerification?.status} />
            <TrustScorePill
              score={tenancy.ownerId?.trustScore}
              isDisputeFlagged={tenancy.ownerId?.isDisputeFlagged}
            />
          </div>
        </div>

        {!isOwner && tenancy.ownerId?.ownerVerification?.status !== 'VERIFIED' && (
          <VerifiedOwnerBadge
            status={tenancy.ownerId?.ownerVerification?.status}
            showBannerWhenUnverified
          />
        )}
      </div>

      <TenancyStepper tenancy={tenancy} moveIn={moveIn} moveOut={moveOut} />

      {/* Prominent Active Stay -> Initiate Move-Out Action Bar */}
      {tenancy.status === 'ACTIVE_STAY' && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-0.5">
            <p className="text-sm font-bold text-amber-950">Ready to vacate or end tenancy?</p>
            <p className="text-xs text-amber-900">
              Initiating Move-Out locks in the Move-Out Pending state, unlocks side-by-side exit
              evidence capture, and opens the Deposit Settlement Calculator.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <input
              type="date"
              value={moveOutDate}
              onChange={(e) => setMoveOutDate(e.target.value)}
              className="rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm text-gray-900"
            />
            <button
              type="button"
              onClick={() => setMoveOutConfirmOpen(true)}
              className="inline-flex items-center gap-2 rounded-lg bg-amber-700 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-amber-800"
            >
              <LogOut className="h-4 w-4" />
              <span>{isOwner ? 'Initiate Move-Out' : 'Request Move-Out'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Move-Out Transparent Settlement Calculator */}
      <SettlementCalculatorCard
        tenancy={tenancy}
        moveIn={moveIn}
        dispute={dispute}
        isOwner={isOwner}
        currentUserId={user?.id}
        onWorkspaceUpdated={loadWorkspace}
        onOpenRefundOtpModal={() => setOtpModalOpen(true)}
      />

      {/* Lease Terms & Signed Rental Agreement */}
      <div className="sb-card p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-[#0F766E]" />
            <h2 className="font-display text-lg font-bold text-gray-900">
              Lease Terms &amp; Signed Agreement
            </h2>
          </div>
          {isOwner && !isArchived && (
            <button
              type="button"
              onClick={() => setEditingLease((v) => !v)}
              className="sb-btn-secondary px-3 py-1.5 text-xs"
            >
              {editingLease ? 'Cancel Edit' : 'Edit Lease / Upload Agreement'}
            </button>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-4 text-sm">
          <div className="rounded-xl bg-gray-50 p-3 border border-gray-200">
            <p className="text-xs text-gray-500">Monthly Rent</p>
            <p className="font-bold text-gray-900">
              {ld.monthlyRent != null ? `₹${ld.monthlyRent}` : 'Not specified'}
            </p>
          </div>
          <div className="rounded-xl bg-gray-50 p-3 border border-gray-200">
            <p className="text-xs text-gray-500">Notice Period</p>
            <p className="font-bold text-gray-900">{ld.noticePeriodDays ?? 30} days</p>
          </div>
          <div className="rounded-xl bg-gray-50 p-3 border border-gray-200">
            <p className="text-xs text-gray-500">Lease Period</p>
            <p className="font-semibold text-gray-900 text-xs mt-0.5">
              {ld.leaseStartDate ? new Date(ld.leaseStartDate).toLocaleDateString() : '—'} →{' '}
              {ld.leaseEndDate ? new Date(ld.leaseEndDate).toLocaleDateString() : '—'}
            </p>
          </div>
          <div className="rounded-xl bg-gray-50 p-3 border border-gray-200 flex items-center justify-between">
            <div>
              <p className="text-xs text-gray-500">Agreement</p>
              <p className="font-semibold text-gray-900 text-xs">
                {ld.agreementUrl ? 'Uploaded ✓' : 'Not uploaded'}
              </p>
            </div>
            {ld.agreementUrl && (
              <button
                type="button"
                onClick={() =>
                  setLightbox({
                    open: true,
                    url: ld.agreementUrl,
                    title: 'Signed Rental Agreement',
                    subtitle: `${tenancy.buildingId?.buildingName} — ${tenancy.unitId?.unitNumber}`,
                  })
                }
                className="inline-flex items-center gap-1 rounded-lg bg-[#0F766E] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#115E59]"
              >
                <Eye className="h-3.5 w-3.5" />
                <span>View</span>
              </button>
            )}
          </div>
        </div>

        {editingLease && isOwner && !isArchived && (
          <form
            onSubmit={handleSaveLease}
            className="rounded-xl border border-gray-200 bg-gray-50 p-4 space-y-3 text-sm"
          >
            <div className="grid gap-3 sm:grid-cols-4">
              <div>
                <label className="sb-label">Monthly Rent (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={leaseForm.monthlyRent}
                  onChange={(e) => setLeaseForm({ ...leaseForm, monthlyRent: e.target.value })}
                  placeholder="e.g. 18000"
                  className="sb-input"
                />
              </div>
              <div>
                <label className="sb-label">Notice Period (days)</label>
                <input
                  type="number"
                  min={0}
                  max={180}
                  value={leaseForm.noticePeriodDays}
                  onChange={(e) => setLeaseForm({ ...leaseForm, noticePeriodDays: e.target.value })}
                  className="sb-input"
                />
              </div>
              <div>
                <label className="sb-label">Lease Start Date</label>
                <input
                  type="date"
                  value={leaseForm.leaseStartDate}
                  onChange={(e) => setLeaseForm({ ...leaseForm, leaseStartDate: e.target.value })}
                  className="sb-input"
                />
              </div>
              <div>
                <label className="sb-label">Lease End Date</label>
                <input
                  type="date"
                  value={leaseForm.leaseEndDate}
                  onChange={(e) => setLeaseForm({ ...leaseForm, leaseEndDate: e.target.value })}
                  className="sb-input"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <label className="sb-btn-secondary cursor-pointer py-1.5 text-xs">
                <Upload className="h-3.5 w-3.5 text-[#0F766E]" />
                <span>
                  {leaseForm.agreementUrl
                    ? 'Agreement Attached ✓ (Replace)'
                    : uploading
                      ? 'Uploading...'
                      : 'Upload Rental Agreement (PDF / Image)'}
                </span>
                <input
                  type="file"
                  accept="image/*,.pdf"
                  onChange={handleAgreementUpload}
                  className="hidden"
                />
              </label>
              <button
                type="submit"
                disabled={busyKey === 'lease' || uploading}
                className="sb-btn-primary py-1.5 text-xs"
              >
                {busyKey === 'lease' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Save Lease Terms</span>
              </button>
            </div>
          </form>
        )}
      </div>

      {(moveIn?.status === 'SEALED' || moveIn?.status === 'APPROVED_PENDING_SEAL') && (
        <SealCertificateCard inspection={moveIn} />
      )}
      {(moveOut?.status === 'SEALED' || moveOut?.status === 'APPROVED_PENDING_SEAL') && (
        <SealCertificateCard inspection={moveOut} />
      )}

      <div className="sb-card p-5 space-y-3.5">
        <h2 className="font-display text-lg font-bold text-gray-900">Roommate Deposit Ledger</h2>
        {tenancy.tenants.map((p) => {
          const uid = String(p.userId?._id || p.userId);
          const isMe = uid === String(user?.id);
          return (
            <div key={uid} className="rounded-xl border border-gray-200 p-4 text-sm space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-bold text-gray-900">
                  {p.userId?.fullName} {p.isPrimary ? '(Primary)' : ''} — Share: ₹
                  {p.depositShareAmount}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={p.depositProof?.status} />
                  <StatusBadge status={p.refundRecord?.status} />
                </div>
              </div>

              {p.depositProof?.screenshotUrl && (
                <p className="text-gray-600 text-xs sm:text-sm">
                  UTR: <span className="font-mono font-medium">{p.depositProof.utrNumber}</span> (
                  {p.depositProof.mode}) •{' '}
                  <button
                    type="button"
                    onClick={() =>
                      setLightbox({
                        open: true,
                        url: p.depositProof.screenshotUrl,
                        title: `Deposit Proof — ${p.userId?.fullName || 'Roommate'}`,
                        subtitle: `${p.depositProof.mode} • UTR ${p.depositProof.utrNumber}`,
                      })
                    }
                    className="inline-flex items-center gap-1 font-semibold text-[#0F766E] underline"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>Inspect Deposit Proof</span>
                  </button>
                </p>
              )}

              {p.depositProof?.status === 'REJECTED' && p.depositProof?.rejectionReason && (
                <div className="flex items-start gap-2 rounded-lg bg-rose-50 p-3 text-rose-800">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <span>
                    <strong>Rejected by Owner:</strong> {p.depositProof.rejectionReason}
                  </span>
                </div>
              )}

              {!isArchived && isOwner && p.depositProof?.status === 'SUBMITTED' && (
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-2">
                    <button
                      disabled={busyKey === `dep-${uid}`}
                      onClick={() => handleConfirmDeposit(uid, 'VERIFIED')}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-emerald-800"
                    >
                      {busyKey === `dep-${uid}` && <Loader2 className="h-4 w-4 animate-spin" />}
                      Approve Deposit Proof
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRejectingTenantId(uid);
                        setRejectionReasonInput('');
                      }}
                      className="rounded-lg bg-rose-600 px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-rose-700"
                    >
                      Reject
                    </button>
                  </div>

                  {rejectingTenantId === uid && (
                    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-rose-200 bg-rose-50/70 p-3">
                      <input
                        type="text"
                        required
                        value={rejectionReasonInput}
                        onChange={(e) => setRejectionReasonInput(e.target.value)}
                        placeholder="e.g. UTR number not matching bank statement"
                        className="sb-input flex-1"
                      />
                      <button
                        type="button"
                        disabled={!rejectionReasonInput.trim() || busyKey === `dep-${uid}`}
                        onClick={() =>
                          handleConfirmDeposit(uid, 'REJECTED', rejectionReasonInput.trim())
                        }
                        className="rounded-lg bg-rose-700 px-3.5 py-2 text-sm font-semibold text-white disabled:opacity-50"
                      >
                        Confirm Reject
                      </button>
                      <button
                        type="button"
                        onClick={() => setRejectingTenantId(null)}
                        className="sb-btn-secondary py-2"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Roommate Drop-Out & Replacement Controls */}
              {!isArchived &&
                ((tenancy.status === 'ACTIVE_ONBOARDING' && (isOwner || isMe)) ||
                  (['ACTIVE_ONBOARDING', 'ACTIVE_STAY'].includes(tenancy.status) && isOwner)) && (
                  <div className="flex flex-wrap items-center gap-2 border-t border-gray-100 pt-2">
                    {isOwner && ['ACTIVE_ONBOARDING', 'ACTIVE_STAY'].includes(tenancy.status) && (
                      <button
                        type="button"
                        onClick={() => {
                          setReplacingUid(replacingUid === uid ? null : uid);
                          setIncomingEmail('');
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2.5 py-1 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                      >
                        <UserCheck className="h-3.5 w-3.5 text-[#0F766E]" />
                        <span>Replace Roommate</span>
                      </button>
                    )}

                    {tenancy.status === 'ACTIVE_ONBOARDING' && (isOwner || isMe) && (
                      <button
                        type="button"
                        onClick={() =>
                          setRemoveConfirm({
                            isOpen: true,
                            uid,
                            name: p.userId?.fullName || 'Roommate',
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                      >
                        <UserMinus className="h-3.5 w-3.5" />
                        <span>{isMe ? 'Leave Flat' : 'Remove Roommate'}</span>
                      </button>
                    )}
                  </div>
                )}

              {replacingUid === uid && (
                <form
                  onSubmit={handleReplaceRoommate}
                  className="flex flex-wrap items-center gap-2 rounded-xl border border-teal-200 bg-teal-50/60 p-3"
                >
                  <input
                    type="email"
                    required
                    value={incomingEmail}
                    onChange={(e) => setIncomingEmail(e.target.value)}
                    placeholder="Incoming registered roommate email"
                    className="sb-input flex-1 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={busyKey === 'rm-replace'}
                    className="sb-btn-primary py-1.5 text-xs"
                  >
                    {busyKey === 'rm-replace' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>Transfer Slot</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setReplacingUid(null)}
                    className="sb-btn-secondary py-1.5 text-xs"
                  >
                    Cancel
                  </button>
                </form>
              )}
            </div>
          );
        })}

        {!isArchived &&
          !isOwner &&
          myParticipant &&
          ['PENDING', 'REJECTED'].includes(myParticipant.depositProof?.status) && (
            <form
              onSubmit={handleSubmitDeposit}
              className="rounded-xl border border-gray-200 bg-gray-50 p-4 space-y-3.5 text-sm"
            >
              {myParticipant.depositProof?.status === 'REJECTED' && (
                <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-rose-800">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <span>
                    <strong>Previous proof rejected:</strong>{' '}
                    {myParticipant.depositProof.rejectionReason ||
                      'Please upload a clearer screenshot and matching UTR.'}
                  </span>
                </div>
              )}

              <p className="font-bold text-gray-900">Upload Your Out-of-App Deposit Proof</p>
              <div className="grid gap-3.5 sm:grid-cols-3">
                <div>
                  <label className="sb-label">Payment Mode</label>
                  <select
                    value={depositForm.mode}
                    onChange={(e) => setDepositForm({ ...depositForm, mode: e.target.value })}
                    className="sb-input"
                  >
                    <option value="UPI">UPI</option>
                    <option value="BANK_TRANSFER">Bank Transfer</option>
                    <option value="CASH">Cash</option>
                  </select>
                </div>
                <div>
                  <label className="sb-label">UTR / Reference Number</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. 432198765401"
                    value={depositForm.utrNumber}
                    onChange={(e) => setDepositForm({ ...depositForm, utrNumber: e.target.value })}
                    className="sb-input"
                  />
                </div>
                <div>
                  <label className="sb-label">Payment Screenshot</label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleDepositScreenshot}
                    className="mt-1.5 w-full text-sm text-gray-600"
                  />
                </div>
              </div>
              <button
                disabled={uploading || busyKey === 'dep-sub' || !depositForm.screenshotUrl}
                className="sb-btn-primary"
              >
                {busyKey === 'dep-sub' && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Submit Deposit Screenshot</span>
              </button>
            </form>
          )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {moveIn && (
          <div className="sb-card p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-gray-900">Move-In Inspection</h3>
              <StatusBadge status={moveIn.status} />
            </div>
            <Link
              to={`/inspections/${moveIn._id}`}
              className="inline-block rounded-lg bg-[#111827] px-4 py-2 text-sm font-semibold text-white hover:bg-gray-800"
            >
              {moveIn.status === 'SEALED'
                ? 'View Locked Move-In Evidence'
                : 'Open Move-In Checklist'}
            </Link>
          </div>
        )}

        <div className="sb-card p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-bold text-gray-900">
              Move-Out Evidence &amp; Deductions
            </h3>
            {moveOut && <StatusBadge status={moveOut.status} />}
          </div>
          {moveOut ? (
            <div className="flex flex-wrap gap-2">
              <Link
                to={`/inspections/${moveOut._id}`}
                className="rounded-lg bg-[#111827] px-4 py-2 text-sm font-semibold text-white hover:bg-gray-800"
              >
                {isArchived ? 'View Sealed Move-Out Photos' : 'Open Move-Out Inspection'}
              </Link>
              <Link to={`/tenancies/${id}/disputes`} className="sb-btn-secondary">
                Before/After &amp; Deductions
              </Link>
            </div>
          ) : (
            <p className="text-sm text-gray-500">
              {tenancy.status === 'ACTIVE_STAY'
                ? 'Click Initiate Move-Out above when ready to start exit inspection.'
                : 'Available once Tenancy reaches Active Stay.'}
            </p>
          )}
        </div>
      </div>

      <div className="sb-card p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold text-gray-900">Mid-Stay Incident Log</h2>
          {!isArchived && ['ACTIVE_STAY', 'MOVEOUT_NOTICE_GIVEN'].includes(tenancy.status) && (
            <button
              onClick={() => setIncidentModalOpen(true)}
              className="rounded-lg bg-[#111827] px-3.5 py-2 text-sm font-semibold text-white hover:bg-gray-800"
            >
              + Log Mid-Stay Incident
            </button>
          )}
        </div>

        {incidents.length === 0 ? (
          <p className="text-sm text-gray-500">No mid-stay incidents recorded.</p>
        ) : (
          incidents.map((inc) => (
            <div key={inc._id} className="rounded-xl border border-gray-200 p-4 text-sm space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-gray-900">{inc.title}</span>
                <StatusBadge status={inc.acknowledgmentStatus} />
              </div>
              <p className="text-gray-600">{inc.description}</p>
              {inc.mediaUrls?.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {inc.mediaUrls.map((url, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() =>
                        setLightbox({
                          open: true,
                          url,
                          title: `Incident Photo — ${inc.title}`,
                        })
                      }
                      className="rounded-lg border border-gray-200 overflow-hidden hover:opacity-90"
                    >
                      <img src={url} alt={inc.title} className="h-16 w-24 object-cover" />
                    </button>
                  ))}
                </div>
              )}
              {!isArchived &&
                inc.acknowledgmentStatus === 'PENDING' &&
                String(inc.reportedBy?._id || inc.reportedBy) !== String(user?.id) && (
                  <div className="flex gap-2 pt-1">
                    <button
                      onClick={() => handleAckIncident(inc._id, 'ACKNOWLEDGED')}
                      className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                    >
                      Acknowledge
                    </button>
                    <button
                      onClick={() => handleAckIncident(inc._id, 'DISPUTED')}
                      className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                    >
                      Dispute
                    </button>
                  </div>
                )}
            </div>
          ))
        )}
      </div>

      <ActivityTimeline
        tenancy={tenancy}
        inspections={inspections}
        incidents={incidents}
        dispute={dispute}
      />

      <ConfirmModal
        isOpen={moveOutConfirmOpen}
        variant="primary"
        title="Initiate Move-Out?"
        message={`This transitions the tenancy to Move-Out Notice Active for ${moveOutDate || 'today'}, unlocks Move-Out photo capture alongside locked Move-In evidence, and activates the Deposit Settlement Calculator.`}
        confirmLabel="Confirm Move-Out"
        loading={busyKey === 'moveout'}
        onConfirm={executeInitiateMoveOut}
        onClose={() => setMoveOutConfirmOpen(false)}
      />

      <ConfirmModal
        isOpen={removeConfirm.isOpen}
        variant="danger"
        title={`Remove ${removeConfirm.name} from onboarding?`}
        message="If this is the only roommate, onboarding will cancel and the unit will revert to Vacant."
        confirmLabel="Confirm Remove"
        loading={busyKey === 'rm-remove'}
        onConfirm={executeRemoveRoommate}
        onClose={() => setRemoveConfirm({ isOpen: false, uid: null, name: '' })}
      />

      <RefundOtpModal
        isOpen={otpModalOpen}
        onClose={() => setOtpModalOpen(false)}
        onVerify={handleVerifyRefundOtp}
        onResend={handleResendRefundOtp}
        amount={myParticipant?.refundRecord?.refundableAmount || 0}
      />

      <MidStayIncidentModal
        isOpen={incidentModalOpen}
        onClose={() => setIncidentModalOpen(false)}
        items={moveIn?.items || []}
        onSubmit={handleLogIncident}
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
