import { Link } from 'react-router-dom';
import { ShieldCheck, Copy, Download, ExternalLink, MailCheck, Loader2 } from 'lucide-react';
import { useToast } from '../../context/ToastContext';

export default function SealCertificateCard({ inspection }) {
  const { showToast } = useToast();

  if (!inspection || !['APPROVED_PENDING_SEAL', 'SEALED'].includes(inspection.status)) {
    return null;
  }

  const isPending = inspection.status === 'APPROVED_PENDING_SEAL';
  const proof = inspection.cryptographicProof || {};

  const copyHash = async () => {
    if (!proof.masterSealHash) return;
    try {
      await navigator.clipboard.writeText(proof.masterSealHash);
      showToast('Master Seal Hash copied to clipboard', 'success');
    } catch {
      showToast('Failed to copy hash', 'error');
    }
  };

  return (
    <div
      className={`rounded-xl border p-5 sm:p-6 shadow-xs ${
        isPending
          ? 'border-teal-200 bg-teal-50/70'
          : 'border-emerald-200 bg-gradient-to-br from-emerald-50/80 via-white to-gray-50'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div
            className={`flex h-11 w-11 items-center justify-center rounded-xl ${
              isPending ? 'bg-[#0F766E] text-white' : 'bg-emerald-600 text-white'
            }`}
          >
            {isPending ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <ShieldCheck className="h-5 w-5" />
            )}
          </div>
          <div>
            <h3 className="text-base font-bold text-gray-900">
              {inspection.type === 'MOVE_IN' ? 'Move-In' : 'Move-Out'} Cryptographic Certificate
            </h3>
            <p className="text-sm text-gray-600">
              {isPending
                ? 'Background worker is streaming SHA-256 digests and generating your 3-way PDF...'
                : `Sealed on ${new Date(proof.sealedAt).toLocaleString()}`}
            </p>
          </div>
        </div>

        {!isPending && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-900">
            <MailCheck className="h-3.5 w-3.5" />
            {proof.emailedToAllParties ? '3-Way Emailed ✓' : 'Emailed to Parties'}
          </span>
        )}
      </div>

      {!isPending && proof.masterSealHash && (
        <div className="mt-4 space-y-3">
          <div className="rounded-xl border border-gray-200 bg-white p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                Master Seal Hash (SHA-256)
              </span>
              <button
                type="button"
                onClick={copyHash}
                className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-2.5 py-1 text-xs font-semibold text-gray-700 hover:bg-gray-50"
              >
                <Copy className="h-3.5 w-3.5" />
                Copy Hash
              </button>
            </div>
            <p className="mt-1.5 break-all font-mono text-xs text-gray-900">
              {proof.masterSealHash}
            </p>
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-3.5">
            <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">
              Previous Chain Hash
            </span>
            <p className="mt-1.5 break-all font-mono text-xs text-gray-700">
              {proof.previousSealHash || 'GENESIS'}
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5 pt-1">
            {proof.certificatePdfUrl && (
              <a
                href={proof.certificatePdfUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-lg bg-[#111827] px-4 py-2.5 text-sm font-semibold text-white hover:bg-gray-800"
              >
                <Download className="h-4 w-4" />
                Download Sealed PDF
              </a>
            )}
            <Link
              to={`/verify/${proof.masterSealHash}`}
              className="sb-btn-secondary"
            >
              <ExternalLink className="h-4 w-4" />
              Open Public Verification Page
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
