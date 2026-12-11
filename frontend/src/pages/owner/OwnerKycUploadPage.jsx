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
    <div className="mx-auto max-w-xl px-4 py-10 space-y-4">
      <Link
        to="/owner/portfolio"
        className="inline-block text-xs font-semibold text-blue-700 hover:underline"
      >
        ← Back to Owner Portfolio
      </Link>

      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-xl font-bold text-[#0F172A]">Owner KYC Verification</h1>
          <VerifiedOwnerBadge status={user?.ownerVerification?.status} />
        </div>

        <p className="text-xs text-slate-600">
          Upload an Electricity Bill or Property Tax receipt matching your building. Documents are
          stored in Cloudinary authenticated private storage (no public URL).
        </p>

        <div>
          <label className="block text-xs font-semibold text-slate-700">Document Type</label>
          <select
            value={documentType}
            onChange={(e) => setDocumentType(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-100 focus:outline-none"
          >
            <option value="ELECTRICITY_BILL">Electricity Bill</option>
            <option value="PROPERTY_TAX">Property Tax Receipt</option>
          </select>
        </div>

        <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 p-6 text-sm font-semibold text-slate-700 hover:bg-slate-50">
          {uploading ? (
            <Loader2 className="h-5 w-5 animate-spin text-blue-700" />
          ) : (
            <ShieldCheck className="h-5 w-5 text-blue-700" />
          )}
          {uploading ? 'Uploading privately...' : 'Select Electricity Bill / Tax Receipt'}
          <input type="file" accept="image/*,.pdf" onChange={handleUpload} className="hidden" />
        </label>

        {user?.ownerVerification?.rejectionReason && (
          <p className="rounded-xl bg-rose-50 p-3 text-xs text-rose-700">
            Previous Rejection Reason: {user.ownerVerification.rejectionReason}
          </p>
        )}

        {statusMsg && (
          <p className="rounded-xl bg-emerald-50 p-3 text-xs font-semibold text-emerald-800">
            {statusMsg}
          </p>
        )}
      </div>
    </div>
  );
}
