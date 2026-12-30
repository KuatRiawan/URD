import { MagnifyingGlass, X } from '@phosphor-icons/react';

export const FILTER_INPUT_CLASS =
  'w-full h-11 sm:h-9.5 rounded-xl border border-black/[0.10] dark:border-white/[0.12] bg-[#F5F5F7]/70 dark:bg-white/[0.04] text-xs text-[#1D1D1F] dark:text-[#F5F5F7] placeholder:text-[#86868B] focus:outline-hidden focus:bg-white dark:focus:bg-[#1C1F2B] focus:border-[#C81E1E] transition-colors';

export const FILTER_SELECT_CLASS =
  'w-full sm:w-auto h-11 sm:h-9.5 px-3 rounded-xl border border-black/[0.10] dark:border-white/[0.12] bg-[#F5F5F7]/70 dark:bg-white/[0.04] text-xs font-medium text-[#1D1D1F] dark:text-[#F5F5F7] cursor-pointer focus:outline-hidden focus:bg-white dark:focus:bg-[#1C1F2B] focus:border-[#C81E1E] transition-colors';

export function FilterBarCard({ children, className = '' }) {
  return (
    <div
      className={`rounded-2xl border border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-[#151821] p-3 sm:p-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] flex flex-col sm:flex-row sm:items-center gap-2.5 ${className}`.trim()}
    >
      {children}
    </div>
  );
}

export function SearchInput({
  value,
  onChange,
  onClear,
  placeholder,
  ariaLabel,
  className = '',
  inputClassName = '',
  maxLength
}) {
  const hasValue = Boolean(value);

  return (
    <div className={`relative flex-1 min-w-0 ${className}`.trim()}>
      <MagnifyingGlass
        size={16}
        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#86868B]"
        aria-hidden="true"
      />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange?.(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        maxLength={maxLength}
        className={`${FILTER_INPUT_CLASS} pl-9 ${hasValue ? 'pr-11 sm:pr-9' : 'pr-3'} ${inputClassName}`.trim()}
      />
      {hasValue && (
        <button
          type="button"
          onClick={() => (onClear ? onClear() : onChange?.(''))}
          aria-label="Hapus pencarian"
          className="absolute right-0 top-1/2 -translate-y-1/2 h-11 w-11 sm:h-9 sm:w-9 inline-flex items-center justify-center rounded-xl text-[#86868B] hover:text-[#1D1D1F] dark:hover:text-white cursor-pointer"
        >
          <X size={15} weight="bold" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

export function FilterResetButton({
  onClick,
  label = 'Reset',
  ariaLabel = 'Atur ulang filter',
  className = ''
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      className={`h-11 sm:h-9.5 px-3 rounded-xl border border-black/[0.10] dark:border-white/[0.12] bg-white dark:bg-white/[0.06] text-xs font-semibold text-[#6E6E73] dark:text-[#98989D] hover:bg-black/[0.04] dark:hover:bg-white/[0.10] hover:text-[#1D1D1F] dark:hover:text-white inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${className}`.trim()}
    >
      <X size={14} weight="bold" aria-hidden="true" />
      <span>{label}</span>
    </button>
  );
}
