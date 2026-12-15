import { Router } from 'express';
import { z } from 'zod';
import {
  listAdminVerificationHistory,
  listPendingVerifications,
  reviewOwnerVerification,
  submitOwnerVerification,
} from '../controllers/admin.controller.js';
import { requireAuth } from '../middlewares/auth.middleware.js';
import { requireSystemRole } from '../middlewares/role.middleware.js';
import { validateBody } from '../middlewares/validate.middleware.js';

const router = Router();

const kycSubmitSchema = z.object({
  documentType: z.enum(['ELECTRICITY_BILL', 'PROPERTY_TAX']),
  cloudinaryPublicId: z.string().min(3),
});

const kycReviewSchema = z.object({
  decision: z.enum(['VERIFIED', 'REJECTED']),
  rejectionReason: z.string().max(300).optional(),
});

router.post(
  '/users/owner-verification',
  requireAuth,
  validateBody(kycSubmitSchema),
  submitOwnerVerification
);

router.get(
  '/admin/verifications',
  requireAuth,
  requireSystemRole('ADMIN'),
  listPendingVerifications
);

router.get(
  '/admin/verifications/history',
  requireAuth,
  requireSystemRole('ADMIN'),
  listAdminVerificationHistory
);

router.patch(
  '/admin/verifications/:userId',
  requireAuth,
  requireSystemRole('ADMIN'),
  validateBody(kycReviewSchema),
  reviewOwnerVerification
);

export default router;
