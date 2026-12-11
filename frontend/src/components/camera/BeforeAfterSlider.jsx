import { useEffect, useRef, useState } from 'react';
import { MoveHorizontal } from 'lucide-react';

export default function BeforeAfterSlider({
  beforeUrl,
  afterUrl,
  label = 'Move-In vs Move-Out',
  heightClass = 'h-64',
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
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-500">
        Both Move-In and Move-Out photos are required for Before/After comparison.
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs font-medium text-slate-600">
        <span className="rounded bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">
          Move-In (Sealed)
        </span>
        <span className="font-semibold text-slate-800">{label}</span>
        <span className="rounded bg-blue-50 px-2 py-0.5 font-semibold text-blue-700">
          Move-Out
        </span>
      </div>

      <div
        ref={containerRef}
        className={`relative ${heightClass} w-full overflow-hidden rounded-xl border border-slate-200/80 bg-slate-900 select-none shadow-inner`}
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
          <div className="h-full w-0.5 bg-white shadow-[0_0_8px_rgba(0,0,0,0.6)]" />
          <div className="absolute flex h-9 w-9 items-center justify-center rounded-full border-2 border-white bg-slate-900/90 text-white shadow-lg">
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
