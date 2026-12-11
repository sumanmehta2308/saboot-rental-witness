import { CheckCircle2, MapPinOff, AlertCircle, X } from 'lucide-react';
import GhostCameraCapture from '../camera/GhostCameraCapture';

export default function RoomChecklistCard({
  item,
  ghostPhotoUrl = null,
  editable = false,
  onChangeCondition,
  onChangeNotes,
  onUploadPhoto,
  onRemovePhoto,
  uploading = false,
}) {
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wide text-blue-700">
            {item.roomName}
          </span>
          <h3 className="text-base font-bold text-slate-900">
            {item.itemName}{' '}
            <span className="text-xs font-normal text-slate-500">
              (Qty: {item.quantity}, Age: ~{item.approxAgeYears} yrs)
            </span>
          </h3>
        </div>

        {item.ownerReview?.isApproved && (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Owner Approved
          </span>
        )}
      </div>

      {item.ownerReview?.rejectionReason && !item.ownerReview?.isApproved && (
        <div className="mt-2 flex items-center gap-1.5 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>Rejection note: {item.ownerReview.rejectionReason}</span>
        </div>
      )}

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div>
          <label className="block text-xs font-semibold text-slate-700">Condition</label>
          <select
            disabled={!editable}
            value={item.condition}
            onChange={(e) => onChangeCondition(item.itemId, e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-1.5 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-100 focus:outline-none disabled:bg-slate-100"
          >
            <option value="GOOD">GOOD (Working / Intact)</option>
            <option value="MINOR_WEAR">MINOR_WEAR (Normal Usage)</option>
            <option value="DAMAGED">DAMAGED (Physical Damage)</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700">Notes</label>
          <input
            type="text"
            disabled={!editable}
            value={item.tenantNotes || ''}
            onChange={(e) => onChangeNotes(item.itemId, e.target.value)}
            placeholder="Optional scratch or defect note"
            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-1.5 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-100 focus:outline-none disabled:bg-slate-100"
          />
        </div>
      </div>

      {editable && (
        <div className="mt-3">
          <GhostCameraCapture
            ghostPhotoUrl={ghostPhotoUrl}
            onCaptureFile={(file) => onUploadPhoto(item.itemId, file)}
          />
          {uploading && <p className="mt-1 text-xs text-blue-700">Uploading signed photo...</p>}
        </div>
      )}

      {item.media?.length > 0 && (
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {item.media.map((m, idx) => (
            <div key={idx} className="relative overflow-hidden rounded-xl border border-slate-200">
              {editable && onRemovePhoto && (
                <button
                  type="button"
                  title="Remove photo"
                  onClick={() => onRemovePhoto(item.itemId, idx)}
                  className="absolute right-1.5 top-1.5 z-10 rounded-full bg-slate-900/80 p-1 text-white shadow hover:bg-rose-600"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
              <img
                src={m.watermarkedUrl || m.rawUrl}
                alt={item.itemName}
                className="h-28 w-full object-cover"
              />
              <div className="bg-slate-50 px-2 py-1 text-[10px] text-slate-600">
                {m.locationMismatchFlag ? (
                  <span className="font-semibold text-rose-600">
                    GPS Mismatch ({m.distanceMeters}m away)
                  </span>
                ) : m.gpsUnavailableFlag ? (
                  <span className="inline-flex items-center gap-1 text-slate-500">
                    <MapPinOff className="h-3 w-3" /> GPS Unavailable
                  </span>
                ) : (
                  <span className="text-emerald-700">Location Verified</span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
