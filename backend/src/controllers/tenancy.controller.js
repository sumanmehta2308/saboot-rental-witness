import crypto from 'crypto';
import { Unit } from '../models/Unit.model.js';
import { Invite } from '../models/Invite.model.js';
import { Tenancy } from '../models/Tenancy.model.js';
import { Inspection } from '../models/Inspection.model.js';
import { IncidentLog } from '../models/IncidentLog.model.js';
import { DisputeMediation } from '../models/DisputeMediation.model.js';
import { User } from '../models/User.model.js';
import { AppError, asyncHandler } from '../middlewares/error.middleware.js';

function generateInviteCode() {
  return `SBT-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

export const createUnitInvite = asyncHandler(async (req, res) => {
  const { id: unitId } = req.params;

  const owner = await User.findById(req.user.id).select('isDisputeFlagged').lean();
  if (owner?.isDisputeFlagged) {
    throw new AppError(
      'Account is dispute-flagged due to low trust score. Resolve open disputes before creating invites.',
      403,
      'OWNER_DISPUTE_FLAGGED'
    );
  }

  const unit = await Unit.findOne({ _id: unitId, ownerId: req.user.id });
  if (!unit) throw new AppError('Unit not found', 404, 'UNIT_NOT_FOUND');

  if (!['VACANT', 'ONBOARDING'].includes(unit.occupancyStatus)) {
    throw new AppError(
      `Cannot generate invite while unit is ${unit.occupancyStatus}`,
      400,
      'UNIT_NOT_AVAILABLE'
    );
  }

  const activeTenancy = await Tenancy.findOne({
    unitId: unit._id,
    status: 'ACTIVE_ONBOARDING',
  });

  const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000);
  const invite = await Invite.create({
    code: generateInviteCode(),
    buildingId: unit.buildingId,
    unitId: unit._id,
    ownerId: req.user.id,
    tenancyId: activeTenancy?._id || null,
    maxUses: unit.maxOccupants,
    usedCount: activeTenancy ? activeTenancy.tenants.length : 0,
    expiresAt,
  });

  res.status(201).json({ success: true, invite });
});

export const listUnitInvites = asyncHandler(async (req, res) => {
  const { id: unitId } = req.params;
  const unit = await Unit.findOne({ _id: unitId, ownerId: req.user.id }).select('_id').lean();
  if (!unit) throw new AppError('Unit not found', 404, 'UNIT_NOT_FOUND');

  const invites = await Invite.find({
    unitId,
    ownerId: req.user.id,
    isActive: true,
    expiresAt: { $gt: new Date() },
  })
    .sort({ createdAt: -1 })
    .lean();

  res.json({ success: true, invites });
});

export const revokeInvite = asyncHandler(async (req, res) => {
  const { inviteId } = req.params;
  const invite = await Invite.findOne({ _id: inviteId, ownerId: req.user.id });
  if (!invite) throw new AppError('Invite not found', 404, 'INVITE_NOT_FOUND');

  invite.isActive = false;
  await invite.save();

  res.json({ success: true, message: 'Invite code revoked' });
});

export const joinUnitWithInvite = asyncHandler(async (req, res) => {
  const { code, depositShareAmount } = req.body;

  
  const invite = await Invite.findOneAndUpdate(
    {
      code: code.toUpperCase().trim(),
      isActive: true,
      expiresAt: { $gt: new Date() },
      $expr: { $lt: ['$usedCount', '$maxUses'] },
    },
    { $inc: { usedCount: 1 } },
    { new: true }
  );

  if (!invite) {
    throw new AppError('Invite code is invalid, expired, or full', 400, 'INVITE_INVALID');
  }

  let tenancy;
  try {
    if (String(invite.ownerId) === String(req.user.id)) {
      throw new AppError('Property owner cannot join their own unit as a tenant', 403, 'ROLE_CONFLICT');
    }

    const unit = await Unit.findById(invite.unitId);
    if (!unit) throw new AppError('Unit not found', 404, 'UNIT_NOT_FOUND');

    tenancy = invite.tenancyId
      ? await Tenancy.findById(invite.tenancyId)
      : await Tenancy.findOne({ unitId: unit._id, status: 'ACTIVE_ONBOARDING' });

    if (tenancy && tenancy.tenants.some((t) => String(t.userId) === String(req.user.id))) {
      throw new AppError('You have already joined this tenancy', 409, 'ALREADY_JOINED');
    }

    const currentShares = tenancy
      ? tenancy.tenants.reduce((sum, t) => sum + t.depositShareAmount, 0)
      : 0;

    if (currentShares + Number(depositShareAmount) > unit.securityDepositAmount) {
      throw new AppError(
        `Deposit share exceeds remaining unit deposit (remaining: ₹${
          unit.securityDepositAmount - currentShares
        })`,
        400,
        'DEPOSIT_SHARE_EXCEEDS_TOTAL'
      );
    }

    if (!tenancy) {
      tenancy = await Tenancy.create({
        buildingId: unit.buildingId,
        unitId: unit._id,
        ownerId: unit.ownerId,
        tenants: [
          {
            userId: req.user.id,
            isPrimary: true,
            depositShareAmount: Number(depositShareAmount),
          },
        ],
        status: 'ACTIVE_ONBOARDING',
      });

      const initialItems = [];
      for (const room of unit.rooms) {
        for (const item of room.inventory) {
          initialItems.push({
            itemId: item.itemId,
            roomName: room.roomName,
            itemName: item.itemName,
            quantity: item.quantity,
            approxAgeYears: item.approxAgeYears,
            condition: 'GOOD',
          });
        }
      }

      await Inspection.create({
        tenancyId: tenancy._id,
        unitId: unit._id,
        type: 'MOVE_IN',
        status: 'DRAFT',
        items: initialItems,
        cryptographicProof: {
          previousSealHash: unit.lastMasterSealHash || 'GENESIS',
        },
      });

      unit.occupancyStatus = 'ONBOARDING';
      await unit.save();
    } else {
      tenancy.tenants.push({
        userId: req.user.id,
        isPrimary: false,
        depositShareAmount: Number(depositShareAmount),
      });
      await tenancy.save();
    }

    await Invite.updateOne(
      { _id: invite._id },
      {
        $set: {
          tenancyId: tenancy._id,
          isActive: invite.usedCount < invite.maxUses,
        },
      }
    );
  } catch (err) {
    
    await Invite.updateOne(
      { _id: invite._id },
      { $inc: { usedCount: -1 }, $set: { isActive: true } }
    ).catch(() => {});
    throw err;
  }

  res.status(201).json({ success: true, tenancy });
});

export const getMyTenancies = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(50, Math.max(1, Number(req.query.limit || 20)));
  const filter = { $or: [{ ownerId: userId }, { 'tenants.userId': userId }] };

  const [tenancies, total] = await Promise.all([
    Tenancy.find(filter)
      .populate('buildingId', 'buildingName address location')
      .populate('unitId', 'unitNumber securityDepositAmount preAgreedCleaningCharge occupancyStatus')
      .populate('ownerId', 'fullName trustScore ownerVerification.status isDisputeFlagged')
      .populate('tenants.userId', 'fullName email')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Tenancy.countDocuments(filter),
  ]);

  res.json({
    success: true,
    tenancies,
    items: tenancies,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
});

export const getTenancyWorkspace = asyncHandler(async (req, res) => {
  const tenancy = await Tenancy.findById(req.params.id)
    .populate('buildingId', 'buildingName address location')
    .populate('unitId', 'unitNumber securityDepositAmount preAgreedCleaningCharge occupancyStatus rooms')
    .populate('ownerId', 'fullName email trustScore ownerVerification.status isDisputeFlagged')
    .populate('tenants.userId', 'fullName email phone')
    .lean();

  if (!tenancy) throw new AppError('Tenancy not found', 404, 'TENANCY_NOT_FOUND');

  const [inspections, incidents, dispute] = await Promise.all([
    Inspection.find({ tenancyId: tenancy._id }).lean(),
    IncidentLog.find({ tenancyId: tenancy._id })
      .populate('reportedBy', 'fullName')
      .sort({ createdAt: -1 })
      .lean(),
    DisputeMediation.findOne({ tenancyId: tenancy._id }).lean(),
  ]);

  res.json({
    success: true,
    tenancy,
    inspections,
    incidents,
    dispute,
  });
});

export const initiateMoveOut = asyncHandler(async (req, res) => {
  const { plannedMoveOutDate } = req.body;
  const tenancy = req.tenancy;

  if (!['ACTIVE_STAY', 'MOVEOUT_NOTICE_GIVEN'].includes(tenancy.status)) {
    throw new AppError(
      `Move-Out can only be initiated from ACTIVE_STAY (current: ${tenancy.status})`,
      400,
      'INVALID_TENANCY_STATE'
    );
  }

  tenancy.moveOutNotice = {
    initiatedBy: req.user.id,
    noticeDate: new Date(),
    plannedMoveOutDate: new Date(plannedMoveOutDate),
  };
  tenancy.status = 'MOVEOUT_NOTICE_GIVEN';
  await tenancy.save();

  const unit = await Unit.findById(tenancy.unitId);
  if (unit) {
    unit.occupancyStatus = 'MOVEOUT_IN_PROGRESS';
    await unit.save();
  }

  let moveOutInspection = await Inspection.findOne({
    tenancyId: tenancy._id,
    type: 'MOVE_OUT',
  });

  if (!moveOutInspection) {
    const moveInInspection = await Inspection.findOne({
      tenancyId: tenancy._id,
      type: 'MOVE_IN',
    }).lean();

    const baseItems = (moveInInspection?.items || []).map((item) => ({
      itemId: item.itemId,
      roomName: item.roomName,
      itemName: item.itemName,
      quantity: item.quantity,
      approxAgeYears: item.approxAgeYears,
      condition: item.condition,
    }));

    moveOutInspection = await Inspection.create({
      tenancyId: tenancy._id,
      unitId: tenancy.unitId,
      type: 'MOVE_OUT',
      status: 'DRAFT',
      items: baseItems,
      cryptographicProof: {
        previousSealHash: moveInInspection?.cryptographicProof?.masterSealHash || 'GENESIS',
      },
    });
  }

  res.json({ success: true, tenancy, moveOutInspection });
});
