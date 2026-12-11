import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  Plus,
  KeyRound,
  ShieldCheck,
  Copy,
  Pencil,
  Trash2,
  Ban,
  ArrowRight,
  Loader2,
  X,
  ClipboardList,
} from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import VerifiedOwnerBadge from '../../components/common/VerifiedOwnerBadge';
import TrustScorePill from '../../components/common/TrustScorePill';
import StatusBadge from '../../components/common/StatusBadge';
import ConfirmModal from '../../components/common/ConfirmModal';
import { PageSkeleton } from '../../components/common/SkeletonLoader';

export default function OwnerPortfolioDashboard() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [buildings, setBuildings] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [portfolio, setPortfolio] = useState(null);
  const [latestInvite, setLatestInvite] = useState(null);
  const [tenancies, setTenancies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);

  
  const [editBuildingModal, setEditBuildingModal] = useState(false);
  const [bEditForm, setBEditForm] = useState({
    buildingName: '',
    street: '',
    city: '',
    state: '',
    pincode: '',
  });

  
  const [editUnitModal, setEditUnitModal] = useState(null);
  const [uEditForm, setUEditForm] = useState({
    unitNumber: '',
    securityDepositAmount: '',
    preAgreedCleaningCharge: '',
    maxOccupants: '',
    rooms: [],
  });

  
  const [confirmState, setConfirmState] = useState({ isOpen: false });

  const loadPortfolio = async (buildingId) => {
    if (!buildingId) {
      setPortfolio(null);
      return;
    }
    const { data } = await axiosClient.get(`/buildings/${buildingId}/portfolio`);
    setPortfolio(data);
  };

  const loadInitial = async () => {
    try {
      const [bRes, tRes] = await Promise.all([
        axiosClient.get('/buildings?limit=20'),
        axiosClient.get('/tenancies?limit=20'),
      ]);
      const bList = bRes.data.buildings || [];
      setBuildings(bList);
      const nextSelected =
        bList.some((b) => b._id === selectedId) ? selectedId : bList[0]?._id || null;
      setSelectedId(nextSelected);
      setTenancies(
        (tRes.data.tenancies || []).filter(
          (t) => String(t.ownerId?._id || t.ownerId) === String(user?.id)
        )
      );
      if (nextSelected) {
        await loadPortfolio(nextSelected);
      } else {
        setPortfolio(null);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInitial();
  }, []);

  useEffect(() => {
    if (selectedId) {
      loadPortfolio(selectedId);
    }
  }, [selectedId]);

  const copyCode = async (code) => {
    try {
      await navigator.clipboard.writeText(code);
      showToast(`Invite code ${code} copied to clipboard`, 'success');
    } catch {
      showToast('Copy failed; select code manually', 'error');
    }
  };

  const handleCreateInvite = async (unitId) => {
    setBusyId(unitId);
    try {
      const { data } = await axiosClient.post(`/units/${unitId}/invite`);
      setLatestInvite(data.invite);
      showToast(`Invite code ${data.invite.code} generated`, 'success');
      await loadPortfolio(selectedId);
    } catch (err) {
      showToast(err.response?.data?.message || 'Could not generate invite', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const openEditBuilding = () => {
    if (!portfolio?.building) return;
    const b = portfolio.building;
    setBEditForm({
      buildingName: b.buildingName || '',
      street: b.address?.street || '',
      city: b.address?.city || '',
      state: b.address?.state || '',
      pincode: b.address?.pincode || '',
    });
    setEditBuildingModal(true);
  };

  const handleSaveBuildingEdit = async (e) => {
    e.preventDefault();
    setBusyId('edit-bldg');
    try {
      await axiosClient.patch(`/buildings/${selectedId}`, {
        buildingName: bEditForm.buildingName,
        address: {
          street: bEditForm.street,
          city: bEditForm.city,
          state: bEditForm.state,
          pincode: bEditForm.pincode,
        },
      });
      showToast('Building details updated', 'success');
      setEditBuildingModal(false);
      await loadInitial();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to update building', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const openEditUnit = (u) => {
    setEditUnitModal(u);
    setUEditForm({
      unitNumber: u.unitNumber,
      securityDepositAmount: String(u.securityDepositAmount),
      preAgreedCleaningCharge: String(u.preAgreedCleaningCharge),
      maxOccupants: String(u.maxOccupants),
      rooms: JSON.parse(JSON.stringify(u.rooms || [])),
    });
  };

  const handleSaveUnitEdit = async (e) => {
    e.preventDefault();
    if (!editUnitModal) return;
    setBusyId('edit-unit');
    try {
      const payload =
        editUnitModal.occupancyStatus === 'VACANT'
          ? {
              unitNumber: uEditForm.unitNumber,
              securityDepositAmount: Number(uEditForm.securityDepositAmount),
              preAgreedCleaningCharge: Math.min(500, Number(uEditForm.preAgreedCleaningCharge || 0)),
              maxOccupants: Number(uEditForm.maxOccupants || 1),
              rooms: uEditForm.rooms,
            }
          : {
              unitNumber: uEditForm.unitNumber,
              maxOccupants: Number(uEditForm.maxOccupants || 1),
            };

      await axiosClient.patch(`/buildings/${selectedId}/units/${editUnitModal._id}`, payload);
      showToast(`Unit "${uEditForm.unitNumber}" updated`, 'success');
      setEditUnitModal(null);
      await loadPortfolio(selectedId);
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to update unit', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const executeConfirmedAction = async () => {
    const { type, targetId, label } = confirmState;
    setBusyId('confirm');
    try {
      if (type === 'DELETE_BUILDING') {
        await axiosClient.delete(`/buildings/${targetId}`);
        showToast(`Building "${label}" deleted`, 'success');
        setSelectedId(null);
        await loadInitial();
      } else if (type === 'DELETE_UNIT') {
        await axiosClient.delete(`/buildings/${selectedId}/units/${targetId}`);
        showToast(`Unit "${label}" deleted`, 'success');
        await loadPortfolio(selectedId);
      } else if (type === 'REVOKE_INVITE') {
        await axiosClient.delete(`/invites/${targetId}`);
        showToast(`Invite code "${label}" revoked`, 'success');
        if (latestInvite?._id === targetId) setLatestInvite(null);
        await loadPortfolio(selectedId);
      }
      setConfirmState({ isOpen: false });
    } catch (err) {
      showToast(err.response?.data?.message || 'Action failed', 'error');
    } finally {
      setBusyId(null);
    }
  };

  if (loading) return <PageSkeleton />;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F172A]">Owner Portfolio Dashboard</h1>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <VerifiedOwnerBadge status={user?.ownerVerification?.status} />
            <TrustScorePill score={user?.trustScore} isDisputeFlagged={user?.isDisputeFlagged} />
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            to="/owner/kyc"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            <ShieldCheck className="h-4 w-4 text-blue-700" />
            Owner KYC Upload
          </Link>
          <Link
            to="/owner/buildings/setup"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-800"
          >
            <Plus className="h-4 w-4" />
            Add Building / Unit / Template
          </Link>
        </div>
      </div>

      
      <div className="rounded-2xl border border-blue-200/80 bg-blue-50/70 p-4 text-xs text-blue-950">
        <div className="flex items-center gap-2 font-bold">
          <ClipboardList className="h-4 w-4 text-blue-700" />
          <span>Owner Onboarding Workflow</span>
        </div>
        <p className="mt-1 text-blue-900">
          <strong>Step 1:</strong> Add Building → <strong>Step 2:</strong> Add Flat / Unit →{' '}
          <strong>Step 3:</strong> Click <em>Generate 48h Invite Code</em> on any Vacant /
          Onboarding flat and share the <code>SBT-XXXXXX</code> code with your tenant.
        </p>
      </div>

      {latestInvite && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                Active 48-Hour Invite Code Generated
              </p>
              <p className="mt-1 font-mono text-2xl font-extrabold tracking-widest text-slate-900">
                {latestInvite.code}
              </p>
            </div>
            <button
              type="button"
              onClick={() => copyCode(latestInvite.code)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <Copy className="h-3.5 w-3.5" />
              Copy Code
            </button>
          </div>
          <p className="mt-2 text-xs text-emerald-900">
            Slots used: <strong>{latestInvite.usedCount} / {latestInvite.maxUses}</strong> •
            Expires: {new Date(latestInvite.expiresAt).toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-slate-700">
            Ask your tenant to log in, switch to <strong>Tenant Mode</strong>, click{' '}
            <strong>&quot;Join Flat via Invite Code&quot;</strong>, and paste this code.
          </p>
        </div>
      )}

      {buildings.length === 0 ? (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-8 shadow-sm space-y-4">
          <h2 className="text-lg font-bold text-slate-900">3-Step Quick Start for Owners</h2>
          <div className="grid gap-3 sm:grid-cols-3 text-xs">
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="font-bold text-slate-900">1. Register Building</p>
              <p className="mt-1 text-slate-600">Add building name, street address, and pincode.</p>
            </div>
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="font-bold text-slate-900">2. Add Flat &amp; Invite Code</p>
              <p className="mt-1 text-slate-600">Set deposit amount, ₹500 cleaning cap, and generate SBT-XXXXXX.</p>
            </div>
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="font-bold text-slate-900">3. Share Code with Tenant</p>
              <p className="mt-1 text-slate-600">Review tenant deposit proof &amp; room photos to seal Move-In.</p>
            </div>
          </div>
          <Link
            to="/owner/buildings/setup"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-800"
          >
            <Plus className="h-4 w-4" />
            Register Your First Building
          </Link>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {buildings.map((b) => (
            <button
              key={b._id}
              onClick={() => setSelectedId(b._id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                selectedId === b._id
                  ? 'bg-[#0F172A] text-white shadow-sm'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Building2 className="h-4 w-4" />
              {b.buildingName}
            </button>
          ))}
        </div>
      )}

      {portfolio && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {portfolio.building.buildingName}
                </h2>
                <p className="text-xs text-slate-500">
                  {portfolio.building.address?.street}, {portfolio.building.address?.city},{' '}
                  {portfolio.building.address?.state} - {portfolio.building.address?.pincode}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={openEditBuilding}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Edit Building
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setConfirmState({
                      isOpen: true,
                      type: 'DELETE_BUILDING',
                      targetId: portfolio.building._id,
                      label: portfolio.building.buildingName,
                      title: `Delete "${portfolio.building.buildingName}"?`,
                      message:
                        'This deletes the building and any vacant units without rental history. Buildings with active or historical tenancies cannot be deleted.',
                      confirmLabel: 'Delete Building',
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              </div>
            </div>

            <p className="text-sm font-bold text-slate-900">
              {portfolio.summary.occupied} of {portfolio.summary.totalUnits} units occupied •{' '}
              {portfolio.summary.moveoutInProgress} Move-Out in progress •{' '}
              {portfolio.summary.vacant} vacant
            </p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl bg-emerald-50 p-3 text-xs">
                <p className="font-medium text-emerald-700">Occupied</p>
                <p className="text-lg font-extrabold text-emerald-900">
                  {portfolio.summary.occupied}
                </p>
              </div>
              <div className="rounded-xl bg-amber-50 p-3 text-xs">
                <p className="font-medium text-amber-700">Move-Out</p>
                <p className="text-lg font-extrabold text-amber-900">
                  {portfolio.summary.moveoutInProgress}
                </p>
              </div>
              <div className="rounded-xl bg-blue-50 p-3 text-xs">
                <p className="font-medium text-blue-700">Onboarding</p>
                <p className="text-lg font-extrabold text-blue-900">
                  {portfolio.summary.onboarding}
                </p>
              </div>
              <div className="rounded-xl bg-slate-100 p-3 text-xs">
                <p className="font-medium text-slate-600">Vacant</p>
                <p className="text-lg font-extrabold text-slate-900">{portfolio.summary.vacant}</p>
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {portfolio.units.map((u) => (
              <div
                key={u._id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm space-y-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-bold text-slate-900">{u.unitNumber}</h3>
                    <StatusBadge status={u.occupancyStatus} />
                  </div>
                  <p className="mt-2 text-xs text-slate-600">
                    Deposit: ₹{u.securityDepositAmount} • Cleaning Cap: ₹{u.preAgreedCleaningCharge}
                  </p>
                  <p className="text-xs text-slate-500">
                    Max Roommates: {u.maxOccupants} • Rooms Configured: {u.rooms?.length || 0}
                  </p>

                  
                  {u.activeInvites?.length > 0 && (
                    <div className="mt-3 space-y-2">
                      {u.activeInvites.map((inv) => (
                        <div
                          key={inv._id}
                          className="rounded-xl border border-blue-200 bg-blue-50/70 p-2.5 text-xs space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-mono font-bold text-blue-950">{inv.code}</span>
                            <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-blue-800">
                              {inv.usedCount}/{inv.maxUses} joined
                            </span>
                          </div>
                          <p className="text-[10px] text-slate-600">
                            Expires: {new Date(inv.expiresAt).toLocaleString()}
                          </p>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => copyCode(inv.code)}
                              className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-[#0F172A] py-1 text-[11px] font-semibold text-white"
                            >
                              <Copy className="h-3 w-3" />
                              Copy
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmState({
                                  isOpen: true,
                                  type: 'REVOKE_INVITE',
                                  targetId: inv._id,
                                  label: inv.code,
                                  title: `Revoke invite ${inv.code}?`,
                                  message:
                                    'Once revoked, no additional roommates can use this code to join the flat.',
                                  confirmLabel: 'Revoke Code',
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-50"
                            >
                              <Ban className="h-3 w-3" />
                              Revoke
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-2 border-t border-slate-100 pt-3">
                  {u.activeTenancyId && (
                    <Link
                      to={`/tenancies/${u.activeTenancyId}`}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-700 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                    >
                      Open Active Tenancy Workspace
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  )}

                  {['VACANT', 'ONBOARDING'].includes(u.occupancyStatus) && (
                    <button
                      disabled={busyId === u._id}
                      onClick={() => handleCreateInvite(u._id)}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#0F172A] py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                    >
                      {busyId === u._id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <KeyRound className="h-3.5 w-3.5" />
                      )}
                      Generate 48h Invite Code
                    </button>
                  )}

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => openEditUnit(u)}
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl border border-slate-200 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Pencil className="h-3 w-3" />
                      Edit Unit
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmState({
                          isOpen: true,
                          type: 'DELETE_UNIT',
                          targetId: u._id,
                          label: u.unitNumber,
                          title: `Delete "${u.unitNumber}"?`,
                          message:
                            'Only vacant units with zero rental history can be deleted. Any pending invite codes will also be removed.',
                          confirmLabel: 'Delete Unit',
                        })
                      }
                      className="inline-flex items-center justify-center gap-1 rounded-xl border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tenancies.length > 0 && (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">Active &amp; Past Tenancies</h2>
          <div className="mt-3 space-y-2">
            {tenancies.map((t) => (
              <Link
                key={t._id}
                to={`/tenancies/${t._id}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 px-4 py-3 text-sm transition hover:bg-slate-50"
              >
                <div>
                  <p className="font-semibold text-slate-900">
                    {t.buildingId?.buildingName} — {t.unitId?.unitNumber}
                  </p>
                  <p className="text-xs text-slate-500">Roommates: {t.tenants?.length}</p>
                </div>
                <div className="flex items-center gap-3">
                  <StatusBadge status={t.status} />
                  <span className="text-xs font-semibold text-blue-700">Open Workspace →</span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}

      
      {editBuildingModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleSaveBuildingEdit}
            className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Edit Building Details</h3>
              <button
                type="button"
                onClick={() => setEditBuildingModal(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700">Building Name</label>
                <input
                  required
                  value={bEditForm.buildingName}
                  onChange={(e) => setBEditForm({ ...bEditForm, buildingName: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-100 focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700">Street Address</label>
                <input
                  required
                  value={bEditForm.street}
                  onChange={(e) => setBEditForm({ ...bEditForm, street: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-100 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">City</label>
                <input
                  required
                  value={bEditForm.city}
                  onChange={(e) => setBEditForm({ ...bEditForm, city: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-100 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">State</label>
                <input
                  required
                  value={bEditForm.state}
                  onChange={(e) => setBEditForm({ ...bEditForm, state: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-100 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Pincode</label>
                <input
                  required
                  value={bEditForm.pincode}
                  onChange={(e) => setBEditForm({ ...bEditForm, pincode: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-100 focus:outline-none"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditBuildingModal(false)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === 'edit-bldg'}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white"
              >
                {busyId === 'edit-bldg' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Save Building
              </button>
            </div>
          </form>
        </div>
      )}

      
      {editUnitModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleSaveUnitEdit}
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                Edit Flat / Unit ({editUnitModal.occupancyStatus})
              </h3>
              <button
                type="button"
                onClick={() => setEditUnitModal(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {editUnitModal.occupancyStatus !== 'VACANT' && (
              <p className="rounded-xl bg-amber-50 p-2.5 text-xs text-amber-800">
                Unit is currently {editUnitModal.occupancyStatus}. Only Unit Number and Max
                Roommates can be adjusted while a tenancy is active.
              </p>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Flat / Unit Number</label>
                <input
                  required
                  value={uEditForm.unitNumber}
                  onChange={(e) => setUEditForm({ ...uEditForm, unitNumber: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Max Roommates (1-10)</label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  required
                  value={uEditForm.maxOccupants}
                  onChange={(e) => setUEditForm({ ...uEditForm, maxOccupants: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              {editUnitModal.occupancyStatus === 'VACANT' && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Security Deposit (₹)
                    </label>
                    <input
                      type="number"
                      min={0}
                      required
                      value={uEditForm.securityDepositAmount}
                      onChange={(e) =>
                        setUEditForm({ ...uEditForm, securityDepositAmount: e.target.value })
                      }
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Pre-Agreed Cleaning Cap (≤ ₹500)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={500}
                      required
                      value={uEditForm.preAgreedCleaningCharge}
                      onChange={(e) =>
                        setUEditForm({ ...uEditForm, preAgreedCleaningCharge: e.target.value })
                      }
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </>
              )}
            </div>

            {editUnitModal.occupancyStatus === 'VACANT' && (
              <div className="space-y-2 border-t border-slate-100 pt-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800">Room Inventory</span>
                  <button
                    type="button"
                    onClick={() =>
                      setUEditForm({
                        ...uEditForm,
                        rooms: [
                          ...uEditForm.rooms,
                          {
                            roomName: `Room ${uEditForm.rooms.length + 1}`,
                            inventory: [{ itemName: 'Ceiling Fan', quantity: 1, approxAgeYears: 1 }],
                          },
                        ],
                      })
                    }
                    className="rounded-lg border border-slate-300 px-2.5 py-1 text-[11px] font-semibold"
                  >
                    + Add Room
                  </button>
                </div>

                {uEditForm.rooms.map((room, rIdx) => (
                  <div key={rIdx} className="rounded-xl bg-slate-50 p-3 space-y-2 text-xs">
                    <div className="flex items-center gap-2">
                      <input
                        value={room.roomName}
                        onChange={(e) => {
                          const next = [...uEditForm.rooms];
                          next[rIdx].roomName = e.target.value;
                          setUEditForm({ ...uEditForm, rooms: next });
                        }}
                        className="flex-1 rounded-lg border border-slate-300 bg-white px-2 py-1 font-semibold"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const next = uEditForm.rooms.filter((_, i) => i !== rIdx);
                          setUEditForm({ ...uEditForm, rooms: next });
                        }}
                        className="text-rose-600 hover:underline"
                      >
                        Remove Room
                      </button>
                    </div>
                    {room.inventory.map((inv, iIdx) => (
                      <div key={iIdx} className="grid grid-cols-12 gap-1.5 items-center">
                        <input
                          value={inv.itemName}
                          placeholder="Item name"
                          onChange={(e) => {
                            const next = [...uEditForm.rooms];
                            next[rIdx].inventory[iIdx].itemName = e.target.value;
                            setUEditForm({ ...uEditForm, rooms: next });
                          }}
                          className="col-span-6 rounded-lg border border-slate-300 bg-white px-2 py-1"
                        />
                        <input
                          type="number"
                          min={1}
                          value={inv.quantity}
                          onChange={(e) => {
                            const next = [...uEditForm.rooms];
                            next[rIdx].inventory[iIdx].quantity = Number(e.target.value);
                            setUEditForm({ ...uEditForm, rooms: next });
                          }}
                          className="col-span-2 rounded-lg border border-slate-300 bg-white px-2 py-1"
                        />
                        <input
                          type="number"
                          min={0}
                          value={inv.approxAgeYears}
                          onChange={(e) => {
                            const next = [...uEditForm.rooms];
                            next[rIdx].inventory[iIdx].approxAgeYears = Number(e.target.value);
                            setUEditForm({ ...uEditForm, rooms: next });
                          }}
                          className="col-span-2 rounded-lg border border-slate-300 bg-white px-2 py-1"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const next = [...uEditForm.rooms];
                            next[rIdx].inventory = next[rIdx].inventory.filter((_, j) => j !== iIdx);
                            setUEditForm({ ...uEditForm, rooms: next });
                          }}
                          className="col-span-2 text-rose-600"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        const next = [...uEditForm.rooms];
                        next[rIdx].inventory.push({ itemName: '', quantity: 1, approxAgeYears: 0 });
                        setUEditForm({ ...uEditForm, rooms: next });
                      }}
                      className="text-[11px] font-semibold text-blue-700"
                    >
                      + Add Item
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditUnitModal(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === 'edit-unit'}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white"
              >
                {busyId === 'edit-unit' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Save Unit Changes
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        isOpen={confirmState.isOpen}
        title={confirmState.title}
        message={confirmState.message}
        confirmLabel={confirmState.confirmLabel}
        loading={busyId === 'confirm'}
        onConfirm={executeConfirmedAction}
        onClose={() => setConfirmState({ isOpen: false })}
      />
    </div>
  );
}
