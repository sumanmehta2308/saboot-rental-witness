import jwt from 'jsonwebtoken';
import { runRedisFailOpen } from '../config/redis.js';
import { AppError, asyncHandler } from './error.middleware.js';

export const requireAuth = asyncHandler(async (req, _res, next) => {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

  if (!token) {
    throw new AppError('Authentication token missing', 401, 'UNAUTHORIZED');
  }

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_ACCESS_SECRET);
  } catch {
    throw new AppError('Invalid or expired access token', 401, 'TOKEN_INVALID');
  }

  if (decoded.jti || decoded.sub) {
    const check = await runRedisFailOpen(
      async (redis) => {
        const [blacklisted, revokedBeforeRaw] = await Promise.all([
          decoded.jti ? redis.get(`bl:access:${decoded.jti}`) : Promise.resolve(null),
          decoded.sub ? redis.get(`session_revoked_before:${decoded.sub}`) : Promise.resolve(null),
        ]);
        return { blacklisted, revokedBeforeRaw };
      },
      null,
      300
    );

    if (check?.blacklisted) {
      throw new AppError('Token has been revoked', 401, 'TOKEN_REVOKED');
    }
    if (check?.revokedBeforeRaw && decoded.iat && decoded.iat * 1000 < Number(check.revokedBeforeRaw)) {
      throw new AppError(
        'Session signed out across all devices. Please log in again.',
        401,
        'SESSION_REVOKED_ALL'
      );
    }
  }

  req.user = {
    id: decoded.sub,
    email: decoded.email,
    systemRole: decoded.systemRole,
    jti: decoded.jti,
    exp: decoded.exp,
  };

  next();
});
