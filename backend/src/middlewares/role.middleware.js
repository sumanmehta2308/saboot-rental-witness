import { Tenancy } from '../models/Tenancy.model.js';
import { AppError, asyncHandler } from './error.middleware.js';

export function requireSystemRole(...roles) {
  return (req, _res, next) => {
    if (!req.user || !roles.includes(req.user.systemRole)) {
      return next(new AppError('Insufficient system permissions', 403, 'FORBIDDEN'));
    }
    return next();
  };
}

export function requireTenancyRole(requiredRole = 'ANY') {
  return asyncHandler(async (req, _res, next) => {
    const tenancyId = req.params.tenancyId || req.params.id;
    const tenancy = await Tenancy.findById(tenancyId);
    if (!tenancy) {
      throw new AppError('Tenancy not found', 404, 'TENANCY_NOT_FOUND');
    }

    const userId = String(req.user.id);
    const isOwner = String(tenancy.ownerId) === userId;
    const isTenant = tenancy.tenants.some((t) => String(t.userId) === userId);

    if (requiredRole === 'OWNER' && !isOwner) {
      throw new AppError('Only the property owner can perform this action', 403, 'OWNER_ONLY');
    }
    if (requiredRole === 'TENANT' && !isTenant) {
      throw new AppError('Only a registered tenant of this unit can perform this action', 403, 'TENANT_ONLY');
    }
    if (requiredRole === 'ANY' && !isOwner && !isTenant && req.user.systemRole === 'USER') {
      throw new AppError('You do not belong to this tenancy', 403, 'FORBIDDEN');
    }

    req.tenancy = tenancy;
    req.tenancyActorRole = isOwner ? 'OWNER' : isTenant ? 'TENANT' : req.user.systemRole;
    next();
  });
}
