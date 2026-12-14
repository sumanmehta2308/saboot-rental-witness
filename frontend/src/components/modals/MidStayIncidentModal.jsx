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
  const [error, setError] = useState(null);

  if (!isOpen) return null;

  const handlePhoto = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const res = await uploadFile(file, 'incident');
      setMediaUrls((prev) => [...prev, res.rawUrl]);
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Photo upload failed');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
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
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to log incident');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-xl border border-gray-200 bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5 font-bold text-gray-900">
            <Wrench className="h-5 w-5 text-[#0F766E]" />
            <span className="text-base">Log Mid-Stay Incident</span>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="sb-label">Affected Item</label>
            <select
              value={linkedItemId || items[0]?.itemId || ''}
              onChange={(e) => setLinkedItemId(e.target.value)}
              className="sb-input"
            >
              {items.map((item) => (
                <option key={item.itemId} value={item.itemId}>
                  {item.roomName} — {item.itemName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="sb-label">Issue Title</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Bathroom wall seepage from upper flat"
              className="sb-input"
            />
          </div>

          <div>
            <label className="sb-label">Details</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe what happened and when"
              className="sb-input"
            />
          </div>

          <div>
            <label className="sb-label">Evidence Photo</label>
            <input type="file" accept="image/*" onChange={handlePhoto} className="mt-1 block text-sm text-gray-600" />
            {uploading && <p className="mt-1 text-sm text-[#0F766E]">Uploading photo...</p>}
            {mediaUrls.length > 0 && (
              <p className="mt-1 text-sm font-medium text-emerald-700">{mediaUrls.length} photo(s) attached</p>
            )}
          </div>

          {error && <p className="rounded-lg bg-rose-50 p-2.5 text-xs text-rose-700">{error}</p>}

          <button
            type="submit"
            disabled={saving || uploading}
            className="sb-btn-primary w-full"
          >
            {saving ? 'Logging Incident...' : 'Submit Incident for Acknowledgment'}
          </button>
        </form>
      </div>
    </div>
  );
}
