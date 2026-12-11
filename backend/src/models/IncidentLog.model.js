import mongoose from 'mongoose';

const incidentLogSchema = new mongoose.Schema(
  {
    tenancyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenancy', required: true },
    linkedItemId: { type: String, required: true },
    reportedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    description: { type: String, default: '', maxlength: 1000 },
    mediaUrls: { type: [String], default: [] },
    acknowledgmentStatus: {
      type: String,
      enum: ['PENDING', 'ACKNOWLEDGED', 'DISPUTED'],
      default: 'PENDING',
    },
    acknowledgedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    acknowledgedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

incidentLogSchema.index({ tenancyId: 1, linkedItemId: 1 });

export const IncidentLog = mongoose.model('IncidentLog', incidentLogSchema);
