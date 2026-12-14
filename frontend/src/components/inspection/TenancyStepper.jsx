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
    <div className="sb-card p-4 sm:p-5">
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
        {STEPS.map((step) => {
          const isCompleted = currentStep > step.id;
          const isCurrent = currentStep === step.id;

          return (
            <div key={step.id} className="flex items-center gap-3">
              <div
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold transition ${
                  isCompleted
                    ? 'bg-emerald-600 text-white'
                    : isCurrent
                      ? 'bg-[#0F766E] text-white ring-4 ring-teal-100'
                      : 'bg-gray-100 text-gray-500'
                }`}
              >
                {isCompleted ? <Check className="h-4 w-4" /> : step.id}
              </div>
              <div className="min-w-0">
                <p
                  className={`truncate text-sm font-semibold ${
                    isCurrent
                      ? 'text-[#0F766E]'
                      : isCompleted
                        ? 'text-emerald-800'
                        : 'text-gray-500'
                  }`}
                >
                  {step.label}
                </p>
                <p className="text-xs text-gray-500">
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
