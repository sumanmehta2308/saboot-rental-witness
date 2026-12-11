import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, Home, Sparkles, MailCheck, Loader2 } from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

const DEMO_ACCOUNTS = [
  {
    label: 'Demo Owner',
    email: 'owner.demo@saboot.app',
    password: 'Demo@1234',
    mode: 'OWNER',
    badge: 'Verified • 96 Trust',
  },
  {
    label: 'Demo Tenant',
    email: 'tenant.demo@saboot.app',
    password: 'Demo@1234',
    mode: 'TENANT',
    badge: 'Flat 101 Primary',
  },
  {
    label: 'Demo Admin',
    email: 'admin.demo@saboot.app',
    password: 'Demo@1234',
    mode: 'OWNER',
    badge: 'KYC Review',
  },
  {
    label: 'Demo Mediator',
    email: 'mediator.demo@saboot.app',
    password: 'Demo@1234',
    mode: 'TENANT',
    badge: 'Dispute Desk',
  },
];

export default function LoginRegisterPage() {
  const { login, register } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [mode, setMode] = useState('login');
  const [intent, setIntent] = useState('TENANT');
  const [form, setForm] = useState({ fullName: '', email: '', phone: '', password: '' });
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState('');
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const routeAfterAuth = (user, selectedMode) => {
    if (user.systemRole === 'ADMIN') {
      navigate('/admin/verifications');
    } else if (user.systemRole === 'MEDIATOR') {
      navigate('/mediator/desk');
    } else if (selectedMode === 'OWNER') {
      navigate('/owner/portfolio');
    } else {
      navigate('/tenant/dashboard');
    }
  };

  const handleSendSignupOtp = async (e) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const { data } = await axiosClient.post('/auth/register/send-otp', form);
      setOtpSent(true);
      showToast(data.message || 'Verification OTP sent to your email', 'success');
    } catch (err) {
      const msg = err.response?.data?.message || 'Could not send verification OTP';
      setError(msg);
      showToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (mode === 'register' && !otpSent) {
      await handleSendSignupOtp(e);
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const user =
        mode === 'login'
          ? await login({ email: form.email, password: form.password }, intent)
          : await register({ ...form, otp: otp.trim() }, intent);
      showToast(`Welcome, ${user.fullName}`, 'success');
      routeAfterAuth(user, intent);
    } catch (err) {
      const msg = err.response?.data?.message || 'Authentication failed';
      setError(msg);
      showToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickDemo = async (demo) => {
    setMode('login');
    setOtpSent(false);
    setIntent(demo.mode);
    setForm({ fullName: '', email: demo.email, phone: '', password: demo.password });
    setError(null);
    setSubmitting(true);
    try {
      const user = await login({ email: demo.email, password: demo.password }, demo.mode);
      showToast(`Signed in as ${demo.label}`, 'success');
      routeAfterAuth(user, demo.mode);
    } catch (err) {
      const msg =
        err.response?.data?.message ||
        'Demo login failed. Make sure backend is connected to MongoDB.';
      setError(msg);
      showToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-10 space-y-5">
      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
        <div className="mb-5 flex rounded-xl bg-slate-100 p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setOtpSent(false);
              setError(null);
            }}
            className={`flex-1 rounded-lg py-2 transition ${
              mode === 'login' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Login
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setOtpSent(false);
              setOtp('');
              setError(null);
            }}
            className={`flex-1 rounded-lg py-2 transition ${
              mode === 'register' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Create Account
          </button>
        </div>

        
        <div className="mb-4">
          <label className="mb-1.5 block text-xs font-semibold text-slate-700">
            Starting Workspace Mode
          </label>
          <div className="grid grid-cols-2 gap-2 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setIntent('OWNER')}
              className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 transition ${
                intent === 'OWNER'
                  ? 'border-[#0F172A] bg-[#0F172A] text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Building2 className="h-3.5 w-3.5" />
              Property Owner
            </button>
            <button
              type="button"
              onClick={() => setIntent('TENANT')}
              className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 transition ${
                intent === 'TENANT'
                  ? 'border-blue-700 bg-blue-700 text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Home className="h-3.5 w-3.5" />
              Tenant
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          {mode === 'register' && (
            <>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Full Name</label>
                <input
                  type="text"
                  required
                  disabled={otpSent}
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  placeholder="e.g. Aarav Sharma"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-100 focus:outline-none disabled:bg-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Unique Phone Number
                </label>
                <input
                  type="tel"
                  required
                  disabled={otpSent}
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="10-digit mobile number"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-100 focus:outline-none disabled:bg-slate-100"
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700">Email Address</label>
            <input
              type="email"
              required
              disabled={mode === 'register' && otpSent}
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="you@example.com"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-100 focus:outline-none disabled:bg-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Password {mode === 'register' ? '(min 8 characters)' : ''}
            </label>
            <input
              type="password"
              required
              minLength={mode === 'register' ? 8 : 1}
              disabled={mode === 'register' && otpSent}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              placeholder="Enter password"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-100 focus:outline-none disabled:bg-slate-100"
            />
          </div>

          {mode === 'register' && otpSent && (
            <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3.5 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-blue-900">
                <MailCheck className="h-4 w-4 text-blue-700" />
                <span>Enter the 6-digit code sent to your email</span>
              </div>
              <input
                type="text"
                required
                maxLength={6}
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                placeholder="6-digit OTP"
                className="w-full rounded-xl border border-blue-300 bg-white px-3 py-2 text-center text-base font-bold tracking-[0.35em] focus:border-blue-600 focus:ring-2 focus:ring-blue-100 focus:outline-none"
              />
              <div className="flex items-center justify-between text-[11px]">
                <button
                  type="button"
                  onClick={() => setOtpSent(false)}
                  className="font-medium text-slate-600 hover:underline"
                >
                  Edit details
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleSendSignupOtp}
                  className="font-semibold text-blue-700 hover:underline"
                >
                  Resend OTP
                </button>
              </div>
            </div>
          )}

          {error && (
            <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting || (mode === 'register' && otpSent && otp.length !== 6)}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-800 disabled:opacity-50"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {mode === 'login'
              ? 'Login'
              : otpSent
                ? 'Verify OTP & Create Account'
                : 'Send Email Verification OTP'}
          </button>
        </form>
      </div>

      
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-800">
          <Sparkles className="h-4 w-4 text-blue-700" />
          <span>Quick HR Demo Access (1-Click Fill &amp; Login)</span>
        </div>
        <p className="mt-1 text-[11px] text-slate-500">
          Instantly sign into seeded Shanti Residency demo accounts (password: <code>Demo@1234</code>).
        </p>

        <div className="mt-3 grid grid-cols-2 gap-2">
          {DEMO_ACCOUNTS.map((demo) => (
            <button
              key={demo.email}
              type="button"
              disabled={submitting}
              onClick={() => handleQuickDemo(demo)}
              className="flex flex-col items-start rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-left transition hover:border-blue-300 hover:bg-blue-50/70 disabled:opacity-50"
            >
              <span className="text-xs font-bold text-slate-900">{demo.label}</span>
              <span className="text-[10px] text-slate-500">{demo.badge}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
