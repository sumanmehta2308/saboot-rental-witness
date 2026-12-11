import mongoose from 'mongoose';

const templateInventoryItemSchema = new mongoose.Schema(
  {
    itemName: { type: String, required: true, trim: true },
    quantity: { type: Number, required: true, min: 1, default: 1 },
    approxAgeYears: { type: Number, required: true, min: 0, default: 0 },
  },
  { _id: false }
);

const templateRoomSchema = new mongoose.Schema(
  {
    roomName: { type: String, required: true, trim: true },
    inventory: { type: [templateInventoryItemSchema], default: [] },
  },
  { _id: false }
);

const roomTemplateSchema = new mongoose.Schema(
  {
    templateName: { type: String, required: true, trim: true },
    rooms: { type: [templateRoomSchema], default: [] },
  },
  { timestamps: true }
);

const buildingSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    buildingName: { type: String, required: true, trim: true, maxlength: 140 },
    address: {
      street: { type: String, required: true, trim: true },
      city: { type: String, required: true, trim: true },
      state: { type: String, required: true, trim: true },
      pincode: { type: String, required: true, trim: true },
    },
    location: {
      lat: { type: Number, default: null },
      lng: { type: Number, default: null },
    },
    roomTemplates: { type: [roomTemplateSchema], default: [] },
  },
  { timestamps: true }
);

buildingSchema.index(
  { ownerId: 1, buildingName: 1, 'address.pincode': 1, 'address.street': 1 },
  { unique: true, collation: { locale: 'en', strength: 2 } }
);

export const Building = mongoose.model('Building', buildingSchema);
