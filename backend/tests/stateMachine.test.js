import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import {
  Inspection,
  canTransitionInspectionStatus,
} from '../src/models/Inspection.model.js';

test('Inspection state machine allows valid bilateral workflow transitions', () => {
  assert.equal(canTransitionInspectionStatus('DRAFT', 'TENANT_SUBMITTED'), true);
  assert.equal(canTransitionInspectionStatus('TENANT_SUBMITTED', 'CHANGES_REQUESTED'), true);
  assert.equal(canTransitionInspectionStatus('CHANGES_REQUESTED', 'TENANT_SUBMITTED'), true);
  assert.equal(canTransitionInspectionStatus('TENANT_SUBMITTED', 'APPROVED_PENDING_SEAL'), true);
  assert.equal(canTransitionInspectionStatus('APPROVED_PENDING_SEAL', 'SEALED'), true);
});

test('Inspection state machine blocks skipping or mutating SEALED reports', () => {
  assert.equal(canTransitionInspectionStatus('DRAFT', 'SEALED'), false);
  assert.equal(canTransitionInspectionStatus('SEALED', 'DRAFT'), false);
  assert.equal(canTransitionInspectionStatus('SEALED', 'CHANGES_REQUESTED'), false);
  assert.equal(canTransitionInspectionStatus('SEALED', 'SEALED'), false);
});

test('Mongoose pre-save hook rejects any modification to a SEALED inspection', async () => {
  const doc = new Inspection({
    tenancyId: new mongoose.Types.ObjectId(),
    unitId: new mongoose.Types.ObjectId(),
    type: 'MOVE_IN',
    status: 'SEALED',
    items: [],
  });

  
  doc.isNew = false;
  doc.$locals.persistedStatus = 'SEALED';
  doc.status = 'DRAFT';

  await assert.rejects(
    async () => doc.save(),
    /IMMUTABLE_SEALED_INSPECTION/
  );
});
