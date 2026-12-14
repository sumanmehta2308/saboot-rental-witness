import { Inspection } from '../models/Inspection.model.js';
import { Building } from '../models/Building.model.js';
import { Unit } from '../models/Unit.model.js';
import { getRedisClient } from '../config/redis.js';
import { AppError, asyncHandler } from '../middlewares/error.middleware.js';
import { ensureDemoSeeded } from '../scripts/seed.js';

const CACHE_TTL_SECONDS = 30 * 24 * 60 * 60; 

function buildZeroPiiProof(inspection, building, unit) {
  return {
    verified: true,
    type: inspection.type,
    status: inspection.status,
    property: {
      buildingName: building?.buildingName || 'Verified Building',
      city: building?.address?.city || '',
      state: building?.address?.state || '',
      unitNumber: unit?.unitNumber || '',
    },
    cryptographicProof: {
      masterSealHash: inspection.cryptographicProof.masterSealHash,
      previousSealHash: inspection.cryptographicProof.previousSealHash,
      sealedAt: inspection.cryptographicProof.sealedAt,
      certificatePdfUrl: inspection.cryptographicProof.certificatePdfUrl,
    },
    items: (inspection.items || []).map((item) => ({
      roomName: item.roomName,
      itemName: item.itemName,
      condition: item.condition,
      mediaHashes: (item.media || []).map((m) => ({
        sha256Hash: m.sha256Hash,
        serverCapturedAt: m.serverCapturedAt,
        locationMismatchFlag: m.locationMismatchFlag,
      })),
    })),
  };
}

export const verifyBySealHash = asyncHandler(async (req, res) => {
  const { sealHash } = req.params;
  const cacheKey = `seal_cache:${sealHash}`;

  try {
    const redis = getRedisClient();
    const cached = await redis.get(cacheKey);
    if (cached) {
      res.setHeader('Cache-Control', 'public, max-age=86400');
      return res.json({ success: true, source: 'redis_cache', proof: JSON.parse(cached) });
    }
  } catch {
    
  }

  const inspection = await Inspection.findOne({
    'cryptographicProof.masterSealHash': sealHash,
    status: 'SEALED',
  })
    .read('secondaryPreferred')
    .lean();

  if (!inspection) {
    throw new AppError('No sealed certificate matches this hash', 404, 'SEAL_NOT_FOUND');
  }

  const unit = await Unit.findById(inspection.unitId).read('secondaryPreferred').lean();
  const building = unit
    ? await Building.findById(unit.buildingId).read('secondaryPreferred').lean()
    : null;

  const proof = buildZeroPiiProof(inspection, building, unit);

  try {
    const redis = getRedisClient();
    await redis.set(cacheKey, JSON.stringify(proof), 'EX', CACHE_TTL_SECONDS);
  } catch {
    
  }

  res.setHeader('Cache-Control', 'public, max-age=86400');
  return res.json({ success: true, source: 'database', proof });
});

export const verifyOriginalFileHash = asyncHandler(async (req, res) => {
  const { sha256Hash } = req.body;

  const inspection = await Inspection.findOne({
    'items.media.sha256Hash': sha256Hash,
    status: 'SEALED',
  })
    .read('secondaryPreferred')
    .lean();

  if (!inspection) {
    return res.status(404).json({
      success: false,
      verified: false,
      message:
        'No sealed evidence matches this file SHA-256. Ensure you uploaded the original unmodified photo.',
    });
  }

  const unit = await Unit.findById(inspection.unitId).read('secondaryPreferred').lean();
  const building = unit
    ? await Building.findById(unit.buildingId).read('secondaryPreferred').lean()
    : null;

  return res.json({
    success: true,
    verified: true,
    proof: buildZeroPiiProof(inspection, building, unit),
  });
});

export const getSampleSealHash = asyncHandler(async (_req, res) => {
  const findSample = () =>
    Inspection.findOne({
      status: 'SEALED',
      'cryptographicProof.masterSealHash': { $exists: true, $ne: null },
    })
      .read('secondaryPreferred')
      .sort({ 'cryptographicProof.sealedAt': -1 })
      .select('cryptographicProof.masterSealHash type')
      .lean();

  let sample = await findSample();
  if (!sample) {
    await ensureDemoSeeded().catch(() => {});
    sample = await findSample();
  }

  if (!sample?.cryptographicProof?.masterSealHash) {
    throw new AppError(
      'No sealed certificate exists yet. Run seed or seal an inspection first.',
      404,
      'NO_SAMPLE_SEAL'
    );
  }

  return res.json({
    success: true,
    masterSealHash: sample.cryptographicProof.masterSealHash,
    type: sample.type,
  });
});
