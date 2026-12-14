import crypto from 'crypto';
import { getRedisClient } from '../config/redis.js';
import { OTP_VALIDITY_SECONDS } from './otpSlidingWindow.service.js';

const OTP_TTL_SECONDS = OTP_VALIDITY_SECONDS; // 20 minutes
const MAX_OTP_ATTEMPTS = 5;

function hashOtp(otp) {
  return crypto.createHash('sha256').update(String(otp)).digest('hex');
}

function otpKey(tenancyId, tenantUserId) {
  return `refund_otp:${tenancyId}:${tenantUserId}`;
}

export async function generateAndStoreRefundOtp({ tenancyId, tenantUserId }) {
  const otp = String(crypto.randomInt(100000, 1000000));
  const redis = getRedisClient();

  const payload = JSON.stringify({
    hash: hashOtp(otp),
    attempts: 0,
  });

  await redis.set(otpKey(tenancyId, tenantUserId), payload, 'EX', OTP_TTL_SECONDS);
  return otp;
}

export async function verifyRefundOtp({ tenancyId, tenantUserId, otp }) {
  const redis = getRedisClient();
  const key = otpKey(tenancyId, tenantUserId);
  const raw = await redis.get(key);

  if (!raw) {
    return { valid: false, reason: 'OTP_EXPIRED_OR_NOT_FOUND' };
  }

  const record = JSON.parse(raw);
  if (record.attempts >= MAX_OTP_ATTEMPTS) {
    await redis.del(key);
    return { valid: false, reason: 'OTP_ATTEMPTS_EXCEEDED' };
  }

  const candidateBuf = Buffer.from(hashOtp(otp), 'hex');
  const expectedBuf = Buffer.from(record.hash, 'hex');
  const isMatch =
    candidateBuf.length === expectedBuf.length && crypto.timingSafeEqual(candidateBuf, expectedBuf);

  if (!isMatch) {
    record.attempts += 1;
    const ttl = await redis.ttl(key);
    await redis.set(key, JSON.stringify(record), 'EX', Math.max(60, ttl));
    return {
      valid: false,
      reason: 'INVALID_OTP',
      attemptsRemaining: Math.max(0, MAX_OTP_ATTEMPTS - record.attempts),
    };
  }

  await redis.del(key);
  return { valid: true };
}
