import mongoose from 'mongoose';

const claimedDeductionSchema = new mongoose.Schema(
  {
    linkedItemId: { type: String, required: true },
    itemName: { type: String, default: '' },
    reason: { type: String, required: true, trim: true },
    evidencePhotoUrl: { type: String, default: null },
    claimedAmount: { type: Number, required: true, min: 0 },
    fairnessRating: {
      type: String,
      enum: ['FAIR', 'MODERATE', 'HIGH_CLAIM'],
      default: 'FAIR',
    },
    tenantStatus: {
      type: String,
      enum: ['PENDING', 'ACCEPTED', 'DISPUTED'],
      default: 'PENDING',
    },
    tenantCounterNote: { type: String, default: '', trim: true },
    tenantEvidencePhotoUrl: { type: String, default: null },
  },
  { _id: false }
);

const disputeMediationSchema = new mongoose.Schema(
  {
    tenancyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Tenancy',
      required: true,
      unique: true,
    },
    claimedDeductions: { type: [claimedDeductionSchema], default: [] },
    preAgreedCleaningCharge: { type: Number, default: 0, min: 0, max: 500 },
    mediationEscalated: { type: Boolean, default: false },
    assignedMediatorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    mediatorDecisionNote: { type: String, default: null },
    finalApprovedDeduction: { type: Number, default: 0, min: 0 },
    status: {
      type: String,
      enum: ['NEGOTIATING', 'MEDIATOR_REVIEW', 'RESOLVED'],
      default: 'NEGOTIATING',
    },
  },
  { timestamps: true }
);

export const DisputeMediation = mongoose.model('DisputeMediation', disputeMediationSchema);
