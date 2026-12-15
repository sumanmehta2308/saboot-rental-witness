import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { User } from '../models/User.model.js';
import { Building } from '../models/Building.model.js';
import { Unit } from '../models/Unit.model.js';
import { Tenancy } from '../models/Tenancy.model.js';
import { Invite } from '../models/Invite.model.js';
import { Notification } from '../models/Notification.model.js';
import { getRedisClient, runRedisFailOpen } from '../config/redis.js';
import { createSignedUploadParams } from '../config/cloudinary.js';
import { sendMail } from '../config/mailer.js';
import { AppError, asyncHandler } from '../middlewares/error.middleware.js';
import { clearLoginFailures, recordLoginFailure } from '../middlewares/rateLimit.middleware.js';
import { ensureDemoSeeded } from '../scripts/seed.js';
import {
  MAX_OTP_EMAILS_PER_24_DAYS,
  OTP_VALIDITY_MS,
  OTP_VALIDITY_SECONDS,
  SLIDING_WINDOW_DAYS,
  consumeEmailOtpSlidingWindow,
  rollbackEmailOtpSlidingWindow,
} from '../services/otpSlidingWindow.service.js';

const REFRESH_TTL_SECONDS = 7 * 24 * 60 * 60;
const REG_OTP_TTL_SECONDS = OTP_VALIDITY_SECONDS; // 20 minutes
const RESET_OTP_TTL_MS = OTP_VALIDITY_MS; // 20 minutes
const RESET_OTP_COOLDOWN_MS = 45 * 1000;
const MAX_REG_OTP_ATTEMPTS = 5;

function sha256Hex(val) {
  return crypto.createHash('sha256').update(String(val)).digest('hex');
}

function regOtpKey(email) {
  return `reg_otp:${String(email).toLowerCase().trim()}`;
}

function signTokens(user) {
  const jti = crypto.randomUUID();
  const tokenId = crypto.randomUUID();

  const accessToken = jwt.sign(
    {
      sub: String(user._id),
      email: user.email,
      systemRole: user.systemRole,
      jti,
    },
    process.env.JWT_ACCESS_SECRET,
    { expiresIn: process.env.JWT_ACCESS_EXPIRES || '15m' }
  );

  const refreshToken = jwt.sign(
    {
      sub: String(user._id),
      tokenId,
    },
    process.env.JWT_REFRESH_SECRET,
    { expiresIn: process.env.JWT_REFRESH_EXPIRES || '7d' }
  );

  return { accessToken, refreshToken, tokenId };
}

function setRefreshCookie(res, refreshToken) {
  res.cookie('saboot_refresh', refreshToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
    maxAge: REFRESH_TTL_SECONDS * 1000,
    path: '/api/v1/auth',
  });
}

function sanitizeUser(user) {
  return {
    id: user._id,
    fullName: user.fullName,
    email: user.email,
    phone: user.phone,
    systemRole: user.systemRole,
    ownerVerification: {
      status: user.ownerVerification?.status || 'NOT_SUBMITTED',
      documentType: user.ownerVerification?.documentType || null,
      rejectionReason: user.ownerVerification?.rejectionReason || null,
    },
    trustScore: user.trustScore,
    completedVerifiedTenancies: user.completedVerifiedTenancies,
    isDisputeFlagged: user.isDisputeFlagged,
  };
}

export async function verifySignupOtpRecord(redis, email, otp) {
  const key = regOtpKey(email);
  const raw = await redis.get(key);
  if (!raw) {
    return { valid: false, reason: 'OTP_EXPIRED_OR_NOT_FOUND' };
  }

  const record = JSON.parse(raw);
  if (record.attempts >= MAX_REG_OTP_ATTEMPTS) {
    await redis.del(key);
    return { valid: false, reason: 'OTP_ATTEMPTS_EXCEEDED' };
  }

  const candidateBuf = Buffer.from(sha256Hex(otp), 'hex');
  const expectedBuf = Buffer.from(record.hash, 'hex');
  const isMatch =
    candidateBuf.length === expectedBuf.length && crypto.timingSafeEqual(candidateBuf, expectedBuf);

  if (!isMatch) {
    record.attempts += 1;
    if (record.attempts >= MAX_REG_OTP_ATTEMPTS) {
      await redis.del(key);
      return { valid: false, reason: 'OTP_ATTEMPTS_EXCEEDED' };
    }
    const ttl = await redis.ttl(key);
    await redis.set(key, JSON.stringify(record), 'EX', Math.max(60, ttl));
    return {
      valid: false,
      reason: 'INVALID_OTP',
      attemptsRemaining: Math.max(0, MAX_REG_OTP_ATTEMPTS - record.attempts),
    };
  }

  await redis.del(key);
  return { valid: true };
}

export function verifyPasswordResetOtpRecord(otpRecord, otp) {
  if (!otpRecord?.hash || !otpRecord?.expiresAt) {
    return { valid: false, reason: 'OTP_EXPIRED_OR_NOT_FOUND', shouldClear: false };
  }
  if (new Date(otpRecord.expiresAt).getTime() <= Date.now()) {
    return { valid: false, reason: 'OTP_EXPIRED', shouldClear: true };
  }
  if ((otpRecord.attempts || 0) >= MAX_REG_OTP_ATTEMPTS) {
    return { valid: false, reason: 'OTP_ATTEMPTS_EXCEEDED', shouldClear: true };
  }

  const candidateBuf = Buffer.from(sha256Hex(otp), 'hex');
  const expectedBuf = Buffer.from(otpRecord.hash, 'hex');
  const isMatch =
    candidateBuf.length === expectedBuf.length && crypto.timingSafeEqual(candidateBuf, expectedBuf);

  if (!isMatch) {
    const nextAttempts = (otpRecord.attempts || 0) + 1;
    if (nextAttempts >= MAX_REG_OTP_ATTEMPTS) {
      return { valid: false, reason: 'OTP_ATTEMPTS_EXCEEDED', shouldClear: true, nextAttempts };
    }
    return {
      valid: false,
      reason: 'INVALID_OTP',
      shouldClear: false,
      nextAttempts,
      attemptsRemaining: Math.max(0, MAX_REG_OTP_ATTEMPTS - nextAttempts),
    };
  }

  return { valid: true, shouldClear: true };
}

export const sendRegisterOtp = asyncHandler(async (req, res) => {
  const { fullName, email, phone } = req.body;
  const normalizedEmail = email.toLowerCase().trim();

  const existing = await User.findOne({
    $or: [{ email: normalizedEmail }, { phone }],
  })
    .select('email phone')
    .lean();

  if (existing) {
    const emailConflict = existing.email === normalizedEmail;
    const phoneConflict = existing.phone === phone;
    const message =
      emailConflict && phoneConflict
        ? 'An account with this email and phone number already exists. Please log in instead.'
        : emailConflict
          ? `An account with email ${normalizedEmail} is already registered. Please log in instead.`
          : 'This mobile number is already linked to an existing Saboot account. Please log in instead.';
    throw new AppError(message, 409, 'USER_EXISTS');
  }

  const redis = getRedisClient();
  const quota = await consumeEmailOtpSlidingWindow({
    redis,
    scope: 'register',
    identifier: normalizedEmail,
  });

  const otp = String(crypto.randomInt(100000, 1000000));
  await redis.set(
    regOtpKey(normalizedEmail),
    JSON.stringify({ hash: sha256Hex(otp), attempts: 0 }),
    'EX',
    REG_OTP_TTL_SECONDS
  );

  let mailRes;
  try {
    mailRes = await sendMail({
      to: normalizedEmail,
      subject: 'Saboot Account Verification Code',
      html: `
        <div style="font-family:Inter,Arial,sans-serif;max-width:480px;margin:auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px;">
          <h2 style="margin:0 0 8px;color:#111827;">Verify your Saboot Account</h2>
          <p style="color:#4b5563;font-size:14px;">Hi ${fullName},</p>
          <p style="color:#4b5563;font-size:14px;">Enter this 6-digit verification code to complete your Saboot registration:</p>
          <div style="margin:20px 0;padding:14px 20px;background:#f0fdfa;border:1px solid #99f6e4;border-radius:10px;text-align:center;">
            <span style="font-size:28px;font-weight:700;letter-spacing:8px;color:#0f766e;">${otp}</span>
          </div>
          <p style="color:#6b7280;font-size:12px;">This code expires in 20 minutes. Do not share it with anyone.</p>
        </div>
      `,
    });
  } catch (mailErr) {
    await rollbackEmailOtpSlidingWindow({
      redis,
      scope: 'register',
      identifier: normalizedEmail,
      member: quota.member,
    });
    console.error('[Auth:sendRegisterOtp] Email dispatch failed:', mailErr.message);
    throw new AppError(
      'Verification email service timed out or is unavailable right now. Please try again in a moment or use Quick Demo Access.',
      503,
      'EMAIL_DELIVERY_FAILED'
    );
  }

  const isLocalDevMock = Boolean(mailRes?.mocked && process.env.NODE_ENV !== 'production');
  if (isLocalDevMock) {
    console.log(`[Auth:DEV-OTP] Registration OTP for ${normalizedEmail}: ${otp}`);
  }

  res.json({
    success: true,
    message: isLocalDevMock
      ? `Local dev mode (no SMTP): 20-min OTP generated for ${normalizedEmail}`
      : `6-digit verification OTP sent to ${normalizedEmail} (valid 20 minutes)`,
    remainingSends: quota.remainingSends,
    maxSends: MAX_OTP_EMAILS_PER_24_DAYS,
    windowDays: SLIDING_WINDOW_DAYS,
    ...(isLocalDevMock ? { devOtpPreview: otp } : {}),
  });
});

export const register = asyncHandler(async (req, res) => {
  const { fullName, email, phone, password, otp } = req.body;
  const normalizedEmail = email.toLowerCase().trim();

  const existing = await User.findOne({
    $or: [{ email: normalizedEmail }, { phone }],
  })
    .select('email phone')
    .lean();

  if (existing) {
    const emailConflict = existing.email === normalizedEmail;
    const message = emailConflict
      ? `An account with email ${normalizedEmail} is already registered. Please log in instead.`
      : 'This mobile number is already linked to an existing Saboot account. Please log in instead.';
    throw new AppError(message, 409, 'USER_EXISTS');
  }

  const redis = getRedisClient();
  const otpCheck = await verifySignupOtpRecord(redis, normalizedEmail, otp);
  if (!otpCheck.valid) {
    throw new AppError(
      otpCheck.reason === 'OTP_EXPIRED_OR_NOT_FOUND'
        ? 'Email OTP expired or not requested. Please request a new verification code.'
        : otpCheck.reason === 'OTP_ATTEMPTS_EXCEEDED'
          ? 'Too many incorrect OTP attempts. Please request a new code.'
          : `Invalid verification OTP (${otpCheck.attemptsRemaining} attempts remaining)`,
      400,
      otpCheck.reason
    );
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await User.create({
    fullName,
    email: normalizedEmail,
    phone,
    passwordHash,
    systemRole: 'USER',
  });

  const { accessToken, refreshToken, tokenId } = signTokens(user);
  await redis.set(`refresh:${user._id}:${tokenId}`, '1', 'EX', REFRESH_TTL_SECONDS).catch(() => {});

  setRefreshCookie(res, refreshToken);
  res.status(201).json({
    success: true,
    accessToken,
    user: sanitizeUser(user),
  });
});

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const normalizedEmail = email.toLowerCase().trim();

  // Check database first so existing accounts (including demo accounts) log in without waiting on seeding
  let user = await User.findOne({ email: normalizedEmail }).select('+passwordHash').lean();
  if (!user && normalizedEmail.endsWith('@saboot.app')) {
    await ensureDemoSeeded().catch(() => {});
    user = await User.findOne({ email: normalizedEmail }).select('+passwordHash').lean();
  }

  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    recordLoginFailure(req.ip, email).catch(() => {});
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  const { accessToken, refreshToken, tokenId } = signTokens(user);
  clearLoginFailures(req.ip, email).catch(() => {});
  await runRedisFailOpen(
    (redis) => redis.set(`refresh:${user._id}:${tokenId}`, '1', 'EX', REFRESH_TTL_SECONDS),
    null,
    450
  );

  setRefreshCookie(res, refreshToken);
  res.json({
    success: true,
    accessToken,
    user: sanitizeUser(user),
  });
});

export const refresh = asyncHandler(async (req, res) => {
  const token = req.cookies?.saboot_refresh;
  if (!token) {
    throw new AppError('Refresh token missing', 401, 'REFRESH_MISSING');
  }

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_REFRESH_SECRET);
  } catch {
    throw new AppError('Invalid or expired refresh token', 401, 'REFRESH_INVALID');
  }

  const redis = getRedisClient();
  const key = `refresh:${decoded.sub}:${decoded.tokenId}`;
  const exists = await redis.get(key);
  if (!exists) {
    throw new AppError('Refresh session revoked', 401, 'REFRESH_REVOKED');
  }

  const user = await User.findById(decoded.sub);
  if (!user) {
    throw new AppError('User not found', 401, 'USER_NOT_FOUND');
  }
  if (user.tokensInvalidBefore && decoded.iat && decoded.iat * 1000 < user.tokensInvalidBefore.getTime()) {
    throw new AppError('Refresh session invalidated across all devices', 401, 'SESSION_REVOKED_ALL');
  }

  await redis.del(key);
  const { accessToken, refreshToken, tokenId } = signTokens(user);
  await redis.set(`refresh:${user._id}:${tokenId}`, '1', 'EX', REFRESH_TTL_SECONDS);

  setRefreshCookie(res, refreshToken);
  res.json({
    success: true,
    accessToken,
    user: sanitizeUser(user),
  });
});

export const logout = asyncHandler(async (req, res) => {
  const redis = getRedisClient();

  if (req.user?.jti && req.user?.exp) {
    const remainingSeconds = Math.max(60, req.user.exp - Math.floor(Date.now() / 1000));
    await redis.set(`bl:access:${req.user.jti}`, '1', 'EX', remainingSeconds);
  }

  const token = req.cookies?.saboot_refresh;
  if (token) {
    try {
      const decoded = jwt.verify(token, process.env.JWT_REFRESH_SECRET);
      await redis.del(`refresh:${decoded.sub}:${decoded.tokenId}`);
    } catch {
      
    }
  }

  res.clearCookie('saboot_refresh', { path: '/api/v1/auth' });
  res.json({ success: true, message: 'Logged out cleanly' });
});

export const logoutAllDevices = asyncHandler(async (req, res) => {
  const redis = getRedisClient();
  const userId = req.user.id;
  const now = new Date();

  await User.updateOne({ _id: userId }, { $set: { tokensInvalidBefore: now } });

  try {
    await redis.set(`session_revoked_before:${userId}`, String(now.getTime()), 'EX', REFRESH_TTL_SECONDS);
    if (req.user?.jti && req.user?.exp) {
      const remainingSeconds = Math.max(60, req.user.exp - Math.floor(Date.now() / 1000));
      await redis.set(`bl:access:${req.user.jti}`, '1', 'EX', remainingSeconds);
    }
    const keys = await redis.keys(`refresh:${userId}:*`);
    if (keys.length > 0) {
      await redis.del(...keys);
    }
  } catch (err) {
    console.warn('[Auth:logoutAllDevices] Redis cleanup partial:', err.message);
  }

  res.clearCookie('saboot_refresh', { path: '/api/v1/auth' });
  res.json({
    success: true,
    message: 'Signed out from all active devices and sessions.',
  });
});

export const deleteMyAccount = asyncHandler(async (req, res) => {
  const { password } = req.body;
  const userId = req.user.id;

  const user = await User.findById(userId).select('+passwordHash');
  if (!user) throw new AppError('User not found', 404, 'USER_NOT_FOUND');

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    throw new AppError('Password is incorrect. Account deletion aborted.', 401, 'INVALID_PASSWORD');
  }

  const [activeOwnedUnit, activeTenancy] = await Promise.all([
    Unit.exists({ ownerId: userId, occupancyStatus: { $ne: 'VACANT' } }),
    Tenancy.exists({
      $or: [{ ownerId: userId }, { 'tenants.userId': userId }],
      status: { $ne: 'SETTLED_CLOSED' },
    }),
  ]);

  if (activeOwnedUnit || activeTenancy) {
    throw new AppError(
      'Cannot delete account while you have active or unsettled tenancies. Complete Move-Out settlements first.',
      400,
      'ACTIVE_TENANCIES_EXIST'
    );
  }

  const hasHistoricalTenancies = await Tenancy.exists({
    $or: [{ ownerId: userId }, { 'tenants.userId': userId }],
  });

  if (hasHistoricalTenancies) {
    throw new AppError(
      'Accounts linked to archived sealed rental tenancies cannot be permanently purged for legal evidence integrity. Use "Sign Out From All Devices" instead.',
      400,
      'SEALED_HISTORY_EXISTS'
    );
  }

  await Promise.all([
    Invite.deleteMany({ ownerId: userId }),
    Unit.deleteMany({ ownerId: userId }),
    Building.deleteMany({ ownerId: userId }),
    Notification.deleteMany({ userId }),
    User.deleteOne({ _id: userId }),
  ]);

  try {
    const redis = getRedisClient();
    const nowMs = Date.now();
    await redis.set(`session_revoked_before:${userId}`, String(nowMs), 'EX', REFRESH_TTL_SECONDS);
    const keys = await redis.keys(`refresh:${userId}:*`);
    if (keys.length > 0) await redis.del(...keys);
  } catch {
    // Non-fatal
  }

  res.clearCookie('saboot_refresh', { path: '/api/v1/auth' });
  res.json({ success: true, message: 'Account and unsealed property setup permanently deleted.' });
});

export const getMe = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id);
  if (!user) {
    throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  }
  res.json({ success: true, user: sanitizeUser(user) });
});

export const updateMe = asyncHandler(async (req, res) => {
  const { fullName, phone } = req.body;
  const user = await User.findById(req.user.id);
  if (!user) {
    throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  }

  if (phone && phone !== user.phone) {
    const phoneTaken = await User.exists({ phone, _id: { $ne: user._id } });
    if (phoneTaken) {
      throw new AppError('Phone number is already used by another account', 409, 'PHONE_EXISTS');
    }
    user.phone = phone;
  }
  if (fullName) {
    user.fullName = fullName;
  }

  await user.save();
  res.json({ success: true, user: sanitizeUser(user) });
});

export const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const user = await User.findById(req.user.id).select('+passwordHash');
  if (!user) {
    throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  }

  const matches = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!matches) {
    throw new AppError('Current password is incorrect', 401, 'INVALID_CURRENT_PASSWORD');
  }

  user.passwordHash = await bcrypt.hash(newPassword, 10);
  await user.save();

  res.json({ success: true, message: 'Password updated successfully' });
});

export const forgotPassword = asyncHandler(async (req, res) => {
  const normalizedEmail = req.body.email.toLowerCase().trim();
  const user = await User.findOne({ email: normalizedEmail }).select(
    '+passwordResetOtp.hash +passwordResetOtp.expiresAt +passwordResetOtp.attempts +passwordResetOtp.lastSentAt'
  );

  if (!user) {
    throw new AppError('No Saboot account found with this email address.', 404, 'USER_NOT_FOUND');
  }

  const lastSentAt = user.passwordResetOtp?.lastSentAt;
  if (lastSentAt && Date.now() - new Date(lastSentAt).getTime() < RESET_OTP_COOLDOWN_MS) {
    const waitSec = Math.ceil(
      (RESET_OTP_COOLDOWN_MS - (Date.now() - new Date(lastSentAt).getTime())) / 1000
    );
    throw new AppError(
      `Please wait ${waitSec}s before requesting another password reset OTP.`,
      429,
      'OTP_COOLDOWN'
    );
  }

  const redis = getRedisClient();
  const quota = await consumeEmailOtpSlidingWindow({
    redis,
    scope: 'forgot_pwd',
    identifier: normalizedEmail,
  });

  const otp = String(crypto.randomInt(100000, 1000000));
  user.passwordResetOtp = {
    hash: sha256Hex(otp),
    expiresAt: new Date(Date.now() + RESET_OTP_TTL_MS),
    attempts: 0,
    lastSentAt: new Date(),
  };
  await user.save();

  let mailRes;
  try {
    mailRes = await sendMail({
      to: normalizedEmail,
      subject: 'Saboot Password Reset Verification Code',
      html: `
        <div style="font-family:Inter,Arial,sans-serif;max-width:480px;margin:auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px;">
          <h2 style="margin:0 0 8px;color:#111827;">Reset your Saboot Password</h2>
          <p style="color:#4b5563;font-size:14px;">Hi ${user.fullName},</p>
          <p style="color:#4b5563;font-size:14px;">Use this 6-digit OTP to reset your Saboot password:</p>
          <div style="margin:20px 0;padding:14px 20px;background:#f0fdfa;border:1px solid #99f6e4;border-radius:10px;text-align:center;">
            <span style="font-size:28px;font-weight:700;letter-spacing:8px;color:#0f766e;">${otp}</span>
          </div>
          <p style="color:#6b7280;font-size:12px;">This code expires in 20 minutes. If you did not request a reset, ignore this email.</p>
        </div>
      `,
    });
  } catch (mailErr) {
    await rollbackEmailOtpSlidingWindow({
      redis,
      scope: 'forgot_pwd',
      identifier: normalizedEmail,
      member: quota.member,
    });
    user.passwordResetOtp = { hash: null, expiresAt: null, attempts: 0, lastSentAt: null };
    await user.save().catch(() => {});
    console.error('[Auth:forgotPassword] Email dispatch failed:', mailErr.message);
    throw new AppError(
      'Verification email service timed out or is unavailable right now. Please try again shortly.',
      503,
      'EMAIL_DELIVERY_FAILED'
    );
  }

  const isLocalDevMock = Boolean(mailRes?.mocked && process.env.NODE_ENV !== 'production');
  if (isLocalDevMock) {
    console.log(`[Auth:DEV-FORGOT-OTP] Password reset OTP for ${normalizedEmail}: ${otp}`);
  }

  res.json({
    success: true,
    message: isLocalDevMock
      ? `Local dev mode (no SMTP): 20-min Reset OTP generated for ${normalizedEmail}`
      : `6-digit password reset OTP sent to ${normalizedEmail} (valid 20 minutes)`,
    remainingSends: quota.remainingSends,
    maxSends: MAX_OTP_EMAILS_PER_24_DAYS,
    windowDays: SLIDING_WINDOW_DAYS,
    ...(isLocalDevMock ? { devOtpPreview: otp } : {}),
  });
});

export const resetPassword = asyncHandler(async (req, res) => {
  const { email, otp, newPassword } = req.body;
  const normalizedEmail = email.toLowerCase().trim();

  const user = await User.findOne({ email: normalizedEmail }).select(
    '+passwordHash +passwordResetOtp.hash +passwordResetOtp.expiresAt +passwordResetOtp.attempts +passwordResetOtp.lastSentAt'
  );

  if (!user) {
    throw new AppError('No Saboot account found with this email address.', 404, 'USER_NOT_FOUND');
  }

  const check = verifyPasswordResetOtpRecord(user.passwordResetOtp, otp);
  if (!check.valid) {
    if (check.shouldClear) {
      user.passwordResetOtp = { hash: null, expiresAt: null, attempts: 0, lastSentAt: null };
      await user.save();
    } else if (check.nextAttempts !== undefined) {
      user.passwordResetOtp.attempts = check.nextAttempts;
      await user.save();
    }

    throw new AppError(
      check.reason === 'OTP_EXPIRED'
        ? 'Your password reset OTP has expired (20-minute limit). Please request a new OTP.'
        : check.reason === 'OTP_EXPIRED_OR_NOT_FOUND'
          ? 'No active password reset OTP found. Please request a reset code first.'
          : check.reason === 'OTP_ATTEMPTS_EXCEEDED'
            ? 'Too many wrong OTP attempts. Please request a fresh password reset OTP.'
            : `Invalid reset OTP (${check.attemptsRemaining} attempts remaining)`,
      400,
      check.reason
    );
  }

  user.passwordHash = await bcrypt.hash(newPassword, 10);
  user.passwordResetOtp = { hash: null, expiresAt: null, attempts: 0, lastSentAt: null };
  await user.save();

  await clearLoginFailures(req.ip, normalizedEmail);

  res.json({
    success: true,
    message: 'Password reset successfully. You can now sign in with your new password.',
  });
});

export const getUploadSignature = asyncHandler(async (req, res) => {
  const { purpose = 'inspection' } = req.body;
  const folderMap = {
    inspection: 'saboot/inspections',
    deposit: 'saboot/deposits',
    refund: 'saboot/refunds',
    incident: 'saboot/incidents',
    dispute: 'saboot/disputes',
    agreement: 'saboot/agreements',
    owner_kyc: 'saboot/kyc_private',
  };

  const folder = folderMap[purpose] || 'saboot/inspections';
  const deliveryType = purpose === 'owner_kyc' ? 'authenticated' : 'upload';

  const signed = createSignedUploadParams({ folder, deliveryType });
  res.json({ success: true, uploadParams: signed });
});
