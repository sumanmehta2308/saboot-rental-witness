import { useState } from 'react';
import axiosClient from '../api/axiosClient';

async function computeFileSha256(file) {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    return null;
  }
  const buffer = await file.arrayBuffer();
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function useCloudinaryUpload() {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState(null);

  const uploadFile = async (file, purpose = 'inspection') => {
    setUploading(true);
    setError(null);
    try {
      const sha256Hash = await computeFileSha256(file);
      const { data } = await axiosClient.post('/auth/upload-signature', { purpose });
      const { timestamp, signature, folder, type, apiKey, cloudName } = data.uploadParams;

      const form = new FormData();
      form.append('file', file);
      form.append('api_key', apiKey);
      form.append('timestamp', String(timestamp));
      form.append('signature', signature);
      form.append('folder', folder);
      if (type && type !== 'upload') {
        form.append('type', type);
      }

      const uploadRes = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/auto/upload`, {
        method: 'POST',
        body: form,
      });

      if (!uploadRes.ok) {
        throw new Error('Cloudinary upload failed');
      }

      const uploaded = await uploadRes.json();
      return {
        publicId: uploaded.public_id,
        rawUrl: uploaded.secure_url,
        sha256Hash,
      };
    } catch (err) {
      setError(err.message || 'Upload failed');
      throw err;
    } finally {
      setUploading(false);
    }
  };

  return { uploadFile, uploading, error };
}
