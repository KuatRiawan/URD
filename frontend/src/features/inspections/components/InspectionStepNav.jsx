import { Camera, IdentificationBadge } from '@phosphor-icons/react';

// Formulir lapangan Inspector hanya memiliki dua tab utama:
// 1. Data Umum (dari Booking & unit alat)
// 2. Dokumentasi Pemeriksaan (dengan kategori dinamis buatan Inspector)
export const INSPECTION_TABS = [
  { id: 1, title: 'Data Umum', sub: 'Klien dan unit', icon: IdentificationBadge },
  { id: 2, title: 'Dokumentasi Pemeriksaan', sub: 'Foto lapangan', icon: Camera }
];

export function InspectionStepNav({
  formStep = 1,
  setFormStep,
  photosCount = 0
}) {
  return (
    <div
      role="tablist"
      aria-label="Navigasi Formulir Inspeksi"
      className="grid grid-cols-2 gap-1.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800/70 p-1"
    >
      {INSPECTION_TABS.map((tab) => {
        const Icon = tab.icon;
        const isActive = formStep === tab.id;
        const subText =
          tab.id === 2
            ? `${photosCount} Foto`
            : tab.sub;

        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => setFormStep(tab.id)}
            className={`min-h-[48px] px-2.5 sm:px-3 py-2 rounded-xl text-left transition-all flex items-center gap-2 sm:gap-2.5 cursor-pointer ${
              isActive
                ? 'bg-white dark:bg-slate-900 text-[#C81E1E] dark:text-rose-400 shadow-xs ring-1 ring-[#C81E1E]/25 dark:ring-rose-500/30'
                : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-800'
            }`}
          >
            <span
              className={`h-6 w-6 rounded-full inline-flex items-center justify-center text-[11px] font-bold shrink-0 ${
                isActive
                  ? 'bg-[#C81E1E] text-white'
                  : 'bg-slate-200/80 dark:bg-slate-700 text-slate-500 dark:text-slate-300'
              }`}
              aria-hidden="true"
            >
              {tab.id}
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-[11.5px] sm:text-sm font-bold tracking-tight leading-tight truncate">
                {tab.title}
              </div>
              <div className="text-[10.5px] sm:text-[11px] text-slate-500 dark:text-slate-400 leading-tight mt-0.5 flex items-center gap-1 truncate">
                <Icon size={12} weight={isActive ? 'fill' : 'regular'} aria-hidden="true" className="shrink-0" />
                <span className="truncate">{subText}</span>
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
}
