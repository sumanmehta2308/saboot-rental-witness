import { useState } from 'react';
import { Wrench, X } from 'lucide-react';
import { useCloudinaryUpload } from '../../hooks/useCloudinaryUpload';

export default function MidStayIncidentModal({ isOpen, onClose, items = [], onSubmit }) {
  const { uploadFile, uploading } = useCloudinaryUpload();
  const [linkedItemId, setLinkedItemId] = useState(items[0]?.itemId || '');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [mediaUrls, setMediaUrls] = useState([]);
  const [saving, setSaving] = useState(false);

  if (!isOpen) return null;

  const handlePhoto = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const res = await uploadFile(file, 'incident');
    setMediaUrls((prev) => [...prev, res.rawUrl]);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSubmit({
        linkedItemId: linkedItemId || items[0]?.itemId,
        title,
        description,
        mediaUrls,
      });
      setTitle('');
      setDescription('');
      setMediaUrls([]);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold text-slate-900">
            <Wrench className="h-5 w-5 text-blue-700" />
            <span>Log Mid-Stay Incident</span>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600">Affected Item</label>
            <select
              value={linkedItemId || items[0]?.itemId || ''}
              onChange={(e) => setLinkedItemId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {items.map((item) => (
                <option key={item.itemId} value={item.itemId}>
                  {item.roomName} — {item.itemName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600">Issue Title</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Bathroom wall seepage from upper flat"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600">Details</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe what happened and when"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600">Evidence Photo</label>
            <input type="file" accept="image/*" onChange={handlePhoto} className="mt-1 text-xs" />
            {uploading && <p className="text-xs text-blue-700">Uploading photo...</p>}
            {mediaUrls.length > 0 && (
              <p className="mt-1 text-xs text-emerald-700">{mediaUrls.length} photo(s) attached</p>
            )}
          </div>

          <button
            type="submit"
            disabled={saving || uploading}
            className="w-full rounded-xl bg-blue-700 py-2.5 text-sm font-semibold text-white hover:bg-blue-800"
          >
            {saving ? 'Logging Incident...' : 'Submit Incident for Acknowledgment'}
          </button>
        </form>
      </div>
    </div>
  );
}
