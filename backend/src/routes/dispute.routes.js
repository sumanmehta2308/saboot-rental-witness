import { Router } from 'express';
import { z } from 'zod';
import {
  escalateToMediation,
  listMediatorQueue,
  listMediatorResolutionHistory,
  resolveMediation,
  respondToDeductions,
  submitDeductionClaims,
} from '../controllers/dispute.controller.js';
import { requireAuth } from '../middlewares/auth.middleware.js';
import { requireSystemRole, requireTenancyRole } from '../middlewares/role.middleware.js';
import { validateBody } from '../middlewares/validate.middleware.js';

const router = Router();

const claimsSchema = z.object({
  claimedDeductions: z.array(
    z.object({
      linkedItemId: z.string().min(1),
      itemName: z.string().optional(),
      reason: z.string().min(2).max(400),
      evidencePhotoUrl: z.string().url().optional().or(z.literal('')),
      claimedAmount: z.number().min(0),
    })
  ),
});

const respondSchema = z.object({
  responses: z.array(
    z.object({
      linkedItemId: z.string().min(1),
      tenantStatus: z.enum(['ACCEPTED', 'DISPUTED']),
      tenantCounterNote: z.string().max(500).optional(),
      tenantEvidencePhotoUrl: z.string().url().optional().or(z.literal('')),
    })
  ),
});

const resolveSchema = z.object({
  finalApprovedDeduction: z.number().min(0),
  mediatorDecisionNote: z.string().min(5).max(1000),
});

router.post(
  '/tenancies/:id/disputes/claims',
  requireAuth,
  requireTenancyRole('OWNER'),
  validateBody(claimsSchema),
  submitDeductionClaims
);

router.patch(
  '/tenancies/:id/disputes/respond',
  requireAuth,
  requireTenancyRole('TENANT'),
  validateBody(respondSchema),
  respondToDeductions
);

router.post('/disputes/:id/escalate', requireAuth, escalateToMediation);

router.get(
  '/disputes/mediator/queue',
  requireAuth,
  requireSystemRole('MEDIATOR', 'ADMIN'),
  listMediatorQueue
);

router.get(
  '/disputes/mediator/history',
  requireAuth,
  requireSystemRole('MEDIATOR', 'ADMIN'),
  listMediatorResolutionHistory
);

router.patch(
  '/disputes/:id/resolve',
  requireAuth,
  requireSystemRole('MEDIATOR', 'ADMIN'),
  validateBody(resolveSchema),
  resolveMediation
);

export default router;
