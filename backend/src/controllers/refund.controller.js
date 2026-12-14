import { User } from '../models/User.model.js';
import { Unit } from '../models/Unit.model.js';
import { Building } from '../models/Building.model.js';
import { Tenancy } from '../models/Tenancy.model.js';
import { Inspection } from '../models/Inspection.model.js';
import { DisputeMediation } from '../models/DisputeMediation.model.js';
import { getRedisClient } from '../config/redis.js';
import { generateAndStoreRefundOtp, verifyRefundOtp } from '../services/otp.service.js';
import {
  MAX_OTP_EMAILS_PER_24_DAYS,
  SLIDING_WINDOW_DAYS,
  consumeEmailOtpSlidingWindow,
  rollbackEmailOtpSlidingWindow,
} from '../services/otpSlidingWindow.service.js';
import { generateSettlementReceiptPdfBuffer } from '../services/pdfReceipt.service.js';
import { createNotification, notifyUsers } from '../services/notification.service.js';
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
  const redis = getRedisClient();
  const quota = await consumeEmailOtpSlidingWindow({
    redis,
    scope: 'refund',
    identifier: `${tenancy._id}:${tenantUserId}`,
  });

  const otp = await generateAndStoreRefundOtp({
    tenancyId: String(tenancy._id),
    tenantUserId: String(tenantUserId),
  });

  let emailWarning = null;
  let mailRes = null;
  try {
    mailRes = await sendMail({
      to: tenantUser.email,
      subject: 'Saboot Refund Confirmation OTP',
      html: `
        <h2>Saboot Deposit Refund Verification</h2>
        <p>Hi ${tenantUser.fullName},</p>
        <p>Your landlord has uploaded a refund proof (UTR: <strong>${utrNumber}</strong>) for <strong>₹${participant.refundRecord.refundableAmount}</strong>.</p>
        <p><strong>Only share or enter this OTP after verifying the amount in your bank/UPI app:</strong></p>
        <h1 style="letter-spacing: 6px;">${otp}</h1>
        <p>This OTP expires in 20 minutes.</p>
      `,
    });
  } catch (mailErr) {
    await rollbackEmailOtpSlidingWindow({
      redis,
      scope: 'refund',
      identifier: `${tenancy._id}:${tenantUserId}`,
      member: quota.member,
    });
    console.warn('[Refund:sendMail] Email dispatch failed:', mailErr.message);
    emailWarning = 'Email delivery delayed; OTP is active in Redis.';
  }

  const isLocalDevMock = Boolean(mailRes?.mocked && process.env.NODE_ENV !== 'production');
  if (isLocalDevMock) {
    console.log(`[Refund:DEV-OTP] Refund OTP for ${tenantUser.email}: ${otp}`);
  }

  await createNotification({
    userId: tenantUserId,
    tenancyId: tenancy._id,
    type: 'REFUND_OTP_SENT',
    title: 'Refund Proof & OTP Sent',
    message: `Owner uploaded refund UTR ${utrNumber} for ₹${participant.refundRecord.refundableAmount}. Verify bank receipt before entering your 20-minute Email OTP.`,
    link: `/tenancies/${tenancy._id}`,
  });

  emitTenancyEvent(tenancy._id, 'refund:otp_sent', {
    tenancyId: tenancy._id,
    tenantUserId,
  });

  res.json({
    success: true,
    refundRecord: participant.refundRecord,
    emailWarning,
    remainingSends: quota.remainingSends,
    maxSends: MAX_OTP_EMAILS_PER_24_DAYS,
    windowDays: SLIDING_WINDOW_DAYS,
    ...(isLocalDevMock ? { devOtpPreview: otp } : {}),
    message: emailWarning
      ? `Refund proof saved (${emailWarning})`
      : isLocalDevMock
        ? `Refund proof saved (local dev OTP generated for ${tenantUser.email})`
        : `Refund proof saved and 20-min 6-digit OTP emailed to ${tenantUser.email}`,
  });
});

export const resendRoommateRefundOtp = asyncHandler(async (req, res) => {
  const tenancy = req.tenancy;
  const isOwner = String(tenancy.ownerId) === String(req.user.id);
  const targetUserId = isOwner && req.body?.tenantUserId ? req.body.tenantUserId : req.user.id;

  const participant = tenancy.tenants.find((t) => String(t.userId) === String(targetUserId));
  if (!participant) {
    throw new AppError('Roommate participant not found', 404, 'PARTICIPANT_NOT_FOUND');
  }
  if (participant.refundRecord.status !== 'OTP_SENT') {
    throw new AppError('Refund OTP has not been initiated yet', 400, 'OTP_NOT_PENDING');
  }

  const tenantUser = await User.findById(targetUserId).select('fullName email').lean();
  const redis = getRedisClient();
  const quota = await consumeEmailOtpSlidingWindow({
    redis,
    scope: 'refund',
    identifier: `${tenancy._id}:${targetUserId}`,
  });

  const otp = await generateAndStoreRefundOtp({
    tenancyId: String(tenancy._id),
    tenantUserId: String(targetUserId),
  });

  let mailRes;
  try {
    mailRes = await sendMail({
      to: tenantUser.email,
      subject: 'Saboot Refund Confirmation OTP (Resent)',
      html: `
        <h2>Saboot Deposit Refund Verification</h2>
        <p>Hi ${tenantUser.fullName},</p>
        <p>Here is your new 6-digit refund verification OTP for <strong>₹${participant.refundRecord.refundableAmount}</strong> (UTR: <strong>${participant.refundRecord.utrNumber}</strong>):</p>
        <h1 style="letter-spacing: 6px;">${otp}</h1>
        <p>This code expires in 20 minutes.</p>
      `,
    });
  } catch (mailErr) {
    await rollbackEmailOtpSlidingWindow({
      redis,
      scope: 'refund',
      identifier: `${tenancy._id}:${targetUserId}`,
      member: quota.member,
    });
    console.warn('[Refund:resendOtp] Email dispatch failed:', mailErr.message);
    throw new AppError('Could not resend refund OTP email right now.', 503, 'EMAIL_DELIVERY_FAILED');
  }

  const isLocalDevMock = Boolean(mailRes?.mocked && process.env.NODE_ENV !== 'production');
  if (isLocalDevMock) {
    console.log(`[Refund:DEV-RESEND-OTP] Refund OTP for ${tenantUser.email}: ${otp}`);
  }

  res.json({
    success: true,
    remainingSends: quota.remainingSends,
    maxSends: MAX_OTP_EMAILS_PER_24_DAYS,
    windowDays: SLIDING_WINDOW_DAYS,
    ...(isLocalDevMock ? { devOtpPreview: otp } : {}),
    message: isLocalDevMock
      ? `Local dev mode: New 20-min refund OTP generated for ${tenantUser.email}`
      : `New 20-min 6-digit refund OTP resent to ${tenantUser.email}`,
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

  await notifyUsers([tenancy.ownerId, ...tenancy.tenants.map((t) => t.userId)], {
    tenancyId: tenancy._id,
    type: 'REFUND_VERIFIED',
    title: allRefundsClosed ? 'Move-Out Settled & Unit Vacant' : 'Roommate Refund Confirmed',
    message: allRefundsClosed
      ? 'All roommate refunds have been verified via Email OTP. The tenancy is archived and the unit is now Vacant.'
      : 'A roommate verified their security deposit refund via Email OTP.',
    link: `/tenancies/${tenancy._id}`,
  });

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

export const downloadSettlementReceipt = asyncHandler(async (req, res) => {
  const tenancy = await Tenancy.findById(req.params.id)
    .populate('buildingId', 'buildingName address')
    .populate('unitId', 'unitNumber securityDepositAmount preAgreedCleaningCharge')
    .populate('ownerId', 'fullName email')
    .populate('tenants.userId', 'fullName email')
    .lean();

  if (!tenancy) throw new AppError('Tenancy not found', 404, 'TENANCY_NOT_FOUND');
  if (tenancy.status !== 'SETTLED_CLOSED') {
    throw new AppError(
      'Final settlement receipt PDF is generated once Move-Out is completely settled.',
      400,
      'TENANCY_NOT_SETTLED'
    );
  }

  const [inspections, dispute] = await Promise.all([
    Inspection.find({ tenancyId: tenancy._id }).lean(),
    DisputeMediation.findOne({ tenancyId: tenancy._id }).lean(),
  ]);

  const moveIn = inspections.find((i) => i.type === 'MOVE_IN') || null;
  const moveOut = inspections.find((i) => i.type === 'MOVE_OUT') || null;

  const pdfBuffer = await generateSettlementReceiptPdfBuffer({
    tenancy,
    unit: tenancy.unitId,
    building: tenancy.buildingId,
    owner: tenancy.ownerId,
    moveIn,
    moveOut,
    dispute,
  });

  const safeUnit = String(tenancy.unitId?.unitNumber || 'unit')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-');
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="saboot-settlement-${safeUnit}.pdf"`
  );
  res.send(pdfBuffer);
});
