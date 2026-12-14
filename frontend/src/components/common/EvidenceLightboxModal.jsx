import { useState } from 'react';
import { X, ZoomIn, ZoomOut, Download } from 'lucide-react';

export default function EvidenceLightboxModal({ isOpen, onClose, url, title = 'Evidence Preview', subtitle = '' }) {
  const [zoomed, setZoomed] = useState(false);

  if (!isOpen || !url) return null;

  const isPdf = /\.pdf(\?|$)/i.test(url);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/80 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-gray-800 bg-gray-900 text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-800 px-4 py-3">
          <div>
            <h3 className="text-sm font-bold text-white">{title}</h3>
            {subtitle && <p className="text-xs text-gray-400">{subtitle}</p>}
          </div>
          <div className="flex items-center gap-2">
            {!isPdf && (
              <button
                type="button"
                onClick={() => setZoomed((z) => !z)}
                className="inline-flex items-center gap-1 rounded-lg bg-gray-800 px-2.5 py-1.5 text-xs font-semibold text-gray-200 hover:bg-gray-700"
              >
                {zoomed ? <ZoomOut className="h-3.5 w-3.5" /> : <ZoomIn className="h-3.5 w-3.5" />}
                <span>{zoomed ? 'Reset Zoom' : 'Zoom 150%'}</span>
              </button>
            )}
            <a
              href={url}
              target="_blank"
              rel="noreferrer"
              download
              className="inline-flex items-center gap-1 rounded-lg bg-[#0F766E] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#115E59]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Open / Download</span>
            </a>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-800 hover:text-white"
              aria-label="Close lightbox"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto bg-black/70 p-4 flex items-center justify-center">
          {isPdf ? (
            <iframe
              src={url}
              title={title}
              className="h-[75vh] w-full rounded-lg bg-white"
            />
          ) : (
            <img
              src={url}
              alt={title}
              className={`max-h-[76vh] rounded-lg object-contain transition-transform duration-200 ${
                zoomed ? 'scale-150 cursor-zoom-out' : 'cursor-zoom-in'
              }`}
              onClick={() => setZoomed((z) => !z)}
            />
          )}
        </div>
      </div>
    </div>
  );
}
