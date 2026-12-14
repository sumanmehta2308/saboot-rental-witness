import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    tenancyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenancy', default: null },
    type: {
      type: String,
      enum: [
        'DEPOSIT_SUBMITTED',
        'DEPOSIT_VERIFIED',
        'DEPOSIT_REJECTED',
        'INSPECTION_SUBMITTED',
        'INSPECTION_CHANGES_REQUESTED',
        'INSPECTION_SEALED',
        'INCIDENT_LOGGED',
        'INCIDENT_ACKED',
        'MOVEOUT_INITIATED',
        'DISPUTE_CLAIMED',
        'DISPUTE_ESCALATED',
        'DISPUTE_RESOLVED',
        'REFUND_OTP_SENT',
        'REFUND_VERIFIED',
        'ROOMMATE_UPDATED',
        'KYC_REVIEWED',
      ],
      required: true,
    },
    title: { type: String, required: true, trim: true, maxlength: 140 },
    message: { type: String, required: true, trim: true, maxlength: 400 },
    link: { type: String, default: '/' },
    isRead: { type: Boolean, default: false },
  },
  { timestamps: true }
);

notificationSchema.index({ userId: 1, isRead: 1, createdAt: -1 });

export const Notification = mongoose.model('Notification', notificationSchema);
