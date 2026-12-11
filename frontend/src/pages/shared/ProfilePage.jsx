import { useState } from 'react';
import { Link } from 'react-router-dom';
import { User, Lock, ShieldCheck, Loader2 } from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import VerifiedOwnerBadge from '../../components/common/VerifiedOwnerBadge';
import TrustScorePill from '../../components/common/TrustScorePill';

export default function ProfilePage() {
  const { user, setUser, activeMode } = useAuth();
  const { showToast } = useToast();

  const [profileForm, setProfileForm] = useState({
    fullName: user?.fullName || '',
    phone: user?.phone || '',
  });
  const [savingProfile, setSavingProfile] = useState(false);

  const [pwForm, setPwForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [savingPw, setSavingPw] = useState(false);

  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const { data } = await axiosClient.patch('/auth/me', profileForm);
      setUser(data.user);
      showToast('Profile details updated', 'success');
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to update profile', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      showToast('New password and confirmation do not match', 'error');
      return;
    }
    setSavingPw(true);
    try {
      await axiosClient.patch('/auth/password', {
        currentPassword: pwForm.currentPassword,
        newPassword: pwForm.newPassword,
      });
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      showToast('Password updated successfully', 'success');
    } catch (err) {
      showToast(err.response?.data?.message || 'Password update failed', 'error');
    } finally {
      setSavingPw(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 space-y-6">
      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-[#0F172A]">Account &amp; Security Profile</h1>
            <p className="mt-1 text-xs text-slate-500">
              {user?.email} • System Role: <strong>{user?.systemRole}</strong> • Active Mode:{' '}
              <strong>{activeMode === 'OWNER' ? 'Owner Mode' : 'Tenant Mode'}</strong>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <VerifiedOwnerBadge status={user?.ownerVerification?.status} />
            <TrustScorePill score={user?.trustScore} isDisputeFlagged={user?.isDisputeFlagged} />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-3 border-t border-slate-100 pt-4 text-xs">
          <Link
            to="/owner/kyc"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 font-semibold text-slate-800 hover:bg-slate-100"
          >
            <ShieldCheck className="h-4 w-4 text-blue-700" />
            Manage Owner KYC Document
          </Link>
          <Link
            to={activeMode === 'OWNER' ? '/owner/portfolio' : '/tenant/dashboard'}
            className="inline-flex items-center rounded-xl border border-slate-200 px-3.5 py-2 font-semibold text-blue-700 hover:bg-blue-50"
          >
            ← Back to Workspace
          </Link>
        </div>
      </div>

      
      <form
        onSubmit={handleUpdateProfile}
        className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm space-y-4"
      >
        <div className="flex items-center gap-2 text-base font-bold text-slate-900">
          <User className="h-4 w-4 text-blue-700" />
          <span>Edit Personal Details</span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-slate-700">Full Name</label>
            <input
              type="text"
              required
              minLength={2}
              value={profileForm.fullName}
              onChange={(e) => setProfileForm({ ...profileForm, fullName: e.target.value })}
              placeholder="e.g. Aarav Sharma"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-100 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Unique Phone Number
            </label>
            <input
              type="tel"
              required
              minLength={10}
              value={profileForm.phone}
              onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
              placeholder="e.g. 9876543210"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-100 focus:outline-none"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={savingProfile}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F172A] px-5 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
        >
          {savingProfile && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          Save Profile Changes
        </button>
      </form>

      
      <form
        onSubmit={handleChangePassword}
        className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm space-y-4"
      >
        <div className="flex items-center gap-2 text-base font-bold text-slate-900">
          <Lock className="h-4 w-4 text-blue-700" />
          <span>Change Password</span>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700">Current Password</label>
            <input
              type="password"
              required
              value={pwForm.currentPassword}
              onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
              placeholder="Enter current password"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-100 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              New Password (min 8 chars)
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={pwForm.newPassword}
              onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
              placeholder="New strong password"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-100 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Confirm New Password
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={pwForm.confirmPassword}
              onChange={(e) => setPwForm({ ...pwForm, confirmPassword: e.target.value })}
              placeholder="Repeat new password"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-100 focus:outline-none"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={savingPw}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
        >
          {savingPw && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          Update Password
        </button>
      </form>
    </div>
  );
}
