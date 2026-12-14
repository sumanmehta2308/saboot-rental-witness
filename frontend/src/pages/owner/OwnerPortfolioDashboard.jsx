import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Building2,
  Plus,
  KeyRound,
  ShieldCheck,
  Copy,
  Pencil,
  Trash2,
  Ban,
  RefreshCw,
  ArrowRight,
  Loader2,
  X,
  ClipboardList,
  Archive,
  Clock,
  CheckCircle2,
} from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import VerifiedOwnerBadge from '../../components/common/VerifiedOwnerBadge';
import TrustScorePill from '../../components/common/TrustScorePill';
import StatusBadge from '../../components/common/StatusBadge';
import ConfirmModal from '../../components/common/ConfirmModal';
import { PageSkeleton } from '../../components/common/SkeletonLoader';

function formatCountdown(expiresAt) {
  const diffMs = new Date(expiresAt).getTime() - Date.now();
  if (diffMs <= 0) return 'Expired';
  const totalMins = Math.floor(diffMs / 60000);
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return `${hrs}h ${mins}m remaining`;
}

export default function OwnerPortfolioDashboard() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [buildings, setBuildings] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [portfolio, setPortfolio] = useState(null);
  const [latestInvite, setLatestInvite] = useState(null);
  const [tenancies, setTenancies] = useState([]);
  const [portfolioTab, setPortfolioTab] = useState('ALL'); // ALL | VACANT | ACTIVE | HISTORY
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
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [inviteUnitId, setInviteUnitId] = useState('');

  const loadPortfolio = async (buildingId) => {
    if (!buildingId) {
      setPortfolio(null);
      return;
    }
    try {
      const { data } = await axiosClient.get(`/buildings/${buildingId}/portfolio`);
      setPortfolio(data);
    } catch (err) {
      showToast(err.response?.data?.message || 'Could not load building units', 'error');
    }
  };

  const loadInitial = async (targetBuildingId = selectedId) => {
    if (!user?.id) return;
    try {
      const buildingQuery = targetBuildingId
        ? `/buildings?limit=20&includeFirstPortfolio=true&buildingId=${targetBuildingId}`
        : '/buildings?limit=20&includeFirstPortfolio=true';

      const [bRes, tRes] = await Promise.all([
        axiosClient.get(buildingQuery),
        axiosClient.get('/tenancies?limit=50'),
      ]);
      const bList = bRes.data.buildings || [];
      setBuildings(bList);

      const nextSelected = bList.some((b) => b._id === targetBuildingId)
        ? targetBuildingId
        : bList[0]?._id || null;
      setSelectedId(nextSelected);
      setTenancies(
        (tRes.data.tenancies || []).filter(
          (t) => String(t.ownerId?._id || t.ownerId) === String(user.id)
        )
      );

      if (bRes.data.firstPortfolio) {
        setPortfolio(bRes.data.firstPortfolio);
      } else if (nextSelected) {
        await loadPortfolio(nextSelected);
      } else {
        setPortfolio(null);
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to load owner portfolio', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!user?.id) return;
    loadInitial();
  }, [user?.id]);

  useEffect(() => {
    if (!loading && searchParams.get('invite') === '1') {
      const units = portfolio?.units || [];
      const eligible =
        units.find(
          (u) =>
            u.occupancyStatus !== 'MOVEOUT_IN_PROGRESS' &&
            (u.occupancyStatus !== 'OCCUPIED' ||
              (u.occupiedTenantCount || 0) < (u.maxOccupants || 1))
        ) || units[0];
      setInviteUnitId(eligible?._id || '');
      setInviteModalOpen(true);
      setSearchParams({}, { replace: true });
    }
  }, [loading, searchParams, portfolio?.units?.length]);

  const handleSelectBuilding = async (buildingId) => {
    setSelectedId(buildingId);
    if (String(portfolio?.building?._id) !== String(buildingId)) {
      await loadPortfolio(buildingId);
    }
  };

  const copyCode = async (code) => {
    try {
      await navigator.clipboard.writeText(code);
      showToast(`Invite code ${code} copied to clipboard`, 'success');
    } catch {
      showToast('Copy failed; select code manually', 'error');
    }
  };

  const handleCreateInvite = async (unitId, regenerate = false) => {
    setBusyId(unitId);
    try {
      const { data } = await axiosClient.post(`/units/${unitId}/invite`, { regenerate });
      setLatestInvite(data.invite);
      showToast(
        regenerate
          ? `New invite code ${data.invite.code} generated`
          : `Invite code ${data.invite.code} generated`,
        'success'
      );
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
      await loadInitial(selectedId);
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
        await loadInitial(null);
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

  const activeTenancies = tenancies.filter((t) => t.status !== 'SETTLED_CLOSED');
  const pastTenancies = tenancies.filter((t) => t.status === 'SETTLED_CLOSED');

  const filteredUnits = (portfolio?.units || []).filter((u) => {
    if (portfolioTab === 'VACANT') return u.occupancyStatus === 'VACANT';
    if (portfolioTab === 'ACTIVE') return u.occupancyStatus !== 'VACANT';
    return true;
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#111827]">
            Owner Portfolio Dashboard
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <VerifiedOwnerBadge status={user?.ownerVerification?.status} />
            <TrustScorePill score={user?.trustScore} isDisputeFlagged={user?.isDisputeFlagged} />
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link to="/owner/kyc" className="sb-btn-secondary">
            <ShieldCheck className="h-4 w-4 text-[#0F766E]" />
            <span>Owner KYC</span>
          </Link>
          <button
            type="button"
            onClick={() => {
              const units = portfolio?.units || [];
              const eligible =
                units.find(
                  (u) =>
                    u.occupancyStatus !== 'MOVEOUT_IN_PROGRESS' &&
                    (u.occupancyStatus !== 'OCCUPIED' ||
                      (u.occupiedTenantCount || 0) < (u.maxOccupants || 1))
                ) || units[0];
              setInviteUnitId(eligible?._id || '');
              setInviteModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#111827] px-3.5 py-2 text-sm font-semibold text-white hover:bg-gray-800"
          >
            <KeyRound className="h-4 w-4" />
            <span>Generate Invite Code</span>
          </button>
          <Link to="/owner/buildings/setup?tab=register" className="sb-btn-secondary">
            <Building2 className="h-4 w-4" />
            <span>Register Building</span>
          </Link>
          <Link to="/owner/buildings/setup?tab=units" className="sb-btn-primary">
            <Plus className="h-4 w-4" />
            <span>Add Unit / Template</span>
          </Link>
        </div>
      </div>

      {/* Compact Interactive 3-Step Workflow Strip */}
      <div className="grid gap-2.5 sm:grid-cols-3">
        {[
          {
            step: 1,
            done: buildings.length > 0,
            title: 'Register Property',
            hint: buildings.length > 0 ? `${buildings.length} building active` : 'Add your building',
            to: '/owner/buildings/setup?tab=register',
          },
          {
            step: 2,
            done: (portfolio?.units?.length || 0) > 0,
            title: 'Add Flats & Templates',
            hint:
              (portfolio?.units?.length || 0) > 0
                ? `${portfolio.units.length} unit(s) configured`
                : 'Set deposit & inventory',
            to: '/owner/buildings/setup?tab=units',
          },
          {
            step: 3,
            done: activeTenancies.length > 0,
            title: 'Invite & Seal Move-In',
            hint:
              activeTenancies.length > 0
                ? `${activeTenancies.length} active tenancy`
                : 'Generate code on vacant flat',
            to: activeTenancies[0] ? `/tenancies/${activeTenancies[0]._id}` : null,
          },
        ].map((item) => {
          const inner = (
            <div
              className={`flex items-center gap-3 rounded-xl border p-3 transition ${
                item.done
                  ? 'border-emerald-200 bg-emerald-50/50'
                  : 'border-gray-200 bg-white hover:border-teal-300'
              }`}
            >
              <div
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                  item.done ? 'bg-emerald-600 text-white' : 'bg-[#0F766E] text-white'
                }`}
              >
                {item.done ? <CheckCircle2 className="h-4 w-4" /> : item.step}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-gray-900">{item.title}</p>
                <p className="truncate text-[11px] text-gray-600">{item.hint}</p>
              </div>
            </div>
          );

          return item.to ? (
            <Link key={item.step} to={item.to}>
              {inner}
            </Link>
          ) : (
            <div key={item.step}>{inner}</div>
          );
        })}
      </div>

      {latestInvite && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 shadow-xs space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                  48-Hour Invite Code Generated
                </p>
                <StatusBadge status="ACTIVE" />
              </div>
              <p className="mt-1 font-mono text-xl font-extrabold tracking-widest text-gray-900">
                {latestInvite.code}
              </p>
            </div>
            <button
              type="button"
              onClick={() => copyCode(latestInvite.code)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#111827] px-3.5 py-2 text-sm font-semibold text-white hover:bg-gray-800"
            >
              <Copy className="h-4 w-4" />
              <span>Copy Code</span>
            </button>
          </div>
          <p className="text-sm text-emerald-900">
            Slots used: <strong>{latestInvite.usedCount} / {latestInvite.maxUses}</strong> •{' '}
            {formatCountdown(latestInvite.expiresAt)} (Expires:{' '}
            {new Date(latestInvite.expiresAt).toLocaleString()})
          </p>
        </div>
      )}

      {buildings.length === 0 ? (
        <div className="sb-card p-6 space-y-4">
          <h2 className="font-display text-lg font-bold text-gray-900">
            Register Your First Building
          </h2>
          <div className="grid gap-3 sm:grid-cols-3 text-sm">
            <div className="rounded-xl bg-gray-50 p-3.5 border border-gray-200">
              <p className="font-bold text-gray-900">1. Register Building</p>
              <p className="mt-1 text-gray-600">Add building name, street address, and pincode.</p>
            </div>
            <div className="rounded-xl bg-gray-50 p-3.5 border border-gray-200">
              <p className="font-bold text-gray-900">2. Add Flat &amp; Invite Code</p>
              <p className="mt-1 text-gray-600">
                Set deposit amount, ₹500 cleaning cap, and generate SBT-XXXXXX.
              </p>
            </div>
            <div className="rounded-xl bg-gray-50 p-3.5 border border-gray-200">
              <p className="font-bold text-gray-900">3. Share Code with Tenant</p>
              <p className="mt-1 text-gray-600">
                Review tenant deposit proof &amp; room photos to seal Move-In.
              </p>
            </div>
          </div>
          <Link to="/owner/buildings/setup?tab=register" className="sb-btn-primary">
            <Plus className="h-4 w-4" />
            <span>Register Your First Building</span>
          </Link>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {buildings.map((b) => (
            <button
              key={b._id}
              onClick={() => handleSelectBuilding(b._id)}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition ${
                selectedId === b._id
                  ? 'bg-[#111827] text-white shadow-xs'
                  : 'border border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
              }`}
            >
              <Building2 className="h-4 w-4" />
              <span>{b.buildingName}</span>
            </button>
          ))}
        </div>
      )}

      {portfolio && (
        <div className="space-y-4">
          <div className="sb-card p-5 space-y-3.5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-gray-900">
                  {portfolio.building.buildingName}
                </h2>
                <p className="mt-0.5 text-sm text-gray-600">
                  {portfolio.building.address?.street}, {portfolio.building.address?.city},{' '}
                  {portfolio.building.address?.state} - {portfolio.building.address?.pincode}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={openEditBuilding} className="sb-btn-secondary px-3 py-1.5">
                  <Pencil className="h-3.5 w-3.5" />
                  <span>Edit Building</span>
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
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-sm font-semibold text-rose-700 hover:bg-rose-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl bg-emerald-50 p-3 border border-emerald-100">
                <p className="text-xs font-semibold text-emerald-800">Occupied</p>
                <p className="mt-0.5 font-display text-xl font-extrabold text-emerald-950">
                  {portfolio.summary.occupied}
                </p>
              </div>
              <div className="rounded-xl bg-amber-50 p-3 border border-amber-100">
                <p className="text-xs font-semibold text-amber-800">Move-Out Pending</p>
                <p className="mt-0.5 font-display text-xl font-extrabold text-amber-950">
                  {portfolio.summary.moveoutInProgress}
                </p>
              </div>
              <div className="rounded-xl bg-sky-50 p-3 border border-sky-100">
                <p className="text-xs font-semibold text-sky-800">Onboarding</p>
                <p className="mt-0.5 font-display text-xl font-extrabold text-sky-950">
                  {portfolio.summary.onboarding}
                </p>
              </div>
              <div className="rounded-xl bg-gray-100 p-3 border border-gray-200">
                <p className="text-xs font-semibold text-gray-700">Vacant</p>
                <p className="mt-0.5 font-display text-xl font-extrabold text-gray-900">
                  {portfolio.summary.vacant}
                </p>
              </div>
            </div>

            {/* Portfolio Filter Tabs */}
            <div className="flex flex-wrap gap-2 border-t border-gray-100 pt-3">
              {[
                { key: 'ALL', label: `All Units (${portfolio.units.length})` },
                { key: 'VACANT', label: `Vacant Units (${portfolio.summary.vacant})` },
                {
                  key: 'ACTIVE',
                  label: `Active & Pending (${
                    portfolio.summary.occupied +
                    portfolio.summary.onboarding +
                    portfolio.summary.moveoutInProgress
                  })`,
                },
                { key: 'HISTORY', label: `Move-Out History (${pastTenancies.length})` },
              ].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setPortfolioTab(t.key)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    portfolioTab === t.key
                      ? 'bg-[#0F766E] text-white'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {portfolioTab === 'HISTORY' ? (
            <div className="sb-card p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Archive className="h-4 w-4 text-gray-700" />
                <h3 className="text-base font-bold text-gray-900">
                  Archived Past Tenancies (Read-Only)
                </h3>
              </div>
              {pastTenancies.length === 0 ? (
                <p className="rounded-xl bg-gray-50 p-4 text-center text-sm text-gray-500">
                  No completed Move-Out settlements yet. Settled tenancies appear here once all
                  roommate refunds are verified.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {pastTenancies.map((t) => (
                    <Link
                      key={t._id}
                      to={`/tenancies/${t._id}`}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-gray-200 px-4 py-3 text-sm hover:bg-gray-50"
                    >
                      <div>
                        <p className="font-bold text-gray-900">
                          {t.buildingId?.buildingName} — {t.unitId?.unitNumber}
                        </p>
                        <p className="text-xs text-gray-500">
                          Roommates: {t.tenants?.length} • Closed:{' '}
                          {new Date(t.updatedAt).toLocaleDateString()}
                        </p>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <StatusBadge status={t.status} />
                        <span className="text-xs font-semibold text-[#0F766E]">View Archive →</span>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          ) : filteredUnits.length === 0 ? (
            <div className="sb-card p-6 text-center text-sm text-gray-600 space-y-3">
              <p>
                {portfolioTab === 'VACANT'
                  ? 'No vacant units right now.'
                  : portfolioTab === 'ACTIVE'
                    ? 'No occupied or onboarding units in this building yet.'
                    : 'No flats added to this building yet.'}
              </p>
              <Link to="/owner/buildings/setup?tab=units" className="sb-btn-primary">
                <Plus className="h-4 w-4" />
                <span>Add Unit / Template</span>
              </Link>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredUnits.map((u) => (
                <div key={u._id} className="sb-card flex flex-col justify-between p-4 space-y-3">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-base font-bold text-gray-900">{u.unitNumber}</h3>
                      <StatusBadge status={u.occupancyStatus} />
                    </div>
                    <p className="mt-2 text-sm text-gray-700">
                      Deposit: <strong>₹{u.securityDepositAmount}</strong> • Cleaning Cap: ₹
                      {u.preAgreedCleaningCharge}
                    </p>
                    <p className="mt-0.5 text-xs text-gray-500">
                      Max Roommates: {u.maxOccupants} • Rooms Configured: {u.rooms?.length || 0}
                    </p>

                    {u.activeInvites?.length > 0 && (
                      <div className="mt-3 space-y-2">
                        {u.activeInvites.map((inv) => {
                          const expired = inv.isExpired || new Date(inv.expiresAt) <= new Date();
                          return (
                            <div
                              key={inv._id}
                              className={`rounded-xl border p-3 space-y-2 ${
                                expired
                                  ? 'border-rose-200 bg-rose-50/70'
                                  : 'border-teal-200 bg-teal-50/70'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono text-sm font-bold text-gray-900">
                                  {inv.code}
                                </span>
                                <StatusBadge status={expired ? 'EXPIRED' : 'ACTIVE'} />
                              </div>
                              <div className="flex items-center justify-between text-xs text-gray-600">
                                <span className="inline-flex items-center gap-1">
                                  <Clock className="h-3 w-3" />
                                  {formatCountdown(inv.expiresAt)}
                                </span>
                                <span className="font-semibold">
                                  {inv.usedCount}/{inv.maxUses} joined
                                </span>
                              </div>
                              <p className="text-[11px] text-gray-500">
                                {expired ? 'Expired' : 'Valid until'}:{' '}
                                {new Date(inv.expiresAt).toLocaleString()}
                              </p>
                              <div className="flex items-center gap-1.5">
                                {!expired ? (
                                  <button
                                    type="button"
                                    onClick={() => copyCode(inv.code)}
                                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-[#111827] py-1.5 text-xs font-semibold text-white hover:bg-gray-800"
                                  >
                                    <Copy className="h-3 w-3" />
                                    <span>Copy</span>
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={busyId === u._id}
                                    onClick={() => handleCreateInvite(u._id, true)}
                                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-[#0F766E] py-1.5 text-xs font-semibold text-white hover:bg-[#115E59]"
                                  >
                                    <RefreshCw className="h-3 w-3" />
                                    <span>Regenerate Code</span>
                                  </button>
                                )}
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
                                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                                >
                                  <Ban className="h-3 w-3" />
                                  <span>Revoke</span>
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2 border-t border-gray-100 pt-3">
                    {u.activeTenancyId && (
                      <Link
                        to={`/tenancies/${u.activeTenancyId}`}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-700 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
                      >
                        <span>Open Active Workspace</span>
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                    )}

                    {u.occupancyStatus !== 'MOVEOUT_IN_PROGRESS' &&
                      (u.occupancyStatus !== 'OCCUPIED' ||
                        (u.occupiedTenantCount || 0) < (u.maxOccupants || 1)) && (
                        <button
                          disabled={busyId === u._id}
                          onClick={() => handleCreateInvite(u._id, false)}
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#111827] py-2 text-sm font-semibold text-white hover:bg-gray-800 disabled:opacity-60"
                        >
                          {busyId === u._id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <KeyRound className="h-4 w-4" />
                          )}
                          <span>
                            {u.activeInvites?.length > 0
                              ? 'Generate Another Invite Code'
                              : 'Generate Invite Code'}
                          </span>
                        </button>
                      )}

                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => openEditUnit(u)}
                        className="sb-btn-secondary flex-1 py-1.5"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>Edit Unit</span>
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
                        className="inline-flex items-center justify-center rounded-lg border border-rose-200 px-3 py-1.5 text-sm font-semibold text-rose-700 hover:bg-rose-50"
                        aria-label={`Delete ${u.unitNumber}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTenancies.length > 0 && portfolioTab !== 'HISTORY' && (
        <div className="sb-card p-5">
          <h2 className="font-display text-base font-bold text-gray-900">Active Tenancies</h2>
          <div className="mt-3 space-y-2">
            {activeTenancies.map((t) => (
              <Link
                key={t._id}
                to={`/tenancies/${t._id}`}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-200 px-4 py-3 text-sm transition hover:bg-gray-50"
              >
                <div>
                  <p className="font-bold text-gray-900">
                    {t.buildingId?.buildingName} — {t.unitId?.unitNumber}
                  </p>
                  <p className="text-xs text-gray-500">Roommates: {t.tenants?.length}</p>
                </div>
                <div className="flex items-center gap-2.5">
                  <StatusBadge status={t.status} />
                  <span className="text-xs font-semibold text-[#0F766E]">Open Workspace →</span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}

      {editBuildingModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 p-4 backdrop-blur-xs">
          <form onSubmit={handleSaveBuildingEdit} className="sb-card w-full max-w-lg p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-gray-900">Edit Building Details</h3>
              <button
                type="button"
                onClick={() => setEditBuildingModal(false)}
                className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="sb-label">Building Name</label>
                <input
                  required
                  value={bEditForm.buildingName}
                  onChange={(e) => setBEditForm({ ...bEditForm, buildingName: e.target.value })}
                  className="sb-input"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="sb-label">Street Address</label>
                <input
                  required
                  value={bEditForm.street}
                  onChange={(e) => setBEditForm({ ...bEditForm, street: e.target.value })}
                  className="sb-input"
                />
              </div>
              <div>
                <label className="sb-label">City</label>
                <input
                  required
                  value={bEditForm.city}
                  onChange={(e) => setBEditForm({ ...bEditForm, city: e.target.value })}
                  className="sb-input"
                />
              </div>
              <div>
                <label className="sb-label">State</label>
                <input
                  required
                  value={bEditForm.state}
                  onChange={(e) => setBEditForm({ ...bEditForm, state: e.target.value })}
                  className="sb-input"
                />
              </div>
              <div>
                <label className="sb-label">Pincode</label>
                <input
                  required
                  value={bEditForm.pincode}
                  onChange={(e) => setBEditForm({ ...bEditForm, pincode: e.target.value })}
                  className="sb-input"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditBuildingModal(false)}
                className="sb-btn-secondary"
              >
                Cancel
              </button>
              <button type="submit" disabled={busyId === 'edit-bldg'} className="sb-btn-primary">
                {busyId === 'edit-bldg' && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Save Building</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {editUnitModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleSaveUnitEdit}
            className="sb-card max-h-[90vh] w-full max-w-xl overflow-y-auto p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-gray-900">
                Edit Flat / Unit ({editUnitModal.occupancyStatus})
              </h3>
              <button
                type="button"
                onClick={() => setEditUnitModal(null)}
                className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {editUnitModal.occupancyStatus !== 'VACANT' && (
              <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
                Unit is currently {editUnitModal.occupancyStatus}. Only Unit Number and Max
                Roommates can be adjusted while a tenancy is active.
              </p>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="sb-label">Flat / Unit Number</label>
                <input
                  required
                  value={uEditForm.unitNumber}
                  onChange={(e) => setUEditForm({ ...uEditForm, unitNumber: e.target.value })}
                  className="sb-input"
                />
              </div>
              <div>
                <label className="sb-label">Max Roommates (1-10)</label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  required
                  value={uEditForm.maxOccupants}
                  onChange={(e) => setUEditForm({ ...uEditForm, maxOccupants: e.target.value })}
                  className="sb-input"
                />
              </div>

              {editUnitModal.occupancyStatus === 'VACANT' && (
                <>
                  <div>
                    <label className="sb-label">Security Deposit (₹)</label>
                    <input
                      type="number"
                      min={0}
                      required
                      value={uEditForm.securityDepositAmount}
                      onChange={(e) =>
                        setUEditForm({ ...uEditForm, securityDepositAmount: e.target.value })
                      }
                      className="sb-input"
                    />
                  </div>
                  <div>
                    <label className="sb-label">Pre-Agreed Cleaning Cap (≤ ₹500)</label>
                    <input
                      type="number"
                      min={0}
                      max={500}
                      required
                      value={uEditForm.preAgreedCleaningCharge}
                      onChange={(e) =>
                        setUEditForm({ ...uEditForm, preAgreedCleaningCharge: e.target.value })
                      }
                      className="sb-input"
                    />
                  </div>
                </>
              )}
            </div>

            {editUnitModal.occupancyStatus === 'VACANT' && (
              <div className="space-y-2.5 border-t border-gray-100 pt-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-gray-800">Room Inventory</span>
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
                    className="rounded-lg border border-gray-300 px-2.5 py-1 text-xs font-semibold hover:bg-gray-50"
                  >
                    + Add Room
                  </button>
                </div>

                {uEditForm.rooms.map((room, rIdx) => (
                  <div key={rIdx} className="rounded-xl bg-gray-50 p-3 space-y-2 text-sm border border-gray-200">
                    <div className="flex items-center gap-2">
                      <input
                        value={room.roomName}
                        onChange={(e) => {
                          const next = [...uEditForm.rooms];
                          next[rIdx].roomName = e.target.value;
                          setUEditForm({ ...uEditForm, rooms: next });
                        }}
                        className="flex-1 rounded-lg border border-gray-300 bg-white px-2.5 py-1 font-semibold"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const next = uEditForm.rooms.filter((_, i) => i !== rIdx);
                          setUEditForm({ ...uEditForm, rooms: next });
                        }}
                        className="text-xs font-semibold text-rose-600 hover:underline"
                      >
                        Remove Room
                      </button>
                    </div>
                    {room.inventory.map((inv, iIdx) => (
                      <div key={iIdx} className="grid grid-cols-12 gap-2 items-center">
                        <input
                          value={inv.itemName}
                          placeholder="Item name"
                          onChange={(e) => {
                            const next = [...uEditForm.rooms];
                            next[rIdx].inventory[iIdx].itemName = e.target.value;
                            setUEditForm({ ...uEditForm, rooms: next });
                          }}
                          className="col-span-6 rounded-lg border border-gray-300 bg-white px-2 py-1 text-sm"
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
                          className="col-span-2 rounded-lg border border-gray-300 bg-white px-2 py-1 text-sm"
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
                          className="col-span-2 rounded-lg border border-gray-300 bg-white px-2 py-1 text-sm"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const next = [...uEditForm.rooms];
                            next[rIdx].inventory = next[rIdx].inventory.filter((_, j) => j !== iIdx);
                            setUEditForm({ ...uEditForm, rooms: next });
                          }}
                          className="col-span-2 text-rose-600 font-bold"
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
                      className="text-xs font-semibold text-[#0F766E] hover:underline"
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
                className="sb-btn-secondary"
              >
                Cancel
              </button>
              <button type="submit" disabled={busyId === 'edit-unit'} className="sb-btn-primary">
                {busyId === 'edit-unit' && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Save Unit Changes</span>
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

      {inviteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 p-4 backdrop-blur-xs">
          <div className="sb-card w-full max-w-lg p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="h-5 w-5 text-[#0F766E]" />
                <h3 className="text-base font-bold text-gray-900">
                  Generate 48-Hour Tenant Invite Code
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setInviteModalOpen(false)}
                className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {buildings.length === 0 ? (
              <div className="space-y-3 text-sm">
                <p className="rounded-xl bg-teal-50 p-3.5 text-teal-950">
                  Register a Building and add at least one Flat/Unit first so your 48-hour invite
                  code (`SBT-XXXXXX`) links directly to that flat.
                </p>
                <Link
                  to="/owner/buildings/setup?tab=register"
                  onClick={() => setInviteModalOpen(false)}
                  className="sb-btn-primary w-full py-2.5"
                >
                  <Plus className="h-4 w-4" />
                  <span>Step 1: Register Your First Building</span>
                </Link>
              </div>
            ) : !portfolio?.units?.length ? (
              <div className="space-y-3 text-sm">
                <p className="rounded-xl bg-teal-50 p-3.5 text-teal-950">
                  Building selected ({portfolio?.building?.buildingName || buildings[0]?.buildingName}
                  ), but it has no Flats/Units yet. Add a flat first to generate its 48h Tenant
                  Invite Code.
                </p>
                <Link
                  to="/owner/buildings/setup?tab=units"
                  onClick={() => setInviteModalOpen(false)}
                  className="sb-btn-primary w-full py-2.5"
                >
                  <Plus className="h-4 w-4" />
                  <span>Step 2: Add Flat / Unit Now</span>
                </Link>
              </div>
            ) : (
              <>
                <div className="space-y-3 text-sm">
              {buildings.length > 1 && (
                <div>
                  <label className="sb-label">Building</label>
                  <select
                    value={selectedId || ''}
                    onChange={async (e) => {
                      await handleSelectBuilding(e.target.value);
                      setInviteUnitId('');
                    }}
                    className="sb-input"
                  >
                    {buildings.map((b) => (
                      <option key={b._id} value={b._id}>
                        {b.buildingName}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="sb-label">Select Flat / Unit</label>
                <select
                  value={inviteUnitId || portfolio.units[0]?._id || ''}
                  onChange={(e) => setInviteUnitId(e.target.value)}
                  className="sb-input"
                >
                  {portfolio.units.map((u) => (
                    <option key={u._id} value={u._id}>
                      {u.unitNumber} ({u.occupancyStatus} • {u.occupiedTenantCount || 0}/
                      {u.maxOccupants} tenants)
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {(() => {
              const targetUnit =
                portfolio.units.find((u) => u._id === inviteUnitId) || portfolio.units[0];
              if (!targetUnit) return null;
              const isBlocked =
                targetUnit.occupancyStatus === 'MOVEOUT_IN_PROGRESS' ||
                (targetUnit.occupancyStatus === 'OCCUPIED' &&
                  (targetUnit.occupiedTenantCount || 0) >= (targetUnit.maxOccupants || 1));

              return (
                <div className="space-y-3">
                  {targetUnit.activeInvites?.length > 0 && (
                    <div className="max-h-40 overflow-y-auto space-y-2 rounded-xl border border-gray-200 bg-gray-50 p-3">
                      <p className="text-xs font-bold uppercase tracking-wider text-gray-500">
                        Active Codes for {targetUnit.unitNumber}
                      </p>
                      {targetUnit.activeInvites.map((inv) => {
                        const expired = inv.isExpired || new Date(inv.expiresAt) <= new Date();
                        return (
                          <div
                            key={inv._id}
                            className="flex items-center justify-between gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs"
                          >
                            <div>
                              <span className="font-mono text-sm font-bold text-gray-900">
                                {inv.code}
                              </span>
                              <span className="ml-2 text-gray-500">
                                {inv.usedCount}/{inv.maxUses} joined •{' '}
                                {formatCountdown(inv.expiresAt)}
                              </span>
                            </div>
                            {!expired && (
                              <button
                                type="button"
                                onClick={() => copyCode(inv.code)}
                                className="inline-flex items-center gap-1 rounded bg-[#111827] px-2.5 py-1 font-semibold text-white hover:bg-gray-800"
                              >
                                <Copy className="h-3 w-3" />
                                <span>Copy</span>
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {isBlocked ? (
                    <p className="rounded-xl bg-amber-50 p-3 text-xs font-medium text-amber-900">
                      This unit is already at full capacity ({targetUnit.occupiedTenantCount}/
                      {targetUnit.maxOccupants} tenants). Increase Max Roommates via Edit Unit or
                      complete Move-Out to generate new invite codes.
                    </p>
                  ) : (
                    <button
                      type="button"
                      disabled={busyId === targetUnit._id}
                      onClick={() => handleCreateInvite(targetUnit._id, false)}
                      className="sb-btn-primary w-full py-2.5"
                    >
                      {busyId === targetUnit._id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <KeyRound className="h-4 w-4" />
                      )}
                      <span>
                        {targetUnit.activeInvites?.length > 0
                          ? `Generate New Code for Another Tenant (${targetUnit.unitNumber})`
                          : `Generate 48h Invite Code (${targetUnit.unitNumber})`}
                      </span>
                    </button>
                  )}
                </div>
              );
            })()}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
