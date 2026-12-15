import mongoose from 'mongoose';

const auditHistorySchema = new mongoose.Schema(
  {
    category: {
      type: String,
      enum: ['ADMIN_KYC_REVIEW', 'MEDIATOR_RESOLUTION'],
      required: true,
      index: true,
    },
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    actorName: { type: String, required: true, trim: true },
    actorEmail: { type: String, required: true, trim: true },
    actorRole: { type: String, required: true, trim: true },
    targetUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    tenancyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Tenancy',
      default: null,
      index: true,
    },
    disputeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DisputeMediation',
      default: null,
    },
    buildingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Building',
      default: null,
    },
    unitId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Unit',
      default: null,
    },
    decision: { type: String, required: true, trim: true },
    summary: { type: String, required: true, trim: true },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

auditHistorySchema.index({ category: 1, createdAt: -1 });
auditHistorySchema.index({ actorId: 1, category: 1, createdAt: -1 });

export const AuditHistory = mongoose.model('AuditHistory', auditHistorySchema);
