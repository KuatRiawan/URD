import { Sun, Moon, Desktop } from '@phosphor-icons/react';

const THEMES = [
  { key: 'light', title: 'Terang', icon: Sun },
  { key: 'dark', title: 'Gelap', icon: Moon },
  { key: 'system', title: 'Sistem', icon: Desktop }
];

export function AppearanceTab({ theme, setTheme }) {
  return (
    <div className="rounded-2xl border border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-[#151821] p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03),0_8px_24px_-4px_rgba(0,0,0,0.03)] space-y-3">
      <div>
        <h2 className="text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">Tema Tampilan</h2>
        <p className="text-xs text-[#6E6E73] dark:text-[#98989D] mt-0.5">
          Pilih tampilan terang, gelap, atau ikuti perangkat.
        </p>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {THEMES.map((item) => {
          const IconComp = item.icon;
          const isSelected = theme === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setTheme(item.key)}
              className={`flex items-center justify-center gap-1.5 h-10 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                isSelected
                  ? 'border-[#C81E1E] bg-[#C81E1E]/[0.06] text-[#C81E1E] dark:text-rose-400'
                  : 'border-black/[0.08] dark:border-white/[0.10] bg-[#F5F5F7]/60 dark:bg-white/[0.03] text-[#6E6E73] dark:text-[#98989D] hover:text-[#1D1D1F] dark:hover:text-white'
              }`}
            >
              <IconComp size={15} weight="bold" />
              <span>{item.title}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
