import crypto from 'crypto';
import { Building } from '../models/Building.model.js';
import { Unit } from '../models/Unit.model.js';
import { Tenancy } from '../models/Tenancy.model.js';
import { Invite } from '../models/Invite.model.js';
import { AppError, asyncHandler } from '../middlewares/error.middleware.js';

async function assertNoDuplicateBuilding({ ownerId, buildingName, address, excludeId = null }) {
  const filter = {
    ownerId,
    buildingName: buildingName.trim(),
    'address.pincode': address.pincode.trim(),
    'address.street': address.street.trim(),
    ...(excludeId ? { _id: { $ne: excludeId } } : {}),
  };

  const duplicate = await Building.findOne(filter)
    .collation({ locale: 'en', strength: 2 })
    .select('_id buildingName')
    .lean();

  if (duplicate) {
    throw new AppError(
      `A building named "${buildingName}" already exists at ${address.street}, ${address.pincode}`,
      409,
      'DUPLICATE_BUILDING'
    );
  }
}

export const createBuilding = asyncHandler(async (req, res) => {
  const { buildingName, address, location } = req.body;

  await assertNoDuplicateBuilding({
    ownerId: req.user.id,
    buildingName,
    address,
  });

  const building = await Building.create({
    ownerId: req.user.id,
    buildingName: buildingName.trim(),
    address: {
      street: address.street.trim(),
      city: address.city.trim(),
      state: address.state.trim(),
      pincode: address.pincode.trim(),
    },
    location: location || { lat: null, lng: null },
  });

  res.status(201).json({ success: true, building });
});

export const updateBuilding = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { buildingName, address, location } = req.body;

  const building = await Building.findOne({ _id: id, ownerId: req.user.id });
  if (!building) throw new AppError('Building not found', 404, 'BUILDING_NOT_FOUND');

  const nextName = buildingName ? buildingName.trim() : building.buildingName;
  const nextAddress = {
    street: address?.street?.trim() || building.address.street,
    city: address?.city?.trim() || building.address.city,
    state: address?.state?.trim() || building.address.state,
    pincode: address?.pincode?.trim() || building.address.pincode,
  };

  await assertNoDuplicateBuilding({
    ownerId: req.user.id,
    buildingName: nextName,
    address: nextAddress,
    excludeId: building._id,
  });

  building.buildingName = nextName;
  building.address = nextAddress;
  if (location !== undefined) {
    building.location = location;
  }

  await building.save();
  res.json({ success: true, building });
});

export const deleteBuilding = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const building = await Building.findOne({ _id: id, ownerId: req.user.id });
  if (!building) throw new AppError('Building not found', 404, 'BUILDING_NOT_FOUND');

  const [hasNonVacant, hasTenancies] = await Promise.all([
    Unit.exists({ buildingId: id, occupancyStatus: { $ne: 'VACANT' } }),
    Tenancy.exists({ buildingId: id }),
  ]);

  if (hasNonVacant || hasTenancies) {
    throw new AppError(
      'Properties with active occupants or historical/sealed rental tenancies cannot be deleted. Delete vacant units without history only.',
      400,
      'BUILDING_HAS_TENANCIES'
    );
  }

  await Promise.all([
    Invite.deleteMany({ buildingId: id }),
    Unit.deleteMany({ buildingId: id, occupancyStatus: 'VACANT' }),
    Building.deleteOne({ _id: id }),
  ]);

  res.json({ success: true, message: `Building "${building.buildingName}" deleted` });
});

async function loadBuildingPortfolio(building, ownerId) {
  const buildingId = building._id;
  const now = new Date();
  const [units, activeTenancies, activeInvites] = await Promise.all([
    Unit.find({ buildingId, ownerId })
      .read('secondaryPreferred')
      .sort({ unitNumber: 1 })
      .lean(),
    Tenancy.find({
      buildingId,
      ownerId,
      status: { $ne: 'SETTLED_CLOSED' },
    })
      .select('unitId status tenants')
      .lean(),
    Invite.find({
      buildingId,
      ownerId,
      isActive: true,
    })
      .sort({ createdAt: -1 })
      .lean(),
  ]);

  const tenancyByUnit = new Map(activeTenancies.map((t) => [String(t.unitId), String(t._id)]));
  const tenantCountByUnit = new Map(
    activeTenancies.map((t) => [String(t.unitId), t.tenants?.length || 0])
  );
  const invitesByUnit = new Map();
  for (const inv of activeInvites) {
    const uid = String(inv.unitId);
    if (!invitesByUnit.has(uid)) invitesByUnit.set(uid, []);
    invitesByUnit.get(uid).push({
      ...inv,
      isExpired: new Date(inv.expiresAt) <= now,
    });
  }

  const enrichedUnits = units.map((u) => ({
    ...u,
    activeTenancyId: tenancyByUnit.get(String(u._id)) || null,
    occupiedTenantCount: tenantCountByUnit.get(String(u._id)) || 0,
    activeInvites: invitesByUnit.get(String(u._id)) || [],
  }));

  const summary = {
    totalUnits: units.length,
    occupied: units.filter((u) => u.occupancyStatus === 'OCCUPIED').length,
    moveoutInProgress: units.filter((u) => u.occupancyStatus === 'MOVEOUT_IN_PROGRESS').length,
    onboarding: units.filter((u) => u.occupancyStatus === 'ONBOARDING').length,
    vacant: units.filter((u) => u.occupancyStatus === 'VACANT').length,
  };

  return { building, summary, units: enrichedUnits };
}

export const listMyBuildings = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(50, Math.max(1, Number(req.query.limit || 20)));
  const filter = { ownerId: req.user.id };

  const [buildings, total] = await Promise.all([
    Building.find(filter)
      .read('secondaryPreferred')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Building.countDocuments(filter).read('secondaryPreferred'),
  ]);

  let firstPortfolio = null;
  if (req.query.includeFirstPortfolio === 'true' && buildings.length > 0) {
    const requestedId = req.query.buildingId;
    const targetBuilding =
      (requestedId && buildings.find((b) => String(b._id) === String(requestedId))) || buildings[0];
    firstPortfolio = await loadBuildingPortfolio(targetBuilding, req.user.id);
  }

  res.json({
    success: true,
    buildings,
    items: buildings,
    firstPortfolio,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
});

export const addRoomTemplate = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { templateName, rooms } = req.body;

  const building = await Building.findOne({ _id: id, ownerId: req.user.id });
  if (!building) throw new AppError('Building not found', 404, 'BUILDING_NOT_FOUND');

  building.roomTemplates.push({ templateName, rooms });
  await building.save();

  res.status(201).json({
    success: true,
    roomTemplates: building.roomTemplates,
  });
});

export const deleteRoomTemplate = asyncHandler(async (req, res) => {
  const { id, templateId } = req.params;

  const building = await Building.findOne({ _id: id, ownerId: req.user.id });
  if (!building) throw new AppError('Building not found', 404, 'BUILDING_NOT_FOUND');

  const tpl = building.roomTemplates.id(templateId);
  if (!tpl) throw new AppError('Room template not found', 404, 'TEMPLATE_NOT_FOUND');

  tpl.deleteOne();
  await building.save();

  res.json({ success: true, roomTemplates: building.roomTemplates });
});

export const createUnit = asyncHandler(async (req, res) => {
  const { id: buildingId } = req.params;
  const { unitNumber, securityDepositAmount, preAgreedCleaningCharge, maxOccupants } = req.body;

  const building = await Building.findOne({ _id: buildingId, ownerId: req.user.id });
  if (!building) throw new AppError('Building not found', 404, 'BUILDING_NOT_FOUND');

  const unit = await Unit.create({
    buildingId,
    ownerId: req.user.id,
    unitNumber: unitNumber.trim(),
    securityDepositAmount,
    preAgreedCleaningCharge: Math.min(500, Math.max(0, Number(preAgreedCleaningCharge || 0))),
    maxOccupants: maxOccupants || 1,
    rooms: [],
  });

  res.status(201).json({ success: true, unit });
});

export const updateUnit = asyncHandler(async (req, res) => {
  const { id: buildingId, unitId } = req.params;
  const { unitNumber, securityDepositAmount, preAgreedCleaningCharge, maxOccupants, rooms } =
    req.body;

  const unit = await Unit.findOne({ _id: unitId, buildingId, ownerId: req.user.id });
  if (!unit) throw new AppError('Unit not found', 404, 'UNIT_NOT_FOUND');

  if (unit.occupancyStatus !== 'VACANT') {
    const restrictedAttempt =
      securityDepositAmount !== undefined ||
      preAgreedCleaningCharge !== undefined ||
      rooms !== undefined;

    if (restrictedAttempt) {
      throw new AppError(
        `Unit is currently ${unit.occupancyStatus}. Deposit, cleaning cap, and room inventory can only be edited when VACANT.`,
        400,
        'UNIT_NOT_VACANT'
      );
    }

    if (unitNumber) unit.unitNumber = unitNumber.trim();
    if (maxOccupants !== undefined) unit.maxOccupants = maxOccupants;
    await unit.save();
    return res.json({ success: true, unit });
  }

  if (unitNumber) unit.unitNumber = unitNumber.trim();
  if (securityDepositAmount !== undefined) {
    unit.securityDepositAmount = Number(securityDepositAmount);
  }
  if (preAgreedCleaningCharge !== undefined) {
    unit.preAgreedCleaningCharge = Math.min(500, Math.max(0, Number(preAgreedCleaningCharge)));
  }
  if (maxOccupants !== undefined) {
    unit.maxOccupants = Number(maxOccupants);
  }
  if (Array.isArray(rooms)) {
    unit.rooms = rooms.map((room) => ({
      roomName: room.roomName.trim(),
      inventory: (room.inventory || []).map((inv) => ({
        itemId: inv.itemId || crypto.randomUUID(),
        itemName: inv.itemName.trim(),
        quantity: Number(inv.quantity || 1),
        approxAgeYears: Number(inv.approxAgeYears || 0),
      })),
    }));
  }

  await unit.save();
  return res.json({ success: true, unit });
});

export const deleteUnit = asyncHandler(async (req, res) => {
  const { id: buildingId, unitId } = req.params;

  const unit = await Unit.findOne({ _id: unitId, buildingId, ownerId: req.user.id });
  if (!unit) throw new AppError('Unit not found', 404, 'UNIT_NOT_FOUND');

  const hasTenancyHistory = await Tenancy.exists({ unitId: unit._id });
  if (unit.occupancyStatus !== 'VACANT' || hasTenancyHistory) {
    throw new AppError(
      'Cannot delete unit with active occupants or historical rental tenancies',
      400,
      'UNIT_CANNOT_BE_DELETED'
    );
  }

  await Promise.all([
    Invite.deleteMany({ unitId: unit._id }),
    Unit.deleteOne({ _id: unit._id }),
  ]);

  res.json({ success: true, message: `Unit "${unit.unitNumber}" deleted` });
});

export const applyTemplateToBuilding = asyncHandler(async (req, res) => {
  const { id: buildingId } = req.params;
  const { templateId, unitIds } = req.body;

  const building = await Building.findOne({ _id: buildingId, ownerId: req.user.id });
  if (!building) throw new AppError('Building not found', 404, 'BUILDING_NOT_FOUND');

  const template = building.roomTemplates.id(templateId);
  if (!template) throw new AppError('Room template not found', 404, 'TEMPLATE_NOT_FOUND');

  const filter = {
    buildingId,
    ownerId: req.user.id,
    occupancyStatus: 'VACANT',
    ...(Array.isArray(unitIds) && unitIds.length > 0 ? { _id: { $in: unitIds } } : {}),
  };

  const units = await Unit.find(filter);
  let updatedCount = 0;

  for (const unit of units) {
    unit.rooms = template.rooms.map((room) => ({
      roomName: room.roomName,
      inventory: room.inventory.map((inv) => ({
        itemId: crypto.randomUUID(),
        itemName: inv.itemName,
        quantity: inv.quantity,
        approxAgeYears: inv.approxAgeYears,
      })),
    }));
    await unit.save();
    updatedCount += 1;
  }

  res.json({
    success: true,
    updatedUnits: updatedCount,
    message: `Template applied to ${updatedCount} vacant unit(s)`,
  });
});

export const getBuildingPortfolio = asyncHandler(async (req, res) => {
  const { id: buildingId } = req.params;

  const building = await Building.findOne({ _id: buildingId, ownerId: req.user.id })
    .read('secondaryPreferred')
    .lean();
  if (!building) throw new AppError('Building not found', 404, 'BUILDING_NOT_FOUND');

  const portfolio = await loadBuildingPortfolio(building, req.user.id);

  res.json({
    success: true,
    ...portfolio,
  });
});
