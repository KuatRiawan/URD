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
      className="grid grid-cols-2 gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800/70 p-1"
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
            className={`min-h-[48px] px-2 sm:px-3 py-2 rounded-lg text-left transition-all flex items-center gap-1.5 sm:gap-2.5 cursor-pointer ${
              isActive
                ? 'bg-white dark:bg-slate-900 text-[#C81E1E] dark:text-rose-400 shadow-xs ring-1 ring-slate-200 dark:ring-slate-700'
                : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-800'
            }`}
          >
            <Icon
              size={18}
              weight={isActive ? 'bold' : 'regular'}
              aria-hidden="true"
              className={isActive ? 'text-[#C81E1E] dark:text-rose-400 shrink-0' : 'text-slate-400 shrink-0'}
            />
            <div className="min-w-0">
              <div className="text-[11px] sm:text-sm font-extrabold tracking-wide leading-tight whitespace-normal">
                {tab.title}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight mt-0.5 whitespace-normal">
                {subText}
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
}
