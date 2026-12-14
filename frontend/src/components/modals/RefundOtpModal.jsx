import { useState } from 'react';
import { KeyRound, RefreshCw, X } from 'lucide-react';

export default function RefundOtpModal({
  isOpen,
  onClose,
  onVerify,
  onResend,
  amount = 0,
}) {
  const [otp, setOtp] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendMsg, setResendMsg] = useState(null);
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

  const handleResend = async () => {
    if (!onResend || resending) return;
    setResending(true);
    setError(null);
    setResendMsg(null);
    try {
      const info = await onResend();
      setResendMsg(
        info?.devOtpPreview
          ? `${info.message} (Dev OTP: ${info.devOtpPreview})`
          : info?.message || 'Fresh 20-minute OTP sent to your email.'
      );
    } catch (err) {
      setError(err.response?.data?.message || 'Could not resend OTP right now.');
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-xl border border-gray-200 bg-white p-5 shadow-xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold text-gray-900">
            <KeyRound className="h-5 w-5 text-[#0F766E]" />
            <span className="text-base">Confirm Refund via Email OTP</span>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2.5 text-sm text-gray-600">
          Only enter the 6-digit OTP sent to your email (valid for 20 minutes) after confirming you
          received <strong className="text-gray-900">₹{amount}</strong> in your bank/UPI app.
        </p>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <input
            type="text"
            maxLength={6}
            required
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
            placeholder="000000"
            className="sb-input text-center font-mono text-xl font-bold tracking-[0.45em]"
          />

          {resendMsg && (
            <p className="rounded-lg bg-teal-50 p-2.5 text-xs font-medium text-teal-900">
              {resendMsg}
            </p>
          )}
          {error && <p className="rounded-lg bg-rose-50 p-2.5 text-xs text-rose-700">{error}</p>}

          <button
            type="submit"
            disabled={submitting || otp.length !== 6}
            className="sb-btn-primary w-full"
          >
            {submitting ? 'Verifying...' : 'Verify Refund & Complete Move-Out'}
          </button>

          {onResend && (
            <div className="flex items-center justify-between pt-1 text-xs text-gray-500">
              <span>OTP expired after 20 min? (Max 4 sends / 24 days)</span>
              <button
                type="button"
                disabled={resending}
                onClick={handleResend}
                className="inline-flex items-center gap-1 font-semibold text-[#0F766E] hover:underline disabled:opacity-50"
              >
                <RefreshCw className={`h-3 w-3 ${resending ? 'animate-spin' : ''}`} />
                <span>{resending ? 'Sending...' : 'Resend OTP'}</span>
              </button>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
