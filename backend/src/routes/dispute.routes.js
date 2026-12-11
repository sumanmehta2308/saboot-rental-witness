import { Router } from 'express';
import { z } from 'zod';
import {
  escalateToMediation,
  listMediatorQueue,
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
      claimedAmount: z.number().min(0),
    })
  ),
});

const respondSchema = z.object({
  responses: z.array(
    z.object({
      linkedItemId: z.string().min(1),
      tenantStatus: z.enum(['ACCEPTED', 'DISPUTED']),
    })
  ),
});

const resolveSchema = z.object({
  finalApprovedDeduction: z.number().min(0),
  mediatorDecisionNote: z.string().min(5).max(1000),
});

router.use(requireAuth);

router.post(
  '/tenancies/:id/disputes/claims',
  requireTenancyRole('OWNER'),
  validateBody(claimsSchema),
  submitDeductionClaims
);

router.patch(
  '/tenancies/:id/disputes/respond',
  requireTenancyRole('TENANT'),
  validateBody(respondSchema),
  respondToDeductions
);

router.post('/disputes/:id/escalate', escalateToMediation);

router.get(
  '/disputes/mediator/queue',
  requireSystemRole('MEDIATOR', 'ADMIN'),
  listMediatorQueue
);

router.patch(
  '/disputes/:id/resolve',
  requireSystemRole('MEDIATOR', 'ADMIN'),
  validateBody(resolveSchema),
  resolveMediation
);

export default router;
