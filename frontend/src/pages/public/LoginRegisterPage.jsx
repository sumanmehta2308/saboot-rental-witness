import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Building2,
  Home,
  Sparkles,
  MailCheck,
  Loader2,
  ShieldCheck,
  ArrowRight,
  AlertCircle,
  KeyRound,
  ArrowLeft,
} from 'lucide-react';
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
    desc: 'Shanti Residency • Flat 101–103 & Sealed Ledger',
  },
  {
    label: 'Demo Tenant',
    email: 'tenant.demo@saboot.app',
    password: 'Demo@1234',
    mode: 'TENANT',
    badge: 'Flat 101 Primary',
    desc: 'Deposit proof, incidents & Move-Out audit',
  },
  {
    label: 'Demo Admin',
    email: 'admin.demo@saboot.app',
    password: 'Demo@1234',
    mode: 'OWNER',
    badge: 'KYC Review',
    desc: 'Review landlord ownership documents',
  },
  {
    label: 'Demo Mediator',
    email: 'mediator.demo@saboot.app',
    password: 'Demo@1234',
    mode: 'TENANT',
    badge: 'Dispute Desk',
    desc: 'Settle deductions via age & sealed evidence',
  },
];

export default function LoginRegisterPage() {
  const { login, register, serverWaking } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [mode, setMode] = useState('login'); // 'login' | 'register' | 'forgot'
  const [intent, setIntent] = useState('TENANT');
  const [form, setForm] = useState({ fullName: '', email: '', phone: '', password: '' });
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState('');

  const [forgotOtpSent, setForgotOtpSent] = useState(false);
  const [forgotOtp, setForgotOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [devOtpPreview, setDevOtpPreview] = useState(null);
  const [otpQuota, setOtpQuota] = useState(null);

  const [error, setError] = useState(null);
  const [isConflictError, setIsConflictError] = useState(false);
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

  const resetMessages = () => {
    setError(null);
    setIsConflictError(false);
  };

  const handleSwitchToLoginWithEmail = () => {
    setMode('login');
    setOtpSent(false);
    setOtp('');
    setForgotOtpSent(false);
    setForgotOtp('');
    setDevOtpPreview(null);
    resetMessages();
    showToast('Switched to Sign In — enter your password.', 'info');
  };

  const handleSendSignupOtp = async (e, isResend = false) => {
    e.preventDefault();
    resetMessages();
    setSubmitting(true);
    try {
      const endpoint = isResend ? '/auth/register/resend-otp' : '/auth/register/send-otp';
      const { data } = await axiosClient.post(endpoint, form);
      setOtpSent(true);
      setDevOtpPreview(data.devOtpPreview || null);
      if (data.maxSends !== undefined) {
        setOtpQuota({
          remainingSends: data.remainingSends,
          maxSends: data.maxSends,
          windowDays: data.windowDays || 24,
        });
      }
      showToast(data.message || 'Verification OTP sent to your email', 'success');
    } catch (err) {
      const status = err.response?.status;
      const code = err.response?.data?.code;
      const msg =
        err.response?.data?.message ||
        'Could not send verification OTP. Please check your connection or use Quick Demo Access.';
      setError(msg);
      setIsConflictError(status === 409 || code === 'USER_EXISTS');
      showToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendForgotOtp = async (e) => {
    e.preventDefault();
    if (submitting) return;
    resetMessages();
    setSubmitting(true);
    try {
      const { data } = await axiosClient.post('/auth/forgot-password', {
        email: form.email.trim(),
      });
      setForgotOtpSent(true);
      setDevOtpPreview(data.devOtpPreview || null);
      if (data.maxSends !== undefined) {
        setOtpQuota({
          remainingSends: data.remainingSends,
          maxSends: data.maxSends,
          windowDays: data.windowDays || 24,
        });
      }
      showToast(data.message || 'Password reset OTP sent to your email', 'success');
    } catch (err) {
      const msg = err.response?.data?.message || 'Could not send reset OTP';
      setError(msg);
      showToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPasswordSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    resetMessages();

    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError('New password and Confirm password do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const { data } = await axiosClient.post('/auth/reset-password', {
        email: form.email.trim(),
        otp: forgotOtp.trim(),
        newPassword,
      });
      showToast(data.message || 'Password reset successful! Sign in with your new password.', 'success');
      setMode('login');
      setForgotOtpSent(false);
      setForgotOtp('');
      setNewPassword('');
      setConfirmNewPassword('');
      setDevOtpPreview(null);
      setForm((prev) => ({ ...prev, password: '' }));
    } catch (err) {
      const msg = err.response?.data?.message || 'Could not reset password';
      setError(msg);
      showToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (mode === 'forgot') {
      if (!forgotOtpSent) {
        await handleSendForgotOtp(e);
      } else {
        await handleResetPasswordSubmit(e);
      }
      return;
    }

    if (mode === 'register' && !otpSent) {
      await handleSendSignupOtp(e);
      return;
    }

    resetMessages();
    setSubmitting(true);
    try {
      const user =
        mode === 'login'
          ? await login({ email: form.email, password: form.password }, intent)
          : await register({ ...form, otp: otp.trim() }, intent);
      showToast(`Welcome, ${user.fullName}`, 'success');
      routeAfterAuth(user, intent);
    } catch (err) {
      const status = err.response?.status;
      const code = err.response?.data?.code;
      const msg = err.response?.data?.message || 'Authentication failed';
      setError(msg);
      setIsConflictError(status === 409 || code === 'USER_EXISTS');
      showToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickDemo = async (demo) => {
    if (submitting) return;
    setMode('login');
    setOtpSent(false);
    setForgotOtpSent(false);
    setDevOtpPreview(null);
    setIntent(demo.mode);
    setForm({ fullName: '', email: demo.email, phone: '', password: demo.password });
    resetMessages();
    setSubmitting(true);
    try {
      const user = await login({ email: demo.email, password: demo.password }, demo.mode);
      showToast(`Signed in as ${demo.label}`, 'success');
      routeAfterAuth(user, demo.mode);
    } catch (err) {
      const msg =
        err.response?.data?.message ||
        'Could not reach Saboot API. Make sure backend server is running and connected.';
      setError(msg);
      showToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-5xl items-center px-4 py-3 sm:px-6">
      <div className="w-full grid gap-5 lg:grid-cols-12 lg:items-stretch">
        {/* Left: Zero-Scroll Login / Create Account / Forgot Password Card */}
        <div className="sb-card p-5 lg:col-span-7 flex flex-col justify-between">
          <div>
            <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
              <h1 className="font-display text-xl font-extrabold text-[#111827]">
                {mode === 'forgot'
                  ? 'Reset Password'
                  : mode === 'register'
                    ? 'Create Saboot Account'
                    : 'Sign in to Saboot'}
              </h1>

              {mode !== 'forgot' ? (
                <div className="grid grid-cols-2 rounded-lg border border-gray-200 bg-gray-100 p-0.5 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setOtpSent(false);
                      resetMessages();
                    }}
                    className={`rounded-md px-3 py-1.5 transition ${
                      mode === 'login'
                        ? 'bg-white text-gray-900 shadow-xs'
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('register');
                      setOtpSent(false);
                      setOtp('');
                      resetMessages();
                    }}
                    className={`rounded-md px-3 py-1.5 transition ${
                      mode === 'register'
                        ? 'bg-white text-gray-900 shadow-xs'
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    Create Account
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setForgotOtpSent(false);
                    setForgotOtp('');
                    setDevOtpPreview(null);
                    resetMessages();
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F766E] hover:underline"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Back to Sign In</span>
                </button>
              )}
            </div>

            {mode !== 'forgot' && (
              <div className="mb-3.5 grid grid-cols-2 gap-2.5 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setIntent('OWNER')}
                  className={`flex items-center justify-center gap-1.5 rounded-lg border py-2 transition ${
                    intent === 'OWNER'
                      ? 'border-[#111827] bg-[#111827] text-white'
                      : 'border-gray-200 bg-gray-50 text-gray-700 hover:bg-gray-100'
                  }`}
                >
                  <Building2 className="h-3.5 w-3.5" />
                  <span>Property Owner</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIntent('TENANT')}
                  className={`flex items-center justify-center gap-1.5 rounded-lg border py-2 transition ${
                    intent === 'TENANT'
                      ? 'border-[#0F766E] bg-[#0F766E] text-white'
                      : 'border-gray-200 bg-gray-50 text-gray-700 hover:bg-gray-100'
                  }`}
                >
                  <Home className="h-3.5 w-3.5" />
                  <span>Tenant</span>
                </button>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-2.5">
              {mode === 'register' && (
                <>
                  <div>
                    <label className="sb-label text-xs">Full Name</label>
                    <input
                      type="text"
                      required
                      disabled={otpSent}
                      value={form.fullName}
                      onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                      placeholder="e.g. Aarav Sharma"
                      className="sb-input py-1.5 disabled:bg-gray-100"
                    />
                  </div>
                  <div>
                    <label className="sb-label text-xs">Unique Mobile Number</label>
                    <input
                      type="tel"
                      required
                      disabled={otpSent}
                      value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                      placeholder="10-digit mobile number"
                      className="sb-input py-1.5 disabled:bg-gray-100"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="sb-label text-xs">
                  {mode === 'forgot' ? 'Registered Email Address' : 'Email Address'}
                </label>
                <input
                  type="email"
                  required
                  disabled={
                    (mode === 'register' && otpSent) || (mode === 'forgot' && forgotOtpSent)
                  }
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="you@example.com"
                  className="sb-input py-1.5 disabled:bg-gray-100"
                />
              </div>

              {mode !== 'forgot' && (
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-xs font-medium text-gray-700">
                      Password {mode === 'register' ? '(8+ chars)' : ''}
                    </label>
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => {
                          setMode('forgot');
                          setForgotOtpSent(false);
                          setForgotOtp('');
                          setDevOtpPreview(null);
                          resetMessages();
                        }}
                        className="text-xs font-semibold text-[#0F766E] hover:underline"
                      >
                        Forgot Password?
                      </button>
                    )}
                  </div>
                  <input
                    type="password"
                    required
                    minLength={mode === 'register' ? 8 : 1}
                    disabled={mode === 'register' && otpSent}
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    placeholder="Enter password"
                    className="sb-input py-1.5 disabled:bg-gray-100"
                  />
                </div>
              )}

              {mode === 'register' && otpSent && (
                <div className="rounded-xl border border-teal-200 bg-teal-50/70 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs font-bold text-teal-900">
                    <span className="inline-flex items-center gap-1.5">
                      <MailCheck className="h-4 w-4 text-[#0F766E]" />
                      <span>6-digit OTP sent to {form.email}</span>
                    </span>
                    <span>Valid 20m</span>
                  </div>
                  {devOtpPreview && (
                    <p className="rounded-lg border border-teal-200 bg-white px-2.5 py-1 text-xs text-teal-900">
                      Local dev OTP:{' '}
                      <strong className="font-mono tracking-wider">{devOtpPreview}</strong>
                    </p>
                  )}
                  <input
                    type="text"
                    required
                    maxLength={6}
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                    placeholder="000000"
                    className="sb-input py-1.5 text-center font-mono text-base font-bold tracking-[0.4em]"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setOtpSent(false);
                        setDevOtpPreview(null);
                      }}
                      className="font-medium text-gray-600 hover:underline"
                    >
                      Edit details
                    </button>
                    <span className="text-[11px] text-gray-500">
                      {otpQuota
                        ? `${otpQuota.remainingSends}/${otpQuota.maxSends} left in ${otpQuota.windowDays}d`
                        : 'Max 4 emails / 24 days'}
                    </span>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={(e) => handleSendSignupOtp(e, true)}
                      className="font-semibold text-[#0F766E] hover:underline"
                    >
                      Resend OTP
                    </button>
                  </div>
                </div>
              )}

              {mode === 'forgot' && forgotOtpSent && (
                <div className="space-y-2.5 rounded-xl border border-teal-200 bg-teal-50/60 p-3">
                  <div className="flex items-center justify-between gap-2 text-xs font-bold text-teal-950">
                    <span className="inline-flex items-center gap-1.5">
                      <KeyRound className="h-4 w-4 text-[#0F766E]" />
                      <span>Enter 6-digit Reset OTP &amp; New Password</span>
                    </span>
                    <span>Valid 20m</span>
                  </div>

                  {devOtpPreview && (
                    <p className="rounded-lg border border-teal-200 bg-white px-2.5 py-1 text-xs text-teal-900">
                      Local dev OTP:{' '}
                      <strong className="font-mono tracking-wider">{devOtpPreview}</strong>
                    </p>
                  )}

                  <div className="grid gap-2.5 sm:grid-cols-3">
                    <div>
                      <label className="sb-label text-xs">6-Digit OTP</label>
                      <input
                        type="text"
                        required
                        maxLength={6}
                        value={forgotOtp}
                        onChange={(e) => setForgotOtp(e.target.value.replace(/\D/g, ''))}
                        placeholder="000000"
                        className="sb-input py-1.5 text-center font-mono font-bold tracking-[0.3em]"
                      />
                    </div>
                    <div>
                      <label className="sb-label text-xs">New Password</label>
                      <input
                        type="password"
                        required
                        minLength={8}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="8+ characters"
                        className="sb-input py-1.5"
                      />
                    </div>
                    <div>
                      <label className="sb-label text-xs">Confirm Password</label>
                      <input
                        type="password"
                        required
                        minLength={8}
                        value={confirmNewPassword}
                        onChange={(e) => setConfirmNewPassword(e.target.value)}
                        placeholder="Repeat password"
                        className="sb-input py-1.5"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setForgotOtpSent(false);
                        setDevOtpPreview(null);
                        resetMessages();
                      }}
                      className="font-medium text-gray-600 hover:underline"
                    >
                      Change email
                    </button>
                    <span className="text-[11px] text-gray-500">
                      {otpQuota
                        ? `${otpQuota.remainingSends}/${otpQuota.maxSends} left in ${otpQuota.windowDays}d`
                        : 'Max 4 emails / 24 days'}
                    </span>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={handleSendForgotOtp}
                      className="font-semibold text-[#0F766E] hover:underline"
                    >
                      Resend Reset OTP
                    </button>
                  </div>
                </div>
              )}

              {error && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-800 space-y-1.5">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                    <p className="font-medium">{error}</p>
                  </div>
                  {isConflictError && mode === 'register' && (
                    <button
                      type="button"
                      onClick={handleSwitchToLoginWithEmail}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-gray-900 ring-1 ring-rose-300 hover:bg-gray-50"
                    >
                      <span>Switch to Sign In with {form.email || 'this account'}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={
                  submitting ||
                  (mode === 'register' && otpSent && otp.length !== 6) ||
                  (mode === 'forgot' && forgotOtpSent && forgotOtp.length !== 6)
                }
                className="sb-btn-primary w-full py-2.5"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>
                  {mode === 'forgot'
                    ? forgotOtpSent
                      ? 'Verify OTP & Reset Password'
                      : 'Send Password Reset OTP'
                    : mode === 'login'
                      ? 'Sign In'
                      : otpSent
                        ? 'Verify OTP & Create Account'
                        : 'Send Email Verification OTP'}
                </span>
              </button>

              {submitting && serverWaking && (
                <p className="text-center text-xs text-amber-800">
                  Cloud backend is waking up from idle — first hit takes a few seconds.
                </p>
              )}
            </form>
          </div>

          <p className="mt-4 border-t border-gray-100 pt-3 text-xs text-gray-500 flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#0F766E]" />
            <span>Switch freely between Owner Mode and Tenant Mode anytime after sign-in.</span>
          </p>
        </div>

        {/* Right: Compact Quick Demo Panel (No vertical overflow on 720p laptops) */}
        <div className="sb-card p-5 lg:col-span-5 flex flex-col justify-between space-y-3">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-50 text-[#0F766E]">
                  <Sparkles className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-gray-900">Quick Demo Access</h2>
                  <p className="text-xs text-gray-500">1-click login • Shanti Residency</p>
                </div>
              </div>
              <code className="rounded bg-gray-100 px-2 py-0.5 font-mono text-xs text-gray-800">
                Demo@1234
              </code>
            </div>

            <div className="space-y-2">
              {DEMO_ACCOUNTS.map((demo) => (
                <button
                  key={demo.email}
                  type="button"
                  disabled={submitting}
                  onClick={() => handleQuickDemo(demo)}
                  className="flex w-full items-center justify-between gap-2.5 rounded-xl border border-gray-200 bg-gray-50/70 px-3 py-2.5 text-left transition hover:border-teal-300 hover:bg-teal-50/50 disabled:opacity-50"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-gray-900">{demo.label}</span>
                      <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-[#0F766E] ring-1 ring-gray-200">
                        {demo.badge}
                      </span>
                    </div>
                    <p className="truncate text-xs text-gray-600">{demo.desc}</p>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-gray-400" />
                </button>
              ))}
            </div>
          </div>

          <p className="rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-600">
            Includes sealed Move-In certificate, active deposit ledger, and vacant Flats 102–103.
          </p>
        </div>
      </div>
    </div>
  );
}
