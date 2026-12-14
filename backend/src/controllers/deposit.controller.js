import { Unit } from '../models/Unit.model.js';
import { Inspection } from '../models/Inspection.model.js';
import { AppError, asyncHandler } from '../middlewares/error.middleware.js';
import { emitTenancyEvent } from '../sockets/socketManager.js';
import { createNotification, notifyUsers } from '../services/notification.service.js';

export async function tryActivateTenancy(tenancy) {
  if (tenancy.status !== 'ACTIVE_ONBOARDING') return false;

  const unit = await Unit.findById(tenancy.unitId);
  if (!unit) return false;

  const verifiedSum = tenancy.tenants
    .filter((t) => t.depositProof?.status === 'VERIFIED')
    .reduce((sum, t) => sum + t.depositShareAmount, 0);

  if (verifiedSum !== unit.securityDepositAmount) {
    return false;
  }

  const sealedMoveIn = await Inspection.exists({
    tenancyId: tenancy._id,
    type: 'MOVE_IN',
    status: 'SEALED',
  });

  if (!sealedMoveIn) {
    return false;
  }

  tenancy.status = 'ACTIVE_STAY';
  await tenancy.save();

  unit.occupancyStatus = 'OCCUPIED';
  await unit.save();
  return true;
}

export const submitDepositProof = asyncHandler(async (req, res) => {
  const { mode, utrNumber, screenshotUrl, publicId } = req.body;
  const tenancy = req.tenancy;

  const participant = tenancy.tenants.find(
    (t) => String(t.userId) === String(req.user.id)
  );
  if (!participant) {
    throw new AppError('Tenant participant record not found', 404, 'PARTICIPANT_NOT_FOUND');
  }

  participant.depositProof = {
    mode,
    utrNumber,
    screenshotUrl,
    publicId: publicId || null,
    status: 'SUBMITTED',
    rejectionReason: null,
    verifiedAt: null,
  };

  await tenancy.save();
  await createNotification({
    userId: tenancy.ownerId,
    tenancyId: tenancy._id,
    type: 'DEPOSIT_SUBMITTED',
    title: 'New Deposit Proof Uploaded',
    message: `A tenant submitted ${mode} deposit proof (UTR: ${utrNumber}) for verification.`,
    link: `/tenancies/${tenancy._id}`,
  });

  emitTenancyEvent(tenancy._id, 'deposit:submitted', {
    tenancyId: tenancy._id,
    tenantUserId: req.user.id,
  });

  res.json({ success: true, depositProof: participant.depositProof });
});

export const confirmDepositProof = asyncHandler(async (req, res) => {
  const { tenantUserId, decision, rejectionReason } = req.body;
  const tenancy = req.tenancy;

  const participant = tenancy.tenants.find(
    (t) => String(t.userId) === String(tenantUserId)
  );
  if (!participant) {
    throw new AppError('Tenant participant record not found', 404, 'PARTICIPANT_NOT_FOUND');
  }

  if (decision === 'VERIFIED') {
    participant.depositProof.status = 'VERIFIED';
    participant.depositProof.verifiedAt = new Date();
    participant.depositProof.rejectionReason = null;
  } else {
    participant.depositProof.status = 'REJECTED';
    participant.depositProof.rejectionReason =
      rejectionReason || 'Screenshot/UTR could not be matched with bank statement';
  }

  await tenancy.save();
  const activated = await tryActivateTenancy(tenancy);

  await createNotification({
    userId: tenantUserId,
    tenancyId: tenancy._id,
    type: decision === 'VERIFIED' ? 'DEPOSIT_VERIFIED' : 'DEPOSIT_REJECTED',
    title: decision === 'VERIFIED' ? 'Deposit Proof Verified ✓' : 'Deposit Proof Rejected',
    message:
      decision === 'VERIFIED'
        ? activated
          ? 'Your deposit share was verified and your tenancy is now Active Stay!'
          : 'Your deposit share was verified by the property owner.'
        : `Deposit rejected: ${participant.depositProof.rejectionReason}`,
    link: `/tenancies/${tenancy._id}`,
  });

  emitTenancyEvent(tenancy._id, 'deposit:verified', {
    tenancyId: tenancy._id,
    tenantUserId,
    status: participant.depositProof.status,
    tenancyActivated: activated,
  });

  res.json({
    success: true,
    depositProof: participant.depositProof,
    tenancyStatus: tenancy.status,
  });
});
