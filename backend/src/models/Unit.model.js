import mongoose from 'mongoose';

const unitInventoryItemSchema = new mongoose.Schema(
  {
    itemId: { type: String, required: true },
    itemName: { type: String, required: true, trim: true },
    quantity: { type: Number, required: true, min: 1, default: 1 },
    approxAgeYears: { type: Number, required: true, min: 0, default: 0 },
  },
  { _id: false }
);

const unitRoomSchema = new mongoose.Schema(
  {
    roomName: { type: String, required: true, trim: true },
    inventory: { type: [unitInventoryItemSchema], default: [] },
  },
  { _id: false }
);

const unitSchema = new mongoose.Schema(
  {
    buildingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Building', required: true },
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    unitNumber: { type: String, required: true, trim: true },
    securityDepositAmount: { type: Number, required: true, min: 0 },
    preAgreedCleaningCharge: { type: Number, required: true, min: 0, max: 500, default: 0 },
    maxOccupants: { type: Number, default: 1, min: 1, max: 10 },
    rooms: { type: [unitRoomSchema], default: [] },
    occupancyStatus: {
      type: String,
      enum: ['VACANT', 'ONBOARDING', 'OCCUPIED', 'MOVEOUT_IN_PROGRESS'],
      default: 'VACANT',
    },
    lastMasterSealHash: { type: String, default: 'GENESIS' },
  },
  { timestamps: true }
);

unitSchema.index({ buildingId: 1, occupancyStatus: 1 });
unitSchema.index({ ownerId: 1, occupancyStatus: 1 });
unitSchema.index({ buildingId: 1, unitNumber: 1 }, { unique: true });

export const Unit = mongoose.model('Unit', unitSchema);
