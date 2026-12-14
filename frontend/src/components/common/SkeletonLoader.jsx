export function CardSkeleton({ lines = 3 }) {
  return (
    <div className="animate-pulse rounded-xl border border-gray-200 bg-white p-6 shadow-xs">
      <div className="h-5 w-1/3 rounded bg-gray-200" />
      <div className="mt-3.5 space-y-2.5">
        {Array.from({ length: lines }).map((_, idx) => (
          <div key={idx} className="h-3.5 w-full rounded bg-gray-100" />
        ))}
      </div>
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 space-y-5">
      <div className="animate-pulse space-y-2.5">
        <div className="h-8 w-64 rounded-lg bg-gray-200" />
        <div className="h-4 w-96 max-w-full rounded bg-gray-100" />
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <CardSkeleton lines={4} />
        <CardSkeleton lines={4} />
      </div>
      <CardSkeleton lines={5} />
    </div>
  );
}
