import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Building2,
  Copy,
  KeyRound,
  Loader2,
  Plus,
  Trash2,
  ClipboardList,
  AlertCircle,
  Home,
  Layers,
} from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import StatusBadge from '../../components/common/StatusBadge';
import ConfirmModal from '../../components/common/ConfirmModal';
import { PageSkeleton } from '../../components/common/SkeletonLoader';

export default function BuildingSetupPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const { showToast } = useToast();

  const initialTabParam = searchParams.get('tab');

  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState(
    initialTabParam === 'register' || initialTabParam === 'templates' ? initialTabParam : 'units'
  );
  const [buildings, setBuildings] = useState([]);
  const [selectedBuildingId, setSelectedBuildingId] = useState('');
  const [buildingUnits, setBuildingUnits] = useState([]);
  const [generatedInvite, setGeneratedInvite] = useState(null);
  const [busyKey, setBusyKey] = useState(null);
  const [buildingError, setBuildingError] = useState(null);
  const [confirmState, setConfirmState] = useState({ isOpen: false });

  const [bForm, setBForm] = useState({
    buildingName: '',
    street: '',
    city: '',
    state: '',
    pincode: '',
    lat: '',
    lng: '',
  });

  const [uForm, setUForm] = useState({
    unitNumber: '',
    securityDepositAmount: '',
    preAgreedCleaningCharge: '',
    maxOccupants: '',
  });

  const [templateName, setTemplateName] = useState('');
  const [rooms, setRooms] = useState([
    {
      roomName: '',
      inventory: [{ itemName: '', quantity: 1, approxAgeYears: 0 }],
    },
  ]);

  const loadBuildings = async () => {
    try {
      const { data } = await axiosClient.get('/buildings?limit=20');
      const list = data.buildings || [];
      setBuildings(list);
      if (list.length > 0) {
        setSelectedBuildingId((prev) => (prev && list.some((b) => b._id === prev) ? prev : list[0]._id));
        if (!initialTabParam) {
          setActiveTab('units');
        }
      } else {
        setActiveTab('register');
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to load your buildings', 'error');
    } finally {
      setLoading(false);
    }
  };

  const loadPortfolioUnits = async (buildingId) => {
    if (!buildingId) {
      setBuildingUnits([]);
      return;
    }
    try {
      const { data } = await axiosClient.get(`/buildings/${buildingId}/portfolio`);
      setBuildingUnits(data.units || []);
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to load flats for selected building', 'error');
    }
  };

  useEffect(() => {
    if (!user?.id) return;
    loadBuildings();
  }, [user?.id]);

  useEffect(() => {
    if (selectedBuildingId) {
      loadPortfolioUnits(selectedBuildingId);
    }
  }, [selectedBuildingId]);

  const switchTab = (tab) => {
    setActiveTab(tab);
    setSearchParams({ tab }, { replace: true });
    setBuildingError(null);
  };

  const selectedBuilding = buildings.find((b) => b._id === selectedBuildingId);

  const handleCreateBuilding = async (e) => {
    e.preventDefault();
    setBusyKey('create-bldg');
    setBuildingError(null);
    try {
      const { data } = await axiosClient.post('/buildings', {
        buildingName: bForm.buildingName,
        address: {
          street: bForm.street,
          city: bForm.city,
          state: bForm.state,
          pincode: bForm.pincode,
        },
        location:
          bForm.lat && bForm.lng ? { lat: Number(bForm.lat), lng: Number(bForm.lng) } : undefined,
      });
      showToast(`Building "${data.building.buildingName}" created`, 'success');
      setSelectedBuildingId(data.building._id);
      setBForm({
        buildingName: '',
        street: '',
        city: '',
        state: '',
        pincode: '',
        lat: '',
        lng: '',
      });
      await loadBuildings();
      switchTab('units');
    } catch (err) {
      const msg =
        err.response?.data?.message ||
        'Could not create building. Check if this property is already registered.';
      setBuildingError(msg);
      showToast(msg, 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleCreateUnit = async (e) => {
    e.preventDefault();
    if (!selectedBuildingId) return;
    setBusyKey('create-unit');
    try {
      await axiosClient.post(`/buildings/${selectedBuildingId}/units`, {
        unitNumber: uForm.unitNumber,
        securityDepositAmount: Number(uForm.securityDepositAmount),
        preAgreedCleaningCharge: Math.min(
          500,
          Math.max(0, Number(uForm.preAgreedCleaningCharge || 0))
        ),
        maxOccupants: Number(uForm.maxOccupants || 1),
      });
      showToast(`Unit "${uForm.unitNumber}" added`, 'success');
      setUForm({
        unitNumber: '',
        securityDepositAmount: '',
        preAgreedCleaningCharge: '',
        maxOccupants: '',
      });
      await loadPortfolioUnits(selectedBuildingId);
    } catch (err) {
      showToast(err.response?.data?.message || 'Could not create unit', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleGenerateInvite = async (unitId, regenerate = false) => {
    setBusyKey(`inv-${unitId}`);
    try {
      const { data } = await axiosClient.post(`/units/${unitId}/invite`, { regenerate });
      setGeneratedInvite(data.invite);
      showToast(`Invite code ${data.invite.code} generated`, 'success');
      await loadPortfolioUnits(selectedBuildingId);
    } catch (err) {
      showToast(err.response?.data?.message || 'Could not generate invite', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const copyCode = async (code) => {
    try {
      await navigator.clipboard.writeText(code);
      showToast(`Copied ${code}`, 'success');
    } catch {
      showToast('Copy failed', 'error');
    }
  };

  const handleSaveAndApplyTemplate = async (e) => {
    e.preventDefault();
    if (!selectedBuildingId) return;
    const cleanedRooms = rooms
      .filter((r) => r.roomName.trim())
      .map((r) => ({
        roomName: r.roomName.trim(),
        inventory: r.inventory
          .filter((inv) => inv.itemName.trim())
          .map((inv) => ({
            itemName: inv.itemName.trim(),
            quantity: Math.max(1, Number(inv.quantity || 1)),
            approxAgeYears: Math.max(0, Number(inv.approxAgeYears || 0)),
          })),
      }));

    if (!templateName.trim() || cleanedRooms.length === 0) {
      showToast('Enter a template name and at least one room', 'error');
      return;
    }

    setBusyKey('tpl');
    try {
      const { data: tplRes } = await axiosClient.post(`/buildings/${selectedBuildingId}/templates`, {
        templateName: templateName.trim(),
        rooms: cleanedRooms,
      });
      const latestTpl = tplRes.roomTemplates[tplRes.roomTemplates.length - 1];
      const { data: applyRes } = await axiosClient.post(
        `/buildings/${selectedBuildingId}/apply-template`,
        { templateId: latestTpl._id }
      );
      showToast(applyRes.message, 'success');
      setTemplateName('');
      await Promise.all([loadBuildings(), loadPortfolioUnits(selectedBuildingId)]);
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to apply template', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleConfirmDelete = async () => {
    setBusyKey('confirm');
    try {
      if (confirmState.type === 'DELETE_UNIT') {
        await axiosClient.delete(`/buildings/${selectedBuildingId}/units/${confirmState.targetId}`);
        showToast(`Unit "${confirmState.label}" deleted`, 'success');
        await loadPortfolioUnits(selectedBuildingId);
      } else if (confirmState.type === 'DELETE_TEMPLATE') {
        await axiosClient.delete(
          `/buildings/${selectedBuildingId}/templates/${confirmState.targetId}`
        );
        showToast(`Template "${confirmState.label}" deleted`, 'success');
        await loadBuildings();
      } else if (confirmState.type === 'REVOKE_INVITE') {
        await axiosClient.delete(`/invites/${confirmState.targetId}`);
        showToast(`Invite code "${confirmState.label}" revoked`, 'success');
        if (generatedInvite?._id === confirmState.targetId) setGeneratedInvite(null);
        await loadPortfolioUnits(selectedBuildingId);
      }
      setConfirmState({ isOpen: false });
    } catch (err) {
      showToast(err.response?.data?.message || 'Delete failed', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  if (loading) return <PageSkeleton />;

  return (
    <div className="max-w-4xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#111827]">
            Property, Flats &amp; Inventory Setup
          </h1>
          <p className="mt-0.5 text-sm text-gray-600">
            {buildings.length > 0
              ? `Managing ${buildings.length} registered building(s)`
              : 'Register your first building to begin adding flats and invite codes.'}
          </p>
        </div>
        <button
          onClick={() => navigate('/owner/portfolio')}
          className="text-sm font-semibold text-[#0F766E] hover:underline"
        >
          ← Back to Portfolio
        </button>
      </div>

      {/* Decoupled Mode Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-gray-200 pb-3">
        {buildings.length > 0 && (
          <>
            <button
              type="button"
              onClick={() => switchTab('units')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-semibold transition ${
                activeTab === 'units'
                  ? 'bg-[#0F766E] text-white shadow-xs'
                  : 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-50'
              }`}
            >
              <Home className="h-4 w-4" />
              <span>Add Flats / Units</span>
            </button>
            <button
              type="button"
              onClick={() => switchTab('templates')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-semibold transition ${
                activeTab === 'templates'
                  ? 'bg-[#0F766E] text-white shadow-xs'
                  : 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-50'
              }`}
            >
              <Layers className="h-4 w-4" />
              <span>Add Building Unit Template</span>
            </button>
          </>
        )}
        <button
          type="button"
          onClick={() => switchTab('register')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-semibold transition ${
            activeTab === 'register'
              ? 'bg-[#111827] text-white shadow-xs'
              : 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-50'
          }`}
        >
          <Building2 className="h-4 w-4" />
          <span>{buildings.length === 0 ? 'Register First Building' : 'Register New Building'}</span>
        </button>
      </div>

      {generatedInvite && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 shadow-xs space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold uppercase text-emerald-800">
                48-Hour Invite Code Ready
              </p>
              <p className="font-mono text-xl font-extrabold tracking-widest text-gray-900">
                {generatedInvite.code}
              </p>
            </div>
            <button
              type="button"
              onClick={() => copyCode(generatedInvite.code)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#111827] px-3.5 py-2 text-sm font-semibold text-white"
            >
              <Copy className="h-4 w-4" />
              <span>Copy Code</span>
            </button>
          </div>
          <p className="text-sm text-emerald-900">
            Slots: {generatedInvite.usedCount} / {generatedInvite.maxUses} • Expires:{' '}
            {new Date(generatedInvite.expiresAt).toLocaleString()}
          </p>
        </div>
      )}

      {/* TAB 1: Register Building */}
      {activeTab === 'register' && (
        <form onSubmit={handleCreateBuilding} className="sb-card p-5 space-y-4">
          {buildings.length === 0 && (
            <div className="rounded-xl border border-teal-200 bg-teal-50/70 p-3.5 text-sm text-teal-950">
              <div className="flex items-center gap-2 font-bold">
                <ClipboardList className="h-4 w-4 text-[#0F766E]" />
                <span>Step 1: Register Your First Building</span>
              </div>
              <p className="mt-1 text-teal-900">
                Once registered, you will immediately proceed to adding flats, room templates, and
                tenant invite codes.
              </p>
            </div>
          )}

          <h2 className="font-display text-lg font-bold text-gray-900">
            {buildings.length === 0 ? 'Register Your First Building' : 'Register Another Building'}
          </h2>

          {buildingError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800 space-y-2">
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <p>{buildingError}</p>
              </div>
              {buildings.length > 0 && (
                <button
                  type="button"
                  onClick={() => switchTab('units')}
                  className="rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-gray-900 ring-1 ring-rose-300 hover:bg-gray-50"
                >
                  Select Existing Building to Add Units / Templates →
                </button>
              )}
            </div>
          )}

          <div className="grid gap-3.5 sm:grid-cols-2">
            <div>
              <label className="sb-label">Building Name</label>
              <input
                required
                placeholder="e.g. Shanti Residency"
                value={bForm.buildingName}
                onChange={(e) => setBForm({ ...bForm, buildingName: e.target.value })}
                className="sb-input"
              />
            </div>
            <div>
              <label className="sb-label">Street Address</label>
              <input
                required
                placeholder="e.g. 12th Main, Koramangala"
                value={bForm.street}
                onChange={(e) => setBForm({ ...bForm, street: e.target.value })}
                className="sb-input"
              />
            </div>
            <div>
              <label className="sb-label">City</label>
              <input
                required
                placeholder="e.g. Bengaluru"
                value={bForm.city}
                onChange={(e) => setBForm({ ...bForm, city: e.target.value })}
                className="sb-input"
              />
            </div>
            <div>
              <label className="sb-label">State</label>
              <input
                required
                placeholder="e.g. Karnataka"
                value={bForm.state}
                onChange={(e) => setBForm({ ...bForm, state: e.target.value })}
                className="sb-input"
              />
            </div>
            <div>
              <label className="sb-label">Pincode</label>
              <input
                required
                placeholder="e.g. 560034"
                value={bForm.pincode}
                onChange={(e) => setBForm({ ...bForm, pincode: e.target.value })}
                className="sb-input"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="sb-label">Latitude (optional)</label>
                <input
                  placeholder="e.g. 12.9352"
                  value={bForm.lat}
                  onChange={(e) => setBForm({ ...bForm, lat: e.target.value })}
                  className="sb-input"
                />
              </div>
              <div>
                <label className="sb-label">Longitude (optional)</label>
                <input
                  placeholder="e.g. 77.6245"
                  value={bForm.lng}
                  onChange={(e) => setBForm({ ...bForm, lng: e.target.value })}
                  className="sb-input"
                />
              </div>
            </div>
          </div>
          <button
            type="submit"
            disabled={busyKey === 'create-bldg'}
            className="inline-flex items-center gap-2 rounded-lg bg-[#111827] px-4 py-2 text-sm font-semibold text-white hover:bg-gray-800 disabled:opacity-60"
          >
            {busyKey === 'create-bldg' && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>Create Building</span>
          </button>
        </form>
      )}

      {/* TAB 2: Add Flats / Units */}
      {activeTab === 'units' && buildings.length > 0 && (
        <div className="sb-card p-5 space-y-5">
          <form onSubmit={handleCreateUnit} className="space-y-4">
            <h2 className="font-display text-lg font-bold text-gray-900">Add Flats / Units</h2>
            <div>
              <label className="sb-label">Select Building</label>
              <select
                value={selectedBuildingId}
                onChange={(e) => setSelectedBuildingId(e.target.value)}
                className="sb-input"
              >
                {buildings.map((b) => (
                  <option key={b._id} value={b._id}>
                    {b.buildingName} ({b.address.city})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="sb-label">Flat / Unit Number</label>
                <input
                  required
                  placeholder="e.g. Flat 101"
                  value={uForm.unitNumber}
                  onChange={(e) => setUForm({ ...uForm, unitNumber: e.target.value })}
                  className="sb-input"
                />
              </div>
              <div>
                <label className="sb-label">Security Deposit (₹)</label>
                <input
                  type="number"
                  min={0}
                  required
                  placeholder="e.g. 25000"
                  value={uForm.securityDepositAmount}
                  onChange={(e) => setUForm({ ...uForm, securityDepositAmount: e.target.value })}
                  className="sb-input"
                />
              </div>
              <div>
                <label className="sb-label">Cleaning Charge Cap (₹)</label>
                <input
                  type="number"
                  max={500}
                  min={0}
                  required
                  placeholder="0 to 500"
                  value={uForm.preAgreedCleaningCharge}
                  onChange={(e) =>
                    setUForm({ ...uForm, preAgreedCleaningCharge: e.target.value })
                  }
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
                  placeholder="e.g. 2"
                  value={uForm.maxOccupants}
                  onChange={(e) => setUForm({ ...uForm, maxOccupants: e.target.value })}
                  className="sb-input"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={busyKey === 'create-unit'}
              className="sb-btn-primary"
            >
              {busyKey === 'create-unit' && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>Add Flat / Unit</span>
            </button>
          </form>

          {buildingUnits.length > 0 && (
            <div className="border-t border-gray-100 pt-4 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-gray-600">
                Units in {selectedBuilding?.buildingName}
              </h3>
              <div className="grid gap-3 sm:grid-cols-2">
                {buildingUnits.map((u) => (
                  <div
                    key={u._id}
                    className="rounded-xl border border-gray-200 bg-gray-50 p-3.5 text-sm space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-gray-900">{u.unitNumber}</span>
                      <StatusBadge status={u.occupancyStatus} />
                    </div>
                    <p className="text-gray-600 text-xs">
                      Deposit: ₹{u.securityDepositAmount} • Cleaning Cap: ₹
                      {u.preAgreedCleaningCharge} • Max Roommates: {u.maxOccupants}
                    </p>

                    {u.activeInvites?.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        {u.activeInvites.map((inv) => {
                          const expired = inv.isExpired || new Date(inv.expiresAt) <= new Date();
                          return (
                            <div
                              key={inv._id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-teal-200 bg-white px-2.5 py-1.5 text-xs"
                            >
                              <div className="flex items-center gap-2">
                                <span className="font-mono font-bold text-gray-900">{inv.code}</span>
                                <span className="text-gray-500">
                                  ({inv.usedCount}/{inv.maxUses})
                                </span>
                                {expired && <StatusBadge status="EXPIRED" />}
                              </div>
                              <div className="flex items-center gap-1.5">
                                {!expired ? (
                                  <button
                                    type="button"
                                    onClick={() => copyCode(inv.code)}
                                    className="rounded bg-[#111827] px-2 py-0.5 font-semibold text-white hover:bg-gray-800"
                                  >
                                    Copy
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => handleGenerateInvite(u._id, true)}
                                    className="rounded bg-[#0F766E] px-2 py-0.5 font-semibold text-white hover:bg-[#115E59]"
                                  >
                                    Regenerate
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
                                        'Once revoked, no tenant can use this invite code to join.',
                                      confirmLabel: 'Revoke Code',
                                    })
                                  }
                                  className="rounded border border-rose-200 px-2 py-0.5 font-semibold text-rose-700 hover:bg-rose-50"
                                >
                                  Revoke
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <div className="flex items-center gap-2">
                      {(u.occupancyStatus !== 'MOVEOUT_IN_PROGRESS' &&
                        (u.occupancyStatus !== 'OCCUPIED' ||
                          (u.occupiedTenantCount || 0) < (u.maxOccupants || 1))) && (
                        <button
                          type="button"
                          disabled={busyKey === `inv-${u._id}`}
                          onClick={() => handleGenerateInvite(u._id, false)}
                          className="sb-btn-primary flex-1 py-1.5"
                        >
                          {busyKey === `inv-${u._id}` ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <KeyRound className="h-4 w-4" />
                          )}
                          <span>
                            {u.activeInvites?.length > 0
                              ? 'Generate Another Code'
                              : 'Generate Invite Code'}
                          </span>
                        </button>
                      )}
                      {u.occupancyStatus === 'VACANT' && (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmState({
                              isOpen: true,
                              type: 'DELETE_UNIT',
                              targetId: u._id,
                              label: u.unitNumber,
                              title: `Delete "${u.unitNumber}"?`,
                              message: 'Only vacant units with no tenancy history can be deleted.',
                              confirmLabel: 'Delete Unit',
                            })
                          }
                          className="rounded-lg border border-rose-200 bg-white p-2 text-rose-700 hover:bg-rose-50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Add Building Unit Template */}
      {activeTab === 'templates' && buildings.length > 0 && (
        <form onSubmit={handleSaveAndApplyTemplate} className="sb-card p-5 space-y-4">
          <div>
            <h2 className="font-display text-lg font-bold text-gray-900">
              Add Building Unit Template
            </h2>
            <p className="mt-0.5 text-sm text-gray-600">
              Apply a room &amp; appliance checklist across all vacant units in the selected
              building in one click.
            </p>
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2">
            <div>
              <label className="sb-label">Select Target Building</label>
              <select
                value={selectedBuildingId}
                onChange={(e) => setSelectedBuildingId(e.target.value)}
                className="sb-input"
              >
                {buildings.map((b) => (
                  <option key={b._id} value={b._id}>
                    {b.buildingName} ({b.address.city})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="sb-label">Template Name</label>
              <input
                required
                placeholder="e.g. Standard 2BHK Furnished"
                value={templateName}
                onChange={(e) => setTemplateName(e.target.value)}
                className="sb-input"
              />
            </div>
          </div>

          <div className="space-y-3 text-sm">
            {rooms.map((room, rIdx) => (
              <div key={rIdx} className="rounded-xl border border-gray-200 bg-gray-50 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex-1 min-w-[200px]">
                    <label className="block text-xs font-semibold text-gray-600">Room Name</label>
                    <input
                      required
                      placeholder="e.g. Bedroom 1"
                      value={room.roomName}
                      onChange={(e) => {
                        const next = [...rooms];
                        next[rIdx].roomName = e.target.value;
                        setRooms(next);
                      }}
                      className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm font-semibold"
                    />
                  </div>
                  {rooms.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setRooms(rooms.filter((_, i) => i !== rIdx))}
                      className="mt-5 text-xs font-semibold text-rose-600 hover:underline"
                    >
                      Remove Room
                    </button>
                  )}
                </div>

                {room.inventory.map((inv, iIdx) => (
                  <div key={iIdx} className="grid grid-cols-12 gap-2 items-end">
                    <div className="col-span-6">
                      <label className="block text-xs font-semibold text-gray-600">Item Name</label>
                      <input
                        required
                        placeholder="e.g. Split AC"
                        value={inv.itemName}
                        onChange={(e) => {
                          const next = [...rooms];
                          next[rIdx].inventory[iIdx].itemName = e.target.value;
                          setRooms(next);
                        }}
                        className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-sm"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-xs font-semibold text-gray-600">Qty</label>
                      <input
                        type="number"
                        min={1}
                        required
                        value={inv.quantity}
                        onChange={(e) => {
                          const next = [...rooms];
                          next[rIdx].inventory[iIdx].quantity = e.target.value;
                          setRooms(next);
                        }}
                        className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-2 py-1.5 text-sm"
                      />
                    </div>
                    <div className="col-span-3">
                      <label className="block text-xs font-semibold text-gray-600">Age (yrs)</label>
                      <input
                        type="number"
                        min={0}
                        required
                        value={inv.approxAgeYears}
                        onChange={(e) => {
                          const next = [...rooms];
                          next[rIdx].inventory[iIdx].approxAgeYears = e.target.value;
                          setRooms(next);
                        }}
                        className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-2 py-1.5 text-sm"
                      />
                    </div>
                    <div className="col-span-1 text-right">
                      {room.inventory.length > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            const next = [...rooms];
                            next[rIdx].inventory = next[rIdx].inventory.filter((_, j) => j !== iIdx);
                            setRooms(next);
                          }}
                          className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 font-bold"
                        >
                          ×
                        </button>
                      )}
                    </div>
                  </div>
                ))}

                <button
                  type="button"
                  onClick={() => {
                    const next = [...rooms];
                    next[rIdx].inventory.push({ itemName: '', quantity: 1, approxAgeYears: 0 });
                    setRooms(next);
                  }}
                  className="text-xs font-semibold text-[#0F766E] hover:underline"
                >
                  + Add Item to Room
                </button>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                setRooms([
                  ...rooms,
                  { roomName: '', inventory: [{ itemName: '', quantity: 1, approxAgeYears: 0 }] },
                ])
              }
              className="sb-btn-secondary"
            >
              <Plus className="h-4 w-4" />
              <span>Add Room</span>
            </button>
            <button type="submit" disabled={busyKey === 'tpl'} className="sb-btn-primary">
              {busyKey === 'tpl' && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>Save &amp; Apply Template to Vacant Units</span>
            </button>
          </div>

          {selectedBuilding?.roomTemplates?.length > 0 && (
            <div className="border-t border-gray-100 pt-3 space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-gray-600">
                Saved Templates for {selectedBuilding.buildingName}
              </p>
              {selectedBuilding.roomTemplates.map((tpl) => (
                <div
                  key={tpl._id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-gray-200 px-3.5 py-2 text-sm"
                >
                  <span className="font-semibold text-gray-800">
                    {tpl.templateName} ({tpl.rooms?.length || 0} rooms)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmState({
                        isOpen: true,
                        type: 'DELETE_TEMPLATE',
                        targetId: tpl._id,
                        label: tpl.templateName,
                        title: `Delete template "${tpl.templateName}"?`,
                        message: 'Deleting a saved template will not alter existing configured units.',
                        confirmLabel: 'Delete Template',
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </form>
      )}

      <ConfirmModal
        isOpen={confirmState.isOpen}
        title={confirmState.title}
        message={confirmState.message}
        confirmLabel={confirmState.confirmLabel}
        loading={busyKey === 'confirm'}
        onConfirm={handleConfirmDelete}
        onClose={() => setConfirmState({ isOpen: false })}
      />
    </div>
  );
}
