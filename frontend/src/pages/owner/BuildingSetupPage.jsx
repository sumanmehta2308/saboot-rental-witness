import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Copy, KeyRound, Loader2, Plus, Trash2, ClipboardList } from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import { useToast } from '../../context/ToastContext';
import StatusBadge from '../../components/common/StatusBadge';
import ConfirmModal from '../../components/common/ConfirmModal';

export default function BuildingSetupPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [buildings, setBuildings] = useState([]);
  const [selectedBuildingId, setSelectedBuildingId] = useState('');
  const [buildingUnits, setBuildingUnits] = useState([]);
  const [generatedInvite, setGeneratedInvite] = useState(null);
  const [busyKey, setBusyKey] = useState(null);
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
    const { data } = await axiosClient.get('/buildings?limit=20');
    const list = data.buildings || [];
    setBuildings(list);
    if (list[0] && !selectedBuildingId) {
      setSelectedBuildingId(list[0]._id);
    }
  };

  const loadPortfolioUnits = async (buildingId) => {
    if (!buildingId) {
      setBuildingUnits([]);
      return;
    }
    const { data } = await axiosClient.get(`/buildings/${buildingId}/portfolio`);
    setBuildingUnits(data.units || []);
  };

  useEffect(() => {
    loadBuildings();
  }, []);

  useEffect(() => {
    loadPortfolioUnits(selectedBuildingId);
  }, [selectedBuildingId]);

  const selectedBuilding = buildings.find((b) => b._id === selectedBuildingId);

  const handleCreateBuilding = async (e) => {
    e.preventDefault();
    setBusyKey('create-bldg');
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
    } catch (err) {
      showToast(err.response?.data?.message || 'Could not create building', 'error');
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

  const handleGenerateInvite = async (unitId) => {
    setBusyKey(`inv-${unitId}`);
    try {
      const { data } = await axiosClient.post(`/units/${unitId}/invite`);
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
      }
      setConfirmState({ isOpen: false });
    } catch (err) {
      showToast(err.response?.data?.message || 'Delete failed', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold text-[#0F172A]">
          Building, Flats &amp; Inventory Setup
        </h1>
        <button
          onClick={() => navigate('/owner/portfolio')}
          className="text-xs font-semibold text-blue-700 hover:underline"
        >
          ← Back to Portfolio
        </button>
      </div>

      
      <div className="rounded-2xl border border-blue-200/80 bg-blue-50/70 p-4 text-xs text-blue-950">
        <div className="flex items-center gap-2 font-bold">
          <ClipboardList className="h-4 w-4 text-blue-700" />
          <span>Setup Checklist</span>
        </div>
        <p className="mt-1 text-blue-900">
          Step 1: Add Building → Step 2: Add Flat/Unit → Step 3: Click{' '}
          <strong>Generate 48h Invite Code</strong> on any Vacant/Onboarding flat and share the{' '}
          <code>SBT-XXXXXX</code> code with your tenant.
        </p>
      </div>

      {generatedInvite && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 shadow-sm space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold uppercase text-emerald-800">
                48-Hour Invite Code Ready
              </p>
              <p className="font-mono text-2xl font-extrabold tracking-widest text-slate-900">
                {generatedInvite.code}
              </p>
            </div>
            <button
              type="button"
              onClick={() => copyCode(generatedInvite.code)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white"
            >
              <Copy className="h-3.5 w-3.5" />
              Copy Code
            </button>
          </div>
          <p className="text-xs text-emerald-900">
            Slots: {generatedInvite.usedCount} / {generatedInvite.maxUses} • Expires:{' '}
            {new Date(generatedInvite.expiresAt).toLocaleString()}
          </p>
          <p className="text-xs text-slate-700">
            Ask your tenant to log in, switch to <strong>Tenant Mode</strong>, click{' '}
            <strong>&quot;Join Flat via Invite Code&quot;</strong>, and paste this code.
          </p>
        </div>
      )}

      
      <form
        onSubmit={handleCreateBuilding}
        className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm space-y-4"
      >
        <h2 className="text-base font-bold text-slate-900">1. Register Building</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-slate-700">Building Name</label>
            <input
              required
              placeholder="e.g. Shanti Residency"
              value={bForm.buildingName}
              onChange={(e) => setBForm({ ...bForm, buildingName: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-100 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Street Address</label>
            <input
              required
              placeholder="e.g. 12th Main, Koramangala"
              value={bForm.street}
              onChange={(e) => setBForm({ ...bForm, street: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-100 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">City</label>
            <input
              required
              placeholder="e.g. Bengaluru"
              value={bForm.city}
              onChange={(e) => setBForm({ ...bForm, city: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-100 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">State</label>
            <input
              required
              placeholder="e.g. Karnataka"
              value={bForm.state}
              onChange={(e) => setBForm({ ...bForm, state: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-100 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Pincode</label>
            <input
              required
              placeholder="e.g. 560034"
              value={bForm.pincode}
              onChange={(e) => setBForm({ ...bForm, pincode: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-100 focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Latitude (optional)
              </label>
              <input
                placeholder="e.g. 12.9352"
                value={bForm.lat}
                onChange={(e) => setBForm({ ...bForm, lat: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-100 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Longitude (optional)
              </label>
              <input
                placeholder="e.g. 77.6245"
                value={bForm.lng}
                onChange={(e) => setBForm({ ...bForm, lng: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-100 focus:outline-none"
              />
            </div>
          </div>
        </div>
        <button
          type="submit"
          disabled={busyKey === 'create-bldg'}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F172A] px-5 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
        >
          {busyKey === 'create-bldg' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          Create Building
        </button>
      </form>

      
      {buildings.length > 0 && (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm space-y-5">
          <form onSubmit={handleCreateUnit} className="space-y-4">
            <h2 className="text-base font-bold text-slate-900">2. Add Flats / Units</h2>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Select Building
              </label>
              <select
                value={selectedBuildingId}
                onChange={(e) => setSelectedBuildingId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-100 focus:outline-none"
              >
                {buildings.map((b) => (
                  <option key={b._id} value={b._id}>
                    {b.buildingName} ({b.address.city})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Flat / Unit Number
                </label>
                <input
                  required
                  placeholder="e.g. Flat 101"
                  value={uForm.unitNumber}
                  onChange={(e) => setUForm({ ...uForm, unitNumber: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-100 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Security Deposit (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  placeholder="e.g. 25000"
                  value={uForm.securityDepositAmount}
                  onChange={(e) => setUForm({ ...uForm, securityDepositAmount: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-100 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Pre-Agreed Cleaning Cap (₹)
                </label>
                <input
                  type="number"
                  max={500}
                  min={0}
                  placeholder="0 to 500 (optional)"
                  value={uForm.preAgreedCleaningCharge}
                  onChange={(e) =>
                    setUForm({ ...uForm, preAgreedCleaningCharge: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-100 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Max Roommates (1-10)
                </label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  required
                  placeholder="e.g. 2"
                  value={uForm.maxOccupants}
                  onChange={(e) => setUForm({ ...uForm, maxOccupants: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-100 focus:outline-none"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={busyKey === 'create-unit'}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F172A] px-5 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {busyKey === 'create-unit' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Add Unit
            </button>
          </form>

          {buildingUnits.length > 0 && (
            <div className="border-t border-slate-100 pt-4 space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Units in {selectedBuilding?.buildingName}
              </h3>
              <div className="grid gap-3 sm:grid-cols-2">
                {buildingUnits.map((u) => (
                  <div
                    key={u._id}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900">{u.unitNumber}</span>
                      <StatusBadge status={u.occupancyStatus} />
                    </div>
                    <p className="text-slate-600">
                      Deposit: ₹{u.securityDepositAmount} • Cleaning Cap: ₹
                      {u.preAgreedCleaningCharge} • Max Roommates: {u.maxOccupants}
                    </p>
                    <div className="flex items-center gap-2">
                      {['VACANT', 'ONBOARDING'].includes(u.occupancyStatus) && (
                        <button
                          type="button"
                          disabled={busyKey === `inv-${u._id}`}
                          onClick={() => handleGenerateInvite(u._id)}
                          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#1D4ED8] py-1.5 font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
                        >
                          {busyKey === `inv-${u._id}` ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <KeyRound className="h-3.5 w-3.5" />
                          )}
                          Generate 48h Invite Code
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
                              message:
                                'Only vacant units with no tenancy history can be deleted.',
                              confirmLabel: 'Delete Unit',
                            })
                          }
                          className="rounded-lg border border-rose-200 bg-white p-1.5 text-rose-700 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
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

      
      {buildings.length > 0 && (
        <form
          onSubmit={handleSaveAndApplyTemplate}
          className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm space-y-4"
        >
          <h2 className="text-base font-bold text-slate-900">
            3. Customizable Room &amp; Inventory Template
          </h2>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Template Name</label>
            <input
              required
              placeholder="e.g. Standard 2BHK Furnished"
              value={templateName}
              onChange={(e) => setTemplateName(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-100 focus:outline-none"
            />
          </div>

          <div className="space-y-3 text-xs">
            {rooms.map((room, rIdx) => (
              <div key={rIdx} className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex-1 min-w-[180px]">
                    <label className="block text-[11px] font-semibold text-slate-600">
                      Room Name
                    </label>
                    <input
                      required
                      placeholder="e.g. Bedroom 1"
                      value={room.roomName}
                      onChange={(e) => {
                        const next = [...rooms];
                        next[rIdx].roomName = e.target.value;
                        setRooms(next);
                      }}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
                    />
                  </div>
                  {rooms.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setRooms(rooms.filter((_, i) => i !== rIdx))}
                      className="mt-4 text-xs font-semibold text-rose-600 hover:underline"
                    >
                      Remove Room
                    </button>
                  )}
                </div>

                {room.inventory.map((inv, iIdx) => (
                  <div key={iIdx} className="grid grid-cols-12 gap-2 items-end">
                    <div className="col-span-6">
                      <label className="block text-[10px] font-semibold text-slate-500">
                        Item Name
                      </label>
                      <input
                        required
                        placeholder="e.g. Split AC"
                        value={inv.itemName}
                        onChange={(e) => {
                          const next = [...rooms];
                          next[rIdx].inventory[iIdx].itemName = e.target.value;
                          setRooms(next);
                        }}
                        className="mt-0.5 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-[10px] font-semibold text-slate-500">Qty</label>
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
                        className="mt-0.5 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5"
                      />
                    </div>
                    <div className="col-span-3">
                      <label className="block text-[10px] font-semibold text-slate-500">
                        Age (yrs)
                      </label>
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
                        className="mt-0.5 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5"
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
                          className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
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
                  className="text-[11px] font-semibold text-blue-700 hover:underline"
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
              className="inline-flex items-center gap-1 rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Room
            </button>
            <button
              type="submit"
              disabled={busyKey === 'tpl'}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
            >
              {busyKey === 'tpl' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Save &amp; Apply Template to All Vacant Units
            </button>
          </div>

          
          {selectedBuilding?.roomTemplates?.length > 0 && (
            <div className="border-t border-slate-100 pt-4 space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Saved Templates for {selectedBuilding.buildingName}
              </p>
              {selectedBuilding.roomTemplates.map((tpl) => (
                <div
                  key={tpl._id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 px-3.5 py-2 text-xs"
                >
                  <span className="font-semibold text-slate-800">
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
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-50"
                  >
                    <Trash2 className="h-3 w-3" />
                    Delete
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
