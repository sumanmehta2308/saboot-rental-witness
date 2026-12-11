import { Router } from 'express';
import authRoutes from './auth.routes.js';
import adminRoutes from './admin.routes.js';
import buildingRoutes from './building.routes.js';
import tenancyRoutes from './tenancy.routes.js';
import inspectionRoutes from './inspection.routes.js';
import incidentRoutes from './incident.routes.js';
import disputeRoutes from './dispute.routes.js';
import publicRoutes from './public.routes.js';

const router = Router();

router.get('/health', (_req, res) => {
  res.json({
    success: true,
    service: 'saboot-api',
    version: '6.0.0',
    timestamp: new Date().toISOString(),
  });
});

router.use('/auth', authRoutes);
router.use('/', adminRoutes);
router.use('/buildings', buildingRoutes);
router.use('/', tenancyRoutes);
router.use('/inspections', inspectionRoutes);
router.use('/', incidentRoutes);
router.use('/', disputeRoutes);
router.use('/public', publicRoutes);

export default router;
