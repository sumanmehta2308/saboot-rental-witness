import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { CheckCircle2, FileSearch, ShieldAlert, Sparkles, Info, Loader2 } from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import { useToast } from '../../context/ToastContext';

async function sha256Hex(file) {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('Browser SHA-256 hashing requires HTTPS or localhost.');
  }
  const buf = await file.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export default function PublicVerifyPage() {
  const { sealHash: routeHash } = useParams();
  const { showToast } = useToast();
  const [hashInput, setHashInput] = useState(routeHash || '');
  const [proof, setProof] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  const verifyHash = async (hash) => {
    if (!hash) return;
    setLoading(true);
    setError(null);
    setProof(null);
    try {
      const { data } = await axiosClient.get(`/public/verify/${hash.trim()}`);
      setProof(data.proof);
    } catch (err) {
      setError(err.response?.data?.message || 'Seal hash not found');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (routeHash) verifyHash(routeHash);
  }, [routeHash]);

  const handleTrySample = async () => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await axiosClient.get('/public/sample-seal');
      setHashInput(data.masterSealHash);
      await verifyHash(data.masterSealHash);
      showToast('Loaded & verified demo sealed certificate', 'success');
    } catch (err) {
      setError(err.response?.data?.message || 'No sample sealed certificate found yet.');
      setLoading(false);
    }
  };

  const handleFileVerify = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLoading(true);
    setError(null);
    setProof(null);
    try {
      const sha256Hash = await sha256Hex(file);
      const { data } = await axiosClient.post('/public/verify-file', { sha256Hash });
      setProof(data.proof);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          'File hash did not match. Note: WhatsApp/compressed images alter original bytes; verify via Master Seal Hash instead.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10 space-y-6">
      <div className="rounded-xl border border-teal-200 bg-teal-50/70 p-5 text-sm text-teal-950 space-y-2">
        <div className="flex items-center gap-2 text-base font-bold text-teal-950">
          <Info className="h-5 w-5 text-[#0F766E]" />
          <span>How Public Verification Works</span>
        </div>
        <p>
          <strong>Where does the Master Seal Hash come from?</strong> Whenever a Tenant uploads room
          photos and the Owner approves all rooms, Saboot seals the inspection with a 64-character
          SHA-256 Master Seal Hash printed on the Sealed PDF Certificate and inside the Tenancy
          Workspace.
        </p>
        <p>
          <strong>Zero-PII Guarantee:</strong> Anyone (Landlord, Tenant, Mediator, or Police) can
          verify authenticity here without logging in—no personal phone numbers or emails are
          exposed.
        </p>
      </div>

      <div className="sb-card p-6 sm:p-7 space-y-5">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#111827]">
            Public Certificate Verifier
          </h1>
          <p className="mt-1 text-sm text-gray-600">
            Verify any sealed Saboot report using its Master Seal Hash or an unmodified original
            photo file.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            verifyHash(hashInput);
          }}
          className="space-y-2.5"
        >
          <label className="sb-label">Master Seal Hash (64-character SHA-256)</label>
          <div className="flex flex-wrap gap-2.5">
            <input
              type="text"
              value={hashInput}
              onChange={(e) => setHashInput(e.target.value)}
              placeholder="Paste 64-character Master Seal Hash"
              className="sb-input flex-1 min-w-[240px] font-mono"
            />
            <button type="submit" disabled={loading} className="sb-btn-primary">
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>Verify Hash</span>
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={handleTrySample}
              className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-4 py-2.5 text-sm font-semibold text-[#0F766E] hover:bg-teal-100 disabled:opacity-60"
            >
              <Sparkles className="h-4 w-4" />
              <span>Try Sample Certificate Hash</span>
            </button>
          </div>
        </form>

        <div className="border-t border-gray-100 pt-4">
          <label className="sb-btn-secondary cursor-pointer">
            <FileSearch className="h-4 w-4 text-[#0F766E]" />
            <span>Or Upload Original Photo to Verify SHA-256 Bytes</span>
            <input type="file" accept="image/*" onChange={handleFileVerify} className="hidden" />
          </label>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          <ShieldAlert className="h-5 w-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {proof && (
        <div className="sb-card border-emerald-200 p-6 sm:p-7 space-y-5">
          <div className="flex items-center gap-2.5 text-emerald-700">
            <CheckCircle2 className="h-6 w-6" />
            <h2 className="font-display text-xl font-bold">
              Cryptographic Seal Verified ({proof.type})
            </h2>
          </div>

          <div className="grid gap-2.5 rounded-xl bg-gray-50 p-4 text-sm text-gray-800">
            <p>
              <strong>Property:</strong> {proof.property.buildingName} — {proof.property.unitNumber}{' '}
              ({proof.property.city}, {proof.property.state})
            </p>
            <p>
              <strong>Sealed At:</strong>{' '}
              {new Date(proof.cryptographicProof.sealedAt).toLocaleString()}
            </p>
            <p className="break-all font-mono text-xs sm:text-sm">
              <strong>Master Hash:</strong> {proof.cryptographicProof.masterSealHash}
            </p>
            <p className="break-all font-mono text-xs sm:text-sm">
              <strong>Previous Chain Hash:</strong> {proof.cryptographicProof.previousSealHash}
            </p>
          </div>

          <div className="space-y-3">
            <h3 className="text-base font-bold text-gray-900">Sealed Item Fingerprints</h3>
            {proof.items.map((item, i) => (
              <div key={i} className="rounded-xl border border-gray-200 p-4 text-sm">
                <p className="font-semibold text-gray-900">
                  {item.roomName} — {item.itemName} ({item.condition})
                </p>
                {item.mediaHashes.map((m, idx) => (
                  <p key={idx} className="mt-1.5 break-all font-mono text-xs text-gray-600">
                    SHA-256: {m.sha256Hash}
                  </p>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
