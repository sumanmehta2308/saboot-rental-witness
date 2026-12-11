
export function evaluateFairnessRating({
  approxAgeYears = 0,
  moveInCondition = 'GOOD',
  moveOutCondition = 'DAMAGED',
  claimedAmount = 0,
  acknowledgedIncidentExists = false,
}) {
  if (claimedAmount <= 0) return 'FAIR';

  
  
  if (
    acknowledgedIncidentExists ||
    moveInCondition === 'DAMAGED' ||
    moveOutCondition === 'GOOD'
  ) {
    return 'HIGH_CLAIM';
  }

  
  const depreciation = Math.min(0.7, Math.max(0, approxAgeYears) * 0.12);
  const fairCeiling = Math.round(5000 * (1 - depreciation));
  const moderateCeiling = Math.round(fairCeiling * 1.6);

  
  if (moveOutCondition === 'MINOR_WEAR') {
    if (claimedAmount <= 800) return 'FAIR';
    if (claimedAmount <= 1800) return 'MODERATE';
    return 'HIGH_CLAIM';
  }

  if (claimedAmount <= fairCeiling) return 'FAIR';
  if (claimedAmount <= moderateCeiling) return 'MODERATE';
  return 'HIGH_CLAIM';
}

export function calculateProportionalRefundSplit({
  totalDeposit,
  totalApprovedDeduction,
  tenants = [],
}) {
  if (!Array.isArray(tenants) || tenants.length === 0) {
    return [];
  }

  const D = Math.max(0, Number(totalDeposit || 0));
  const C = Math.min(D, Math.max(0, Number(totalApprovedDeduction || 0)));

  if (D === 0) {
    return tenants.map((t) => ({
      userId: String(t.userId),
      depositShareAmount: 0,
      deductionAmount: 0,
      refundableAmount: 0,
    }));
  }

  const sharesSum = tenants.reduce((acc, t) => acc + Number(t.depositShareAmount || 0), 0);
  const denominator = sharesSum > 0 ? sharesSum : D;

  const splits = tenants.map((t) => {
    const share = Number(t.depositShareAmount || 0);
    const deduction = Math.round(C * (share / denominator));
    return {
      userId: String(t.userId),
      isPrimary: Boolean(t.isPrimary),
      depositShareAmount: share,
      deductionAmount: Math.min(share, deduction),
      refundableAmount: Math.max(0, share - Math.min(share, deduction)),
    };
  });

  
  const computedDeductionSum = splits.reduce((acc, s) => acc + s.deductionAmount, 0);
  const delta = C - computedDeductionSum;

  if (delta !== 0) {
    const primaryIdx = Math.max(
      0,
      splits.findIndex((s) => s.isPrimary)
    );
    const target = splits[primaryIdx];
    const adjustedDeduction = Math.min(
      target.depositShareAmount,
      Math.max(0, target.deductionAmount + delta)
    );
    target.deductionAmount = adjustedDeduction;
    target.refundableAmount = target.depositShareAmount - adjustedDeduction;
  }

  return splits;
}
