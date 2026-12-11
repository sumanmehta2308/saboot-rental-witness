import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { User } from '../models/User.model.js';
import { getRedisClient } from '../config/redis.js';
import { createSignedUploadParams } from '../config/cloudinary.js';
import { sendMail } from '../config/mailer.js';
import { AppError, asyncHandler } from '../middlewares/error.middleware.js';
import { clearLoginFailures, recordLoginFailure } from '../middlewares/rateLimit.middleware.js';

const REFRESH_TTL_SECONDS = 7 * 24 * 60 * 60;
const REG_OTP_TTL_SECONDS = 10 * 60; 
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

export const sendRegisterOtp = asyncHandler(async (req, res) => {
  const { fullName, email, phone } = req.body;
  const normalizedEmail = email.toLowerCase().trim();

  const existing = await User.findOne({
    $or: [{ email: normalizedEmail }, { phone }],
  }).lean();

  if (existing) {
    throw new AppError('Email or phone number is already registered', 409, 'USER_EXISTS');
  }

  const otp = String(crypto.randomInt(100000, 1000000));
  const redis = getRedisClient();
  await redis.set(
    regOtpKey(normalizedEmail),
    JSON.stringify({ hash: sha256Hex(otp), attempts: 0 }),
    'EX',
    REG_OTP_TTL_SECONDS
  );

  await sendMail({
    to: normalizedEmail,
    subject: 'Saboot Account Verification Code',
    html: `
      <h2>Verify your Saboot Account</h2>
      <p>Hi ${fullName},</p>
      <p>Use this 6-digit verification code to complete your Saboot registration:</p>
      <h1 style="letter-spacing: 6px;">${otp}</h1>
      <p>This code expires in 10 minutes. Do not share it with anyone.</p>
    `,
  });

  if (process.env.NODE_ENV !== 'production' && !process.env.SMTP_HOST) {
    console.log(`[Auth:DEV-OTP] Registration OTP for ${normalizedEmail}: ${otp}`);
  }

  res.json({
    success: true,
    message: `6-digit verification OTP sent to ${normalizedEmail}`,
  });
});

export const register = asyncHandler(async (req, res) => {
  const { fullName, email, phone, password, otp } = req.body;
  const normalizedEmail = email.toLowerCase().trim();

  const existing = await User.findOne({
    $or: [{ email: normalizedEmail }, { phone }],
  }).lean();

  if (existing) {
    throw new AppError('Email or phone number is already registered', 409, 'USER_EXISTS');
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

  const passwordHash = await bcrypt.hash(password, 12);
  const user = await User.create({
    fullName,
    email: normalizedEmail,
    phone,
    passwordHash,
    systemRole: 'USER', 
  });

  const { accessToken, refreshToken, tokenId } = signTokens(user);
  await redis.set(`refresh:${user._id}:${tokenId}`, '1', 'EX', REFRESH_TTL_SECONDS);

  setRefreshCookie(res, refreshToken);
  res.status(201).json({
    success: true,
    accessToken,
    user: sanitizeUser(user),
  });
});

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email: email.toLowerCase() }).select('+passwordHash');

  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    await recordLoginFailure(req.ip, email);
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  await clearLoginFailures(req.ip, email);

  const { accessToken, refreshToken, tokenId } = signTokens(user);
  const redis = getRedisClient();
  await redis.set(`refresh:${user._id}:${tokenId}`, '1', 'EX', REFRESH_TTL_SECONDS);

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

  user.passwordHash = await bcrypt.hash(newPassword, 12);
  await user.save();

  res.json({ success: true, message: 'Password updated successfully' });
});

export const getUploadSignature = asyncHandler(async (req, res) => {
  const { purpose = 'inspection' } = req.body;
  const folderMap = {
    inspection: 'saboot/inspections',
    deposit: 'saboot/deposits',
    refund: 'saboot/refunds',
    incident: 'saboot/incidents',
    owner_kyc: 'saboot/kyc_private',
  };

  const folder = folderMap[purpose] || 'saboot/inspections';
  const deliveryType = purpose === 'owner_kyc' ? 'authenticated' : 'upload';

  const signed = createSignedUploadParams({ folder, deliveryType });
  res.json({ success: true, uploadParams: signed });
});
