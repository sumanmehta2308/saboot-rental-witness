import { Inspection } from '../models/Inspection.model.js';
import { Tenancy } from '../models/Tenancy.model.js';
import { Building } from '../models/Building.model.js';
import { Unit } from '../models/Unit.model.js';
import { buildInspectionMediaUrls } from '../config/cloudinary.js';
import { evaluatePhotoLocation } from '../services/geo.service.js';
import { enqueueSealJob } from '../queues/seal.queue.js';
import { AppError, asyncHandler } from '../middlewares/error.middleware.js';
import { emitTenancyEvent } from '../sockets/socketManager.js';
import { createNotification, notifyUsers } from '../services/notification.service.js';

async function loadAuthorizedInspection(inspectionId, user) {
  const inspection = await Inspection.findById(inspectionId);
  if (!inspection) throw new AppError('Inspection not found', 404, 'INSPECTION_NOT_FOUND');

  const tenancy = await Tenancy.findById(inspection.tenancyId);
  if (!tenancy) throw new AppError('Tenancy not found', 404, 'TENANCY_NOT_FOUND');

  const userId = String(user.id);
  const isOwner = String(tenancy.ownerId) === userId;
  const isTenant = tenancy.tenants.some((t) => String(t.userId) === userId);

  if (!isOwner && !isTenant && !['ADMIN', 'MEDIATOR'].includes(user.systemRole)) {
    throw new AppError('Unauthorized to access this inspection', 403, 'FORBIDDEN');
  }

  return { inspection, tenancy, isOwner, isTenant };
}

export const getInspection = asyncHandler(async (req, res) => {
  const { inspection, tenancy } = await loadAuthorizedInspection(req.params.id, req.user);

  const [building, unit, moveIn] = await Promise.all([
    Building.findById(tenancy.buildingId).select('buildingName').lean(),
    Unit.findById(tenancy.unitId).select('unitNumber').lean(),
    inspection.type === 'MOVE_OUT'
      ? Inspection.findOne({ tenancyId: tenancy._id, type: 'MOVE_IN' })
          .select('items cryptographicProof.masterSealHash')
          .lean()
      : Promise.resolve(null),
  ]);

  let moveInReference = {};
  if (moveIn) {
    moveInReference = Object.fromEntries(
      moveIn.items.map((item) => [
        item.itemId,
        {
          condition: item.condition,
          media: item.media,
        },
      ])
    );
  }

  const tenancyContext = {
    tenancyId: String(tenancy._id),
    ownerId: String(tenancy.ownerId),
    unitNumber: unit?.unitNumber || '',
    buildingName: building?.buildingName || '',
    tenancyStatus: tenancy.status,
  };

  res.json({ success: true, inspection, moveInReference, tenancyContext });
});

export const saveInspectionItems = asyncHandler(async (req, res) => {
  const { inspection, tenancy, isTenant } = await loadAuthorizedInspection(req.params.id, req.user);

  if (!isTenant) {
    throw new AppError('Only tenants can upload inspection evidence', 403, 'TENANT_ONLY');
  }
  if (!['DRAFT', 'CHANGES_REQUESTED'].includes(inspection.status)) {
    throw new AppError(
      `Inspection cannot be edited in status ${inspection.status}`,
      400,
      'INSPECTION_LOCKED'
    );
  }

  const building = await Building.findById(tenancy.buildingId).select('location').lean();
  const updatesById = new Map(req.body.items.map((i) => [i.itemId, i]));

  for (const existingItem of inspection.items) {
    const incoming = updatesById.get(existingItem.itemId);
    if (!incoming) continue;

    
    if (inspection.status === 'CHANGES_REQUESTED' && existingItem.ownerReview?.isApproved) {
      continue;
    }

    existingItem.condition = incoming.condition || existingItem.condition;
    existingItem.tenantNotes = incoming.tenantNotes ?? existingItem.tenantNotes;

    if (Array.isArray(incoming.media)) {
      existingItem.media = incoming.media.map((m) => {
        let watermarkedUrl = m.watermarkedUrl || m.rawUrl;
        try {
          if (process.env.CLOUDINARY_CLOUD_NAME && m.publicId) {
            watermarkedUrl = buildInspectionMediaUrls(m.publicId).watermarkedUrl;
          }
        } catch {
          watermarkedUrl = m.rawUrl;
        }

        const geo = evaluatePhotoLocation({
          buildingLocation: building?.location,
          photoLocation: m.photoLocation,
        });

        return {
          publicId: m.publicId,
          rawUrl: m.rawUrl,
          watermarkedUrl,
          sha256Hash: m.sha256Hash || null,
          serverCapturedAt: new Date(),
          distanceMeters: geo.distanceMeters,
          locationMismatchFlag: geo.locationMismatchFlag,
          gpsUnavailableFlag: geo.gpsUnavailableFlag,
        };
      });
    }
  }

  await inspection.save();
  res.json({ success: true, inspection });
});

export const submitInspection = asyncHandler(async (req, res) => {
  const { inspection, tenancy, isTenant } = await loadAuthorizedInspection(req.params.id, req.user);

  if (!isTenant) {
    throw new AppError('Only tenants can submit inspection for review', 403, 'TENANT_ONLY');
  }
  if (!['DRAFT', 'CHANGES_REQUESTED'].includes(inspection.status)) {
    throw new AppError(`Cannot submit inspection from ${inspection.status}`, 400, 'INVALID_STATE');
  }

  const hasAnyMedia = inspection.items.some((i) => i.media && i.media.length > 0);
  if (!hasAnyMedia) {
    throw new AppError('Upload at least one photo before submitting inspection', 400, 'MEDIA_REQUIRED');
  }

  inspection.status = 'TENANT_SUBMITTED';
  await inspection.save();

  await createNotification({
    userId: tenancy.ownerId,
    tenancyId: tenancy._id,
    type: 'INSPECTION_SUBMITTED',
    title: `${inspection.type === 'MOVE_IN' ? 'Move-In' : 'Move-Out'} Photos Submitted`,
    message: 'Tenant submitted room photos for your room-by-room approval.',
    link: `/inspections/${inspection._id}`,
  });

  emitTenancyEvent(tenancy._id, 'inspection:submitted', {
    tenancyId: tenancy._id,
    inspectionId: inspection._id,
    type: inspection.type,
  });

  res.json({ success: true, inspection });
});

export const reviewInspection = asyncHandler(async (req, res) => {
  const { inspection, tenancy, isOwner } = await loadAuthorizedInspection(req.params.id, req.user);

  if (!isOwner) {
    throw new AppError('Only the property owner can review this inspection', 403, 'OWNER_ONLY');
  }
  if (inspection.status !== 'TENANT_SUBMITTED') {
    throw new AppError(
      'Inspection must be in TENANT_SUBMITTED state for review',
      400,
      'INVALID_STATE'
    );
  }

  const reviewByRoom = new Map(req.body.reviews.map((r) => [r.roomName, r]));
  let anyRejected = false;

  for (const item of inspection.items) {
    const roomReview = reviewByRoom.get(item.roomName);
    if (!roomReview) continue;

    item.ownerReview = {
      isApproved: Boolean(roomReview.isApproved),
      rejectionReason: roomReview.isApproved
        ? null
        : roomReview.rejectionReason || 'Please re-capture clear photo for this room',
    };
    if (!roomReview.isApproved) {
      anyRejected = true;
    }
  }

  if (anyRejected) {
    inspection.status = 'CHANGES_REQUESTED';
    await inspection.save();

    await notifyUsers(
      tenancy.tenants.map((t) => t.userId),
      {
        tenancyId: tenancy._id,
        type: 'INSPECTION_CHANGES_REQUESTED',
        title: 'Inspection Re-Capture Requested',
        message: 'Owner rejected one or more rooms. Please re-capture clear photos.',
        link: `/inspections/${inspection._id}`,
      }
    );

    emitTenancyEvent(tenancy._id, 'inspection:changes_requested', {
      tenancyId: tenancy._id,
      inspectionId: inspection._id,
    });

    return res.json({ success: true, inspection });
  }

  inspection.status = 'APPROVED_PENDING_SEAL';
  await inspection.save();

  await enqueueSealJob(String(inspection._id));

  emitTenancyEvent(tenancy._id, 'inspection:sealing_queued', {
    tenancyId: tenancy._id,
    inspectionId: inspection._id,
  });

  return res.json({
    success: true,
    inspection,
    message: 'All rooms approved. Cryptographic sealing & 3-way PDF email queued.',
  });
});
