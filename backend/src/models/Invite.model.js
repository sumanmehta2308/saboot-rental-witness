import mongoose from 'mongoose';

const inviteSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    buildingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Building', required: true },
    unitId: { type: mongoose.Schema.Types.ObjectId, ref: 'Unit', required: true },
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    tenancyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenancy', default: null },
    maxUses: { type: Number, required: true, min: 1, max: 10 },
    usedCount: { type: Number, default: 0, min: 0 },
    isActive: { type: Boolean, default: true },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true }
);

inviteSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
inviteSchema.index({ unitId: 1, isActive: 1 });

export const Invite = mongoose.model('Invite', inviteSchema);
