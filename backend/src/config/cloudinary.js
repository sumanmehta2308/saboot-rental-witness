import { v2 as cloudinary } from 'cloudinary';

let configured = false;

export function ensureCloudinaryConfigured() {
  if (configured) return cloudinary;
  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = process.env;
  if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) {
    throw new Error('Cloudinary credentials (CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET) are required');
  }
  cloudinary.config({
    cloud_name: CLOUDINARY_CLOUD_NAME,
    api_key: CLOUDINARY_API_KEY,
    api_secret: CLOUDINARY_API_SECRET,
    secure: true,
  });
  configured = true;
  return cloudinary;
}

export function createSignedUploadParams({ folder, deliveryType = 'upload' }) {
  ensureCloudinaryConfigured();
  const timestamp = Math.round(Date.now() / 1000);
  const paramsToSign = {
    timestamp,
    folder,
    ...(deliveryType !== 'upload' ? { type: deliveryType } : {}),
  };

  const signature = cloudinary.utils.api_sign_request(
    paramsToSign,
    process.env.CLOUDINARY_API_SECRET
  );

  return {
    timestamp,
    signature,
    folder,
    type: deliveryType,
    apiKey: process.env.CLOUDINARY_API_KEY,
    cloudName: process.env.CLOUDINARY_CLOUD_NAME,
  };
}

export function buildInspectionMediaUrls(publicId, watermarkText = 'SABOOT VERIFIED WITNESS') {
  ensureCloudinaryConfigured();
  const watermarkedUrl = cloudinary.url(publicId, {
    secure: true,
    transformation: [
      { quality: 'auto', fetch_format: 'auto' },
      {
        overlay: {
          font_family: 'Arial',
          font_size: 28,
          font_weight: 'bold',
          text: watermarkText,
        },
        color: '#FFFFFF',
        opacity: 45,
        gravity: 'south_east',
        x: 20,
        y: 20,
      },
    ],
  });

  const pdfResizedUrl = cloudinary.url(publicId, {
    secure: true,
    transformation: [{ width: 800, crop: 'limit', quality: 'auto:good', fetch_format: 'jpg' }],
  });

  return { watermarkedUrl, pdfResizedUrl };
}

export function generatePrivateKycSignedUrl(publicId, ttlSeconds = 600) {
  ensureCloudinaryConfigured();
  const expiresAt = Math.floor(Date.now() / 1000) + ttlSeconds;
  return cloudinary.url(publicId, {
    type: 'authenticated',
    sign_url: true,
    secure: true,
    expires_at: expiresAt,
  });
}

export function uploadPdfBuffer(pdfBuffer, publicId) {
  ensureCloudinaryConfigured();
  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder: 'saboot/certificates',
        public_id: publicId,
        resource_type: 'raw',
        format: 'pdf',
        overwrite: true,
      },
      (error, result) => {
        if (error) return reject(error);
        resolve(result);
      }
    );
    uploadStream.end(pdfBuffer);
  });
}
