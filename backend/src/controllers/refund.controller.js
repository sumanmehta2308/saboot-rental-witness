import { User } from '../models/User.model.js';
import { Unit } from '../models/Unit.model.js';
import { DisputeMediation } from '../models/DisputeMediation.model.js';
import { generateAndStoreRefundOtp, verifyRefundOtp } from '../services/otp.service.js';
import { updateOwnerTrustOnSettlement } from '../services/trustScore.service.js';
import { calculateProportionalRefundSplit } from '../services/deduction.service.js';
import { sendMail } from '../config/mailer.js';
import { AppError, asyncHandler } from '../middlewares/error.middleware.js';
import { emitTenancyEvent } from '../sockets/socketManager.js';

export function applyPreAgreedCleaningSplits(tenancy, unit) {
  const splits = calculateProportionalRefundSplit({
    totalDeposit: unit.securityDepositAmount,
    totalApprovedDeduction: unit.preAgreedCleaningCharge || 0,
    tenants: tenancy.tenants,
  });

  const byUser = new Map(splits.map((s) => [s.userId, s]));
  for (const tenant of tenancy.tenants) {
    const split = byUser.get(String(tenant.userId));
    if (split && tenant.refundRecord.status === 'NOT_INITIATED') {
      tenant.refundRecord.refundableAmount = split.refundableAmount;
    }
  }
  return splits;
}

export const initiateRoommateRefund = asyncHandler(async (req, res) => {
  const { tenantUserId, screenshotUrl, publicId, utrNumber } = req.body;
  const tenancy = req.tenancy;

  const participant = tenancy.tenants.find(
    (t) => String(t.userId) === String(tenantUserId)
  );
  if (!participant) {
    throw new AppError('Roommate participant not found', 404, 'PARTICIPANT_NOT_FOUND');
  }

  const dispute = await DisputeMediation.findOne({ tenancyId: tenancy._id }).lean();
  if (dispute && dispute.status !== 'RESOLVED') {
    throw new AppError(
      'Cannot initiate refund while deduction negotiation or mediation is unresolved',
      400,
      'DISPUTE_UNRESOLVED'
    );
  }

  
  if (!dispute) {
    const unit = await Unit.findById(tenancy.unitId).lean();
    if (!unit) throw new AppError('Unit not found', 404, 'UNIT_NOT_FOUND');
    applyPreAgreedCleaningSplits(tenancy, unit);
  }

  participant.refundRecord.screenshotUrl = screenshotUrl;
  participant.refundRecord.publicId = publicId || null;
  participant.refundRecord.utrNumber = utrNumber;
  participant.refundRecord.status = 'OTP_SENT';
  await tenancy.save();

  const tenantUser = await User.findById(tenantUserId).select('fullName email').lean();
  const otp = await generateAndStoreRefundOtp({
    tenancyId: String(tenancy._id),
    tenantUserId: String(tenantUserId),
  });

  await sendMail({
    to: tenantUser.email,
    subject: 'Saboot Refund Confirmation OTP',
    html: `
      <h2>Saboot Deposit Refund Verification</h2>
      <p>Hi ${tenantUser.fullName},</p>
      <p>Your landlord has uploaded a refund proof (UTR: <strong>${utrNumber}</strong>) for <strong>₹${participant.refundRecord.refundableAmount}</strong>.</p>
      <p><strong>Only share or enter this OTP after verifying the amount in your bank/UPI app:</strong></p>
      <h1 style="letter-spacing: 6px;">${otp}</h1>
      <p>This OTP expires in 24 hours.</p>
    `,
  });

  emitTenancyEvent(tenancy._id, 'refund:otp_sent', {
    tenancyId: tenancy._id,
    tenantUserId,
  });

  res.json({
    success: true,
    refundRecord: participant.refundRecord,
    message: `Refund proof saved and 6-digit OTP emailed to ${tenantUser.email}`,
  });
});

export const verifyRoommateRefundOtp = asyncHandler(async (req, res) => {
  const { otp } = req.body;
  const tenancy = req.tenancy;

  const participant = tenancy.tenants.find(
    (t) => String(t.userId) === String(req.user.id)
  );
  if (!participant) {
    throw new AppError('Roommate participant not found', 404, 'PARTICIPANT_NOT_FOUND');
  }
  if (participant.refundRecord.status !== 'OTP_SENT') {
    throw new AppError('No pending refund OTP for your account', 400, 'OTP_NOT_PENDING');
  }

  const check = await verifyRefundOtp({
    tenancyId: String(tenancy._id),
    tenantUserId: String(req.user.id),
    otp,
  });

  if (!check.valid) {
    throw new AppError(`OTP verification failed: ${check.reason}`, 400, check.reason);
  }

  participant.refundRecord.status = 'VERIFIED_CLOSED';
  participant.refundRecord.verifiedAt = new Date();

  const allRefundsClosed = tenancy.tenants.every(
    (t) => t.refundRecord?.status === 'VERIFIED_CLOSED'
  );

  let trustUpdate = null;
  if (allRefundsClosed) {
    tenancy.status = 'SETTLED_CLOSED';
    const unit = await Unit.findById(tenancy.unitId);
    if (unit) {
      unit.occupancyStatus = 'VACANT';
      await unit.save();
    }

    const dispute = await DisputeMediation.findOne({ tenancyId: tenancy._id }).lean();
    const claimedSum = (dispute?.claimedDeductions || []).reduce(
      (s, c) => s + c.claimedAmount,
      0
    );
    trustUpdate = await updateOwnerTrustOnSettlement({
      tenancy,
      hadMediatorEscalation: Boolean(dispute?.mediationEscalated),
      mediatorReducedClaim: Boolean(
        dispute?.mediationEscalated && dispute.finalApprovedDeduction < claimedSum
      ),
    });
  }

  await tenancy.save();

  emitTenancyEvent(tenancy._id, 'refund:verified', {
    tenancyId: tenancy._id,
    tenantUserId: req.user.id,
    tenancySettled: allRefundsClosed,
  });

  res.json({
    success: true,
    tenancyStatus: tenancy.status,
    allRefundsClosed,
    trustUpdate,
  });
});
