import jwt from 'jsonwebtoken';
import { getRedisClient } from '../config/redis.js';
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
    try {
      const redis = getRedisClient();
      const [blacklisted, revokedBeforeRaw] = await Promise.all([
        decoded.jti ? redis.get(`bl:access:${decoded.jti}`) : Promise.resolve(null),
        decoded.sub ? redis.get(`session_revoked_before:${decoded.sub}`) : Promise.resolve(null),
      ]);
      if (blacklisted) {
        throw new AppError('Token has been revoked', 401, 'TOKEN_REVOKED');
      }
      if (revokedBeforeRaw && decoded.iat && decoded.iat * 1000 < Number(revokedBeforeRaw)) {
        throw new AppError(
          'Session signed out across all devices. Please log in again.',
          401,
          'SESSION_REVOKED_ALL'
        );
      }
    } catch (err) {
      if (err instanceof AppError) throw err;
      console.warn('[Auth] Redis session check failed open:', err.message);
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
