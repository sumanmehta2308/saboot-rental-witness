import mongoose from 'mongoose';

export const INSPECTION_STATES = [
  'DRAFT',
  'TENANT_SUBMITTED',
  'CHANGES_REQUESTED',
  'APPROVED_PENDING_SEAL',
  'SEALED',
];

const ALLOWED_TRANSITIONS = {
  DRAFT: ['TENANT_SUBMITTED'],
  TENANT_SUBMITTED: ['CHANGES_REQUESTED', 'APPROVED_PENDING_SEAL'],
  CHANGES_REQUESTED: ['TENANT_SUBMITTED'],
  APPROVED_PENDING_SEAL: ['SEALED'],
  SEALED: [],
};

export function canTransitionInspectionStatus(fromStatus, toStatus) {
  if (fromStatus === toStatus) return fromStatus !== 'SEALED';
  const allowed = ALLOWED_TRANSITIONS[fromStatus] || [];
  return allowed.includes(toStatus);
}

const mediaSchema = new mongoose.Schema(
  {
    publicId: { type: String, required: true },
    rawUrl: { type: String, required: true },
    watermarkedUrl: { type: String, required: true },
    sha256Hash: { type: String, default: null },
    serverCapturedAt: { type: Date, default: Date.now },
    distanceMeters: { type: Number, default: null },
    locationMismatchFlag: { type: Boolean, default: false },
    gpsUnavailableFlag: { type: Boolean, default: false },
  },
  { _id: false }
);

const inspectionItemSchema = new mongoose.Schema(
  {
    itemId: { type: String, required: true },
    roomName: { type: String, required: true },
    itemName: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1, default: 1 },
    approxAgeYears: { type: Number, required: true, min: 0, default: 0 },
    condition: {
      type: String,
      enum: ['GOOD', 'MINOR_WEAR', 'DAMAGED'],
      default: 'GOOD',
    },
    tenantNotes: { type: String, default: '' },
    ownerReview: {
      isApproved: { type: Boolean, default: false },
      rejectionReason: { type: String, default: null },
    },
    media: { type: [mediaSchema], default: [] },
  },
  { _id: false }
);

const inspectionSchema = new mongoose.Schema(
  {
    tenancyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenancy', required: true },
    unitId: { type: mongoose.Schema.Types.ObjectId, ref: 'Unit', required: true },
    type: { type: String, enum: ['MOVE_IN', 'MOVE_OUT'], required: true },
    status: {
      type: String,
      enum: INSPECTION_STATES,
      default: 'DRAFT',
    },
    items: { type: [inspectionItemSchema], default: [] },
    cryptographicProof: {
      masterSealHash: { type: String, unique: true, sparse: true },
      previousSealHash: { type: String, default: 'GENESIS' },
      sealedAt: { type: Date, default: null },
      certificatePdfUrl: { type: String, default: null },
      emailedToAllParties: { type: Boolean, default: false },
    },
  },
  { timestamps: true }
);

inspectionSchema.index({ tenancyId: 1, type: 1 }, { unique: true });

inspectionSchema.post('init', function trackPersistedStatus(doc) {
  doc.$locals.persistedStatus = doc.status;
});

inspectionSchema.pre('save', function enforceSaveImmutability(next) {
  if (!this.isNew && this.$locals.persistedStatus === 'SEALED') {
    return next(new Error('IMMUTABLE_SEALED_INSPECTION: Sealed inspections cannot be modified'));
  }
  if (!this.isNew && this.$locals.persistedStatus) {
    const prev = this.$locals.persistedStatus;
    if (prev !== this.status && !canTransitionInspectionStatus(prev, this.status)) {
      return next(new Error(`INVALID_INSPECTION_TRANSITION: ${prev} -> ${this.status}`));
    }
  }
  return next();
});

async function blockSealedMutation() {
  const filter = this.getFilter();
  const existing = await this.model.findOne(filter).select('status').lean();
  if (existing && existing.status === 'SEALED') {
    throw new Error('IMMUTABLE_SEALED_INSPECTION: Sealed inspections cannot be updated or deleted');
  }
}

for (const op of [
  'updateOne',
  'findOneAndUpdate',
  'updateMany',
  'deleteOne',
  'findOneAndDelete',
  'deleteMany',
]) {
  inspectionSchema.pre(op, blockSealedMutation);
}

export const Inspection = mongoose.model('Inspection', inspectionSchema);
