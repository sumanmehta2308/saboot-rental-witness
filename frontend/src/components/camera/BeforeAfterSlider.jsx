import { useEffect, useRef, useState } from 'react';
import { MoveHorizontal, Layers, Columns2, SlidersHorizontal } from 'lucide-react';

export default function BeforeAfterSlider({
  beforeUrl,
  afterUrl,
  label = 'Move-In vs Move-Out',
  beforeLabel = 'Previous (Move-In Sealed)',
  afterLabel = 'Latest (Move-Out / Proof)',
  heightClass = 'h-72 sm:h-80',
  defaultMode = 'slider',
}) {
  const containerRef = useRef(null);
  const [viewMode, setViewMode] = useState(defaultMode); // 'slider' | 'ghost' | 'side'
  const [position, setPosition] = useState(50);
  const [ghostOpacity, setGhostOpacity] = useState(50);
  const [containerWidth, setContainerWidth] = useState(0);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateWidth = () => setContainerWidth(el.clientWidth);
    updateWidth();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(updateWidth);
      observer.observe(el);
      return () => observer.disconnect();
    }

    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, [viewMode]);

  if (!beforeUrl && !afterUrl) {
    return (
      <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 text-center text-sm text-gray-600">
        No Move-In or Move-Out photos uploaded yet for visual comparison.
      </div>
    );
  }

  if (!beforeUrl || !afterUrl) {
    const singleUrl = beforeUrl || afterUrl;
    const singleTag = beforeUrl ? beforeLabel : afterLabel;
    const missingTag = beforeUrl ? afterLabel : beforeLabel;
    return (
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-gray-600">
          <span className="font-semibold text-gray-900">{label}</span>
          <span className="rounded-md bg-amber-50 px-2 py-0.5 text-amber-800 ring-1 ring-amber-200">
            Missing: {missingTag}
          </span>
        </div>
        <div className="relative overflow-hidden rounded-xl border border-gray-200 bg-gray-900">
          <img src={singleUrl} alt={singleTag} className={`${heightClass} w-full object-cover`} />
          <span className="absolute left-3 top-3 rounded-md bg-black/75 px-2.5 py-1 text-xs font-semibold text-white">
            {singleTag}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-gray-600">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-md bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-800 ring-1 ring-emerald-200">
            {beforeLabel}
          </span>
          <span className="text-gray-400">vs</span>
          <span className="rounded-md bg-sky-50 px-2 py-0.5 font-semibold text-sky-800 ring-1 ring-sky-200">
            {afterLabel}
          </span>
        </div>

        <div className="inline-flex rounded-lg border border-gray-200 bg-gray-50 p-0.5 text-[11px] font-semibold">
          <button
            type="button"
            onClick={() => setViewMode('slider')}
            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 transition ${
              viewMode === 'slider' ? 'bg-[#111827] text-white' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <SlidersHorizontal className="h-3 w-3" />
            <span>Slider</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('ghost')}
            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 transition ${
              viewMode === 'ghost' ? 'bg-[#0F766E] text-white' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <Layers className="h-3 w-3" />
            <span>Ghost Overlay</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('side')}
            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 transition ${
              viewMode === 'side' ? 'bg-[#111827] text-white' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <Columns2 className="h-3 w-3" />
            <span>Side-by-Side</span>
          </button>
        </div>
      </div>

      {label && <p className="text-xs font-bold text-gray-900">{label}</p>}

      {viewMode === 'slider' && (
        <div
          ref={containerRef}
          className={`relative ${heightClass} w-full overflow-hidden rounded-xl border border-gray-200 bg-gray-900 select-none shadow-sm`}
        >
          <img
            src={afterUrl}
            alt={afterLabel}
            className="absolute inset-0 h-full w-full object-cover"
            draggable={false}
          />

          <div
            style={{ width: `${position}%` }}
            className="absolute inset-y-0 left-0 overflow-hidden"
          >
            <img
              src={beforeUrl}
              alt={beforeLabel}
              style={{ width: containerWidth ? `${containerWidth}px` : '100%' }}
              className="h-full max-w-none object-cover"
              draggable={false}
            />
          </div>

          <div
            style={{ left: `${position}%` }}
            className="pointer-events-none absolute inset-y-0 -translate-x-1/2 flex flex-col items-center justify-center"
          >
            <div className="h-full w-0.5 bg-white shadow-[0_0_8px_rgba(0,0,0,0.65)]" />
            <div className="absolute flex h-9 w-9 items-center justify-center rounded-full border-2 border-white bg-[#111827]/90 text-white shadow-lg">
              <MoveHorizontal className="h-4 w-4" />
            </div>
          </div>

          <input
            type="range"
            min="0"
            max="100"
            value={position}
            onChange={(e) => setPosition(Number(e.target.value))}
            aria-label="Before after comparison slider"
            className="absolute inset-0 z-10 h-full w-full cursor-ew-resize opacity-0"
          />
        </div>
      )}

      {viewMode === 'ghost' && (
        <div className="space-y-2">
          <div
            className={`relative ${heightClass} w-full overflow-hidden rounded-xl border border-teal-300 bg-gray-900 select-none shadow-sm`}
          >
            <img
              src={beforeUrl}
              alt={beforeLabel}
              className="absolute inset-0 h-full w-full object-cover"
              draggable={false}
            />
            <img
              src={afterUrl}
              alt={afterLabel}
              style={{ opacity: ghostOpacity / 100 }}
              className="absolute inset-0 h-full w-full object-cover"
              draggable={false}
            />
            <span className="absolute left-3 top-3 rounded-md bg-black/75 px-2.5 py-1 text-[11px] font-semibold text-white">
              Base: {beforeLabel} • Overlay: {afterLabel} ({ghostOpacity}%)
            </span>
          </div>
          <div className="flex items-center gap-3 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-xs">
            <span className="font-semibold text-gray-700 whitespace-nowrap">
              Ghost Blend ({ghostOpacity}% Latest)
            </span>
            <input
              type="range"
              min="0"
              max="100"
              value={ghostOpacity}
              onChange={(e) => setGhostOpacity(Number(e.target.value))}
              className="w-full accent-[#0F766E]"
              aria-label="Ghost overlay opacity"
            />
          </div>
        </div>
      )}

      {viewMode === 'side' && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="relative overflow-hidden rounded-xl border border-emerald-200 bg-gray-900">
            <img src={beforeUrl} alt={beforeLabel} className={`${heightClass} w-full object-cover`} />
            <span className="absolute left-2.5 top-2.5 rounded bg-emerald-900/85 px-2 py-0.5 text-[11px] font-semibold text-white">
              {beforeLabel}
            </span>
          </div>
          <div className="relative overflow-hidden rounded-xl border border-sky-200 bg-gray-900">
            <img src={afterUrl} alt={afterLabel} className={`${heightClass} w-full object-cover`} />
            <span className="absolute left-2.5 top-2.5 rounded bg-sky-900/85 px-2 py-0.5 text-[11px] font-semibold text-white">
              {afterLabel}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
