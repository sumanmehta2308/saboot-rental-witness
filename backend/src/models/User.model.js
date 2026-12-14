import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, required: true, unique: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    systemRole: {
      type: String,
      enum: ['USER', 'MEDIATOR', 'ADMIN'],
      default: 'USER',
    },
    ownerVerification: {
      status: {
        type: String,
        enum: ['NOT_SUBMITTED', 'PENDING', 'VERIFIED', 'REJECTED'],
        default: 'NOT_SUBMITTED',
      },
      documentType: {
        type: String,
        enum: ['ELECTRICITY_BILL', 'PROPERTY_TAX', null],
        default: null,
      },
      cloudinaryPublicId: { type: String, default: null },
      reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      reviewedAt: { type: Date, default: null },
      rejectionReason: { type: String, default: null },
    },
    trustScore: { type: Number, default: 100, min: 0, max: 100 },
    completedVerifiedTenancies: { type: Number, default: 0, min: 0 },
    isDisputeFlagged: { type: Boolean, default: false },
    tokensInvalidBefore: { type: Date, default: null },
    passwordResetOtp: {
      hash: { type: String, default: null, select: false },
      expiresAt: { type: Date, default: null, select: false },
      attempts: { type: Number, default: 0, select: false },
      lastSentAt: { type: Date, default: null, select: false },
    },
  },
  { timestamps: true }
);

export const User = mongoose.model('User', userSchema);
