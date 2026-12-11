export default function FairDeductionMeter({ fairnessRating = 'FAIR', approxAgeYears = 0, claimedAmount = 0 }) {
  const styles = {
    FAIR: {
      bar: 'w-1/3 bg-emerald-500',
      badge: 'bg-emerald-50 text-emerald-700',
      label: 'FAIR CLAIM',
    },
    MODERATE: {
      bar: 'w-2/3 bg-amber-500',
      badge: 'bg-amber-50 text-amber-800',
      label: 'MODERATE CLAIM',
    },
    HIGH_CLAIM: {
      bar: 'w-full bg-red-600',
      badge: 'bg-red-50 text-red-700',
      label: 'HIGH / DISPUTABLE CLAIM',
    },
  }[fairnessRating] || {
    bar: 'w-1/3 bg-emerald-500',
    badge: 'bg-emerald-50 text-emerald-700',
    label: 'FAIR CLAIM',
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold text-slate-700">
          Fair Deduction Meter (Item Age: ~{approxAgeYears}y • Claim: ₹{claimedAmount})
        </span>
        <span className={`rounded-full px-2 py-0.5 font-bold ${styles.badge}`}>
          {styles.label}
        </span>
      </div>
      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
        <div className={`h-full transition-all ${styles.bar}`} />
      </div>
    </div>
  );
}
