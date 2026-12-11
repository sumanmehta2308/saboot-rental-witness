import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateProportionalRefundSplit,
  evaluateFairnessRating,
} from '../src/services/deduction.service.js';

test('Proportional split divides deductions accurately with ₹1 rounding absorbed by primary tenant', () => {
  
  
  const splits = calculateProportionalRefundSplit({
    totalDeposit: 30000,
    totalApprovedDeduction: 1000,
    tenants: [
      { userId: 'u1', isPrimary: false, depositShareAmount: 10000 },
      { userId: 'u2', isPrimary: true, depositShareAmount: 10000 },
      { userId: 'u3', isPrimary: false, depositShareAmount: 10000 },
    ],
  });

  const totalDeduction = splits.reduce((s, r) => s + r.deductionAmount, 0);
  const totalRefund = splits.reduce((s, r) => s + r.refundableAmount, 0);

  assert.equal(totalDeduction, 1000);
  assert.equal(totalRefund, 29000);

  const primary = splits.find((s) => s.userId === 'u2');
  assert.equal(primary.deductionAmount, 334);
  assert.equal(primary.refundableAmount, 9666);
});

test('Proportional split handles unequal roommate shares cleanly', () => {
  const splits = calculateProportionalRefundSplit({
    totalDeposit: 20000,
    totalApprovedDeduction: 2000,
    tenants: [
      { userId: 'u1', isPrimary: true, depositShareAmount: 15000 },
      { userId: 'u2', isPrimary: false, depositShareAmount: 5000 },
    ],
  });

  assert.equal(splits[0].deductionAmount, 1500);
  assert.equal(splits[0].refundableAmount, 13500);
  assert.equal(splits[1].deductionAmount, 500);
  assert.equal(splits[1].refundableAmount, 4500);
});

test('FairDeductionMeter flags HIGH_CLAIM for acknowledged mid-stay incident or pre-damaged item', () => {
  assert.equal(
    evaluateFairnessRating({
      approxAgeYears: 1,
      moveInCondition: 'GOOD',
      moveOutCondition: 'DAMAGED',
      claimedAmount: 1200,
      acknowledgedIncidentExists: true,
    }),
    'HIGH_CLAIM'
  );

  assert.equal(
    evaluateFairnessRating({
      approxAgeYears: 2,
      moveInCondition: 'DAMAGED',
      moveOutCondition: 'DAMAGED',
      claimedAmount: 500,
    }),
    'HIGH_CLAIM'
  );

  assert.equal(
    evaluateFairnessRating({
      approxAgeYears: 5,
      moveInCondition: 'GOOD',
      moveOutCondition: 'DAMAGED',
      claimedAmount: 1500,
    }),
    'FAIR'
  );
});
