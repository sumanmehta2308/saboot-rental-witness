const STATUS_CONFIG = {
  
  ACTIVE_ONBOARDING: {
    label: 'Onboarding • Awaiting Seal',
    cls: 'bg-blue-50 text-blue-700 ring-blue-200',
  },
  ACTIVE_STAY: {
    label: 'Active Stay',
    cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  },
  MOVEOUT_NOTICE_GIVEN: {
    label: 'Move-Out Notice Active',
    cls: 'bg-amber-50 text-amber-800 ring-amber-200',
  },
  DISPUTE_OPEN: {
    label: 'Mediation Open',
    cls: 'bg-rose-50 text-rose-700 ring-rose-200',
  },
  SETTLED_CLOSED: {
    label: 'Settled & Closed',
    cls: 'bg-slate-100 text-slate-700 ring-slate-300',
  },

  
  DRAFT: {
    label: 'Draft • Capture Evidence',
    cls: 'bg-slate-100 text-slate-700 ring-slate-200',
  },
  TENANT_SUBMITTED: {
    label: 'Submitted • Owner Review',
    cls: 'bg-blue-50 text-blue-700 ring-blue-200',
  },
  CHANGES_REQUESTED: {
    label: 'Changes Requested',
    cls: 'bg-amber-50 text-amber-800 ring-amber-200',
  },
  APPROVED_PENDING_SEAL: {
    label: 'Sealing PDF...',
    cls: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  },
  SEALED: {
    label: 'Cryptographically Sealed ✓',
    cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  },

  
  VACANT: {
    label: 'Vacant',
    cls: 'bg-slate-100 text-slate-700 ring-slate-200',
  },
  ONBOARDING: {
    label: 'Onboarding',
    cls: 'bg-blue-50 text-blue-700 ring-blue-200',
  },
  OCCUPIED: {
    label: 'Occupied',
    cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  },
  MOVEOUT_IN_PROGRESS: {
    label: 'Move-Out In Progress',
    cls: 'bg-amber-50 text-amber-800 ring-amber-200',
  },

  
  PENDING: {
    label: 'Pending',
    cls: 'bg-slate-100 text-slate-700 ring-slate-200',
  },
  SUBMITTED: {
    label: 'Proof Submitted',
    cls: 'bg-blue-50 text-blue-700 ring-blue-200',
  },
  VERIFIED: {
    label: 'Verified ✓',
    cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  },
  REJECTED: {
    label: 'Rejected',
    cls: 'bg-rose-50 text-rose-700 ring-rose-200',
  },
  NOT_INITIATED: {
    label: 'Refund Pending',
    cls: 'bg-slate-100 text-slate-600 ring-slate-200',
  },
  OTP_SENT: {
    label: 'OTP Sent • Awaiting Tenant',
    cls: 'bg-amber-50 text-amber-800 ring-amber-200',
  },
  VERIFIED_CLOSED: {
    label: 'Refund Verified ✓',
    cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  },
  ACKNOWLEDGED: {
    label: 'Acknowledged ✓',
    cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  },
  DISPUTED: {
    label: 'Disputed',
    cls: 'bg-rose-50 text-rose-700 ring-rose-200',
  },
  ACCEPTED: {
    label: 'Accepted',
    cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  },
  NEGOTIATING: {
    label: 'Negotiating',
    cls: 'bg-amber-50 text-amber-800 ring-amber-200',
  },
  MEDIATOR_REVIEW: {
    label: 'Mediator Review',
    cls: 'bg-purple-50 text-purple-800 ring-purple-200',
  },
  RESOLVED: {
    label: 'Resolved ✓',
    cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  },
};

export default function StatusBadge({ status }) {
  const cfg = STATUS_CONFIG[status] || {
    label: String(status || 'Unknown').replace(/_/g, ' '),
    cls: 'bg-slate-100 text-slate-700 ring-slate-200',
  };

  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ${cfg.cls}`}
    >
      {cfg.label}
    </span>
  );
}
