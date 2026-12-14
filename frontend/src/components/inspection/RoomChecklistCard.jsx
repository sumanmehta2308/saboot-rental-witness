import { useState } from 'react';
import { CheckCircle2, MapPinOff, AlertCircle, X, Maximize2 } from 'lucide-react';
import GhostCameraCapture from '../camera/GhostCameraCapture';
import EvidenceLightboxModal from '../common/EvidenceLightboxModal';

export default function RoomChecklistCard({
  item,
  ghostPhotoUrl = null,
  moveInCondition = null,
  editable = false,
  onChangeCondition,
  onChangeNotes,
  onUploadPhoto,
  onRemovePhoto,
  uploading = false,
}) {
  const [lightbox, setLightbox] = useState({ open: false, url: '', title: '' });

  return (
    <div className="sb-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wide text-[#0F766E]">
            {item.roomName}
          </span>
          <h3 className="mt-0.5 text-base font-bold text-gray-900">
            {item.itemName}{' '}
            <span className="text-sm font-normal text-gray-500">
              (Qty: {item.quantity}, Age: ~{item.approxAgeYears} yrs)
            </span>
          </h3>
        </div>

        {item.ownerReview?.isApproved && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-200">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Owner Approved
          </span>
        )}
      </div>

      {item.ownerReview?.rejectionReason && !item.ownerReview?.isApproved && (
        <div className="mt-3 flex items-center gap-2 rounded-lg bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800 ring-1 ring-rose-200">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>Rejection note: {item.ownerReview.rejectionReason}</span>
        </div>
      )}

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <label className="sb-label">Condition</label>
          <select
            disabled={!editable}
            value={item.condition}
            onChange={(e) => onChangeCondition(item.itemId, e.target.value)}
            className="sb-input disabled:bg-gray-100"
          >
            <option value="GOOD">GOOD (Working / Intact)</option>
            <option value="MINOR_WEAR">MINOR_WEAR (Normal Usage)</option>
            <option value="DAMAGED">DAMAGED (Physical Damage)</option>
          </select>
        </div>

        <div>
          <label className="sb-label">Notes</label>
          <input
            type="text"
            disabled={!editable}
            value={item.tenantNotes || ''}
            onChange={(e) => onChangeNotes(item.itemId, e.target.value)}
            placeholder="Optional scratch or defect note"
            className="sb-input disabled:bg-gray-100"
          />
        </div>
      </div>

      {ghostPhotoUrl && (
        <div className="mt-3 rounded-xl border border-teal-200 bg-teal-50/50 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <span className="text-xs font-bold uppercase tracking-wide text-[#0F766E]">
              Locked Move-In Reference (Saboot)
            </span>
            {moveInCondition && (
              <span className="rounded-md bg-white px-2 py-0.5 text-xs font-semibold text-gray-700 ring-1 ring-gray-200">
                Move-In Condition: {moveInCondition}
              </span>
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-2 items-center">
            <button
              type="button"
              onClick={() =>
                setLightbox({
                  open: true,
                  url: ghostPhotoUrl,
                  title: `Locked Move-In Reference — ${item.roomName} (${item.itemName})`,
                })
              }
              className="group relative overflow-hidden rounded-lg border border-gray-200"
            >
              <img
                src={ghostPhotoUrl}
                alt={`Locked Move-In ${item.itemName}`}
                className="h-28 w-full object-cover"
              />
              <span className="absolute bottom-1.5 right-1.5 inline-flex items-center gap-1 rounded bg-gray-900/75 px-2 py-0.5 text-[10px] font-semibold text-white">
                <Maximize2 className="h-3 w-3" />
                Inspect
              </span>
            </button>
            <div className="text-xs text-gray-600 space-y-1">
              <p className="font-semibold text-gray-800">Side-by-Side Move-Out Audit</p>
              <p>
                Use the Ghost Camera overlay below to capture Move-Out framing matching this locked
                Move-In photo.
              </p>
            </div>
          </div>
        </div>
      )}

      {editable && (
        <div className="mt-4">
          <GhostCameraCapture
            ghostPhotoUrl={ghostPhotoUrl}
            onCaptureFile={(file) => onUploadPhoto(item.itemId, file)}
          />
          {uploading && (
            <p className="mt-1.5 text-sm font-medium text-[#0F766E]">Uploading signed photo...</p>
          )}
        </div>
      )}

      {item.media?.length > 0 && (
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {item.media.map((m, idx) => (
            <div key={idx} className="relative overflow-hidden rounded-xl border border-gray-200">
              {editable && onRemovePhoto && (
                <button
                  type="button"
                  title="Remove photo"
                  onClick={() => onRemovePhoto(item.itemId, idx)}
                  className="absolute right-2 top-2 z-10 rounded-full bg-gray-900/80 p-1.5 text-white shadow hover:bg-rose-600"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  setLightbox({
                    open: true,
                    url: m.watermarkedUrl || m.rawUrl,
                    title: `${item.roomName} — ${item.itemName}`,
                    subtitle: m.sha256Hash ? `SHA-256: ${m.sha256Hash.slice(0, 24)}...` : '',
                  })
                }
                className="block w-full text-left"
              >
                <img
                  src={m.watermarkedUrl || m.rawUrl}
                  alt={item.itemName}
                  className="h-32 w-full object-cover transition hover:opacity-95"
                />
              </button>
              <div className="bg-gray-50 px-2.5 py-1.5 text-xs text-gray-600">
                {m.locationMismatchFlag ? (
                  <span className="font-semibold text-rose-700">
                    GPS Mismatch ({m.distanceMeters}m away)
                  </span>
                ) : m.gpsUnavailableFlag ? (
                  <span className="inline-flex items-center gap-1 text-gray-500">
                    <MapPinOff className="h-3.5 w-3.5" /> GPS Unavailable
                  </span>
                ) : (
                  <span className="font-medium text-emerald-700">Location Verified</span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <EvidenceLightboxModal
        isOpen={lightbox.open}
        onClose={() => setLightbox({ open: false, url: '', title: '' })}
        url={lightbox.url}
        title={lightbox.title}
        subtitle={lightbox.subtitle}
      />
    </div>
  );
}
