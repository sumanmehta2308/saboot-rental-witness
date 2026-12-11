import { useState } from 'react';
import { KeyRound, X } from 'lucide-react';

export default function RefundOtpModal({ isOpen, onClose, onVerify, amount = 0 }) {
  const [otp, setOtp] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await onVerify(otp.trim());
      setOtp('');
      onClose();
    } catch (err) {
      setError(err.response?.data?.message || 'OTP verification failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold text-slate-900">
            <KeyRound className="h-5 w-5 text-blue-700" />
            <span>Confirm Refund via Email OTP</span>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700">
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-2 text-xs text-slate-600">
          Only enter the 6-digit OTP sent to your email after confirming you received{' '}
          <strong>₹{amount}</strong> in your bank/UPI app.
        </p>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <input
            type="text"
            maxLength={6}
            required
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
            placeholder="Enter 6-digit OTP"
            className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-center text-lg font-bold tracking-[0.4em]"
          />
          {error && <p className="text-xs text-red-600">{error}</p>}
          <button
            type="submit"
            disabled={submitting || otp.length !== 6}
            className="w-full rounded-xl bg-blue-700 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
          >
            {submitting ? 'Verifying...' : 'Verify Refund & Close Share'}
          </button>
        </form>
      </div>
    </div>
  );
}
