import mongoose from 'mongoose';

const tenantParticipantSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    isPrimary: { type: Boolean, default: false },
    depositShareAmount: { type: Number, required: true, min: 0 },
    depositProof: {
      mode: {
        type: String,
        enum: ['UPI', 'BANK_TRANSFER', 'CASH', null],
        default: null,
      },
      utrNumber: { type: String, default: null, trim: true },
      screenshotUrl: { type: String, default: null },
      publicId: { type: String, default: null },
      status: {
        type: String,
        enum: ['PENDING', 'SUBMITTED', 'VERIFIED', 'REJECTED'],
        default: 'PENDING',
      },
      rejectionReason: { type: String, default: null },
      verifiedAt: { type: Date, default: null },
    },
    refundRecord: {
      refundableAmount: { type: Number, default: 0, min: 0 },
      screenshotUrl: { type: String, default: null },
      publicId: { type: String, default: null },
      utrNumber: { type: String, default: null, trim: true },
      status: {
        type: String,
        enum: ['NOT_INITIATED', 'OTP_SENT', 'VERIFIED_CLOSED'],
        default: 'NOT_INITIATED',
      },
      verifiedAt: { type: Date, default: null },
    },
  },
  { _id: false }
);

const tenancySchema = new mongoose.Schema(
  {
    buildingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Building', required: true },
    unitId: { type: mongoose.Schema.Types.ObjectId, ref: 'Unit', required: true },
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    tenants: { type: [tenantParticipantSchema], default: [] },
    moveInDate: { type: Date, required: true, default: Date.now },
    moveOutNotice: {
      initiatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      noticeDate: { type: Date, default: null },
      plannedMoveOutDate: { type: Date, default: null },
    },
    leaseDetails: {
      monthlyRent: { type: Number, min: 0, default: null },
      leaseStartDate: { type: Date, default: null },
      leaseEndDate: { type: Date, default: null },
      noticePeriodDays: { type: Number, min: 0, max: 180, default: 30 },
      agreementUrl: { type: String, default: null },
      agreementPublicId: { type: String, default: null },
      uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      uploadedAt: { type: Date, default: null },
    },
    status: {
      type: String,
      enum: [
        'ACTIVE_ONBOARDING',
        'ACTIVE_STAY',
        'MOVEOUT_NOTICE_GIVEN',
        'DISPUTE_OPEN',
        'SETTLED_CLOSED',
      ],
      default: 'ACTIVE_ONBOARDING',
    },
  },
  { timestamps: true }
);

tenancySchema.index({ unitId: 1, status: 1 });
tenancySchema.index({ 'tenants.userId': 1, status: 1 });
tenancySchema.index({ ownerId: 1, status: 1 });

export const Tenancy = mongoose.model('Tenancy', tenancySchema);
