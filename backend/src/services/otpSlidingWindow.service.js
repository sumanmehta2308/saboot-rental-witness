import crypto from 'crypto';
import { AppError } from '../middlewares/error.middleware.js';

export const OTP_VALIDITY_SECONDS = 20 * 60; // 20 minutes
export const OTP_VALIDITY_MS = OTP_VALIDITY_SECONDS * 1000;
export const SLIDING_WINDOW_DAYS = 24;
export const SLIDING_WINDOW_SECONDS = SLIDING_WINDOW_DAYS * 24 * 60 * 60; // 2,073,600s
export const SLIDING_WINDOW_MS = SLIDING_WINDOW_SECONDS * 1000;
export const MAX_OTP_EMAILS_PER_24_DAYS = 4;

/**
 * Pure sliding-window evaluator for unit testing and fallback logic.
 */
export function evaluateSlidingWindowTimestamps(
  timestamps = [],
  { nowMs = Date.now(), windowMs = SLIDING_WINDOW_MS, maxSends = MAX_OTP_EMAILS_PER_24_DAYS } = {}
) {
  const cutoff = nowMs - windowMs;
  const active = timestamps.filter((ts) => ts > cutoff).sort((a, b) => a - b);

  if (active.length >= maxSends) {
    const oldest = active[0];
    return {
      allowed: false,
      usedCount: active.length,
      remainingSends: 0,
      maxSends,
      windowDays: Math.round(windowMs / (24 * 60 * 60 * 1000)),
      nextAvailableAt: new Date(oldest + windowMs),
    };
  }

  return {
    allowed: true,
    usedCount: active.length + 1,
    remainingSends: Math.max(0, maxSends - (active.length + 1)),
    maxSends,
    windowDays: Math.round(windowMs / (24 * 60 * 60 * 1000)),
    nextAvailableAt: null,
  };
}

export function buildSlidingWindowKey(scope, identifier) {
  return `otp_sw:${scope}:${String(identifier).toLowerCase().trim()}`;
}

/**
 * Redis ZSET Sliding Window limiter for OTP email sends/resends (max 4 sends per 24-day window).
 */
export async function consumeEmailOtpSlidingWindow({
  redis,
  scope,
  identifier,
  maxSends = MAX_OTP_EMAILS_PER_24_DAYS,
  windowMs = SLIDING_WINDOW_MS,
  nowMs = Date.now(),
}) {
  const key = buildSlidingWindowKey(scope, identifier);
  const windowDays = Math.round(windowMs / (24 * 60 * 60 * 1000));
  const cutoff = nowMs - windowMs;

  if (!redis || typeof redis.zremrangebyscore !== 'function') {
    return {
      allowed: true,
      usedCount: 1,
      remainingSends: maxSends - 1,
      maxSends,
      windowDays,
      key,
      member: null,
    };
  }

  try {
    await redis.zremrangebyscore(key, 0, cutoff);
    const currentCount = await redis.zcard(key);

    if (currentCount >= maxSends) {
      const oldestPairs = await redis.zrange(key, 0, 0, 'WITHSCORES');
      const oldestScore = Number(oldestPairs?.[1] || nowMs);
      const nextAvailableAt = new Date(oldestScore + windowMs);
      throw new AppError(
        `Maximum ${maxSends} OTP emails reached within a ${windowDays}-day sliding window. Next resend available after ${nextAvailableAt.toLocaleString()}.`,
        429,
        'OTP_SLIDING_WINDOW_LIMIT',
        { nextAvailableAt: nextAvailableAt.toISOString(), maxSends, windowDays }
      );
    }

    const member = `${nowMs}:${crypto.randomUUID()}`;
    await redis.zadd(key, nowMs, member);
    await redis.expire(key, Math.ceil(windowMs / 1000));

    return {
      allowed: true,
      usedCount: currentCount + 1,
      remainingSends: Math.max(0, maxSends - (currentCount + 1)),
      maxSends,
      windowDays,
      key,
      member,
    };
  } catch (err) {
    if (err instanceof AppError) throw err;
    console.warn('[OTP SlidingWindow] Redis unavailable, failing open:', err.message);
    return {
      allowed: true,
      usedCount: 1,
      remainingSends: maxSends - 1,
      maxSends,
      windowDays,
      key,
      member: null,
    };
  }
}

export async function rollbackEmailOtpSlidingWindow({ redis, scope, identifier, member }) {
  if (!redis || !member || typeof redis.zrem !== 'function') return;
  const key = buildSlidingWindowKey(scope, identifier);
  await redis.zrem(key, member).catch(() => {});
}
