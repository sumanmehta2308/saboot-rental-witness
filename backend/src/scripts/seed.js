import 'dotenv/config';
import path from 'path';
import { fileURLToPath } from 'url';
import bcrypt from 'bcryptjs';
import { connectDB, disconnectDB } from '../config/db.js';
import { User } from '../models/User.model.js';
import { Building } from '../models/Building.model.js';
import { Unit } from '../models/Unit.model.js';
import { Tenancy } from '../models/Tenancy.model.js';
import { Inspection } from '../models/Inspection.model.js';
import { IncidentLog } from '../models/IncidentLog.model.js';
import { computeMasterSealHash, sha256Buffer } from '../services/cryptoSeal.service.js';

const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD || 'Demo@1234';

async function upsertUser({
  fullName,
  email,
  phone,
  password,
  systemRole = 'USER',
  ownerVerification,
  trustScore = 100,
  completedVerifiedTenancies = 0,
}) {
  const normalizedEmail = email.toLowerCase();
  const existing = await User.findOne({
    $or: [{ email: normalizedEmail }, { phone }],
  }).select('+passwordHash');

  if (existing) {
    let changed = false;
    if (existing.email !== normalizedEmail) {
      existing.email = normalizedEmail;
      changed = true;
    }
    if (!(await bcrypt.compare(password, existing.passwordHash))) {
      existing.passwordHash = await bcrypt.hash(password, 10);
      changed = true;
    }
    if (existing.fullName !== fullName) {
      existing.fullName = fullName;
      changed = true;
    }
    if (existing.phone !== phone) {
      existing.phone = phone;
      changed = true;
    }
    if (existing.systemRole !== systemRole) {
      existing.systemRole = systemRole;
      changed = true;
    }
    if (ownerVerification && existing.ownerVerification?.status !== ownerVerification.status) {
      existing.ownerVerification = { ...existing.ownerVerification, ...ownerVerification };
      changed = true;
    }
    if (changed) {
      await existing.save();
    }
    return existing;
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const created = await User.create({
    fullName,
    email: normalizedEmail,
    phone,
    passwordHash,
    systemRole,
    trustScore,
    completedVerifiedTenancies,
    ...(ownerVerification ? { ownerVerification } : {}),
  });

  console.log(`[Seed] Created ${systemRole}: ${created.email}`);
  return created;
}

const SAMPLE_TEMPLATE_ROOMS = [
  {
    roomName: 'Living Room',
    inventory: [
      { itemName: 'Split AC (1.5 Ton)', quantity: 1, approxAgeYears: 2 },
      { itemName: 'Ceiling Fan', quantity: 2, approxAgeYears: 3 },
    ],
  },
  {
    roomName: 'Master Bedroom',
    inventory: [
      { itemName: 'Wooden Wardrobe', quantity: 1, approxAgeYears: 4 },
      { itemName: 'Queen Bed Frame', quantity: 1, approxAgeYears: 3 },
    ],
  },
  {
    roomName: 'Bathroom 1',
    inventory: [{ itemName: 'Storage Geyser (15L)', quantity: 1, approxAgeYears: 2 }],
  },
];

function materializeRooms(prefix) {
  return SAMPLE_TEMPLATE_ROOMS.map((room) => ({
    roomName: room.roomName,
    inventory: room.inventory.map((inv, idx) => ({
      itemId: `${prefix}-${room.roomName.toLowerCase().replace(/\s+/g, '-')}-${idx + 1}`,
      itemName: inv.itemName,
      quantity: inv.quantity,
      approxAgeYears: inv.approxAgeYears,
    })),
  }));
}

async function seedDemoPortfolio(owner, tenant1, tenant2, admin) {
  let building = await Building.findOne({
    ownerId: owner._id,
    buildingName: 'Shanti Residency',
  });

  if (!building) {
    building = await Building.create({
      ownerId: owner._id,
      buildingName: 'Shanti Residency',
      address: {
        street: '12th Main, 4th Block, Koramangala',
        city: 'Bengaluru',
        state: 'Karnataka',
        pincode: '560034',
      },
      location: { lat: 12.9352, lng: 77.6245 },
      roomTemplates: [
        {
          templateName: 'Standard 2BHK Furnished',
          rooms: SAMPLE_TEMPLATE_ROOMS,
        },
      ],
    });
    console.log('[Seed] Created demo building: Shanti Residency, Koramangala');
  }

  let flat101 = await Unit.findOne({ buildingId: building._id, unitNumber: 'Flat 101' });
  if (!flat101) {
    flat101 = await Unit.create({
      buildingId: building._id,
      ownerId: owner._id,
      unitNumber: 'Flat 101',
      securityDepositAmount: 40000,
      preAgreedCleaningCharge: 500,
      maxOccupants: 2,
      rooms: materializeRooms('flat101'),
      occupancyStatus: 'OCCUPIED',
    });
  }

  const existing102 = await Unit.findOne({ buildingId: building._id, unitNumber: 'Flat 102' });
  if (!existing102) {
    await Unit.create({
      buildingId: building._id,
      ownerId: owner._id,
      unitNumber: 'Flat 102',
      securityDepositAmount: 35000,
      preAgreedCleaningCharge: 500,
      maxOccupants: 2,
      rooms: materializeRooms('flat102'),
      occupancyStatus: 'VACANT',
    });
  }

  const existing103 = await Unit.findOne({ buildingId: building._id, unitNumber: 'Flat 103' });
  if (!existing103) {
    await Unit.create({
      buildingId: building._id,
      ownerId: owner._id,
      unitNumber: 'Flat 103',
      securityDepositAmount: 30000,
      preAgreedCleaningCharge: 400,
      maxOccupants: 2,
      rooms: [],
      occupancyStatus: 'VACANT',
    });
  }

  let tenancy = await Tenancy.findOne({ unitId: flat101._id, status: 'ACTIVE_STAY' });
  if (!tenancy) {
    const verifiedAt = new Date(Date.now() - 45 * 24 * 60 * 60 * 1000);
    tenancy = await Tenancy.create({
      buildingId: building._id,
      unitId: flat101._id,
      ownerId: owner._id,
      moveInDate: verifiedAt,
      status: 'ACTIVE_STAY',
      tenants: [
        {
          userId: tenant1._id,
          isPrimary: true,
          depositShareAmount: 20000,
          depositProof: {
            mode: 'UPI',
            utrNumber: '432198765401',
            screenshotUrl:
              'https://images.unsplash.com/photo-1554224155-6726b3ff858f?auto=format&fit=crop&w=800&q=80',
            status: 'VERIFIED',
            verifiedAt,
          },
        },
        {
          userId: tenant2._id,
          isPrimary: false,
          depositShareAmount: 20000,
          depositProof: {
            mode: 'BANK_TRANSFER',
            utrNumber: 'HDFC998877661',
            screenshotUrl:
              'https://images.unsplash.com/photo-1554224155-6726b3ff858f?auto=format&fit=crop&w=800&q=80',
            status: 'VERIFIED',
            verifiedAt,
          },
        },
      ],
    });
    console.log('[Seed] Created demo active tenancy on Flat 101');
  }

  const existingInspection = await Inspection.findOne({
    tenancyId: tenancy._id,
    type: 'MOVE_IN',
  });

  if (!existingInspection) {
    const samplePhotos = [
      'https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=1000&q=80',
      'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=1000&q=80',
      'https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?auto=format&fit=crop&w=1000&q=80',
    ];

    const items = [];
    let photoIdx = 0;
    for (const room of flat101.rooms) {
      for (const inv of room.inventory) {
        const photoUrl = samplePhotos[photoIdx % samplePhotos.length];
        photoIdx += 1;
        items.push({
          itemId: inv.itemId,
          roomName: room.roomName,
          itemName: inv.itemName,
          quantity: inv.quantity,
          approxAgeYears: inv.approxAgeYears,
          condition: 'GOOD',
          tenantNotes: 'Inspected at Move-In; working smoothly.',
          ownerReview: { isApproved: true, rejectionReason: null },
          media: [
            {
              publicId: `demo/movein_${inv.itemId}`,
              rawUrl: photoUrl,
              watermarkedUrl: photoUrl,
              sha256Hash: sha256Buffer(Buffer.from(`saboot-demo-${inv.itemId}`)),
              serverCapturedAt: new Date(Date.now() - 44 * 24 * 60 * 60 * 1000),
              distanceMeters: 18,
              locationMismatchFlag: false,
              gpsUnavailableFlag: false,
            },
          ],
        });
      }
    }

    const masterSealHash = computeMasterSealHash({
      tenancyId: tenancy._id,
      unitId: flat101._id,
      type: 'MOVE_IN',
      previousSealHash: 'GENESIS',
      items,
    });

    await Inspection.create({
      tenancyId: tenancy._id,
      unitId: flat101._id,
      type: 'MOVE_IN',
      status: 'SEALED',
      items,
      cryptographicProof: {
        masterSealHash,
        previousSealHash: 'GENESIS',
        sealedAt: new Date(Date.now() - 44 * 24 * 60 * 60 * 1000),
        certificatePdfUrl: null,
        emailedToAllParties: true,
      },
    });

    flat101.lastMasterSealHash = masterSealHash;
    await flat101.save();
    console.log(`[Seed] Created SEALED Move-In inspection (hash=${masterSealHash.slice(0, 12)}...)`);
  }

  const geyserItem = flat101.rooms
    .flatMap((r) => r.inventory)
    .find((i) => i.itemName.includes('Geyser'));

  if (geyserItem) {
    const existingIncident = await IncidentLog.findOne({
      tenancyId: tenancy._id,
      linkedItemId: geyserItem.itemId,
    });
    if (!existingIncident) {
      await IncidentLog.create({
        tenancyId: tenancy._id,
        linkedItemId: geyserItem.itemId,
        reportedBy: tenant1._id,
        title: 'Bathroom Geyser thermostat tripping intermittently',
        description:
          'Reported normal wear heating element trip during morning use. Logged so it is excluded from Move-Out deductions.',
        mediaUrls: [
          'https://images.unsplash.com/photo-1584622650111-993a426fbf0a?auto=format&fit=crop&w=800&q=80',
        ],
        acknowledgmentStatus: 'ACKNOWLEDGED',
        acknowledgedBy: owner._id,
        acknowledgedAt: new Date(Date.now() - 12 * 24 * 60 * 60 * 1000),
      });
      console.log('[Seed] Created ACKNOWLEDGED mid-stay incident log on Flat 101');
    }
  }

  if (!owner.ownerVerification?.reviewedBy) {
    owner.ownerVerification.reviewedBy = admin._id;
    owner.ownerVerification.reviewedAt = new Date();
    await owner.save();
  }
}

let seedPromise = null;
let seedCompleted = false;

async function runDemoSeedInternal({ forceUpsert = false } = {}) {
  if (!forceUpsert) {
    const [hasMediatorDemo, hasDemoOwner, hasSampleBuilding] = await Promise.all([
      User.exists({ email: 'mediator.demo@saboot.app' }),
      User.exists({ email: 'owner.demo@saboot.app' }),
      Building.exists({ buildingName: 'Shanti Residency' }),
    ]);
    if (hasMediatorDemo && hasDemoOwner && hasSampleBuilding) {
      seedCompleted = true;
      return;
    }
  }

  const envAdmin = await upsertUser({
    fullName: process.env.SEED_ADMIN_NAME || 'Saboot Admin',
    email: process.env.SEED_ADMIN_EMAIL || 'admin@saboot.app',
    phone: process.env.SEED_ADMIN_PHONE || '9000000001',
    password: process.env.SEED_ADMIN_PASSWORD || 'ChangeMeAdmin@123',
    systemRole: 'ADMIN',
  });

  const [, demoOwner, demoTenant1, demoTenant2] = await Promise.all([
    upsertUser({
      fullName: process.env.SEED_MEDIATOR_NAME || 'Saboot Mediator',
      email: process.env.SEED_MEDIATOR_EMAIL || 'mediator@saboot.app',
      phone: process.env.SEED_MEDIATOR_PHONE || '9000000002',
      password: process.env.SEED_MEDIATOR_PASSWORD || 'ChangeMeMediator@123',
      systemRole: 'MEDIATOR',
    }),
    upsertUser({
      fullName: 'Vikram Mehta (Demo Owner)',
      email: 'owner.demo@saboot.app',
      phone: '9800000101',
      password: DEMO_PASSWORD,
      systemRole: 'USER',
      trustScore: 96,
      completedVerifiedTenancies: 4,
      ownerVerification: {
        status: 'VERIFIED',
        documentType: 'ELECTRICITY_BILL',
        cloudinaryPublicId: 'saboot/kyc_private/demo_bescom_bill',
        reviewedBy: envAdmin._id,
        reviewedAt: new Date(),
      },
    }),
    upsertUser({
      fullName: 'Aarav Sharma (Demo Tenant)',
      email: 'tenant.demo@saboot.app',
      phone: '9800000102',
      password: DEMO_PASSWORD,
      systemRole: 'USER',
    }),
    upsertUser({
      fullName: 'Rohan Verma (Demo Roommate)',
      email: 'roommate.demo@saboot.app',
      phone: '9800000103',
      password: DEMO_PASSWORD,
      systemRole: 'USER',
    }),
    upsertUser({
      fullName: 'Ananya Iyer (Demo Admin)',
      email: 'admin.demo@saboot.app',
      phone: '9800000104',
      password: DEMO_PASSWORD,
      systemRole: 'ADMIN',
    }),
    upsertUser({
      fullName: 'Justice K. Rao (Demo Mediator)',
      email: 'mediator.demo@saboot.app',
      phone: '9800000105',
      password: DEMO_PASSWORD,
      systemRole: 'MEDIATOR',
    }),
  ]);

  await seedDemoPortfolio(demoOwner, demoTenant1, demoTenant2, envAdmin);
  seedCompleted = true;
}

export async function ensureDemoSeeded(options = {}) {
  if (seedCompleted && !options.forceUpsert) return;
  if (!seedPromise) {
    seedPromise = runDemoSeedInternal(options).finally(() => {
      seedPromise = null;
    });
  }
  return seedPromise;
}

async function seed() {
  await connectDB();
  await ensureDemoSeeded({ forceUpsert: true });
  console.log('[Seed] Completed idempotent seed.');
  await disconnectDB();
}

const isDirectCli =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectCli) {
  seed().catch((err) => {
    console.error('[Seed] Failed:', err);
    process.exit(1);
  });
}
