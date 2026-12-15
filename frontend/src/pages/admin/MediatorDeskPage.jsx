import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { History, Loader2, Maximize2, Scale } from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import FairDeductionMeter from '../../components/inspection/FairDeductionMeter';
import BeforeAfterSlider from '../../components/camera/BeforeAfterSlider';
import EvidenceLightboxModal from '../../components/common/EvidenceLightboxModal';
import StatusBadge from '../../components/common/StatusBadge';
import { PageSkeleton } from '../../components/common/SkeletonLoader';

export default function MediatorDeskPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [tab, setTab] = useState('QUEUE'); // 'QUEUE' | 'HISTORY'
  const [queue, setQueue] = useState([]);
  const [history, setHistory] = useState([]);
  const [decisions, setDecisions] = useState({});
  const [selectedLatestSource, setSelectedLatestSource] = useState({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [lightbox, setLightbox] = useState({ open: false, url: '', title: '', subtitle: '' });

  const load = async () => {
    try {
      const [queueRes, historyRes] = await Promise.all([
        axiosClient.get('/disputes/mediator/queue'),
        axiosClient.get('/disputes/mediator/history'),
      ]);
      setQueue(queueRes.data.disputes || []);
      setHistory(historyRes.data.history || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!user?.id) return;
    load();
  }, [user?.id]);

  const handleResolve = async (disputeId) => {
    const d = decisions[disputeId] || {};
    if (d.amount === undefined || d.amount === '') {
      showToast('Enter the final approved deduction amount (₹0 or above).', 'error');
      return;
    }
    const noteText = String(d.note || '').trim();
    if (noteText.length < 5) {
      showToast('Enter a clear Mediator decision note (min 5 characters).', 'error');
      return;
    }

    setBusyId(disputeId);
    try {
      await axiosClient.patch(`/disputes/${disputeId}/resolve`, {
        finalApprovedDeduction: Number(d.amount),
        mediatorDecisionNote: noteText,
      });
      showToast('Binding settlement published & recorded in Mediator History', 'success');
      await load();
    } catch (err) {
      showToast(err.response?.data?.message || 'Resolution failed', 'error');
    } finally {
      setBusyId(null);
    }
  };

  if (loading) return <PageSkeleton />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#111827]">
            Saboot Mediator Desk
          </h1>
          <p className="mt-1 text-sm text-gray-600">
            Inspect locked Move-In (previous) vs Move-Out / Claim / Counter-Evidence (latest)
            photos via Ghost Overlay and publish binding settlements.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab('QUEUE')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              tab === 'QUEUE'
                ? 'bg-[#111827] text-white'
                : 'border border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
            }`}
          >
            <Scale className="h-3.5 w-3.5" />
            <span>Active Queue ({queue.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('HISTORY')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              tab === 'HISTORY'
                ? 'bg-[#0F766E] text-white'
                : 'border border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            <span>Resolution History ({history.length})</span>
          </button>
        </div>
      </div>

      {tab === 'QUEUE' ? (
        queue.length === 0 ? (
          <div className="sb-card p-8 text-center text-sm text-gray-500">
            No escalated disputes currently waiting in the queue.
          </div>
        ) : (
          <div className="space-y-6">
            {queue.map((d) => {
              const moveInItems = d.evidenceBundle?.moveInInspection?.items || [];
              const moveOutItems = d.evidenceBundle?.moveOutInspection?.items || [];
              const incidents = d.evidenceBundle?.incidents || [];
              const moveInMap = new Map(moveInItems.map((i) => [i.itemId, i]));
              const moveOutMap = new Map(moveOutItems.map((i) => [i.itemId, i]));

              return (
                <div key={d._id} className="sb-card p-6 space-y-5 text-sm">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-gray-100 pb-4">
                    <div>
                      <p className="text-base font-bold text-gray-900">
                        {d.tenancyId?.buildingId?.buildingName} — {d.tenancyId?.unitId?.unitNumber}
                      </p>
                      <p className="text-xs text-gray-600 mt-1">
                        Owner: <strong>{d.tenancyId?.ownerId?.fullName}</strong> (Trust:{' '}
                        {d.tenancyId?.ownerId?.trustScore ?? 100}) • Tenants:{' '}
                        <strong>
                          {(d.tenancyId?.tenants || [])
                            .map((t) => t.userId?.fullName)
                            .filter(Boolean)
                            .join(', ') || 'Tenant'}
                        </strong>
                      </p>
                      <p className="text-xs text-gray-600 mt-0.5">
                        Total Deposit: <strong>₹{d.tenancyId?.unitId?.securityDepositAmount}</strong>{' '}
                        • Pre-agreed Cleaning Cap: <strong>₹{d.preAgreedCleaningCharge}</strong>
                      </p>
                    </div>
                    <Link
                      to={`/tenancies/${d.tenancyId?._id}/disputes`}
                      className="sb-btn-secondary text-xs"
                    >
                      Open Full Tenancy Dispute Page
                    </Link>
                  </div>

                  {/* Direct Visual Evidence + Ghost Overlay Comparison per Disputed Item */}
                  <div className="space-y-5">
                    {d.claimedDeductions.map((c) => {
                      const mIn = moveInMap.get(c.linkedItemId);
                      const mOut = moveOutMap.get(c.linkedItemId);
                      const moveInUrl = mIn?.media?.[0]?.watermarkedUrl || mIn?.media?.[0]?.rawUrl;
                      const moveOutUrl = mOut?.media?.[0]?.watermarkedUrl || mOut?.media?.[0]?.rawUrl;
                      const ownerClaimUrl = c.evidencePhotoUrl || null;
                      const tenantCounterUrl = c.tenantEvidencePhotoUrl || null;

                      const selectorKey = `${d._id}:${c.linkedItemId}`;
                      const chosenSource =
                        selectedLatestSource[selectorKey] ||
                        (moveOutUrl
                          ? 'MOVEOUT'
                          : ownerClaimUrl
                            ? 'OWNER_CLAIM'
                            : 'TENANT_COUNTER');

                      const latestUrl =
                        chosenSource === 'OWNER_CLAIM'
                          ? ownerClaimUrl || moveOutUrl
                          : chosenSource === 'TENANT_COUNTER'
                            ? tenantCounterUrl || moveOutUrl
                            : moveOutUrl || ownerClaimUrl || tenantCounterUrl;

                      const latestLabel =
                        chosenSource === 'OWNER_CLAIM'
                          ? 'Latest: Owner Damage Proof'
                          : chosenSource === 'TENANT_COUNTER'
                            ? 'Latest: Tenant Counter Proof'
                            : 'Latest: Move-Out Sealed';

                      return (
                        <div
                          key={c.linkedItemId}
                          className="rounded-xl border border-gray-200 bg-gray-50/40 p-4 space-y-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <p className="font-bold text-gray-900">
                                {c.itemName || mIn?.itemName || 'Unit Item'} — {c.reason}
                              </p>
                              <p className="text-xs text-gray-600 mt-0.5">
                                Move-In Condition: <strong>{mIn?.condition || 'N/A'}</strong> •
                                Move-Out Condition: <strong>{mOut?.condition || 'N/A'}</strong>
                              </p>
                            </div>
                            <StatusBadge status={c.tenantStatus} />
                          </div>

                          {/* Latest Image Source Selector for Mediator */}
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-semibold text-gray-700">Compare Previous Move-In vs:</span>
                            {moveOutUrl && (
                              <button
                                type="button"
                                onClick={() =>
                                  setSelectedLatestSource((p) => ({
                                    ...p,
                                    [selectorKey]: 'MOVEOUT',
                                  }))
                                }
                                className={`rounded-md px-2.5 py-1 font-semibold ${
                                  chosenSource === 'MOVEOUT'
                                    ? 'bg-[#111827] text-white'
                                    : 'bg-white border border-gray-200 text-gray-700'
                                }`}
                              >
                                Move-Out Photo
                              </button>
                            )}
                            {ownerClaimUrl && (
                              <button
                                type="button"
                                onClick={() =>
                                  setSelectedLatestSource((p) => ({
                                    ...p,
                                    [selectorKey]: 'OWNER_CLAIM',
                                  }))
                                }
                                className={`rounded-md px-2.5 py-1 font-semibold ${
                                  chosenSource === 'OWNER_CLAIM'
                                    ? 'bg-amber-700 text-white'
                                    : 'bg-white border border-gray-200 text-gray-700'
                                }`}
                              >
                                Owner Damage Photo
                              </button>
                            )}
                            {tenantCounterUrl && (
                              <button
                                type="button"
                                onClick={() =>
                                  setSelectedLatestSource((p) => ({
                                    ...p,
                                    [selectorKey]: 'TENANT_COUNTER',
                                  }))
                                }
                                className={`rounded-md px-2.5 py-1 font-semibold ${
                                  chosenSource === 'TENANT_COUNTER'
                                    ? 'bg-sky-700 text-white'
                                    : 'bg-white border border-gray-200 text-gray-700'
                                }`}
                              >
                                Tenant Counter Photo
                              </button>
                            )}
                          </div>

                          <BeforeAfterSlider
                            beforeUrl={moveInUrl}
                            afterUrl={latestUrl}
                            beforeLabel="Previous: Move-In (Sealed)"
                            afterLabel={latestLabel}
                            label={`${c.itemName || 'Item'} — Visual Evidence Comparison`}
                            heightClass="h-64"
                            defaultMode="ghost"
                          />

                          {/* Thumbnail strip of all available evidence photos */}
                          <div className="flex flex-wrap gap-2">
                            {[
                              { url: moveInUrl, tag: 'Move-In Sealed' },
                              { url: moveOutUrl, tag: 'Move-Out Sealed' },
                              { url: ownerClaimUrl, tag: 'Owner Damage Proof' },
                              { url: tenantCounterUrl, tag: 'Tenant Counter Proof' },
                            ]
                              .filter((x) => Boolean(x.url))
                              .map((x, idx) => (
                                <button
                                  key={idx}
                                  type="button"
                                  onClick={() =>
                                    setLightbox({
                                      open: true,
                                      url: x.url,
                                      title: `${x.tag} — ${c.itemName}`,
                                      subtitle: c.reason,
                                    })
                                  }
                                  className="relative overflow-hidden rounded-lg border border-gray-200"
                                >
                                  <img src={x.url} alt={x.tag} className="h-16 w-24 object-cover" />
                                  <span className="absolute inset-x-0 bottom-0 bg-black/75 px-1 py-0.5 text-[10px] font-semibold text-white truncate">
                                    {x.tag}
                                  </span>
                                  <Maximize2 className="absolute right-1 top-1 h-3 w-3 text-white drop-shadow" />
                                </button>
                              ))}
                          </div>

                          {c.tenantCounterNote && (
                            <div className="rounded-lg border border-sky-200 bg-sky-50 p-2.5 text-xs text-sky-950">
                              <strong>Tenant Statement:</strong> {c.tenantCounterNote}
                            </div>
                          )}

                          <FairDeductionMeter
                            fairnessRating={c.fairnessRating}
                            approxAgeYears={mIn?.approxAgeYears || 0}
                            claimedAmount={c.claimedAmount}
                          />
                        </div>
                      );
                    })}
                  </div>

                  {/* Mid-Stay Incidents Evidence Section */}
                  {incidents.length > 0 && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-4 space-y-2">
                      <p className="text-xs font-bold uppercase tracking-wide text-amber-900">
                        Mid-Stay Incident Logs ({incidents.length})
                      </p>
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        {incidents.map((inc) => (
                          <div
                            key={inc._id}
                            className="rounded-lg border border-amber-200 bg-white p-3 text-xs space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-gray-900">{inc.title}</span>
                              <StatusBadge status={inc.acknowledgmentStatus} />
                            </div>
                            <p className="text-gray-600">{inc.description}</p>
                            {inc.mediaUrls?.[0] && (
                              <button
                                type="button"
                                onClick={() =>
                                  setLightbox({
                                    open: true,
                                    url: inc.mediaUrls[0],
                                    title: `Mid-Stay Incident — ${inc.title}`,
                                    subtitle: inc.description,
                                  })
                                }
                                className="overflow-hidden rounded border border-gray-200"
                              >
                                <img
                                  src={inc.mediaUrls[0]}
                                  alt={inc.title}
                                  className="h-14 w-20 object-cover"
                                />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Binding Resolution Inputs */}
                  <div className="grid gap-3 border-t border-gray-100 pt-4 sm:grid-cols-3">
                    <div>
                      <label className="sb-label">Final Approved Deduction (₹)</label>
                      <input
                        type="number"
                        min={0}
                        placeholder="e.g. 1200"
                        value={decisions[d._id]?.amount ?? ''}
                        onChange={(e) =>
                          setDecisions({
                            ...decisions,
                            [d._id]: { ...decisions[d._id], amount: e.target.value },
                          })
                        }
                        className="sb-input"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="sb-label">Mediator Decision Note</label>
                      <input
                        type="text"
                        placeholder="Explain decision referencing Move-In/Out photos and item age"
                        value={decisions[d._id]?.note ?? ''}
                        onChange={(e) =>
                          setDecisions({
                            ...decisions,
                            [d._id]: { ...decisions[d._id], note: e.target.value },
                          })
                        }
                        className="sb-input"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={busyId === d._id}
                      onClick={() => handleResolve(d._id)}
                      className="inline-flex items-center justify-center gap-2 rounded-lg bg-purple-700 py-2.5 text-sm font-semibold text-white hover:bg-purple-800 disabled:opacity-60 sm:col-span-3"
                    >
                      {busyId === d._id && <Loader2 className="h-4 w-4 animate-spin" />}
                      <span>Publish Binding Settlement &amp; Compute Roommate Split</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : history.length === 0 ? (
        <div className="sb-card p-8 text-center text-sm text-gray-500">
          No resolved mediation disputes recorded in history yet.
        </div>
      ) : (
        <div className="space-y-4">
          {history.map((entry) => (
            <div key={entry._id} className="sb-card p-5 space-y-2.5 text-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-gray-900">
                      {entry.metadata?.buildingName || 'Property'} —{' '}
                      {entry.metadata?.unitNumber || 'Unit'}
                    </span>
                    <StatusBadge status={entry.decision || 'RESOLVED'} />
                  </div>
                  <p className="text-xs text-gray-600 mt-1">
                    Resolved by Mediator: <strong>{entry.actorName}</strong> ({entry.actorEmail})
                  </p>
                  <p className="text-xs text-gray-600">
                    Owner: <strong>{entry.metadata?.ownerName || 'Owner'}</strong> • Tenants:{' '}
                    <strong>
                      {(entry.metadata?.tenantNames || []).join(', ') || 'Recorded Tenants'}
                    </strong>
                  </p>
                </div>

                <div className="text-right text-xs text-gray-500">
                  <p>{new Date(entry.createdAt).toLocaleString()}</p>
                  {entry.tenancyId && (
                    <Link
                      to={`/tenancies/${entry.tenancyId}/disputes`}
                      className="mt-1 inline-block font-semibold text-[#0F766E] hover:underline"
                    >
                      View Case Evidence →
                    </Link>
                  )}
                </div>
              </div>

              <div className="grid gap-2 rounded-lg bg-gray-50 p-3 text-xs sm:grid-cols-3">
                <p>
                  Total Claimed: <strong>₹{entry.metadata?.claimedSum ?? 0}</strong>
                </p>
                <p>
                  Binding Approved Deduction:{' '}
                  <strong className="text-[#0F766E]">
                    ₹{entry.metadata?.finalApprovedDeduction ?? 0}
                  </strong>
                </p>
                <p>
                  Security Deposit: <strong>₹{entry.metadata?.securityDepositAmount ?? 0}</strong>
                </p>
              </div>

              {entry.metadata?.mediatorDecisionNote && (
                <p className="text-xs text-gray-700">
                  <strong>Mediator Decision Note:</strong> {entry.metadata.mediatorDecisionNote}
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      <EvidenceLightboxModal
        isOpen={lightbox.open}
        onClose={() => setLightbox({ open: false, url: '', title: '', subtitle: '' })}
        url={lightbox.url}
        title={lightbox.title}
        subtitle={lightbox.subtitle}
      />
    </div>
  );
}
