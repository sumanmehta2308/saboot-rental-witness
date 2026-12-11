import { Unit } from '../models/Unit.model.js';
import { Inspection } from '../models/Inspection.model.js';
import { AppError, asyncHandler } from '../middlewares/error.middleware.js';
import { emitTenancyEvent } from '../sockets/socketManager.js';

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
