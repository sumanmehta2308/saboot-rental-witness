import { getRedisClient } from '../config/redis.js';
import { AppError, asyncHandler } from './error.middleware.js';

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
        await redis.expire(key, windowSeconds);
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

export const loginLockCheck = asyncHandler(async (req, _res, next) => {
  const email = String(req.body?.email || '').toLowerCase().trim();
  if (!email) return next();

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
  next();
});

export async function recordLoginFailure(ip, email) {
  const redis = getRedisClient();
  const key = `login_fail:${ip}:${String(email).toLowerCase().trim()}`;
  const count = await redis.incr(key);
  if (count === 1) {
    await redis.expire(key, 15 * 60);
  }
}

export async function clearLoginFailures(ip, email) {
  const redis = getRedisClient();
  const key = `login_fail:${ip}:${String(email).toLowerCase().trim()}`;
  await redis.del(key);
}
