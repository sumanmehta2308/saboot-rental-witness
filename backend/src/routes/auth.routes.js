import { Router } from 'express';
import { z } from 'zod';
import {
  changePassword,
  deleteMyAccount,
  forgotPassword,
  getMe,
  getUploadSignature,
  login,
  logout,
  logoutAllDevices,
  refresh,
  register,
  resetPassword,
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
  purpose: z
    .enum(['inspection', 'deposit', 'refund', 'incident', 'dispute', 'agreement', 'owner_kyc'])
    .optional(),
});

const deleteAccountSchema = z.object({
  password: z.string().min(1),
});

const forgotPasswordSchema = z.object({
  email: z.string().email(),
});

const resetPasswordSchema = z.object({
  email: z.string().email(),
  otp: z.string().regex(/^\d{6}$/, 'Reset OTP must be 6 digits'),
  newPassword: z.string().min(8).max(100),
});

const authRateLimit = createRateLimiter({ prefix: 'rl_auth', windowSeconds: 60, maxRequests: 25 });
const forgotRateLimit = createRateLimiter({
  prefix: 'rl_forgot_pwd',
  windowSeconds: 900,
  maxRequests: 8,
});

router.post('/register/send-otp', authRateLimit, validateBody(sendOtpSchema), sendRegisterOtp);
router.post('/register/resend-otp', authRateLimit, validateBody(sendOtpSchema), sendRegisterOtp);
router.post('/register', authRateLimit, validateBody(registerSchema), register);
router.post('/login', authRateLimit, loginLockCheck, validateBody(loginSchema), login);
router.post('/forgot-password', forgotRateLimit, validateBody(forgotPasswordSchema), forgotPassword);
router.post('/reset-password', authRateLimit, validateBody(resetPasswordSchema), resetPassword);
router.post('/refresh', refresh);
router.post('/logout', requireAuth, logout);
router.post('/logout-all', requireAuth, logoutAllDevices);
router.get('/me', requireAuth, getMe);
router.patch('/me', requireAuth, validateBody(updateMeSchema), updateMe);
router.delete('/me', requireAuth, validateBody(deleteAccountSchema), deleteMyAccount);
router.patch('/password', requireAuth, validateBody(changePasswordSchema), changePassword);
router.post('/upload-signature', requireAuth, validateBody(uploadSigSchema), getUploadSignature);

export default router;
