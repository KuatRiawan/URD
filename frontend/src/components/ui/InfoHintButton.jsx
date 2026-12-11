import { useEffect, useRef, useState } from 'react';
import { Info, X } from '@phosphor-icons/react';

export function InfoHintButton({ title = 'Panduan', items = [], footer = null, label = 'Lihat panduan' }) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative inline-flex">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={label}
        aria-expanded={open}
        title={label}
        className={`h-9 w-9 inline-flex items-center justify-center rounded-[10px] border transition-colors cursor-pointer ${
          open
            ? 'border-[#C81E1E] bg-rose-50 dark:bg-rose-950/40 text-[#C81E1E] dark:text-rose-400'
            : 'border-black/[0.10] dark:border-white/[0.12] bg-white dark:bg-[#151821] text-[#6E6E73] dark:text-[#98989D] hover:text-[#1D1D1F] dark:hover:text-white hover:bg-black/[0.03] dark:hover:bg-white/[0.05]'
        }`}
      >
        <Info size={17} weight={open ? 'fill' : 'regular'} aria-hidden="true" />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={title}
          className="absolute right-0 top-11 z-40 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-black/[0.08] dark:border-white/[0.12] bg-white dark:bg-[#181C26] p-4 shadow-[0_12px_32px_-8px_rgba(15,23,42,0.22)] text-xs text-left space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-black/[0.06] dark:border-white/[0.08]">
            <span className="font-bold text-[#1D1D1F] dark:text-[#F5F5F7]">{title}</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Tutup panduan"
              className="p-1 rounded-md text-[#86868B] hover:text-[#1D1D1F] dark:hover:text-white cursor-pointer"
            >
              <X size={14} weight="bold" />
            </button>
          </div>
          {items.length > 0 && (
            <ol className="space-y-1.5 text-[#6E6E73] dark:text-[#98989D] leading-relaxed">
              {items.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="h-4 w-4 rounded-full bg-rose-50 dark:bg-rose-950/50 text-[#C81E1E] dark:text-rose-400 font-bold text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                    {idx + 1}
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ol>
          )}
          {footer && (
            <div className="pt-2 border-t border-black/[0.06] dark:border-white/[0.08]">
              {footer}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
