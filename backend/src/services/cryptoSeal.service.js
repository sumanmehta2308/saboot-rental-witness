import crypto from 'crypto';
import { Readable } from 'stream';
import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';

export function sha256Buffer(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

export async function sha256FromUrlStream(url) {
  const res = await fetch(url);
  if (!res.ok || !res.body) {
    throw new Error(`Failed to fetch media stream (${res.status}) for hashing`);
  }

  const hash = crypto.createHash('sha256');
  const nodeStream = Readable.fromWeb(res.body);

  for await (const chunk of nodeStream) {
    hash.update(chunk);
  }
  return hash.digest('hex');
}

export function computeMasterSealHash({
  tenancyId,
  unitId,
  type,
  previousSealHash = 'GENESIS',
  items = [],
}) {
  const canonicalItems = items.map((item) => ({
    itemId: item.itemId,
    roomName: item.roomName,
    itemName: item.itemName,
    condition: item.condition,
    mediaHashes: (item.media || []).map((m) => m.sha256Hash).sort(),
  }));

  const payload = JSON.stringify({
    tenancyId: String(tenancyId),
    unitId: String(unitId),
    type,
    previousSealHash,
    items: canonicalItems,
  });

  return crypto.createHash('sha256').update(payload).digest('hex');
}

export async function hashInspectionMediaSequentially(items, hashFetcher = sha256FromUrlStream) {
  for (const item of items) {
    if (!Array.isArray(item.media)) continue;
    for (const media of item.media) {
      if (!media.rawUrl) continue;
      const serverDigest = await hashFetcher(media.rawUrl);
      if (
        media.sha256Hash &&
        String(media.sha256Hash).toLowerCase() !== serverDigest.toLowerCase()
      ) {
        throw new Error('CLIENT_SERVER_HASH_MISMATCH');
      }
      media.sha256Hash = serverDigest;
    }
  }
  return items;
}

export function toPdfResizedUrl(rawUrl) {
  if (!rawUrl || !rawUrl.includes('/image/upload/')) return rawUrl;
  return rawUrl.replace('/image/upload/', '/image/upload/w_800,q_auto:good,f_jpg/');
}

async function fetchResizedImageBuffer(url) {
  try {
    const res = await fetch(toPdfResizedUrl(url));
    if (!res.ok) return null;
    const arrayBuffer = await res.arrayBuffer();
    return Buffer.from(arrayBuffer);
  } catch {
    return null;
  }
}

export async function buildSealedPdfBuffer({
  inspection,
  tenancy,
  building,
  unit,
  masterSealHash,
  previousSealHash,
}) {
  const verifyBase = process.env.PUBLIC_VERIFY_BASE_URL || 'http://localhost:5173/verify';
  const verifyUrl = `${verifyBase}/${masterSealHash}`;
  const qrDataUrl = await QRCode.toDataURL(verifyUrl, { margin: 1, width: 140 });
  const qrBuffer = Buffer.from(qrDataUrl.split(',')[1], 'base64');

  const doc = new PDFDocument({ margin: 40, size: 'A4' });
  const chunks = [];
  doc.on('data', (c) => chunks.push(c));

  const pdfDone = new Promise((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  
  doc.fontSize(20).fillColor('#0F172A').text('SABOOT — SEALED RENTAL EVIDENCE CERTIFICATE');
  doc.moveDown(0.3);
  doc
    .fontSize(10)
    .fillColor('#475569')
    .text(`Inspection Type: ${inspection.type}   |   Status: SEALED`);
  doc.text(
    `Property: ${building?.buildingName || 'Building'} — Unit ${unit?.unitNumber || ''}`
  );
  doc.text(`Tenancy ID: ${tenancy._id}   |   Sealed At: ${new Date().toISOString()}`);
  doc.moveDown(0.5);

  
  const boxTop = doc.y;
  doc.image(qrBuffer, doc.page.width - 150, boxTop, { width: 100 });
  doc.fontSize(9).fillColor('#0F172A').text('Cryptographic Seal Proof:', 40, boxTop);
  doc.fontSize(8).fillColor('#334155').text(`Master Seal Hash:\n${masterSealHash}`, { width: 380 });
  doc.moveDown(0.3);
  doc.text(`Previous Seal Hash:\n${previousSealHash}`, { width: 380 });
  doc.moveDown(0.3);
  doc.fillColor('#0284C7').text(`Verify Online: ${verifyUrl}`, { width: 380 });

  doc.moveDown(2.2);
  doc.moveTo(40, doc.y).lineTo(doc.page.width - 40, doc.y).stroke('#CBD5E1');
  doc.moveDown(0.8);

  
  for (const item of inspection.items || []) {
    if (doc.y > 680) doc.addPage();
    doc
      .fontSize(11)
      .fillColor('#0F172A')
      .text(`${item.roomName} — ${item.itemName} (Qty: ${item.quantity}, Age: ~${item.approxAgeYears}y)`);
    doc
      .fontSize(9)
      .fillColor('#334155')
      .text(`Condition: ${item.condition}   |   Notes: ${item.tenantNotes || 'None'}`);

    for (const media of item.media || []) {
      doc
        .fontSize(8)
        .fillColor('#475569')
        .text(
          `SHA-256: ${media.sha256Hash || 'N/A'} | Server Time: ${new Date(
            media.serverCapturedAt || Date.now()
          ).toISOString()}${media.locationMismatchFlag ? ' [GPS MISMATCH FLAG]' : ''}`
        );

      const imgBuf = await fetchResizedImageBuffer(media.rawUrl);
      if (imgBuf) {
        if (doc.y > 570) doc.addPage();
        try {
          doc.image(imgBuf, { fit: [240, 140] });
          doc.moveDown(0.5);
        } catch {
          
        }
      }
    }
    doc.moveDown(0.5);
  }

  doc.end();
  return pdfDone;
}
