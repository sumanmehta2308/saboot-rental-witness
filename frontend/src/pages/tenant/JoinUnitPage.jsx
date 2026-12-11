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
    <div className="mx-auto max-w-md px-4 py-12 space-y-4">
      <Link
        to="/tenant/dashboard"
        className="inline-block text-xs font-semibold text-blue-700 hover:underline"
      >
        ← Back to Tenant Dashboard
      </Link>

      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm space-y-4">
        <h1 className="text-xl font-bold text-[#0F172A]">Join Flat with Invite Code</h1>
        <p className="text-xs text-slate-600">
          Enter the 48-hour Invite Code (e.g. <code>SBT-A1B2C3</code>) shared by your owner and
          specify your personal security deposit share.
        </p>

        <form onSubmit={handleJoin} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700">Invite Code</label>
            <input
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="e.g. SBT-A1B2C3"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm uppercase font-mono focus:border-blue-600 focus:ring-2 focus:ring-blue-100 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Your Security Deposit Share (₹)
            </label>
            <input
              type="number"
              min={0}
              required
              value={depositShareAmount}
              onChange={(e) => setDepositShareAmount(e.target.value)}
              placeholder="e.g. 10000"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-100 focus:outline-none"
            />
          </div>

          {error && (
            <p className="rounded-xl bg-rose-50 p-2.5 text-xs font-medium text-rose-700">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-800 disabled:opacity-60"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {submitting ? 'Joining...' : 'Join Unit'}
          </button>
        </form>
      </div>
    </div>
  );
}
