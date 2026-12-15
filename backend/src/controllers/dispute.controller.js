import { DisputeMediation } from '../models/DisputeMediation.model.js';
import { Inspection } from '../models/Inspection.model.js';
import { IncidentLog } from '../models/IncidentLog.model.js';
import { Unit } from '../models/Unit.model.js';
import { Tenancy } from '../models/Tenancy.model.js';
import { User } from '../models/User.model.js';
import { AuditHistory } from '../models/AuditHistory.model.js';
import {
  calculateProportionalRefundSplit,
  evaluateFairnessRating,
} from '../services/deduction.service.js';
import { AppError, asyncHandler } from '../middlewares/error.middleware.js';
import { emitTenancyEvent } from '../sockets/socketManager.js';
import { notifyUsers } from '../services/notification.service.js';

async function applyRefundSplitsToTenancy(tenancy, unit, finalApprovedDeduction) {
  const splits = calculateProportionalRefundSplit({
    totalDeposit: unit.securityDepositAmount,
    totalApprovedDeduction: finalApprovedDeduction,
    tenants: tenancy.tenants,
  });

  const byUser = new Map(splits.map((s) => [s.userId, s]));
  for (const participant of tenancy.tenants) {
    const split = byUser.get(String(participant.userId));
    if (split) {
      participant.refundRecord.refundableAmount = split.refundableAmount;
    }
  }
  await tenancy.save();
  return splits;
}

export const submitDeductionClaims = asyncHandler(async (req, res) => {
  const tenancy = req.tenancy;
  const { claimedDeductions } = req.body;

  const unit = await Unit.findById(tenancy.unitId).lean();
  if (!unit) throw new AppError('Unit not found', 404, 'UNIT_NOT_FOUND');

  const [moveIn, moveOut, ackIncidents] = await Promise.all([
    Inspection.findOne({ tenancyId: tenancy._id, type: 'MOVE_IN' }).lean(),
    Inspection.findOne({ tenancyId: tenancy._id, type: 'MOVE_OUT' }).lean(),
    IncidentLog.find({ tenancyId: tenancy._id, acknowledgmentStatus: 'ACKNOWLEDGED' })
      .select('linkedItemId')
      .lean(),
  ]);

  const moveInByItem = new Map((moveIn?.items || []).map((i) => [i.itemId, i]));
  const moveOutByItem = new Map((moveOut?.items || []).map((i) => [i.itemId, i]));
  const ackItemIds = new Set(ackIncidents.map((inc) => inc.linkedItemId));

  const enrichedClaims = claimedDeductions.map((claim) => {
    const mIn = moveInByItem.get(claim.linkedItemId);
    const mOut = moveOutByItem.get(claim.linkedItemId);
    const fairnessRating = evaluateFairnessRating({
      approxAgeYears: mIn?.approxAgeYears || 0,
      moveInCondition: mIn?.condition || 'GOOD',
      moveOutCondition: mOut?.condition || 'DAMAGED',
      claimedAmount: claim.claimedAmount,
      acknowledgedIncidentExists: ackItemIds.has(claim.linkedItemId),
    });

    return {
      linkedItemId: claim.linkedItemId,
      itemName: mOut?.itemName || mIn?.itemName || claim.itemName || 'Unit Item',
      reason: claim.reason,
      evidencePhotoUrl: claim.evidencePhotoUrl || null,
      claimedAmount: Number(claim.claimedAmount),
      fairnessRating,
      tenantStatus: 'PENDING',
      tenantCounterNote: '',
      tenantEvidencePhotoUrl: null,
    };
  });

  const dispute = await DisputeMediation.findOneAndUpdate(
    { tenancyId: tenancy._id },
    {
      tenancyId: tenancy._id,
      claimedDeductions: enrichedClaims,
      preAgreedCleaningCharge: unit.preAgreedCleaningCharge || 0,
      status: 'NEGOTIATING',
    },
    { upsert: true, new: true }
  );

  await notifyUsers(
    tenancy.tenants.map((t) => t.userId),
    {
      tenancyId: tenancy._id,
      type: 'DISPUTE_CLAIMED',
      title: 'Damage Deduction Claims Submitted',
      message: 'Owner submitted deduction claims for your review.',
      link: `/tenancies/${tenancy._id}/disputes`,
    }
  );

  emitTenancyEvent(tenancy._id, 'dispute:claims_submitted', {
    tenancyId: tenancy._id,
    disputeId: dispute._id,
  });

  res.status(201).json({ success: true, dispute });
});

export const respondToDeductions = asyncHandler(async (req, res) => {
  const tenancy = req.tenancy;
  const { responses } = req.body;

  const dispute = await DisputeMediation.findOne({ tenancyId: tenancy._id });
  if (!dispute) throw new AppError('No deduction claims found', 404, 'DISPUTE_NOT_FOUND');

  if (dispute.status !== 'NEGOTIATING') {
    throw new AppError('Dispute is no longer in NEGOTIATING stage', 400, 'INVALID_STATE');
  }

  const map = new Map(responses.map((r) => [r.linkedItemId, r]));
  let hasDisputed = false;
  for (const item of dispute.claimedDeductions) {
    if (map.has(item.linkedItemId)) {
      const resp = map.get(item.linkedItemId);
      item.tenantStatus = resp.tenantStatus;
      if (resp.tenantCounterNote !== undefined) {
        item.tenantCounterNote = resp.tenantCounterNote.trim();
      }
      if (resp.tenantEvidencePhotoUrl !== undefined) {
        item.tenantEvidencePhotoUrl = resp.tenantEvidencePhotoUrl || null;
      }
      if (resp.tenantStatus === 'DISPUTED') {
        hasDisputed = true;
      }
    }
  }

  const allAccepted = dispute.claimedDeductions.every((d) => d.tenantStatus === 'ACCEPTED');
  let splits = null;

  if (allAccepted) {
    const claimsSum = dispute.claimedDeductions.reduce((s, d) => s + d.claimedAmount, 0);
    const unit = await Unit.findById(tenancy.unitId).lean();
    dispute.finalApprovedDeduction = Math.min(
      unit.securityDepositAmount,
      claimsSum + (dispute.preAgreedCleaningCharge || 0)
    );
    dispute.status = 'RESOLVED';
    splits = await applyRefundSplitsToTenancy(tenancy, unit, dispute.finalApprovedDeduction);
  }

  await dispute.save();

  if (hasDisputed) {
    await notifyUsers([tenancy.ownerId], {
      tenancyId: tenancy._id,
      type: 'DISPUTE_CLAIMED',
      title: 'Tenant Disputed Deduction Claim',
      message: 'Tenant submitted counter-documentation on a deduction claim. Review or escalate to Mediator.',
      link: `/tenancies/${tenancy._id}/disputes`,
    });
  }

  emitTenancyEvent(tenancy._id, 'dispute:responded', {
    tenancyId: tenancy._id,
    disputeId: dispute._id,
  });

  res.json({ success: true, dispute, splits });
});

export const escalateToMediation = asyncHandler(async (req, res) => {
  const dispute = await DisputeMediation.findById(req.params.id);
  if (!dispute) throw new AppError('Dispute record not found', 404, 'DISPUTE_NOT_FOUND');

  const tenancy = await Tenancy.findById(dispute.tenancyId);
  if (!tenancy) throw new AppError('Tenancy not found', 404, 'TENANCY_NOT_FOUND');

  const uid = String(req.user.id);
  const isParticipant =
    String(tenancy.ownerId) === uid || tenancy.tenants.some((t) => String(t.userId) === uid);
  if (!isParticipant) {
    throw new AppError('Unauthorized to escalate this dispute', 403, 'FORBIDDEN');
  }

  if (dispute.mediationEscalated) {
    throw new AppError('Mediation has already been requested for this tenancy', 400, 'MEDIATION_LIMIT_REACHED');
  }

  dispute.mediationEscalated = true;
  dispute.status = 'MEDIATOR_REVIEW';
  await dispute.save();

  tenancy.status = 'DISPUTE_OPEN';
  await tenancy.save();

  await notifyUsers([tenancy.ownerId, ...tenancy.tenants.map((t) => t.userId)], {
    tenancyId: tenancy._id,
    type: 'DISPUTE_ESCALATED',
    title: 'Dispute Escalated to Mediator',
    message: 'Case escalated to Free Saboot Mediator Desk for binding review.',
    link: `/tenancies/${tenancy._id}/disputes`,
  });

  emitTenancyEvent(tenancy._id, 'dispute:escalated', {
    tenancyId: tenancy._id,
    disputeId: dispute._id,
  });

  res.json({ success: true, dispute });
});

export const listMediatorQueue = asyncHandler(async (_req, res) => {
  const disputes = await DisputeMediation.find({ status: 'MEDIATOR_REVIEW' })
    .populate({
      path: 'tenancyId',
      populate: [
        { path: 'buildingId', select: 'buildingName address' },
        { path: 'unitId', select: 'unitNumber securityDepositAmount preAgreedCleaningCharge' },
        { path: 'ownerId', select: 'fullName email trustScore ownerVerification.status' },
        { path: 'tenants.userId', select: 'fullName email' },
      ],
    })
    .sort({ updatedAt: 1 })
    .lean();

  const tenancyIds = disputes.map((d) => d.tenancyId?._id).filter(Boolean);
  const [inspections, incidents] =
    tenancyIds.length > 0
      ? await Promise.all([
          Inspection.find({ tenancyId: { $in: tenancyIds } })
            .select('tenancyId type status items cryptographicProof')
            .lean(),
          IncidentLog.find({ tenancyId: { $in: tenancyIds } })
            .populate('reportedBy', 'fullName email')
            .populate('acknowledgedBy', 'fullName email')
            .sort({ createdAt: -1 })
            .lean(),
        ])
      : [[], []];

  const inspByTenancy = new Map();
  for (const insp of inspections) {
    const key = String(insp.tenancyId);
    if (!inspByTenancy.has(key)) inspByTenancy.set(key, {});
    const bucket = inspByTenancy.get(key);
    if (insp.type === 'MOVE_IN') bucket.moveIn = insp;
    if (insp.type === 'MOVE_OUT') bucket.moveOut = insp;
  }

  const incByTenancy = new Map();
  for (const inc of incidents) {
    const key = String(inc.tenancyId);
    if (!incByTenancy.has(key)) incByTenancy.set(key, []);
    incByTenancy.get(key).push(inc);
  }

  const enriched = disputes.map((d) => {
    const tid = String(d.tenancyId?._id || '');
    const pair = inspByTenancy.get(tid) || {};
    return {
      ...d,
      evidenceBundle: {
        moveInInspection: pair.moveIn || null,
        moveOutInspection: pair.moveOut || null,
        incidents: incByTenancy.get(tid) || [],
      },
    };
  });

  res.json({ success: true, disputes: enriched });
});

export const resolveMediation = asyncHandler(async (req, res) => {
  const { finalApprovedDeduction, mediatorDecisionNote } = req.body;

  const dispute = await DisputeMediation.findById(req.params.id);
  if (!dispute) throw new AppError('Dispute not found', 404, 'DISPUTE_NOT_FOUND');
  if (dispute.status !== 'MEDIATOR_REVIEW') {
    throw new AppError('Dispute must be in MEDIATOR_REVIEW state', 400, 'INVALID_STATE');
  }

  const [tenancy, mediatorActor] = await Promise.all([
    Tenancy.findById(dispute.tenancyId)
      .populate('buildingId', 'buildingName')
      .populate('ownerId', 'fullName email')
      .populate('tenants.userId', 'fullName email'),
    User.findById(req.user.id).select('fullName email systemRole').lean(),
  ]);
  const unit = await Unit.findById(tenancy.unitId).lean();

  const cappedDeduction = Math.min(
    unit.securityDepositAmount,
    Math.max(0, Number(finalApprovedDeduction))
  );

  dispute.assignedMediatorId = req.user.id;
  dispute.finalApprovedDeduction = cappedDeduction;
  dispute.mediatorDecisionNote = mediatorDecisionNote;
  dispute.status = 'RESOLVED';
  await dispute.save();

  const splits = await applyRefundSplitsToTenancy(tenancy, unit, cappedDeduction);

  const claimedSum = (dispute.claimedDeductions || []).reduce(
    (s, c) => s + Number(c.claimedAmount || 0),
    0
  );

  await AuditHistory.create({
    category: 'MEDIATOR_RESOLUTION',
    actorId: req.user.id,
    actorName: mediatorActor?.fullName || 'Saboot Mediator',
    actorEmail: mediatorActor?.email || req.user.email || '',
    actorRole: mediatorActor?.systemRole || req.user.systemRole || 'MEDIATOR',
    tenancyId: tenancy._id,
    disputeId: dispute._id,
    buildingId: tenancy.buildingId?._id || tenancy.buildingId,
    unitId: unit._id,
    decision: 'RESOLVED',
    summary: `Settled dispute for ${tenancy.buildingId?.buildingName || 'Building'} — ${unit.unitNumber}: Approved ₹${cappedDeduction} (Claimed ₹${claimedSum})`,
    metadata: {
      buildingName: tenancy.buildingId?.buildingName || '',
      unitNumber: unit.unitNumber,
      securityDepositAmount: unit.securityDepositAmount,
      ownerName: tenancy.ownerId?.fullName || '',
      ownerEmail: tenancy.ownerId?.email || '',
      tenantNames: (tenancy.tenants || [])
        .map((t) => t.userId?.fullName)
        .filter(Boolean),
      claimedSum,
      finalApprovedDeduction: cappedDeduction,
      mediatorDecisionNote,
    },
  });

  await notifyUsers([tenancy.ownerId?._id || tenancy.ownerId, ...tenancy.tenants.map((t) => t.userId?._id || t.userId)], {
    tenancyId: tenancy._id,
    type: 'DISPUTE_RESOLVED',
    title: 'Mediator Settlement Published ✓',
    message: `Binding deduction finalized at ₹${cappedDeduction}.`,
    link: `/tenancies/${tenancy._id}`,
  });

  emitTenancyEvent(tenancy._id, 'dispute:resolved', {
    tenancyId: tenancy._id,
    finalApprovedDeduction: cappedDeduction,
  });

  res.json({ success: true, dispute, splits });
});

export const listMediatorResolutionHistory = asyncHandler(async (req, res) => {
  const limit = Math.min(100, Math.max(1, Number(req.query.limit || 50)));

  const [auditEntries, legacyResolved] = await Promise.all([
    AuditHistory.find({ category: 'MEDIATOR_RESOLUTION' })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean(),
    DisputeMediation.find({ status: 'RESOLVED', assignedMediatorId: { $ne: null } })
      .populate('assignedMediatorId', 'fullName email systemRole')
      .populate({
        path: 'tenancyId',
        populate: [
          { path: 'buildingId', select: 'buildingName' },
          { path: 'unitId', select: 'unitNumber securityDepositAmount' },
          { path: 'ownerId', select: 'fullName email' },
          { path: 'tenants.userId', select: 'fullName' },
        ],
      })
      .sort({ updatedAt: -1 })
      .limit(limit)
      .lean(),
  ]);

  const coveredDisputes = new Set(auditEntries.map((e) => String(e.disputeId)));
  const fallbackEntries = legacyResolved
    .filter((d) => !coveredDisputes.has(String(d._id)))
    .map((d) => {
      const claimedSum = (d.claimedDeductions || []).reduce(
        (s, c) => s + Number(c.claimedAmount || 0),
        0
      );
      return {
        _id: `legacy-dispute-${d._id}`,
        category: 'MEDIATOR_RESOLUTION',
        actorId: d.assignedMediatorId?._id || null,
        actorName: d.assignedMediatorId?.fullName || 'Saboot Mediator',
        actorEmail: d.assignedMediatorId?.email || '',
        actorRole: d.assignedMediatorId?.systemRole || 'MEDIATOR',
        tenancyId: d.tenancyId?._id || null,
        disputeId: d._id,
        decision: 'RESOLVED',
        summary: `Settled dispute for ${d.tenancyId?.buildingId?.buildingName || 'Building'} — ${d.tenancyId?.unitId?.unitNumber || 'Unit'}: Approved ₹${d.finalApprovedDeduction} (Claimed ₹${claimedSum})`,
        metadata: {
          buildingName: d.tenancyId?.buildingId?.buildingName || '',
          unitNumber: d.tenancyId?.unitId?.unitNumber || '',
          securityDepositAmount: d.tenancyId?.unitId?.securityDepositAmount || 0,
          ownerName: d.tenancyId?.ownerId?.fullName || '',
          ownerEmail: d.tenancyId?.ownerId?.email || '',
          tenantNames: (d.tenancyId?.tenants || [])
            .map((t) => t.userId?.fullName)
            .filter(Boolean),
          claimedSum,
          finalApprovedDeduction: d.finalApprovedDeduction,
          mediatorDecisionNote: d.mediatorDecisionNote,
        },
        createdAt: d.updatedAt,
      };
    });

  const history = [...auditEntries, ...fallbackEntries].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  res.json({ success: true, history });
});
