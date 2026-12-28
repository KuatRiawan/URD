import { MagnifyingGlass, X } from '@phosphor-icons/react';

export function HistoryFilterBar({
  search,
  setSearch,
  clientFilter,
  setClientFilter,
  categoryFilter,
  setCategoryFilter,
  clients,
  categories,
  onReset
}) {
  const hasActiveFilter = Boolean(search.trim() || clientFilter || categoryFilter);

  return (
    <div className="bg-white dark:bg-[#151821] p-3 rounded-2xl border border-black/[0.06] dark:border-white/[0.08] shadow-[0_1px_2px_rgba(0,0,0,0.03)] flex flex-col lg:flex-row lg:items-center gap-2.5">
      <div className="relative flex-1 min-w-0">
        <MagnifyingGlass
          size={15}
          className="absolute left-3 top-1/2 -translate-y-1/2 text-[#86868B]"
          aria-hidden="true"
        />
        <input
          type="search"
          aria-label="Cari Unit, No. Seri, Booking, Klien"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari unit alat, nomor seri, nomor Booking, atau klien..."
          className="w-full h-9 pl-9 pr-3 text-xs border border-black/[0.08] dark:border-white/[0.10] rounded-xl bg-[#F5F5F7]/60 dark:bg-white/[0.04] text-[#1D1D1F] dark:text-[#F5F5F7] placeholder:text-[#86868B] focus:outline-hidden focus:bg-white dark:focus:bg-[#1C1F2B] focus:border-[#C81E1E]"
        />
      </div>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
        <select
          aria-label="Filter Perusahaan Klien"
          value={clientFilter}
          onChange={(e) => setClientFilter(e.target.value)}
          className="h-9 sm:w-52 px-3 text-xs border border-black/[0.08] dark:border-white/[0.10] rounded-xl bg-white dark:bg-[#1C1F2B] text-[#1D1D1F] dark:text-[#F5F5F7] cursor-pointer focus:outline-hidden focus:border-[#C81E1E]"
        >
          <option value="">Semua Klien</option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter Kategori Alat K3"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="h-9 sm:w-48 px-3 text-xs border border-black/[0.08] dark:border-white/[0.10] rounded-xl bg-white dark:bg-[#1C1F2B] text-[#1D1D1F] dark:text-[#F5F5F7] cursor-pointer focus:outline-hidden focus:border-[#C81E1E]"
        >
          <option value="">Semua Kategori</option>
          {categories.map((cat) => (
            <option key={cat.id} value={cat.id}>
              [{cat.code}] {cat.name}
            </option>
          ))}
        </select>

        {hasActiveFilter && onReset && (
          <button
            type="button"
            onClick={onReset}
            className="h-9 inline-flex items-center justify-center gap-1 px-3 rounded-xl border border-black/[0.08] dark:border-white/[0.10] bg-[#F5F5F7] dark:bg-white/[0.05] text-xs font-medium text-[#6E6E73] dark:text-[#98989D] hover:text-[#1D1D1F] dark:hover:text-white cursor-pointer shrink-0"
          >
            <X size={13} weight="bold" />
            <span>Hapus Filter</span>
          </button>
        )}
      </div>
    </div>
  );
}
