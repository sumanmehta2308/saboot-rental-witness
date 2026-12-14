import { Inspection } from '../models/Inspection.model.js';
import { Tenancy } from '../models/Tenancy.model.js';
import { Unit } from '../models/Unit.model.js';
import { Building } from '../models/Building.model.js';
import { User } from '../models/User.model.js';
import { uploadPdfBuffer } from '../config/cloudinary.js';
import { sendMail } from '../config/mailer.js';
import {
  buildSealedPdfBuffer,
  computeMasterSealHash,
  hashInspectionMediaSequentially,
} from '../services/cryptoSeal.service.js';
import { tryActivateTenancy } from '../controllers/deposit.controller.js';
import { publishRealtimeEvent } from '../sockets/socketManager.js';
import { notifyUsers } from '../services/notification.service.js';

export async function processSealInspectionJob(job) {
  const { inspectionId } = job.data;
  const inspection = await Inspection.findById(inspectionId);
  if (!inspection) {
    throw new Error(`Inspection ${inspectionId} not found`);
  }
  if (inspection.status === 'SEALED') {
    return { alreadySealed: true, inspectionId };
  }

  const tenancy = await Tenancy.findById(inspection.tenancyId);
  const unit = await Unit.findById(inspection.unitId);
  const building = unit ? await Building.findById(unit.buildingId).lean() : null;

  if (!tenancy || !unit) {
    throw new Error(`Missing tenancy or unit for inspection ${inspectionId}`);
  }

  
  await hashInspectionMediaSequentially(inspection.items);

  
  let previousSealHash = unit.lastMasterSealHash || 'GENESIS';
  if (inspection.type === 'MOVE_OUT') {
    const moveIn = await Inspection.findOne({
      tenancyId: tenancy._id,
      type: 'MOVE_IN',
      status: 'SEALED',
    })
      .select('cryptographicProof.masterSealHash')
      .lean();
    if (moveIn?.cryptographicProof?.masterSealHash) {
      previousSealHash = moveIn.cryptographicProof.masterSealHash;
    }
  }

  const masterSealHash = computeMasterSealHash({
    tenancyId: tenancy._id,
    unitId: unit._id,
    type: inspection.type,
    previousSealHash,
    items: inspection.items,
  });

  
  const pdfBuffer = await buildSealedPdfBuffer({
    inspection,
    tenancy,
    building,
    unit,
    masterSealHash,
    previousSealHash,
  });

  let certificatePdfUrl = null;
  if (process.env.CLOUDINARY_CLOUD_NAME) {
    const uploaded = await uploadPdfBuffer(pdfBuffer, `seal_${masterSealHash.slice(0, 16)}`);
    certificatePdfUrl = uploaded.secure_url;
  }

  
  const partyIds = [tenancy.ownerId, ...tenancy.tenants.map((t) => t.userId)];
  const users = await User.find({ _id: { $in: partyIds } })
    .select('email fullName')
    .lean();

  const verifyUrl = `${
    process.env.PUBLIC_VERIFY_BASE_URL || 'http://localhost:5173/verify'
  }/${masterSealHash}`;

  await Promise.all(
    users.map((u) =>
      sendMail({
        to: u.email,
        subject: `Saboot Sealed Certificate (${inspection.type}) — ${building?.buildingName || ''} ${unit.unitNumber}`,
        html: `
          <h2>Saboot Bilateral Evidence Sealed</h2>
          <p>Hi ${u.fullName},</p>
          <p>The <strong>${inspection.type}</strong> inspection for <strong>${
          building?.buildingName || 'Property'
        } (${unit.unitNumber})</strong> has been cryptographically sealed.</p>
          <p><strong>Master Seal Hash:</strong> <code>${masterSealHash}</code></p>
          <p><strong>Verify Online:</strong> <a href="${verifyUrl}">${verifyUrl}</a></p>
          ${
            certificatePdfUrl
              ? `<p><strong>Certificate PDF:</strong> <a href="${certificatePdfUrl}">Download Sealed PDF</a></p>`
              : ''
          }
        `,
        attachments: [
          {
            filename: `saboot_${inspection.type.toLowerCase()}_${masterSealHash.slice(0, 10)}.pdf`,
            content: pdfBuffer,
            contentType: 'application/pdf',
          },
        ],
      })
    )
  );

  
  inspection.cryptographicProof = {
    masterSealHash,
    previousSealHash,
    sealedAt: new Date(),
    certificatePdfUrl,
    emailedToAllParties: true,
  };
  inspection.status = 'SEALED';
  await inspection.save();

  unit.lastMasterSealHash = masterSealHash;
  await unit.save();

  
  if (inspection.type === 'MOVE_IN') {
    await tryActivateTenancy(tenancy);
  }

  await notifyUsers(partyIds, {
    tenancyId: tenancy._id,
    type: 'INSPECTION_SEALED',
    title: `${inspection.type === 'MOVE_IN' ? 'Move-In' : 'Move-Out'} Report Sealed ✓`,
    message: `Cryptographic SHA-256 certificate generated (${masterSealHash.slice(0, 12)}...) and emailed to all parties.`,
    link: `/tenancies/${tenancy._id}`,
    viaWorkerPubSub: true,
  });

  await publishRealtimeEvent(tenancy._id, 'inspection:sealed', {
    tenancyId: String(tenancy._id),
    inspectionId: String(inspection._id),
    type: inspection.type,
    masterSealHash,
    certificatePdfUrl,
  });

  console.log(
    `[Worker] Sealed ${inspection.type} inspection ${inspection._id} (hash=${masterSealHash.slice(
      0,
      12
    )}...) & emailed ${users.length} parties`
  );

  return { inspectionId: inspection._id, masterSealHash };
}
