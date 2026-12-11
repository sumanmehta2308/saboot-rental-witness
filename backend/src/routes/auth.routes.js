import { Router } from 'express';
import { z } from 'zod';
import {
  changePassword,
  getMe,
  getUploadSignature,
  login,
  logout,
  refresh,
  register,
  sendRegisterOtp,
  updateMe,
} from '../controllers/auth.controller.js';
import { requireAuth } from '../middlewares/auth.middleware.js';
import { createRateLimiter, loginLockCheck } from '../middlewares/rateLimit.middleware.js';
import { validateBody } from '../middlewares/validate.middleware.js';

const router = Router();

const sendOtpSchema = z.object({
  fullName: z.string().min(2).max(120),
  email: z.string().email(),
  phone: z.string().min(10).max(15),
  password: z.string().min(8).max(100),
});

const registerSchema = sendOtpSchema.extend({
  otp: z.string().regex(/^\d{6}$/, 'Verification OTP must be 6 digits'),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const updateMeSchema = z.object({
  fullName: z.string().min(2).max(120).optional(),
  phone: z.string().min(10).max(15).optional(),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8).max(100),
});

const uploadSigSchema = z.object({
  purpose: z.enum(['inspection', 'deposit', 'refund', 'incident', 'owner_kyc']).optional(),
});

const authRateLimit = createRateLimiter({ prefix: 'rl_auth', windowSeconds: 60, maxRequests: 25 });

router.post('/register/send-otp', authRateLimit, validateBody(sendOtpSchema), sendRegisterOtp);
router.post('/register', authRateLimit, validateBody(registerSchema), register);
router.post('/login', authRateLimit, loginLockCheck, validateBody(loginSchema), login);
router.post('/refresh', refresh);
router.post('/logout', requireAuth, logout);
router.get('/me', requireAuth, getMe);
router.patch('/me', requireAuth, validateBody(updateMeSchema), updateMe);
router.patch('/password', requireAuth, validateBody(changePasswordSchema), changePassword);
router.post('/upload-signature', requireAuth, validateBody(uploadSigSchema), getUploadSignature);

export default router;
