import { useEffect, useRef } from 'react';

const INACTIVE_TONE_CLASSES = {
  slate: 'bg-slate-100 dark:bg-white/[0.08] text-slate-600 dark:text-slate-300',
  amber: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  blue: 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300',
  emerald: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
  rose: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300',
  purple: 'bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300',
  indigo: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300'
};

/**
 * Tab filter horizontal bergaya pill (mengikuti referensi halaman Suket & Pengiriman).
 * Digunakan seragam di tampilan mobile agar tab tidak terbungkus dua baris.
 */
export function MobileFilterTabs({
  items = [],
  value,
  onChange,
  ariaLabel,
  className = '',
  role = 'tablist'
}) {
  const containerRef = useRef(null);
  const itemRole = role === 'tablist' ? 'tab' : undefined;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const selector = role === 'tablist' ? '[aria-selected="true"]' : '[aria-pressed="true"]';
    const activeEl = container.querySelector(selector);
    if (activeEl && typeof activeEl.scrollIntoView === 'function') {
      activeEl.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
    }
  }, [value, role]);

  if (!items.length) return null;

  return (
    <div
      ref={containerRef}
      role={role}
      aria-label={ariaLabel}
      className={`flex gap-2 overflow-x-auto scrollbar-none pb-1 -mx-1 px-1 ${className}`.trim()}
    >
      {items.map((item) => {
        const active = value === item.value;
        const Icon = item.icon;
        const toneClass = INACTIVE_TONE_CLASSES[item.tone] || INACTIVE_TONE_CLASSES.slate;
        const hasCount = item.count !== undefined && item.count !== null;

        return (
          <button
            key={item.value || '__ALL__'}
            type="button"
            role={itemRole}
            aria-selected={role === 'tablist' ? active : undefined}
            aria-pressed={role !== 'tablist' ? active : undefined}
            onClick={() => onChange?.(item.value)}
            className={`min-h-9 px-3 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              active
                ? 'bg-[#C81E1E] border-[#C81E1E] text-white shadow-xs'
                : 'bg-white dark:bg-[#151821] border-black/[0.08] dark:border-white/[0.10] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.05]'
            }`}
          >
            {Icon && <Icon size={14} weight={active ? 'fill' : 'regular'} className="shrink-0" aria-hidden="true" />}
            <span>{item.label}</span>
            {hasCount && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                  active ? 'bg-white/20 text-white' : toneClass
                }`}
              >
                {item.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

