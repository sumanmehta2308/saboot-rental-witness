import { Shield } from 'lucide-react';

export default function TrustScorePill({ score = 100, isDisputeFlagged = false }) {
  const colorClass = isDisputeFlagged
    ? 'bg-red-50 text-red-700 ring-red-200'
    : score >= 80
      ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
      : 'bg-amber-50 text-amber-800 ring-amber-200';

  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${colorClass}`}>
      <Shield className="h-3.5 w-3.5" />
      Trust Score: {score}/100 {isDisputeFlagged ? '• Flagged' : ''}
    </span>
  );
}
