import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Loader2, Save, Send } from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useCloudinaryUpload } from '../../hooks/useCloudinaryUpload';
import { useGeolocation } from '../../hooks/useGeolocation';
import RoomChecklistCard from '../../components/inspection/RoomChecklistCard';
import SealCertificateCard from '../../components/inspection/SealCertificateCard';
import StatusBadge from '../../components/common/StatusBadge';
import ConfirmModal from '../../components/common/ConfirmModal';
import { PageSkeleton } from '../../components/common/SkeletonLoader';

export default function MoveInOutInspectionPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const { showToast } = useToast();
  const { uploadFile, uploading } = useCloudinaryUpload();
  const { getCoordinates } = useGeolocation();

  const [inspection, setInspection] = useState(null);
  const [moveInRef, setMoveInRef] = useState({});
  const [tenancyContext, setTenancyContext] = useState(null);
  const [roomDecisions, setRoomDecisions] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmState, setConfirmState] = useState({ isOpen: false });

  const load = async () => {
    try {
      const { data } = await axiosClient.get(`/inspections/${id}`);
      setInspection(data.inspection);
      setMoveInRef(data.moveInReference || {});
      setTenancyContext(data.tenancyContext || null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [id]);

  const handleConditionChange = (itemId, condition) => {
    setInspection((prev) => ({
      ...prev,
      items: prev.items.map((i) => (i.itemId === itemId ? { ...i, condition } : i)),
    }));
  };

  const handleNotesChange = (itemId, tenantNotes) => {
    setInspection((prev) => ({
      ...prev,
      items: prev.items.map((i) => (i.itemId === itemId ? { ...i, tenantNotes } : i)),
    }));
  };

  const handleUploadPhoto = async (itemId, file) => {
    try {
      const [uploaded, photoLocation] = await Promise.all([
        uploadFile(file, 'inspection'),
        getCoordinates(),
      ]);

      const updatedItems = inspection.items.map((item) => {
        if (item.itemId !== itemId) return item;
        return {
          ...item,
          media: [
            ...(item.media || []),
            {
              publicId: uploaded.publicId,
              rawUrl: uploaded.rawUrl,
              sha256Hash: uploaded.sha256Hash,
              photoLocation,
            },
          ],
        };
      });

      const { data } = await axiosClient.patch(`/inspections/${id}/items`, {
        items: updatedItems,
      });
      setInspection(data.inspection);
      showToast('Photo saved with SHA-256 fingerprint', 'success');
    } catch (err) {
      showToast(err.response?.data?.message || 'Photo upload failed', 'error');
    }
  };

  const handleRemovePhoto = async (itemId, mediaIdx) => {
    try {
      const updatedItems = inspection.items.map((item) => {
        if (item.itemId !== itemId) return item;
        return {
          ...item,
          media: (item.media || []).filter((_, i) => i !== mediaIdx),
        };
      });
      const { data } = await axiosClient.patch(`/inspections/${id}/items`, {
        items: updatedItems,
      });
      setInspection(data.inspection);
      showToast('Photo removed from draft', 'info');
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to remove photo', 'error');
    }
  };

  const handleSaveDraft = async () => {
    setSaving(true);
    try {
      const { data } = await axiosClient.patch(`/inspections/${id}/items`, {
        items: inspection.items,
      });
      setInspection(data.inspection);
      showToast('Draft progress saved', 'success');
    } catch (err) {
      showToast(err.response?.data?.message || 'Could not save draft', 'error');
    } finally {
      setSaving(false);
    }
  };

  const executeConfirmedAction = async () => {
    setSaving(true);
    try {
      if (confirmState.type === 'SUBMIT_INSPECTION') {
        await axiosClient.patch(`/inspections/${id}/items`, { items: inspection.items });
        const { data } = await axiosClient.post(`/inspections/${id}/submit`);
        setInspection(data.inspection);
        showToast('Inspection submitted to Owner for room-by-room review', 'success');
      } else if (confirmState.type === 'REVIEW_INSPECTION') {
        const roomNames = [...new Set(inspection.items.map((i) => i.roomName))];
        const reviews = roomNames.map((roomName) => ({
          roomName,
          isApproved: roomDecisions[roomName]?.isApproved !== false,
          rejectionReason: roomDecisions[roomName]?.rejectionReason || '',
        }));
        const { data } = await axiosClient.post(`/inspections/${id}/review`, { reviews });
        setInspection(data.inspection);
        showToast(data.message || 'Review saved', 'success');
      }
      setConfirmState({ isOpen: false });
    } catch (err) {
      showToast(err.response?.data?.message || 'Action failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading || !inspection) return <PageSkeleton />;

  const isOwner = String(tenancyContext?.ownerId) === String(user?.id);
  const editable = !isOwner && ['DRAFT', 'CHANGES_REQUESTED'].includes(inspection.status);
  const rooms = [...new Set(inspection.items.map((i) => i.roomName))];

  const totalItems = inspection.items.length;
  const itemsWithPhotos = inspection.items.filter((i) => (i.media?.length || 0) > 0).length;
  const willApproveAll = rooms.every((r) => roomDecisions[r]?.isApproved !== false);

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold text-[#0F172A]">
              {inspection.type === 'MOVE_IN' ? 'Move-In' : 'Move-Out'} Inspection
            </h1>
            <StatusBadge status={inspection.status} />
          </div>
          {tenancyContext && (
            <p className="mt-1 text-xs text-slate-500">
              {tenancyContext.buildingName} — {tenancyContext.unitNumber} •{' '}
              <strong>
                {itemsWithPhotos} of {totalItems} items have photos
              </strong>
            </p>
          )}
          <Link
            to={`/tenancies/${inspection.tenancyId}`}
            className="mt-1 inline-block text-xs font-semibold text-blue-700 hover:underline"
          >
            ← Back to Tenancy Workspace
          </Link>
        </div>
      </div>

      <SealCertificateCard inspection={inspection} />

      <div className="space-y-4">
        {inspection.items.map((item) => (
          <RoomChecklistCard
            key={item.itemId}
            item={item}
            ghostPhotoUrl={moveInRef[item.itemId]?.media?.[0]?.rawUrl || null}
            editable={
              editable &&
              !(inspection.status === 'CHANGES_REQUESTED' && item.ownerReview?.isApproved)
            }
            onChangeCondition={handleConditionChange}
            onChangeNotes={handleNotesChange}
            onUploadPhoto={handleUploadPhoto}
            onRemovePhoto={handleRemovePhoto}
            uploading={uploading}
          />
        ))}
      </div>

      {editable && (
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            disabled={saving || uploading}
            onClick={handleSaveDraft}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Save Draft Progress
          </button>

          <button
            type="button"
            disabled={saving || uploading}
            onClick={() =>
              setConfirmState({
                isOpen: true,
                type: 'SUBMIT_INSPECTION',
                variant: 'primary',
                title: `Submit ${inspection.type === 'MOVE_IN' ? 'Move-In' : 'Move-Out'} Inspection?`,
                message: `You have added photos for ${itemsWithPhotos} of ${totalItems} items. Once submitted, editing is locked until the Owner completes room-by-room review.`,
                confirmLabel: 'Submit to Owner',
              })
            }
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#1D4ED8] py-3 text-sm font-semibold text-white shadow-sm hover:bg-blue-800 disabled:opacity-60"
          >
            <Send className="h-4 w-4" />
            Submit Inspection to Owner
          </button>
        </div>
      )}

      {isOwner && inspection.status === 'TENANT_SUBMITTED' && (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm space-y-3">
          <h2 className="text-base font-bold text-slate-900">Owner Room-by-Room Review</h2>
          {rooms.map((room) => (
            <div
              key={room}
              className="flex flex-wrap items-center gap-3 rounded-xl bg-slate-50 p-3 text-xs"
            >
              <span className="min-w-[120px] font-bold text-slate-800">{room}</span>
              <select
                value={roomDecisions[room]?.isApproved === false ? 'REJECT' : 'APPROVE'}
                onChange={(e) =>
                  setRoomDecisions({
                    ...roomDecisions,
                    [room]: {
                      ...roomDecisions[room],
                      isApproved: e.target.value === 'APPROVE',
                    },
                  })
                }
                className="rounded-lg border border-slate-300 px-2.5 py-1.5"
              >
                <option value="APPROVE">Approve Room</option>
                <option value="REJECT">Reject &amp; Request Re-capture</option>
              </select>
              {roomDecisions[room]?.isApproved === false && (
                <input
                  type="text"
                  placeholder="Reason for re-capture"
                  onChange={(e) =>
                    setRoomDecisions({
                      ...roomDecisions,
                      [room]: {
                        ...roomDecisions[room],
                        isApproved: false,
                        rejectionReason: e.target.value,
                      },
                    })
                  }
                  className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5"
                />
              )}
            </div>
          ))}
          <button
            type="button"
            disabled={saving}
            onClick={() => {
              if (willApproveAll) {
                setConfirmState({
                  isOpen: true,
                  type: 'REVIEW_INSPECTION',
                  variant: 'primary',
                  title: 'Approve All Rooms & Trigger Immutable Seal?',
                  message:
                    'Approving all rooms queues the BullMQ worker to hash every original photo, generate an immutable SEALED PDF certificate, and email all parties.',
                  confirmLabel: 'Approve & Seal Report',
                });
              } else {
                setConfirmState({
                  isOpen: true,
                  type: 'REVIEW_INSPECTION',
                  variant: 'danger',
                  title: 'Request Re-Capture for Rejected Rooms?',
                  message:
                    'Approved rooms will stay locked, and only rejected rooms will be reopened for the tenant.',
                  confirmLabel: 'Send Re-Capture Request',
                });
              }
            }}
            className="w-full rounded-xl bg-emerald-700 py-3 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
          >
            Submit Room Reviews (All Approved Triggers 3-Way Seal)
          </button>
        </div>
      )}

      <ConfirmModal
        isOpen={confirmState.isOpen}
        title={confirmState.title}
        message={confirmState.message}
        confirmLabel={confirmState.confirmLabel}
        variant={confirmState.variant}
        loading={saving}
        onConfirm={executeConfirmedAction}
        onClose={() => setConfirmState({ isOpen: false })}
      />
    </div>
  );
}
