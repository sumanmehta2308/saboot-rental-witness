export default function FairDeductionMeter({ fairnessRating = 'FAIR', approxAgeYears = 0, claimedAmount = 0 }) {
  const styles = {
    FAIR: {
      bar: 'w-1/3 bg-emerald-600',
      badge: 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200',
      label: 'FAIR CLAIM',
    },
    MODERATE: {
      bar: 'w-2/3 bg-amber-500',
      badge: 'bg-amber-50 text-amber-900 ring-1 ring-amber-200',
      label: 'MODERATE CLAIM',
    },
    HIGH_CLAIM: {
      bar: 'w-full bg-rose-600',
      badge: 'bg-rose-50 text-rose-800 ring-1 ring-rose-200',
      label: 'HIGH / DISPUTABLE CLAIM',
    },
  }[fairnessRating] || {
    bar: 'w-1/3 bg-emerald-600',
    badge: 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200',
    label: 'FAIR CLAIM',
  };

  return (
    <div className="rounded-xl border border-gray-200 bg-gray-50 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
        <span className="font-semibold text-gray-700">
          Fair Deduction Meter (Item Age: ~{approxAgeYears}y • Claim: ₹{claimedAmount})
        </span>
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${styles.badge}`}>
          {styles.label}
        </span>
      </div>
      <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-gray-200">
        <div className={`h-full transition-all ${styles.bar}`} />
      </div>
    </div>
  );
}
