import { useEffect, useRef, useState } from 'react';
import { MoveHorizontal } from 'lucide-react';

export default function BeforeAfterSlider({
  beforeUrl,
  afterUrl,
  label = 'Move-In vs Move-Out',
  heightClass = 'h-72 sm:h-80',
}) {
  const containerRef = useRef(null);
  const [position, setPosition] = useState(50);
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
  }, []);

  if (!beforeUrl || !afterUrl) {
    return (
      <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 text-center text-sm text-gray-600">
        Both Move-In and Move-Out photos are required for Before/After comparison.
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm font-medium text-gray-600">
        <span className="rounded-md bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-200">
          Move-In (Sealed)
        </span>
        <span className="font-semibold text-gray-900">{label}</span>
        <span className="rounded-md bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-800 ring-1 ring-sky-200">
          Move-Out
        </span>
      </div>

      <div
        ref={containerRef}
        className={`relative ${heightClass} w-full overflow-hidden rounded-xl border border-gray-200 bg-gray-900 select-none shadow-sm`}
      >
        <img
          src={afterUrl}
          alt="Move-Out"
          className="absolute inset-0 h-full w-full object-cover"
          draggable={false}
        />

        <div
          style={{ width: `${position}%` }}
          className="absolute inset-y-0 left-0 overflow-hidden"
        >
          <img
            src={beforeUrl}
            alt="Move-In"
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
          <div className="absolute flex h-10 w-10 items-center justify-center rounded-full border-2 border-white bg-[#111827]/90 text-white shadow-lg">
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
    </div>
  );
}
