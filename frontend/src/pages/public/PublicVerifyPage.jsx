import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { CheckCircle2, FileSearch, ShieldAlert, Sparkles, Info, Loader2 } from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import { useToast } from '../../context/ToastContext';

async function sha256Hex(file) {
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
      setError(
        err.response?.data?.message || 'No sample sealed certificate found yet.'
      );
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
    <div className="mx-auto max-w-3xl px-4 py-10 space-y-6">
      
      <div className="rounded-2xl border border-blue-200/80 bg-blue-50/70 p-5 text-xs text-blue-950 space-y-2">
        <div className="flex items-center gap-2 text-sm font-bold text-blue-900">
          <Info className="h-4 w-4 text-blue-700" />
          <span>How Public Verification Works</span>
        </div>
        <p>
          <strong>Where does the Master Seal Hash come from?</strong> Whenever a Tenant uploads room
          photos and the Owner approves all rooms, Saboot seals the report with a unique
          64-character SHA-256 Master Seal Hash printed on the Sealed PDF Certificate and inside the
          Tenancy Workspace.
        </p>
        <p>
          <strong>Why verify?</strong> Anyone (Landlord, Tenant, Police, or Court) can verify
          evidence authenticity here without logging in—zero personal phone or email data is ever
          exposed.
        </p>
      </div>

      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm space-y-4">
        <div>
          <h1 className="text-xl font-bold text-[#0F172A]">
            Public Evidence Verifier (Zero-PII)
          </h1>
          <p className="mt-1 text-xs text-slate-600">
            Verify any sealed Saboot report using its Master Seal Hash or an original unmodified photo
            file.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            verifyHash(hashInput);
          }}
          className="space-y-2.5"
        >
          <label className="block text-xs font-semibold text-slate-700">
            Master Seal Hash (64-character SHA-256)
          </label>
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={hashInput}
              onChange={(e) => setHashInput(e.target.value)}
              placeholder="Paste 64-character Master Seal Hash"
              className="flex-1 min-w-[240px] rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono focus:border-blue-600 focus:ring-2 focus:ring-blue-100 focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              Verify Hash
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={handleTrySample}
              className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-800 hover:bg-blue-100 disabled:opacity-60"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Try Sample Sealed Certificate Hash
            </button>
          </div>
        </form>

        <div className="border-t border-slate-100 pt-4">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
            <FileSearch className="h-4 w-4 text-blue-700" />
            Or Upload Original Photo to Verify SHA-256 Bytes
            <input type="file" accept="image/*" onChange={handleFileVerify} className="hidden" />
          </label>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          <ShieldAlert className="h-5 w-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {proof && (
        <div className="rounded-2xl border border-emerald-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-2 text-emerald-700">
            <CheckCircle2 className="h-6 w-6" />
            <h2 className="text-lg font-bold">Cryptographic Seal Verified ({proof.type})</h2>
          </div>

          <div className="grid gap-2 rounded-xl bg-slate-50 p-4 text-xs text-slate-700">
            <p>
              <strong>Property:</strong> {proof.property.buildingName} — {proof.property.unitNumber}{' '}
              ({proof.property.city}, {proof.property.state})
            </p>
            <p>
              <strong>Sealed At:</strong>{' '}
              {new Date(proof.cryptographicProof.sealedAt).toLocaleString()}
            </p>
            <p className="break-all font-mono">
              <strong>Master Hash:</strong> {proof.cryptographicProof.masterSealHash}
            </p>
            <p className="break-all font-mono">
              <strong>Previous Chain Hash:</strong> {proof.cryptographicProof.previousSealHash}
            </p>
          </div>

          <div className="space-y-2">
            <h3 className="text-sm font-bold text-slate-900">Sealed Item Fingerprints</h3>
            {proof.items.map((item, i) => (
              <div key={i} className="rounded-xl border border-slate-200 p-3 text-xs">
                <p className="font-semibold text-slate-800">
                  {item.roomName} — {item.itemName} ({item.condition})
                </p>
                {item.mediaHashes.map((m, idx) => (
                  <p key={idx} className="mt-1 break-all font-mono text-[11px] text-slate-500">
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
