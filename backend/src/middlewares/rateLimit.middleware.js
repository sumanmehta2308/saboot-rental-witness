import { getRedisClient } from '../config/redis.js';
import { AppError, asyncHandler } from './error.middleware.js';

/**
 * Generic Redis-backed fixed window rate limiter (fail-open on transient Redis issues).
 */
export function createRateLimiter({
  prefix = 'rl',
  windowSeconds = 60,
  maxRequests = 60,
  keyFn = (req) => req.ip,
}) {
  return asyncHandler(async (req, res, next) => {
    try {
      const redis = getRedisClient();
      const key = `${prefix}:${keyFn(req)}`;
      const count = await redis.incr(key);
      if (count === 1) {
        redis.expire(key, windowSeconds).catch(() => {});
      }

      res.setHeader('X-RateLimit-Limit', String(maxRequests));
      res.setHeader('X-RateLimit-Remaining', String(Math.max(0, maxRequests - count)));

      if (count > maxRequests) {
        throw new AppError('Too many requests. Please slow down.', 429, 'RATE_LIMITED');
      }
    } catch (err) {
      if (err instanceof AppError) throw err;
    }
    next();
  });
}

/**
 * IP + Email combined brute-force guard (5 failed attempts -> 15 min lock).
 * Fails open on transient Redis latency so login is never blocked by cache timeouts.
 */
export const loginLockCheck = asyncHandler(async (req, _res, next) => {
  const email = String(req.body?.email || '').toLowerCase().trim();
  if (!email) return next();

  try {
    const redis = getRedisClient();
    const key = `login_fail:${req.ip}:${email}`;
    const fails = Number((await redis.get(key)) || 0);

    if (fails >= 5) {
      throw new AppError(
        'Too many failed login attempts from this device. Try again in 15 minutes.',
        429,
        'LOGIN_THROTTLED'
      );
    }
  } catch (err) {
    if (err instanceof AppError) throw err;
  }
  next();
});

export async function recordLoginFailure(ip, email) {
  try {
    const redis = getRedisClient();
    const key = `login_fail:${ip}:${String(email).toLowerCase().trim()}`;
    const count = await redis.incr(key);
    if (count === 1) {
      await redis.expire(key, 15 * 60);
    }
  } catch {
    // Non-fatal
  }
}

export async function clearLoginFailures(ip, email) {
  try {
    const redis = getRedisClient();
    const key = `login_fail:${ip}:${String(email).toLowerCase().trim()}`;
    await redis.del(key);
  } catch {
    // Non-fatal
  }
}
