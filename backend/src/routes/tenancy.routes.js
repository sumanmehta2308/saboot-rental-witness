import { Router } from 'express';
import { z } from 'zod';
import {
  createUnitInvite,
  getMyTenancies,
  getTenancyWorkspace,
  initiateMoveOut,
  joinUnitWithInvite,
  listUnitInvites,
  removeRoommate,
  replaceRoommate,
  revokeInvite,
  updateLeaseDetails,
} from '../controllers/tenancy.controller.js';
import {
  confirmDepositProof,
  submitDepositProof,
} from '../controllers/deposit.controller.js';
import {
  downloadSettlementReceipt,
  initiateRoommateRefund,
  resendRoommateRefundOtp,
  verifyRoommateRefundOtp,
} from '../controllers/refund.controller.js';
import { requireAuth } from '../middlewares/auth.middleware.js';
import { requireTenancyRole } from '../middlewares/role.middleware.js';
import { validateBody } from '../middlewares/validate.middleware.js';
import { idempotencyGuard } from '../middlewares/idempotency.middleware.js';

const router = Router();
const idemp = idempotencyGuard();

const joinSchema = z.object({
  code: z.string().min(4).max(20),
  depositShareAmount: z.number().min(0),
});

const depositProofSchema = z.object({
  mode: z.enum(['UPI', 'BANK_TRANSFER', 'CASH']),
  utrNumber: z.string().min(2).max(80),
  screenshotUrl: z.string().url(),
  publicId: z.string().optional(),
});

const confirmDepositSchema = z.object({
  tenantUserId: z.string().min(1),
  decision: z.enum(['VERIFIED', 'REJECTED']),
  rejectionReason: z.string().max(300).optional(),
});

const moveOutSchema = z.object({
  plannedMoveOutDate: z.string().optional(),
});

const refundInitiateSchema = z.object({
  tenantUserId: z.string().min(1),
  screenshotUrl: z.string().url(),
  publicId: z.string().optional(),
  utrNumber: z.string().min(2).max(80),
});

const refundVerifySchema = z.object({
  otp: z.string().regex(/^\d{6}$/, 'OTP must be 6 digits'),
});

const refundResendSchema = z.object({
  tenantUserId: z.string().optional(),
});

const leaseUpdateSchema = z.object({
  monthlyRent: z.number().min(0).nullable().optional(),
  leaseStartDate: z.string().nullable().optional(),
  leaseEndDate: z.string().nullable().optional(),
  noticePeriodDays: z.number().int().min(0).max(180).optional(),
  agreementUrl: z.string().url().nullable().optional(),
  agreementPublicId: z.string().nullable().optional(),
});

const replaceRoommateSchema = z.object({
  outgoingUserId: z.string().min(1),
  incomingEmail: z.string().email(),
});

router.post('/units/:id/invite', requireAuth, createUnitInvite);
router.get('/units/:id/invites', requireAuth, listUnitInvites);
router.delete('/invites/:inviteId', requireAuth, revokeInvite);
router.post('/tenancies/join', requireAuth, validateBody(joinSchema), joinUnitWithInvite);
router.get('/tenancies', requireAuth, getMyTenancies);
router.get('/tenancies/:id', requireAuth, requireTenancyRole('ANY'), getTenancyWorkspace);

router.post(
  '/tenancies/:id/move-out/initiate',
  requireAuth,
  requireTenancyRole('ANY'),
  validateBody(moveOutSchema),
  initiateMoveOut
);

router.post(
  '/tenancies/:id/deposit-proof',
  requireAuth,
  requireTenancyRole('TENANT'),
  idemp,
  validateBody(depositProofSchema),
  submitDepositProof
);

router.post(
  '/tenancies/:id/deposit-proof/confirm',
  requireAuth,
  requireTenancyRole('OWNER'),
  idemp,
  validateBody(confirmDepositSchema),
  confirmDepositProof
);

router.post(
  '/tenancies/:id/refund/initiate',
  requireAuth,
  requireTenancyRole('OWNER'),
  idemp,
  validateBody(refundInitiateSchema),
  initiateRoommateRefund
);

router.post(
  '/tenancies/:id/refund/verify-otp',
  requireAuth,
  requireTenancyRole('TENANT'),
  idemp,
  validateBody(refundVerifySchema),
  verifyRoommateRefundOtp
);

router.post(
  '/tenancies/:id/refund/resend-otp',
  requireAuth,
  requireTenancyRole('ANY'),
  validateBody(refundResendSchema),
  resendRoommateRefundOtp
);

router.get(
  '/tenancies/:id/settlement-receipt',
  requireAuth,
  requireTenancyRole('ANY'),
  downloadSettlementReceipt
);

router.patch(
  '/tenancies/:id/lease',
  requireAuth,
  requireTenancyRole('OWNER'),
  validateBody(leaseUpdateSchema),
  updateLeaseDetails
);

router.delete(
  '/tenancies/:id/roommates/:tenantUserId',
  requireAuth,
  requireTenancyRole('ANY'),
  removeRoommate
);

router.post(
  '/tenancies/:id/roommates/replace',
  requireAuth,
  requireTenancyRole('OWNER'),
  validateBody(replaceRoommateSchema),
  replaceRoommate
);

export default router;
