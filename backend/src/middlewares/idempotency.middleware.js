import { getRedisClient } from '../config/redis.js';

const IDEMPOTENCY_TTL_SECONDS = 24 * 60 * 60; 
const IN_FLIGHT_TTL_SECONDS = 30;

export function buildIdempotencyKey(userId, headerKey) {
  return `idemp:${String(userId)}:${String(headerKey).trim()}`;
}

export function idempotencyGuard(redisGetter = getRedisClient) {
  return async (req, res, next) => {
    const headerKey = req.headers['idempotency-key'];
    if (!headerKey || typeof headerKey !== 'string' || !headerKey.trim()) {
      return next();
    }

    const userId = req.user?.id || req.ip || 'anon';
    const redisKey = buildIdempotencyKey(userId, headerKey);

    let redis;
    try {
      redis = redisGetter();
      const lockAcquired = await redis.set(
        redisKey,
        JSON.stringify({ inFlight: true }),
        'EX',
        IN_FLIGHT_TTL_SECONDS,
        'NX'
      );

      if (lockAcquired !== 'OK') {
        const cachedRaw = await redis.get(redisKey);
        if (cachedRaw) {
          const cached = JSON.parse(cachedRaw);
          if (cached.inFlight) {
            return res.status(409).json({
              success: false,
              code: 'IDEMPOTENCY_IN_FLIGHT',
              message: 'Request is currently being processed',
            });
          }
          res.setHeader('X-Idempotency-Replayed', 'true');
          return res.status(cached.statusCode).json(cached.body);
        }
      }
    } catch (err) {
      console.warn('[Idempotency] Redis lock failed open:', err.message);
      return next();
    }

    let settled = false;
    const originalJson = res.json.bind(res);
    res.json = (body) => {
      settled = true;
      if (res.statusCode < 500) {
        const payload = JSON.stringify({ statusCode: res.statusCode, body });
        redis.set(redisKey, payload, 'EX', IDEMPOTENCY_TTL_SECONDS).catch(() => {});
      } else {
        redis.del(redisKey).catch(() => {});
      }
      return originalJson(body);
    };

    if (typeof res.on === 'function') {
      res.on('close', () => {
        if (!settled) {
          redis.del(redisKey).catch(() => {});
        }
      });
    }

    return next();
  };
}
