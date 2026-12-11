import { Router } from 'express';
import { z } from 'zod';
import {
  createUnitInvite,
  getMyTenancies,
  getTenancyWorkspace,
  initiateMoveOut,
  joinUnitWithInvite,
  listUnitInvites,
  revokeInvite,
} from '../controllers/tenancy.controller.js';
import {
  confirmDepositProof,
  submitDepositProof,
} from '../controllers/deposit.controller.js';
import {
  initiateRoommateRefund,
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
  plannedMoveOutDate: z.string().min(4),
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

router.use(requireAuth);

router.post('/units/:id/invite', createUnitInvite);
router.get('/units/:id/invites', listUnitInvites);
router.delete('/invites/:inviteId', revokeInvite);
router.post('/tenancies/join', validateBody(joinSchema), joinUnitWithInvite);
router.get('/tenancies', getMyTenancies);
router.get('/tenancies/:id', requireTenancyRole('ANY'), getTenancyWorkspace);

router.post(
  '/tenancies/:id/move-out/initiate',
  requireTenancyRole('ANY'),
  validateBody(moveOutSchema),
  initiateMoveOut
);

router.post(
  '/tenancies/:id/deposit-proof',
  requireTenancyRole('TENANT'),
  idemp,
  validateBody(depositProofSchema),
  submitDepositProof
);

router.post(
  '/tenancies/:id/deposit-proof/confirm',
  requireTenancyRole('OWNER'),
  idemp,
  validateBody(confirmDepositSchema),
  confirmDepositProof
);

router.post(
  '/tenancies/:id/refund/initiate',
  requireTenancyRole('OWNER'),
  idemp,
  validateBody(refundInitiateSchema),
  initiateRoommateRefund
);

router.post(
  '/tenancies/:id/refund/verify-otp',
  requireTenancyRole('TENANT'),
  idemp,
  validateBody(refundVerifySchema),
  verifyRoommateRefundOtp
);

export default router;
