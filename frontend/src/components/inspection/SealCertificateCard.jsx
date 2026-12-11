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
      className={`rounded-2xl border p-5 shadow-sm ${
        isPending
          ? 'border-indigo-200 bg-indigo-50/70'
          : 'border-emerald-200 bg-gradient-to-br from-emerald-50/80 via-white to-slate-50'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div
            className={`flex h-10 w-10 items-center justify-center rounded-xl ${
              isPending ? 'bg-indigo-600 text-white' : 'bg-emerald-600 text-white'
            }`}
          >
            {isPending ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <ShieldCheck className="h-5 w-5" />
            )}
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              {inspection.type === 'MOVE_IN' ? 'Move-In' : 'Move-Out'} Cryptographic Certificate
            </h3>
            <p className="text-xs text-slate-600">
              {isPending
                ? 'BullMQ worker is streaming SHA-256 digests and generating your 3-way PDF...'
                : `Sealed on ${new Date(proof.sealedAt).toLocaleString()}`}
            </p>
          </div>
        </div>

        {!isPending && (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
            <MailCheck className="h-3.5 w-3.5" />
            {proof.emailedToAllParties ? '3-Way Emailed ✓' : 'Emailed to Parties'}
          </span>
        )}
      </div>

      {!isPending && proof.masterSealHash && (
        <div className="mt-4 space-y-2.5 text-xs">
          <div className="rounded-xl border border-slate-200/80 bg-white p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-slate-500">Master Seal Hash (SHA-256)</span>
              <button
                type="button"
                onClick={copyHash}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Copy className="h-3 w-3" />
                Copy Hash
              </button>
            </div>
            <p className="mt-1 break-all font-mono text-[11px] text-slate-900">
              {proof.masterSealHash}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-white p-3">
            <span className="font-semibold text-slate-500">Previous Chain Hash</span>
            <p className="mt-1 break-all font-mono text-[11px] text-slate-700">
              {proof.previousSealHash || 'GENESIS'}
            </p>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            {proof.certificatePdfUrl && (
              <a
                href={proof.certificatePdfUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F172A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <Download className="h-3.5 w-3.5" />
                Download Sealed PDF
              </a>
            )}
            <Link
              to={`/verify/${proof.masterSealHash}`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Open Public Verification Page
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
