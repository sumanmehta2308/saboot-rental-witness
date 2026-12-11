import { User } from '../models/User.model.js';
import { Inspection } from '../models/Inspection.model.js';

export async function updateOwnerTrustOnSettlement({
  tenancy,
  hadMediatorEscalation = false,
  mediatorReducedClaim = false,
}) {
  const allDepositsVerified =
    tenancy.tenants.length > 0 &&
    tenancy.tenants.every((t) => t.depositProof?.status === 'VERIFIED');

  if (!allDepositsVerified) {
    return null;
  }

  const sealedMoveIn = await Inspection.exists({
    tenancyId: tenancy._id,
    type: 'MOVE_IN',
    status: 'SEALED',
  });

  if (!sealedMoveIn) {
    return null;
  }

  const owner = await User.findById(tenancy.ownerId);
  if (!owner) return null;

  let scoreDelta = 2; 
  if (hadMediatorEscalation && mediatorReducedClaim) {
    scoreDelta = -12;
  } else if (hadMediatorEscalation) {
    scoreDelta = -3;
  }

  owner.completedVerifiedTenancies += 1;
  owner.trustScore = Math.max(0, Math.min(100, owner.trustScore + scoreDelta));
  if (owner.trustScore < 60) {
    owner.isDisputeFlagged = true;
  }

  await owner.save();
  return {
    trustScore: owner.trustScore,
    completedVerifiedTenancies: owner.completedVerifiedTenancies,
    isDisputeFlagged: owner.isDisputeFlagged,
  };
}
