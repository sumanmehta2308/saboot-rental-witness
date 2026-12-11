import {
  Clock,
  FileCheck2,
  IndianRupee,
  Wrench,
  LogOut,
  Scale,
  KeyRound,
  UserPlus,
} from 'lucide-react';

function buildChronologicalEvents({ tenancy, inspections = [], incidents = [], dispute }) {
  const events = [];

  if (tenancy?.createdAt) {
    events.push({
      id: 'tenancy-created',
      at: tenancy.createdAt,
      icon: UserPlus,
      tone: 'bg-blue-100 text-blue-700',
      title: 'Tenancy Onboarding Started',
      detail: `${tenancy.tenants?.length || 1} roommate(s) joined ${tenancy.unitId?.unitNumber || 'unit'}`,
    });
  }

  for (const p of tenancy?.tenants || []) {
    const name = p.userId?.fullName || 'Roommate';
    if (p.depositProof?.verifiedAt) {
      events.push({
        id: `dep-ver-${p.userId?._id || name}`,
        at: p.depositProof.verifiedAt,
        icon: IndianRupee,
        tone: 'bg-emerald-100 text-emerald-700',
        title: `Deposit Share Verified (${name})`,
        detail: `₹${p.depositShareAmount} via ${p.depositProof.mode} • UTR ${p.depositProof.utrNumber}`,
      });
    }
    if (p.refundRecord?.verifiedAt) {
      events.push({
        id: `ref-ver-${p.userId?._id || name}`,
        at: p.refundRecord.verifiedAt,
        icon: KeyRound,
        tone: 'bg-emerald-100 text-emerald-700',
        title: `Email-OTP Refund Closed (${name})`,
        detail: `₹${p.refundRecord.refundableAmount} confirmed • UTR ${p.refundRecord.utrNumber}`,
      });
    }
  }

  for (const insp of inspections) {
    if (insp.cryptographicProof?.sealedAt) {
      events.push({
        id: `insp-seal-${insp._id}`,
        at: insp.cryptographicProof.sealedAt,
        icon: FileCheck2,
        tone: 'bg-emerald-100 text-emerald-700',
        title: `${insp.type === 'MOVE_IN' ? 'Move-In' : 'Move-Out'} Inspection Sealed`,
        detail: `SHA-256 Master Hash: ${insp.cryptographicProof.masterSealHash?.slice(0, 14)}...`,
      });
    }
  }

  for (const inc of incidents) {
    events.push({
      id: `inc-${inc._id}`,
      at: inc.createdAt,
      icon: Wrench,
      tone: 'bg-amber-100 text-amber-800',
      title: `Mid-Stay Incident: ${inc.title}`,
      detail: `Reported by ${inc.reportedBy?.fullName || 'Participant'} • Status: ${inc.acknowledgmentStatus}`,
    });
  }

  if (tenancy?.moveOutNotice?.noticeDate) {
    events.push({
      id: 'moveout-notice',
      at: tenancy.moveOutNotice.noticeDate,
      icon: LogOut,
      tone: 'bg-amber-100 text-amber-800',
      title: 'Move-Out Notice Initiated',
      detail: `Planned move-out: ${new Date(
        tenancy.moveOutNotice.plannedMoveOutDate
      ).toLocaleDateString()}`,
    });
  }

  if (dispute?.updatedAt && dispute.status === 'RESOLVED') {
    events.push({
      id: 'dispute-resolved',
      at: dispute.updatedAt,
      icon: Scale,
      tone: 'bg-purple-100 text-purple-800',
      title: 'Deduction Settlement Resolved',
      detail: `Final approved deduction: ₹${dispute.finalApprovedDeduction}`,
    });
  }

  return events.sort((a, b) => new Date(a.at) - new Date(b.at));
}

export default function ActivityTimeline({ tenancy, inspections, incidents, dispute }) {
  const events = buildChronologicalEvents({ tenancy, inspections, incidents, dispute });

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
      <div className="flex items-center gap-2">
        <Clock className="h-4 w-4 text-slate-700" />
        <h2 className="text-base font-bold text-slate-900">Chronological Audit Timeline</h2>
      </div>

      {events.length === 0 ? (
        <p className="mt-3 text-xs text-slate-500">No recorded audit events yet.</p>
      ) : (
        <ol className="mt-4 space-y-4 border-l-2 border-slate-200 pl-4">
          {events.map((ev) => {
            const Icon = ev.icon;
            return (
              <li key={ev.id} className="relative">
                <span
                  className={`absolute -left-[25px] flex h-5 w-5 items-center justify-center rounded-full ring-4 ring-white ${ev.tone}`}
                >
                  <Icon className="h-3 w-3" />
                </span>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-xs font-bold text-slate-900">{ev.title}</p>
                  <time className="text-[11px] text-slate-400">
                    {new Date(ev.at).toLocaleString()}
                  </time>
                </div>
                <p className="mt-0.5 text-xs text-slate-600">{ev.detail}</p>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
