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

  
  if (decoded.jti) {
    try {
      const redis = getRedisClient();
      const blacklisted = await redis.get(`bl:access:${decoded.jti}`);
      if (blacklisted) {
        throw new AppError('Token has been revoked', 401, 'TOKEN_REVOKED');
      }
    } catch (err) {
      if (err instanceof AppError) throw err;
      console.warn('[Auth] Redis blacklist check failed open:', err.message);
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
