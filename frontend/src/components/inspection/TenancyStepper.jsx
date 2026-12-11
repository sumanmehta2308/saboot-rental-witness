import { Check } from 'lucide-react';

const STEPS = [
  { id: 1, label: 'Join & Deposit' },
  { id: 2, label: 'Move-In Seal' },
  { id: 3, label: 'Active Stay' },
  { id: 4, label: 'Move-Out Audit' },
  { id: 5, label: 'OTP Refund & Close' },
];

function computeCurrentStep({ tenancy, moveIn, moveOut }) {
  if (!tenancy) return 1;
  if (tenancy.status === 'SETTLED_CLOSED') return 6; 

  if (tenancy.status === 'DISPUTE_OPEN' || moveOut) {
    if (moveOut?.status === 'SEALED') return 5;
    return 4;
  }

  if (tenancy.status === 'MOVEOUT_NOTICE_GIVEN') return 4;
  if (tenancy.status === 'ACTIVE_STAY') return 3;

  const allDepositsVerified =
    tenancy.tenants?.length > 0 &&
    tenancy.tenants.every((t) => t.depositProof?.status === 'VERIFIED');

  if (allDepositsVerified && moveIn?.status !== 'SEALED') return 2;
  return 1;
}

export default function TenancyStepper({ tenancy, moveIn, moveOut }) {
  const currentStep = computeCurrentStep({ tenancy, moveIn, moveOut });

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {STEPS.map((step) => {
          const isCompleted = currentStep > step.id;
          const isCurrent = currentStep === step.id;

          return (
            <div key={step.id} className="flex items-center gap-2.5">
              <div
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold transition ${
                  isCompleted
                    ? 'bg-emerald-600 text-white'
                    : isCurrent
                      ? 'bg-blue-700 text-white ring-4 ring-blue-100'
                      : 'bg-slate-100 text-slate-500'
                }`}
              >
                {isCompleted ? <Check className="h-4 w-4" /> : step.id}
              </div>
              <div className="min-w-0">
                <p
                  className={`truncate text-xs font-semibold ${
                    isCurrent
                      ? 'text-blue-800'
                      : isCompleted
                        ? 'text-emerald-800'
                        : 'text-slate-500'
                  }`}
                >
                  {step.label}
                </p>
                <p className="text-[10px] text-slate-400">
                  {isCompleted ? 'Completed' : isCurrent ? 'In Progress' : 'Upcoming'}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
