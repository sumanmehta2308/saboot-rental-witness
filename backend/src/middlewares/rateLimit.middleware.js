import { getRedisClient, runRedisFailOpen } from '../config/redis.js';
import { AppError, asyncHandler } from './error.middleware.js';

const LOOPBACK_IPS = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

function isLocalDevRequest(req) {
  if (process.env.NODE_ENV === 'production') return false;
  if (req.headers?.['x-force-rate-limit'] === 'true') return false;
  const ip = String(req.ip || req.socket?.remoteAddress || '');
  return LOOPBACK_IPS.has(ip);
}

/**
 * Evaluates a fixed-window rate-limit counter and repairs missing TTL (-1) so keys never
 * get permanently stuck returning 429 Too Many Requests.
 */
export async function checkFixedWindowRateLimit({ redis, key, windowSeconds, maxRequests }) {
  let count;
  let ttl = -1;

  if (typeof redis.multi === 'function') {
    const results = await redis.multi().incr(key).ttl(key).exec();
    count = Number(results?.[0]?.[1] || 0);
    ttl = Number(results?.[1]?.[1] ?? -1);
  } else {
    count = Number(await redis.incr(key));
    if (typeof redis.ttl === 'function') {
      ttl = Number(await redis.ttl(key));
    }
  }

  if (count === 1 || ttl < 0) {
    await redis.expire(key, windowSeconds).catch(() => {});
    ttl = windowSeconds;
  }

  return {
    count,
    remaining: Math.max(0, maxRequests - count),
    retryAfterSeconds: Math.max(1, ttl),
    exceeded: count > maxRequests,
  };
}

/**
 * Generic Redis-backed fixed window rate limiter (fast fail-open on transient Redis issues).
 */
export function createRateLimiter({
  prefix = 'rl',
  windowSeconds = 60,
  maxRequests = 60,
  keyFn = (req) => req.ip,
  getRedis = getRedisClient,
}) {
  return asyncHandler(async (req, res, next) => {
    const effectiveMax = isLocalDevRequest(req) ? Math.max(maxRequests * 10, 300) : maxRequests;
    const routeTag = req.route?.path ? `:${String(req.route.path).replace(/[^a-zA-Z0-9_-]/g, '_')}` : '';
    const key = `${prefix}${routeTag}:${keyFn(req)}`;

    const outcome = await runRedisFailOpen(
      async (redis) => checkFixedWindowRateLimit({ redis, key, windowSeconds, maxRequests: effectiveMax }),
      null,
      300
    );

    if (outcome) {
      res.setHeader('X-RateLimit-Limit', String(effectiveMax));
      res.setHeader('X-RateLimit-Remaining', String(outcome.remaining));

      if (outcome.exceeded) {
        res.setHeader('Retry-After', String(outcome.retryAfterSeconds));
        throw new AppError(
          `Too many requests. Please wait ${outcome.retryAfterSeconds}s and try again.`,
          429,
          'RATE_LIMITED'
        );
      }
    } else if (getRedis !== getRedisClient) {
      // Testability path when a custom in-memory mock Redis getter is injected
      const redis = getRedis();
      const customOutcome = await checkFixedWindowRateLimit({
        redis,
        key,
        windowSeconds,
        maxRequests: effectiveMax,
      });
      res.setHeader('X-RateLimit-Limit', String(effectiveMax));
      res.setHeader('X-RateLimit-Remaining', String(customOutcome.remaining));
      if (customOutcome.exceeded) {
        res.setHeader('Retry-After', String(customOutcome.retryAfterSeconds));
        throw new AppError(
          `Too many requests. Please wait ${customOutcome.retryAfterSeconds}s and try again.`,
          429,
          'RATE_LIMITED'
        );
      }
    }

    next();
  });
}

/**
 * IP + Email combined brute-force guard (5 failed attempts -> 15 min lock).
 * Fails open quickly on transient Redis latency so login never stalls.
 */
export const loginLockCheck = asyncHandler(async (req, _res, next) => {
  const email = String(req.body?.email || '').toLowerCase().trim();
  if (!email) return next();

  const fails = await runRedisFailOpen(
    async (redis) => Number((await redis.get(`login_fail:${req.ip}:${email}`)) || 0),
    0,
    250
  );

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
  await runRedisFailOpen(
    async (redis) => {
      const key = `login_fail:${ip}:${String(email).toLowerCase().trim()}`;
      const results = await redis.multi().incr(key).ttl(key).exec();
      const count = Number(results?.[0]?.[1] || 0);
      const ttl = Number(results?.[1]?.[1] ?? -1);
      if (count === 1 || ttl < 0) {
        await redis.expire(key, 15 * 60);
      }
    },
    null,
    300
  );
}

export async function clearLoginFailures(ip, email) {
  await runRedisFailOpen(
    async (redis) => {
      const key = `login_fail:${ip}:${String(email).toLowerCase().trim()}`;
      await redis.del(key);
    },
    null,
    300
  );
}
