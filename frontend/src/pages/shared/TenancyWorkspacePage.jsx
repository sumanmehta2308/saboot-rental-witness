import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertCircle, Loader2 } from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import { useToast } from '../../context/ToastContext';
import { useCloudinaryUpload } from '../../hooks/useCloudinaryUpload';
import VerifiedOwnerBadge from '../../components/common/VerifiedOwnerBadge';
import TrustScorePill from '../../components/common/TrustScorePill';
import StatusBadge from '../../components/common/StatusBadge';
import ConfirmModal from '../../components/common/ConfirmModal';
import { PageSkeleton } from '../../components/common/SkeletonLoader';
import TenancyStepper from '../../components/inspection/TenancyStepper';
import SealCertificateCard from '../../components/inspection/SealCertificateCard';
import ActivityTimeline from '../../components/inspection/ActivityTimeline';
import RefundOtpModal from '../../components/modals/RefundOtpModal';
import MidStayIncidentModal from '../../components/modals/MidStayIncidentModal';

export default function TenancyWorkspacePage() {
  const { id } = useParams();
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
  const [moveOutDate, setMoveOutDate] = useState('');
  const [moveOutConfirmOpen, setMoveOutConfirmOpen] = useState(false);
  const [refundForm, setRefundForm] = useState({});
  const [otpModalOpen, setOtpModalOpen] = useState(false);
  const [incidentModalOpen, setIncidentModalOpen] = useState(false);

  const loadWorkspace = async () => {
    try {
      const res = await axiosClient.get(`/tenancies/${id}`);
      setData(res.data);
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

  const handleDepositScreenshot = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const up = await uploadFile(file, 'deposit');
    setDepositForm({ ...depositForm, screenshotUrl: up.rawUrl, publicId: up.publicId });
    showToast('Deposit screenshot uploaded', 'info');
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
        plannedMoveOutDate: moveOutDate,
      });
      setMoveOutConfirmOpen(false);
      showToast('Move-Out notice recorded and Move-Out checklist initialized', 'success');
      loadWorkspace();
    } catch (err) {
      showToast(err.response?.data?.message || 'Could not initiate Move-Out', 'error');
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
    await axiosClient.patch(`/tenancies/${id}/incidents/${incId}/ack`, { decision });
    showToast(`Incident marked as ${decision}`, 'success');
    loadWorkspace();
  };

  const handleRefundScreenshot = async (tenantUserId, file) => {
    const up = await uploadFile(file, 'refund');
    setRefundForm((prev) => ({
      ...prev,
      [tenantUserId]: { ...prev[tenantUserId], screenshotUrl: up.rawUrl, publicId: up.publicId },
    }));
    showToast('Refund screenshot uploaded', 'info');
  };

  const handleSendRefundOtp = async (tenantUserId) => {
    setBusyKey(`ref-${tenantUserId}`);
    try {
      const entry = refundForm[tenantUserId];
      await axiosClient.post(`/tenancies/${id}/refund/initiate`, {
        tenantUserId,
        screenshotUrl: entry.screenshotUrl,
        publicId: entry.publicId,
        utrNumber: entry.utrNumber,
      });
      showToast('Refund proof saved & 6-digit Email OTP sent to roommate', 'success');
      loadWorkspace();
    } catch (err) {
      showToast(err.response?.data?.message || 'Refund initiation failed', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleVerifyRefundOtp = async (otp) => {
    await axiosClient.post(`/tenancies/${id}/refund/verify-otp`, { otp });
    showToast('Refund OTP verified and share closed', 'success');
    loadWorkspace();
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 space-y-6">
      <div className="flex items-center justify-between text-xs">
        <Link
          to={isOwner ? '/owner/portfolio' : '/tenant/dashboard'}
          className="font-semibold text-blue-700 hover:underline"
        >
          ← Back to {isOwner ? 'Owner Portfolio' : 'Tenant Dashboard'}
        </Link>
      </div>

      
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl font-bold text-[#0F172A]">
                {tenancy.buildingId?.buildingName} — {tenancy.unitId?.unitNumber}
              </h1>
              <StatusBadge status={tenancy.status} />
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Total Deposit: ₹{tenancy.unitId?.securityDepositAmount} • Pre-Agreed Cleaning Cap: ₹
              {tenancy.unitId?.preAgreedCleaningCharge}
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

      {(moveIn?.status === 'SEALED' || moveIn?.status === 'APPROVED_PENDING_SEAL') && (
        <SealCertificateCard inspection={moveIn} />
      )}
      {(moveOut?.status === 'SEALED' || moveOut?.status === 'APPROVED_PENDING_SEAL') && (
        <SealCertificateCard inspection={moveOut} />
      )}

      
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm space-y-4">
        <h2 className="text-base font-bold text-slate-900">Roommate Deposit &amp; Refund Ledger</h2>
        {tenancy.tenants.map((p) => {
          const uid = String(p.userId?._id || p.userId);
          return (
            <div key={uid} className="rounded-xl border border-slate-200 p-4 text-xs space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-bold text-slate-900">
                  {p.userId?.fullName} {p.isPrimary ? '(Primary)' : ''} — Share: ₹
                  {p.depositShareAmount}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  <StatusBadge status={p.depositProof?.status} />
                  <StatusBadge status={p.refundRecord?.status} />
                </div>
              </div>

              {p.depositProof?.screenshotUrl && (
                <p className="text-slate-600">
                  UTR: <span className="font-mono">{p.depositProof.utrNumber}</span> (
                  {p.depositProof.mode}) •{' '}
                  <a
                    href={p.depositProof.screenshotUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="font-semibold text-blue-700 underline"
                  >
                    View Deposit Proof
                  </a>
                </p>
              )}

              {p.depositProof?.status === 'REJECTED' && p.depositProof?.rejectionReason && (
                <div className="flex items-start gap-2 rounded-lg bg-rose-50 p-2.5 text-rose-800">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <span>
                    <strong>Rejected by Owner:</strong> {p.depositProof.rejectionReason}
                  </span>
                </div>
              )}

              {isOwner && p.depositProof?.status === 'SUBMITTED' && (
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-2">
                    <button
                      disabled={busyKey === `dep-${uid}`}
                      onClick={() => handleConfirmDeposit(uid, 'VERIFIED')}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-700"
                    >
                      {busyKey === `dep-${uid}` && <Loader2 className="h-3 w-3 animate-spin" />}
                      Confirm Deposit Received
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRejectingTenantId(uid);
                        setRejectionReasonInput('');
                      }}
                      className="rounded-lg bg-rose-600 px-3 py-1.5 font-semibold text-white hover:bg-rose-700"
                    >
                      Reject
                    </button>
                  </div>

                  {rejectingTenantId === uid && (
                    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-rose-200 bg-rose-50/70 p-2.5">
                      <input
                        type="text"
                        required
                        value={rejectionReasonInput}
                        onChange={(e) => setRejectionReasonInput(e.target.value)}
                        placeholder="e.g. UTR number not matching bank statement"
                        className="flex-1 rounded-lg border border-rose-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        disabled={!rejectionReasonInput.trim() || busyKey === `dep-${uid}`}
                        onClick={() =>
                          handleConfirmDeposit(uid, 'REJECTED', rejectionReasonInput.trim())
                        }
                        className="rounded-lg bg-rose-700 px-3 py-1.5 font-semibold text-white disabled:opacity-50"
                      >
                        Confirm Reject
                      </button>
                      <button
                        type="button"
                        onClick={() => setRejectingTenantId(null)}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-700"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              )}

              {isOwner &&
                ['MOVEOUT_NOTICE_GIVEN', 'DISPUTE_OPEN'].includes(tenancy.status) &&
                p.refundRecord?.status !== 'VERIFIED_CLOSED' && (
                  <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2">
                    <input
                      type="text"
                      placeholder="Refund UTR Number"
                      onChange={(e) =>
                        setRefundForm((prev) => ({
                          ...prev,
                          [uid]: { ...prev[uid], utrNumber: e.target.value },
                        }))
                      }
                      className="rounded-lg border border-slate-300 px-2.5 py-1.5"
                    />
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) =>
                        e.target.files?.[0] && handleRefundScreenshot(uid, e.target.files[0])
                      }
                    />
                    <button
                      disabled={
                        !refundForm[uid]?.screenshotUrl ||
                        !refundForm[uid]?.utrNumber ||
                        busyKey === `ref-${uid}`
                      }
                      onClick={() => handleSendRefundOtp(uid)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#1D4ED8] px-3 py-1.5 font-semibold text-white disabled:opacity-50"
                    >
                      {busyKey === `ref-${uid}` && <Loader2 className="h-3 w-3 animate-spin" />}
                      Upload Refund &amp; Email OTP
                    </button>
                  </div>
                )}

              {!isOwner && uid === String(user?.id) && p.refundRecord?.status === 'OTP_SENT' && (
                <button
                  onClick={() => setOtpModalOpen(true)}
                  className="rounded-lg bg-[#1D4ED8] px-3 py-1.5 font-semibold text-white hover:bg-blue-800"
                >
                  Enter Refund Email OTP (₹{p.refundRecord.refundableAmount})
                </button>
              )}
            </div>
          );
        })}

        {!isOwner &&
          myParticipant &&
          ['PENDING', 'REJECTED'].includes(myParticipant.depositProof?.status) && (
            <form
              onSubmit={handleSubmitDeposit}
              className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3 text-xs"
            >
              {myParticipant.depositProof?.status === 'REJECTED' && (
                <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-rose-800">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <span>
                    <strong>Previous proof rejected:</strong>{' '}
                    {myParticipant.depositProof.rejectionReason ||
                      'Please upload a clearer screenshot and matching UTR.'}
                  </span>
                </div>
              )}

              <p className="font-bold text-slate-800">Upload Your Out-of-App Deposit Proof</p>
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600">
                    Payment Mode
                  </label>
                  <select
                    value={depositForm.mode}
                    onChange={(e) => setDepositForm({ ...depositForm, mode: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5"
                  >
                    <option value="UPI">UPI</option>
                    <option value="BANK_TRANSFER">Bank Transfer</option>
                    <option value="CASH">Cash</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600">
                    UTR / Reference Number
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. 432198765401"
                    value={depositForm.utrNumber}
                    onChange={(e) => setDepositForm({ ...depositForm, utrNumber: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600">
                    Payment Screenshot
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleDepositScreenshot}
                    className="mt-1 w-full"
                  />
                </div>
              </div>
              <button
                disabled={uploading || busyKey === 'dep-sub' || !depositForm.screenshotUrl}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 py-2 font-semibold text-white disabled:opacity-50"
              >
                {busyKey === 'dep-sub' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Submit Deposit Screenshot
              </button>
            </form>
          )}
      </div>

      
      <div className="grid gap-4 sm:grid-cols-2">
        {moveIn && (
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-bold text-slate-900">Move-In Inspection</h3>
              <StatusBadge status={moveIn.status} />
            </div>
            <Link
              to={`/inspections/${moveIn._id}`}
              className="inline-block rounded-xl bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              Open Move-In Checklist
            </Link>
          </div>
        )}

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-bold text-slate-900">Move-Out &amp; Deduction Settlement</h3>
            {moveOut && <StatusBadge status={moveOut.status} />}
          </div>
          {moveOut ? (
            <div className="flex flex-wrap gap-2">
              <Link
                to={`/inspections/${moveOut._id}`}
                className="rounded-xl bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Open Ghost Camera Move-Out
              </Link>
              <Link
                to={`/tenancies/${id}/disputes`}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
              >
                Before/After &amp; Deductions
              </Link>
            </div>
          ) : tenancy.status === 'ACTIVE_STAY' ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setMoveOutConfirmOpen(true);
              }}
              className="flex flex-wrap items-end gap-2 text-xs"
            >
              <div>
                <label className="block text-[11px] font-semibold text-slate-600">
                  Planned Move-Out Date
                </label>
                <input
                  type="date"
                  required
                  value={moveOutDate}
                  onChange={(e) => setMoveOutDate(e.target.value)}
                  className="mt-1 rounded-lg border border-slate-300 px-2.5 py-1.5"
                />
              </div>
              <button className="rounded-xl bg-amber-600 px-3 py-2 font-semibold text-white hover:bg-amber-700">
                Initiate Move-Out Notice
              </button>
            </form>
          ) : (
            <p className="text-xs text-slate-500">
              Available once Tenancy reaches Active Stay.
            </p>
          )}
        </div>
      </div>

      
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900">Mid-Stay Incident Log</h2>
          {['ACTIVE_STAY', 'MOVEOUT_NOTICE_GIVEN'].includes(tenancy.status) && (
            <button
              onClick={() => setIncidentModalOpen(true)}
              className="rounded-xl bg-[#0F172A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              + Log Mid-Stay Incident
            </button>
          )}
        </div>

        {incidents.length === 0 ? (
          <p className="text-xs text-slate-500">No mid-stay incidents recorded.</p>
        ) : (
          incidents.map((inc) => (
            <div key={inc._id} className="rounded-xl border border-slate-200 p-3 text-xs space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-slate-800">{inc.title}</span>
                <StatusBadge status={inc.acknowledgmentStatus} />
              </div>
              <p className="text-slate-600">{inc.description}</p>
              {inc.acknowledgmentStatus === 'PENDING' &&
                String(inc.reportedBy?._id || inc.reportedBy) !== String(user?.id) && (
                  <div className="flex gap-2 pt-1">
                    <button
                      onClick={() => handleAckIncident(inc._id, 'ACKNOWLEDGED')}
                      className="rounded-lg bg-emerald-600 px-2.5 py-1 font-semibold text-white"
                    >
                      Acknowledge
                    </button>
                    <button
                      onClick={() => handleAckIncident(inc._id, 'DISPUTED')}
                      className="rounded-lg bg-rose-600 px-2.5 py-1 font-semibold text-white"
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
        title="Initiate Move-Out Notice?"
        message={`This records a formal move-out notice for ${moveOutDate || 'the selected date'}, clones Move-In items into a Move-Out checklist, and switches the unit to Move-Out In Progress.`}
        confirmLabel="Confirm Move-Out Notice"
        loading={busyKey === 'moveout'}
        onConfirm={executeInitiateMoveOut}
        onClose={() => setMoveOutConfirmOpen(false)}
      />

      <RefundOtpModal
        isOpen={otpModalOpen}
        onClose={() => setOtpModalOpen(false)}
        onVerify={handleVerifyRefundOtp}
        amount={myParticipant?.refundRecord?.refundableAmount || 0}
      />

      <MidStayIncidentModal
        isOpen={incidentModalOpen}
        onClose={() => setIncidentModalOpen(false)}
        items={moveIn?.items || []}
        onSubmit={handleLogIncident}
      />
    </div>
  );
}
