import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import { useToast } from '../../context/ToastContext';

export default function JoinUnitPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [code, setCode] = useState('');
  const [depositShareAmount, setDepositShareAmount] = useState('');
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const handleJoin = async (e) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const { data } = await axiosClient.post('/tenancies/join', {
        code: code.trim().toUpperCase(),
        depositShareAmount: Number(depositShareAmount),
      });
      showToast('Joined flat successfully', 'success');
      navigate(`/tenancies/${data.tenancy._id}`);
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to join unit';
      setError(msg);
      showToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-md space-y-5">
      <Link
        to="/tenant/dashboard"
        className="inline-block text-sm font-semibold text-[#0F766E] hover:underline"
      >
        ← Back to Tenant Dashboard
      </Link>

      <div className="sb-card p-6 sm:p-7 space-y-4">
        <h1 className="font-display text-2xl font-bold text-[#111827]">
          Join Flat with Invite Code
        </h1>
        <p className="text-sm text-gray-600">
          Enter the 48-hour Invite Code (e.g.{' '}
          <code className="rounded bg-gray-100 px-1.5 py-0.5 font-mono text-xs">SBT-A1B2C3</code>)
          shared by your owner and specify your personal security deposit share.
        </p>

        <form onSubmit={handleJoin} className="space-y-4">
          <div>
            <label className="sb-label">Invite Code</label>
            <input
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="e.g. SBT-A1B2C3"
              className="sb-input font-mono uppercase"
            />
          </div>

          <div>
            <label className="sb-label">Your Security Deposit Share (₹)</label>
            <input
              type="number"
              min={0}
              required
              value={depositShareAmount}
              onChange={(e) => setDepositShareAmount(e.target.value)}
              placeholder="e.g. 10000"
              className="sb-input"
            />
          </div>

          {error && (
            <p className="rounded-xl bg-rose-50 p-3 text-sm font-medium text-rose-800">{error}</p>
          )}

          <button type="submit" disabled={submitting} className="sb-btn-primary w-full py-2.5">
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{submitting ? 'Joining...' : 'Join Unit'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
