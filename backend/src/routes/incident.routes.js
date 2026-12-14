import { Router } from 'express';
import { z } from 'zod';
import {
  acknowledgeIncident,
  createIncident,
  listIncidents,
} from '../controllers/incident.controller.js';
import { requireAuth } from '../middlewares/auth.middleware.js';
import { requireTenancyRole } from '../middlewares/role.middleware.js';
import { validateBody } from '../middlewares/validate.middleware.js';

const router = Router();

const createIncidentSchema = z.object({
  linkedItemId: z.string().min(1),
  title: z.string().min(3).max(160),
  description: z.string().max(1000).optional(),
  mediaUrls: z.array(z.string().url()).optional(),
});

const ackSchema = z.object({
  decision: z.enum(['ACKNOWLEDGED', 'DISPUTED']),
});

router.post(
  '/tenancies/:id/incidents',
  requireAuth,
  requireTenancyRole('ANY'),
  validateBody(createIncidentSchema),
  createIncident
);

router.get('/tenancies/:id/incidents', requireAuth, requireTenancyRole('ANY'), listIncidents);

router.patch(
  '/tenancies/:id/incidents/:incId/ack',
  requireAuth,
  requireTenancyRole('ANY'),
  validateBody(ackSchema),
  acknowledgeIncident
);

export default router;
