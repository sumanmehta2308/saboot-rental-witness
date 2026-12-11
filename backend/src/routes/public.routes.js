import { Router } from 'express';
import { z } from 'zod';
import {
  getSampleSealHash,
  verifyBySealHash,
  verifyOriginalFileHash,
} from '../controllers/publicVerify.controller.js';
import { createRateLimiter } from '../middlewares/rateLimit.middleware.js';
import { validateBody } from '../middlewares/validate.middleware.js';

const router = Router();

const fileHashSchema = z.object({
  sha256Hash: z.string().regex(/^[a-fA-F0-9]{64}$/, 'Valid 64-character SHA-256 hex digest required'),
});

const publicLimiter = createRateLimiter({
  prefix: 'rl_public_verify',
  windowSeconds: 60,
  maxRequests: 60,
});

router.get('/sample-seal', publicLimiter, getSampleSealHash);
router.get('/verify/:sealHash', publicLimiter, verifyBySealHash);
router.post('/verify-file', publicLimiter, validateBody(fileHashSchema), verifyOriginalFileHash);

export default router;
