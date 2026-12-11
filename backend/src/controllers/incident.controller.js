import { IncidentLog } from '../models/IncidentLog.model.js';
import { AppError, asyncHandler } from '../middlewares/error.middleware.js';
import { emitTenancyEvent } from '../sockets/socketManager.js';

export const createIncident = asyncHandler(async (req, res) => {
  const tenancy = req.tenancy;
  const { linkedItemId, title, description, mediaUrls } = req.body;

  if (!['ACTIVE_STAY', 'MOVEOUT_NOTICE_GIVEN'].includes(tenancy.status)) {
    throw new AppError(
      'Mid-stay incidents can only be logged during an active stay',
      400,
      'INVALID_TENANCY_STATE'
    );
  }

  const incident = await IncidentLog.create({
    tenancyId: tenancy._id,
    linkedItemId,
    reportedBy: req.user.id,
    title,
    description: description || '',
    mediaUrls: mediaUrls || [],
    acknowledgmentStatus: 'PENDING',
  });

  emitTenancyEvent(tenancy._id, 'incident:logged', {
    tenancyId: tenancy._id,
    incidentId: incident._id,
    title: incident.title,
  });

  res.status(201).json({ success: true, incident });
});

export const listIncidents = asyncHandler(async (req, res) => {
  const incidents = await IncidentLog.find({ tenancyId: req.tenancy._id })
    .populate('reportedBy', 'fullName')
    .populate('acknowledgedBy', 'fullName')
    .sort({ createdAt: -1 })
    .lean();

  res.json({ success: true, incidents });
});

export const acknowledgeIncident = asyncHandler(async (req, res) => {
  const { incId } = req.params;
  const { decision } = req.body; 

  const incident = await IncidentLog.findOne({ _id: incId, tenancyId: req.tenancy._id });
  if (!incident) throw new AppError('Incident log not found', 404, 'INCIDENT_NOT_FOUND');

  if (String(incident.reportedBy) === String(req.user.id)) {
    throw new AppError(
      'Only the counterparty can acknowledge or dispute this incident',
      403,
      'SELF_ACK_FORBIDDEN'
    );
  }

  incident.acknowledgmentStatus = decision;
  incident.acknowledgedBy = req.user.id;
  incident.acknowledgedAt = new Date();
  await incident.save();

  emitTenancyEvent(req.tenancy._id, 'incident:updated', {
    tenancyId: req.tenancy._id,
    incidentId: incident._id,
    status: incident.acknowledgmentStatus,
  });

  res.json({ success: true, incident });
});
