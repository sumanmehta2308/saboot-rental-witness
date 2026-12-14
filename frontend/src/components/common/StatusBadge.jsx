const STATUS_CONFIG = {
  ACTIVE_ONBOARDING: {
    label: 'Onboarding • Awaiting Seal',
    cls: 'bg-sky-50 text-sky-800 ring-sky-200',
  },
  ACTIVE_STAY: {
    label: 'Active Stay',
    cls: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  },
  MOVEOUT_NOTICE_GIVEN: {
    label: 'Move-Out Notice Active',
    cls: 'bg-amber-50 text-amber-900 ring-amber-200',
  },
  DISPUTE_OPEN: {
    label: 'Mediation Open',
    cls: 'bg-rose-50 text-rose-800 ring-rose-200',
  },
  SETTLED_CLOSED: {
    label: 'Settled & Closed',
    cls: 'bg-gray-100 text-gray-700 ring-gray-300',
  },

  DRAFT: {
    label: 'Draft • Capture Photos',
    cls: 'bg-gray-100 text-gray-700 ring-gray-200',
  },
  TENANT_SUBMITTED: {
    label: 'Submitted • Owner Review',
    cls: 'bg-sky-50 text-sky-800 ring-sky-200',
  },
  CHANGES_REQUESTED: {
    label: 'Changes Requested',
    cls: 'bg-amber-50 text-amber-900 ring-amber-200',
  },
  APPROVED_PENDING_SEAL: {
    label: 'Sealing PDF...',
    cls: 'bg-teal-50 text-teal-800 ring-teal-200',
  },
  SEALED: {
    label: 'Cryptographically Sealed ✓',
    cls: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  },

  VACANT: {
    label: 'Vacant',
    cls: 'bg-gray-100 text-gray-700 ring-gray-200',
  },
  ONBOARDING: {
    label: 'Onboarding',
    cls: 'bg-sky-50 text-sky-800 ring-sky-200',
  },
  OCCUPIED: {
    label: 'Occupied',
    cls: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  },
  MOVEOUT_IN_PROGRESS: {
    label: 'Move-Out In Progress',
    cls: 'bg-amber-50 text-amber-900 ring-amber-200',
  },

  PENDING: {
    label: 'Pending',
    cls: 'bg-gray-100 text-gray-700 ring-gray-200',
  },
  SUBMITTED: {
    label: 'Proof Submitted',
    cls: 'bg-sky-50 text-sky-800 ring-sky-200',
  },
  VERIFIED: {
    label: 'Verified ✓',
    cls: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  },
  REJECTED: {
    label: 'Rejected',
    cls: 'bg-rose-50 text-rose-800 ring-rose-200',
  },
  NOT_INITIATED: {
    label: 'Refund Pending',
    cls: 'bg-gray-100 text-gray-700 ring-gray-200',
  },
  OTP_SENT: {
    label: 'OTP Sent • Awaiting Tenant',
    cls: 'bg-amber-50 text-amber-900 ring-amber-200',
  },
  VERIFIED_CLOSED: {
    label: 'Refund Verified ✓',
    cls: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  },
  ACKNOWLEDGED: {
    label: 'Acknowledged ✓',
    cls: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  },
  DISPUTED: {
    label: 'Disputed',
    cls: 'bg-rose-50 text-rose-800 ring-rose-200',
  },
  ACCEPTED: {
    label: 'Accepted',
    cls: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  },
  NEGOTIATING: {
    label: 'Negotiating',
    cls: 'bg-amber-50 text-amber-900 ring-amber-200',
  },
  MEDIATOR_REVIEW: {
    label: 'Mediator Review',
    cls: 'bg-purple-50 text-purple-900 ring-purple-200',
  },
  RESOLVED: {
    label: 'Resolved ✓',
    cls: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  },
  ACTIVE: {
    label: 'Active',
    cls: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  },
  EXPIRED: {
    label: 'Expired',
    cls: 'bg-rose-50 text-rose-800 ring-rose-200',
  },
};

export default function StatusBadge({ status }) {
  const cfg = STATUS_CONFIG[status] || {
    label: String(status || 'Unknown').replace(/_/g, ' '),
    cls: 'bg-gray-100 text-gray-700 ring-gray-200',
  };

  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${cfg.cls}`}
    >
      {cfg.label}
    </span>
  );
}
