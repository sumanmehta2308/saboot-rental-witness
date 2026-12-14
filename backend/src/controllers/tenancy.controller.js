import crypto from 'crypto';
import { Unit } from '../models/Unit.model.js';
import { Invite } from '../models/Invite.model.js';
import { Tenancy } from '../models/Tenancy.model.js';
import { Inspection } from '../models/Inspection.model.js';
import { IncidentLog } from '../models/IncidentLog.model.js';
import { DisputeMediation } from '../models/DisputeMediation.model.js';
import { User } from '../models/User.model.js';
import { AppError, asyncHandler } from '../middlewares/error.middleware.js';
import { notifyUsers } from '../services/notification.service.js';
import { emitTenancyEvent } from '../sockets/socketManager.js';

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

  if (unit.occupancyStatus === 'MOVEOUT_IN_PROGRESS') {
    throw new AppError(
      `Cannot generate invite while Move-Out is in progress for ${unit.unitNumber}`,
      400,
      'UNIT_NOT_AVAILABLE'
    );
  }

  const activeTenancy = await Tenancy.findOne({
    unitId: unit._id,
    status: { $in: ['ACTIVE_ONBOARDING', 'ACTIVE_STAY'] },
  });

  if (
    unit.occupancyStatus === 'OCCUPIED' &&
    activeTenancy &&
    activeTenancy.tenants.length >= unit.maxOccupants
  ) {
    throw new AppError(
      `All ${unit.maxOccupants} roommate slot(s) for ${unit.unitNumber} are already occupied. Increase Max Roommates in Edit Unit or complete Move-Out first.`,
      400,
      'UNIT_FULL'
    );
  }

  const regenerate = Boolean(req.body?.regenerate || req.query?.regenerate === 'true');
  const now = new Date();

  if (regenerate) {
    await Invite.updateMany(
      { unitId: unit._id, isActive: true },
      { $set: { isActive: false } }
    );
  } else {
    await Invite.updateMany(
      { unitId: unit._id, isActive: true, expiresAt: { $lte: now } },
      { $set: { isActive: false } }
    );
  }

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

  const now = new Date();
  const rawInvites = await Invite.find({
    unitId,
    ownerId: req.user.id,
    isActive: true,
  })
    .sort({ createdAt: -1 })
    .lean();

  const invites = rawInvites.map((inv) => ({
    ...inv,
    isExpired: new Date(inv.expiresAt) <= now,
  }));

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
  const normalizedCode = code.toUpperCase().trim();
  const now = new Date();

  const invite = await Invite.findOneAndUpdate(
    {
      code: normalizedCode,
      isActive: true,
      expiresAt: { $gt: now },
      $expr: { $lt: ['$usedCount', '$maxUses'] },
    },
    { $inc: { usedCount: 1 } },
    { new: true }
  );

  if (!invite) {
    const existing = await Invite.findOne({ code: normalizedCode }).lean();
    if (existing && new Date(existing.expiresAt) <= now) {
      throw new AppError(
        'Invite code expired. Ask your owner to generate a new code.',
        400,
        'INVITE_EXPIRED'
      );
    }
    if (existing && existing.usedCount >= existing.maxUses) {
      throw new AppError(
        'All roommate slots for this invite code have been filled.',
        400,
        'INVITE_FULL'
      );
    }
    throw new AppError(
      'Invite code is invalid or expired. Ask your owner to generate a new code.',
      400,
      'INVITE_INVALID'
    );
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
      : await Tenancy.findOne({
          unitId: unit._id,
          status: { $in: ['ACTIVE_ONBOARDING', 'ACTIVE_STAY'] },
        });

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
      for (const room of unit.rooms || []) {
        for (const item of room.inventory || []) {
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

      if (initialItems.length === 0) {
        initialItems.push(
          {
            itemId: crypto.randomUUID(),
            roomName: 'General Room',
            itemName: 'Walls, Flooring & Ceiling',
            quantity: 1,
            approxAgeYears: 0,
            condition: 'GOOD',
          },
          {
            itemId: crypto.randomUUID(),
            roomName: 'Main Entrance',
            itemName: 'Doors, Locks & Electrical Switches',
            quantity: 1,
            approxAgeYears: 0,
            condition: 'GOOD',
          }
        );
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
  const plannedDateInput = req.body?.plannedMoveOutDate;
  const plannedMoveOutDate = plannedDateInput ? new Date(plannedDateInput) : new Date();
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
    plannedMoveOutDate: Number.isNaN(plannedMoveOutDate.getTime()) ? new Date() : plannedMoveOutDate,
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

  await notifyUsers([tenancy.ownerId, ...tenancy.tenants.map((t) => t.userId)], {
    tenancyId: tenancy._id,
    type: 'MOVEOUT_INITIATED',
    title: 'Move-Out Notice Initiated',
    message: `Move-Out audit initiated (target date: ${tenancy.moveOutNotice.plannedMoveOutDate.toLocaleDateString()}). Capture exit photos and review settlement calculator.`,
    link: `/tenancies/${tenancy._id}`,
  });

  res.json({ success: true, tenancy, moveOutInspection });
});

export const updateLeaseDetails = asyncHandler(async (req, res) => {
  const tenancy = req.tenancy;
  if (tenancy.status === 'SETTLED_CLOSED') {
    throw new AppError('Archived tenancies cannot be edited', 400, 'TENANCY_ARCHIVED');
  }

  const {
    monthlyRent,
    leaseStartDate,
    leaseEndDate,
    noticePeriodDays,
    agreementUrl,
    agreementPublicId,
  } = req.body;

  tenancy.leaseDetails = {
    monthlyRent:
      monthlyRent !== undefined ? monthlyRent : tenancy.leaseDetails?.monthlyRent ?? null,
    leaseStartDate:
      leaseStartDate !== undefined
        ? leaseStartDate
          ? new Date(leaseStartDate)
          : null
        : tenancy.leaseDetails?.leaseStartDate ?? null,
    leaseEndDate:
      leaseEndDate !== undefined
        ? leaseEndDate
          ? new Date(leaseEndDate)
          : null
        : tenancy.leaseDetails?.leaseEndDate ?? null,
    noticePeriodDays:
      noticePeriodDays !== undefined
        ? noticePeriodDays
        : tenancy.leaseDetails?.noticePeriodDays ?? 30,
    agreementUrl:
      agreementUrl !== undefined ? agreementUrl : tenancy.leaseDetails?.agreementUrl ?? null,
    agreementPublicId:
      agreementPublicId !== undefined
        ? agreementPublicId
        : tenancy.leaseDetails?.agreementPublicId ?? null,
    uploadedBy: agreementUrl ? req.user.id : tenancy.leaseDetails?.uploadedBy ?? null,
    uploadedAt: agreementUrl ? new Date() : tenancy.leaseDetails?.uploadedAt ?? null,
  };

  await tenancy.save();

  await notifyUsers(
    tenancy.tenants.map((t) => t.userId),
    {
      tenancyId: tenancy._id,
      type: 'ROOMMATE_UPDATED',
      title: 'Lease Terms & Agreement Updated',
      message: 'Property owner updated lease terms or uploaded the rental agreement.',
      link: `/tenancies/${tenancy._id}`,
    }
  );

  emitTenancyEvent(tenancy._id, 'lease:updated', { tenancyId: tenancy._id });
  res.json({ success: true, leaseDetails: tenancy.leaseDetails });
});

export const removeRoommate = asyncHandler(async (req, res) => {
  const tenancy = req.tenancy;
  const { tenantUserId } = req.params;
  const isOwner = String(tenancy.ownerId) === String(req.user.id);
  const isSelf = String(req.user.id) === String(tenantUserId);

  if (!isOwner && !isSelf) {
    throw new AppError(
      'Only the property owner or the roommate themselves can remove this slot',
      403,
      'FORBIDDEN'
    );
  }

  if (tenancy.status !== 'ACTIVE_ONBOARDING') {
    throw new AppError(
      'Direct roommate removal is only allowed during Onboarding before Move-In is sealed. Use Replace Roommate during an active stay.',
      400,
      'INVALID_TENANCY_STATE'
    );
  }

  const idx = tenancy.tenants.findIndex((t) => String(t.userId) === String(tenantUserId));
  if (idx === -1) {
    throw new AppError('Roommate not found in tenancy', 404, 'PARTICIPANT_NOT_FOUND');
  }

  tenancy.tenants.splice(idx, 1);

  if (tenancy.tenants.length === 0) {
    await Promise.all([
      Inspection.deleteMany({ tenancyId: tenancy._id }),
      IncidentLog.deleteMany({ tenancyId: tenancy._id }),
      DisputeMediation.deleteMany({ tenancyId: tenancy._id }),
      Tenancy.deleteOne({ _id: tenancy._id }),
      Unit.updateOne({ _id: tenancy.unitId }, { $set: { occupancyStatus: 'VACANT' } }),
      Invite.updateMany(
        { tenancyId: tenancy._id },
        { $set: { tenancyId: null, usedCount: 0, isActive: true } }
      ),
    ]);

    await notifyUsers([tenancy.ownerId, tenantUserId], {
      type: 'ROOMMATE_UPDATED',
      title: 'Onboarding Cancelled — Flat Vacant',
      message: 'The last onboarding roommate left the flat. Unit is now Vacant.',
      link: '/owner/portfolio',
    });

    return res.json({
      success: true,
      tenancyCancelled: true,
      message: 'Roommate removed; flat reverted to Vacant.',
    });
  }

  if (!tenancy.tenants.some((t) => t.isPrimary)) {
    tenancy.tenants[0].isPrimary = true;
  }
  await tenancy.save();

  await Invite.updateMany(
    { tenancyId: tenancy._id, isActive: true },
    { $set: { usedCount: tenancy.tenants.length } }
  );

  await notifyUsers([tenancy.ownerId, tenantUserId, ...tenancy.tenants.map((t) => t.userId)], {
    tenancyId: tenancy._id,
    type: 'ROOMMATE_UPDATED',
    title: 'Roommate Removed During Onboarding',
    message: 'A roommate slot was vacated during flat onboarding.',
    link: `/tenancies/${tenancy._id}`,
  });

  emitTenancyEvent(tenancy._id, 'roommate:updated', { tenancyId: tenancy._id });
  res.json({ success: true, tenancyCancelled: false, tenancy });
});

export const replaceRoommate = asyncHandler(async (req, res) => {
  const tenancy = req.tenancy;
  const { outgoingUserId, incomingEmail } = req.body;

  if (!['ACTIVE_ONBOARDING', 'ACTIVE_STAY'].includes(tenancy.status)) {
    throw new AppError(
      'Roommate replacement is only allowed during Onboarding or Active Stay.',
      400,
      'INVALID_TENANCY_STATE'
    );
  }

  const slot = tenancy.tenants.find((t) => String(t.userId) === String(outgoingUserId));
  if (!slot) {
    throw new AppError('Outgoing roommate not found in this tenancy', 404, 'PARTICIPANT_NOT_FOUND');
  }

  const incomingUser = await User.findOne({ email: incomingEmail.toLowerCase().trim() })
    .select('_id fullName email')
    .lean();
  if (!incomingUser) {
    throw new AppError(
      `No registered Saboot user found with email ${incomingEmail}`,
      404,
      'USER_NOT_FOUND'
    );
  }

  if (String(incomingUser._id) === String(tenancy.ownerId)) {
    throw new AppError('Property owner cannot be added as a tenant roommate', 403, 'ROLE_CONFLICT');
  }
  if (tenancy.tenants.some((t) => String(t.userId) === String(incomingUser._id))) {
    throw new AppError('Incoming user is already a roommate in this flat', 409, 'ALREADY_JOINED');
  }

  slot.userId = incomingUser._id;
  if (tenancy.status === 'ACTIVE_ONBOARDING') {
    slot.depositProof = {
      mode: null,
      utrNumber: null,
      screenshotUrl: null,
      publicId: null,
      status: 'PENDING',
      rejectionReason: null,
      verifiedAt: null,
    };
  }
  await tenancy.save();

  await notifyUsers([outgoingUserId, incomingUser._id, tenancy.ownerId], {
    tenancyId: tenancy._id,
    type: 'ROOMMATE_UPDATED',
    title: 'Roommate Slot Transferred',
    message: `Flat roommate slot (deposit share ₹${slot.depositShareAmount}) transferred to ${incomingUser.fullName}.`,
    link: `/tenancies/${tenancy._id}`,
  });

  emitTenancyEvent(tenancy._id, 'roommate:updated', { tenancyId: tenancy._id });
  res.json({ success: true, message: `Roommate replaced with ${incomingUser.fullName}` });
});
