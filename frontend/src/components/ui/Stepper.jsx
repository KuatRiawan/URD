import { Check } from '@phosphor-icons/react';

export function Stepper({ steps = [], currentStep = 1, ariaLabel = 'Tahapan proses' }) {
  const total = steps.length || 1;
  const clamped = Math.min(total, Math.max(1, currentStep));
  const percent = Math.round((clamped / total) * 100);
  const currentLabel = steps[clamped - 1] || '';

  return (
    <nav aria-label={ariaLabel} className="sm:border-b border-slate-100 dark:border-slate-800/80 sm:pb-4">
      {/* Desktop & Tablet: Langkah horizontal terhubung */}
      <ol className="hidden sm:flex items-center justify-between gap-2">
        {steps.map((stepName, idx) => {
          const stepNumber = idx + 1;
          const isCompleted = stepNumber < clamped;
          const isCurrent = stepNumber === clamped;

          return (
            <li
              key={stepName}
              aria-current={isCurrent ? 'step' : undefined}
              className="flex items-center gap-2 flex-1 last:flex-none min-w-0"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`h-6 w-6 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 transition-all ${
                    isCompleted
                      ? 'bg-emerald-500 text-white'
                      : isCurrent
                        ? 'bg-[#C81E1E] text-white shadow-xs ring-2 ring-[#C81E1E]/20'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                  }`}
                >
                  {isCompleted ? <Check size={12} weight="bold" aria-hidden="true" /> : stepNumber}
                </span>
                <span
                  className={`hidden md:inline text-xs whitespace-nowrap truncate transition-colors ${
                    isCurrent
                      ? 'text-slate-900 dark:text-white font-semibold'
                      : isCompleted
                        ? 'text-slate-600 dark:text-slate-300 font-medium'
                        : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {stepName}
                </span>
              </div>
              {idx < steps.length - 1 && (
                <div
                  aria-hidden="true"
                  className={`h-0.5 flex-1 min-w-3 transition-colors ${
                    stepNumber < clamped
                      ? 'bg-emerald-500/80 dark:bg-emerald-500/60'
                      : 'bg-slate-200 dark:bg-slate-800'
                  }`}
                />
              )}
            </li>
          );
        })}
      </ol>

      {/* Mobile: Pill langkah bernomor + nama langkah aktif + bar progres */}
      <div className="sm:hidden space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            {steps.map((stepName, idx) => {
              const stepNumber = idx + 1;
              const isCompleted = stepNumber < clamped;
              const isCurrent = stepNumber === clamped;
              return (
                <span
                  key={stepName}
                  className={`h-6 w-6 rounded-full flex items-center justify-center text-[11px] font-bold transition-all ${
                    isCompleted
                      ? 'bg-emerald-500 text-white'
                      : isCurrent
                        ? 'bg-[#C81E1E] text-white ring-2 ring-[#C81E1E]/20'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                  }`}
                >
                  {isCompleted ? <Check size={11} weight="bold" /> : stepNumber}
                </span>
              );
            })}
          </div>
          <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 truncate">
            {currentLabel}
          </span>
        </div>
        <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
          <div
            className="bg-[#C81E1E] h-full rounded-full transition-all duration-300"
            style={{ width: `${percent}%` }}
          />
        </div>
      </div>
    </nav>
  );
}
