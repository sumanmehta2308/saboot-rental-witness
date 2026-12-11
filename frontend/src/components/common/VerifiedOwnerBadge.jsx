import { AlertTriangle, BadgeCheck } from 'lucide-react';

export default function VerifiedOwnerBadge({
  status = 'NOT_SUBMITTED',
  showBannerWhenUnverified = false,
}) {
  if (status === 'VERIFIED') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
        <BadgeCheck className="h-3.5 w-3.5" />
        Verified Owner ✓
      </span>
    );
  }

  if (showBannerWhenUnverified) {
    return (
      <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-sm text-amber-950">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
        <div>
          <p className="font-semibold">Unverified Owner Notice</p>
          <p className="mt-0.5 text-xs text-amber-800">
            This landlord&apos;s property ownership documents (Electricity Bill / Property Tax) are
            still pending Admin verification. Verify property documents independently before
            transferring your security deposit.
          </p>
        </div>
      </div>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 ring-1 ring-amber-200">
      <AlertTriangle className="h-3.5 w-3.5" />
      Unverified Owner ({status.replace(/_/g, ' ')})
    </span>
  );
}
