import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { User, Lock, ShieldCheck, Loader2, LogOut, Trash2 } from 'lucide-react';
import axiosClient, { setAccessToken } from '../../api/axiosClient';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import VerifiedOwnerBadge from '../../components/common/VerifiedOwnerBadge';
import TrustScorePill from '../../components/common/TrustScorePill';
import ConfirmModal from '../../components/common/ConfirmModal';

export default function ProfilePage() {
  const navigate = useNavigate();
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

  const [logoutAllOpen, setLogoutAllOpen] = useState(false);
  const [loggingOutAll, setLoggingOutAll] = useState(false);

  const [deletePassword, setDeletePassword] = useState('');
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);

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

  const handleLogoutAllDevices = async () => {
    setLoggingOutAll(true);
    try {
      await axiosClient.post('/auth/logout-all');
      setAccessToken(null);
      setUser(null);
      setLogoutAllOpen(false);
      showToast('Signed out from all active devices and sessions', 'success');
      navigate('/login');
    } catch (err) {
      showToast(err.response?.data?.message || 'Could not revoke sessions', 'error');
    } finally {
      setLoggingOutAll(false);
    }
  };

  const handleDeleteAccount = async () => {
    setDeletingAccount(true);
    try {
      await axiosClient.delete('/auth/me', { data: { password: deletePassword } });
      setAccessToken(null);
      setUser(null);
      setDeleteConfirmOpen(false);
      showToast('Account deleted cleanly', 'info');
      navigate('/');
    } catch (err) {
      showToast(err.response?.data?.message || 'Account deletion failed', 'error');
    } finally {
      setDeletingAccount(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-5">
      <div className="sb-card p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-extrabold text-[#111827]">
              Account &amp; Security Profile
            </h1>
            <p className="mt-1 text-sm text-gray-600">
              {user?.email} • System Role: <strong>{user?.systemRole}</strong> • Active Mode:{' '}
              <strong>{activeMode === 'OWNER' ? 'Owner Mode' : 'Tenant Mode'}</strong>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <VerifiedOwnerBadge status={user?.ownerVerification?.status} />
            <TrustScorePill score={user?.trustScore} isDisputeFlagged={user?.isDisputeFlagged} />
          </div>
        </div>

        <div className="flex flex-wrap gap-3 border-t border-gray-100 pt-4 text-sm">
          <Link to="/owner/kyc" className="sb-btn-secondary">
            <ShieldCheck className="h-4 w-4 text-[#0F766E]" />
            <span>Manage Owner KYC Document</span>
          </Link>
          <Link
            to={activeMode === 'OWNER' ? '/owner/portfolio' : '/tenant/dashboard'}
            className="sb-btn-secondary"
          >
            ← Back to Workspace
          </Link>
        </div>
      </div>

      <form onSubmit={handleUpdateProfile} className="sb-card p-5 space-y-4">
        <div className="flex items-center gap-2 text-base font-bold text-gray-900">
          <User className="h-5 w-5 text-[#0F766E]" />
          <span>Edit Personal Details</span>
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2">
          <div>
            <label className="sb-label">Full Name</label>
            <input
              type="text"
              required
              minLength={2}
              value={profileForm.fullName}
              onChange={(e) => setProfileForm({ ...profileForm, fullName: e.target.value })}
              placeholder="e.g. Aarav Sharma"
              className="sb-input"
            />
          </div>

          <div>
            <label className="sb-label">Unique Phone Number</label>
            <input
              type="tel"
              required
              minLength={10}
              value={profileForm.phone}
              onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
              placeholder="e.g. 9876543210"
              className="sb-input"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={savingProfile}
          className="inline-flex items-center gap-2 rounded-lg bg-[#111827] px-4 py-2 text-sm font-semibold text-white hover:bg-gray-800 disabled:opacity-60"
        >
          {savingProfile && <Loader2 className="h-4 w-4 animate-spin" />}
          <span>Save Profile Changes</span>
        </button>
      </form>

      <form onSubmit={handleChangePassword} className="sb-card p-5 space-y-4">
        <div className="flex items-center gap-2 text-base font-bold text-gray-900">
          <Lock className="h-5 w-5 text-[#0F766E]" />
          <span>Change Password</span>
        </div>

        <div className="grid gap-3.5 sm:grid-cols-3">
          <div>
            <label className="sb-label">Current Password</label>
            <input
              type="password"
              required
              value={pwForm.currentPassword}
              onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
              placeholder="Enter current password"
              className="sb-input"
            />
          </div>

          <div>
            <label className="sb-label">New Password (min 8 chars)</label>
            <input
              type="password"
              required
              minLength={8}
              value={pwForm.newPassword}
              onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
              placeholder="New strong password"
              className="sb-input"
            />
          </div>

          <div>
            <label className="sb-label">Confirm New Password</label>
            <input
              type="password"
              required
              minLength={8}
              value={pwForm.confirmPassword}
              onChange={(e) => setPwForm({ ...pwForm, confirmPassword: e.target.value })}
              placeholder="Repeat new password"
              className="sb-input"
            />
          </div>
        </div>

        <button type="submit" disabled={savingPw} className="sb-btn-primary">
          {savingPw && <Loader2 className="h-4 w-4 animate-spin" />}
          <span>Update Password</span>
        </button>
      </form>

      {/* Active Session Security */}
      <div className="sb-card p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 max-w-lg">
          <div className="flex items-center gap-2 text-base font-bold text-gray-900">
            <LogOut className="h-4 w-4 text-[#0F766E]" />
            <span>Active Sessions &amp; Device Security</span>
          </div>
          <p className="text-sm text-gray-600">
            Invalidate all active JWT access and refresh sessions across every phone and browser
            immediately.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setLogoutAllOpen(true)}
          className="sb-btn-secondary border-amber-300 text-amber-900 hover:bg-amber-50"
        >
          Sign Out From All Devices
        </button>
      </div>

      {/* Danger Zone: Account Deletion */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setDeleteConfirmOpen(true);
        }}
        className="rounded-xl border border-rose-200 bg-rose-50/40 p-5 space-y-3"
      >
        <div className="flex items-center gap-2 text-base font-bold text-rose-900">
          <Trash2 className="h-4 w-4 text-rose-700" />
          <span>Delete Account</span>
        </div>
        <p className="text-sm text-rose-900/90">
          Accounts with active tenancies or archived sealed rental history cannot be deleted to
          preserve bilateral legal evidence. Enter your current password to permanently remove an
          unused account.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <input
            type="password"
            required
            value={deletePassword}
            onChange={(e) => setDeletePassword(e.target.value)}
            placeholder="Confirm your password"
            className="sb-input max-w-xs"
          />
          <button
            type="submit"
            disabled={!deletePassword}
            className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
          >
            Delete My Account
          </button>
        </div>
      </form>

      <ConfirmModal
        isOpen={logoutAllOpen}
        variant="primary"
        title="Sign Out From All Devices?"
        message="This will immediately revoke your refresh tokens and force re-authentication on all logged-in devices."
        confirmLabel="Sign Out Everywhere"
        loading={loggingOutAll}
        onConfirm={handleLogoutAllDevices}
        onClose={() => setLogoutAllOpen(false)}
      />

      <ConfirmModal
        isOpen={deleteConfirmOpen}
        variant="danger"
        title="Permanently Delete Saboot Account?"
        message="This removes your profile, notifications, and any unsealed vacant properties. This action cannot be undone."
        confirmLabel="Delete Account"
        loading={deletingAccount}
        onConfirm={handleDeleteAccount}
        onClose={() => setDeleteConfirmOpen(false)}
      />
    </div>
  );
}
