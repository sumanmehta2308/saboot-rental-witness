import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, Loader2 } from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useCloudinaryUpload } from '../../hooks/useCloudinaryUpload';
import VerifiedOwnerBadge from '../../components/common/VerifiedOwnerBadge';

export default function OwnerKycUploadPage() {
  const { user, refreshUser } = useAuth();
  const { showToast } = useToast();
  const { uploadFile, uploading } = useCloudinaryUpload();
  const [documentType, setDocumentType] = useState('ELECTRICITY_BILL');
  const [statusMsg, setStatusMsg] = useState(null);

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setStatusMsg(null);
    try {
      const uploaded = await uploadFile(file, 'owner_kyc');
      await axiosClient.post('/users/owner-verification', {
        documentType,
        cloudinaryPublicId: uploaded.publicId,
      });
      await refreshUser();
      const msg = 'KYC document uploaded securely to private storage and sent for Admin review.';
      setStatusMsg(msg);
      showToast(msg, 'success');
    } catch (err) {
      showToast(err.response?.data?.message || 'KYC upload failed', 'error');
    }
  };

  return (
    <div className="max-w-xl space-y-5">
      <Link
        to="/owner/portfolio"
        className="inline-block text-sm font-semibold text-[#0F766E] hover:underline"
      >
        ← Back to Owner Portfolio
      </Link>

      <div className="sb-card p-6 sm:p-7 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="font-display text-2xl font-bold text-[#111827]">
            Owner KYC Verification
          </h1>
          <VerifiedOwnerBadge status={user?.ownerVerification?.status} />
        </div>

        <p className="text-sm text-gray-600">
          Upload an Electricity Bill or Property Tax receipt matching your building. Documents are
          stored in Cloudinary authenticated private storage (zero public URL).
        </p>

        <div>
          <label className="sb-label">Document Type</label>
          <select
            value={documentType}
            onChange={(e) => setDocumentType(e.target.value)}
            className="sb-input"
          >
            <option value="ELECTRICITY_BILL">Electricity Bill</option>
            <option value="PROPERTY_TAX">Property Tax Receipt</option>
          </select>
        </div>

        <label className="flex cursor-pointer items-center justify-center gap-2.5 rounded-xl border-2 border-dashed border-gray-300 bg-gray-50 p-6 text-sm font-semibold text-gray-800 hover:bg-gray-100">
          {uploading ? (
            <Loader2 className="h-5 w-5 animate-spin text-[#0F766E]" />
          ) : (
            <ShieldCheck className="h-5 w-5 text-[#0F766E]" />
          )}
          <span>{uploading ? 'Uploading privately...' : 'Select Electricity Bill / Tax Receipt'}</span>
          <input type="file" accept="image/*,.pdf" onChange={handleUpload} className="hidden" />
        </label>

        {user?.ownerVerification?.rejectionReason && (
          <p className="rounded-xl bg-rose-50 p-3.5 text-sm text-rose-800">
            Previous Rejection Reason: {user.ownerVerification.rejectionReason}
          </p>
        )}

        {statusMsg && (
          <p className="rounded-xl bg-emerald-50 p-3.5 text-sm font-semibold text-emerald-800">
            {statusMsg}
          </p>
        )}
      </div>
    </div>
  );
}
