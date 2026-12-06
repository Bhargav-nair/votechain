import { Check } from 'lucide-react';
import { cn } from '@/lib/cn';

export interface StepperStep {
  label: string;
  description?: string;
}

export function Stepper({
  steps,
  current,
  className,
}: {
  steps: StepperStep[];
  current: number;
  className?: string;
}) {
  return (
    <ol className={cn('flex flex-col gap-4 sm:flex-row sm:gap-0', className)} aria-label="Progress">
      {steps.map((step, index) => {
        const complete = index < current;
        const active = index === current;

        return (
          <li
            key={step.label}
            className="flex flex-1 items-start gap-3"
            aria-current={active ? 'step' : undefined}
          >
            <span
              className={cn(
                'flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold',
                complete && 'border-indigo-600 bg-indigo-600 text-white',
                active && 'border-indigo-600 bg-white text-indigo-600',
                !complete && !active && 'border-slate-300 bg-white text-slate-500',
              )}
            >
              {complete ? <Check className="h-4 w-4" aria-hidden="true" /> : index + 1}
            </span>
            <span className="min-w-0 pr-4">
              <span
                className={cn(
                  'block text-sm font-medium',
                  active || complete ? 'text-slate-900' : 'text-slate-500',
                )}
              >
                {step.label}
              </span>
              {step.description && (
                <span className="block text-xs text-slate-600">{step.description}</span>
              )}
            </span>
            {index < steps.length - 1 && (
              <span className="mt-3.5 hidden h-px flex-1 bg-slate-200 sm:block" />
            )}
          </li>
        );
      })}
    </ol>
  );
}
