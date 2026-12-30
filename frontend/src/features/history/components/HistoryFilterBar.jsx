import {
  FilterBarCard,
  FILTER_SELECT_CLASS,
  FilterResetButton,
  SearchInput
} from '../../../components/ui/SearchFilterBar.jsx';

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
    <FilterBarCard className="sm:flex-col lg:flex-row lg:items-center">
      <SearchInput
        ariaLabel="Cari Unit, No. Seri, Booking, Klien"
        value={search}
        onChange={setSearch}
        placeholder="Cari unit alat, nomor seri, nomor Booking, atau klien..."
      />

      <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full lg:w-auto">
        <select
          aria-label="Filter Perusahaan Klien"
          value={clientFilter}
          onChange={(e) => setClientFilter(e.target.value)}
          className={`${FILTER_SELECT_CLASS} min-w-0 sm:w-52`}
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
          className={`${FILTER_SELECT_CLASS} min-w-0 sm:w-48`}
        >
          <option value="">Semua Kategori</option>
          {categories.map((cat) => (
            <option key={cat.id} value={cat.id}>
              [{cat.code}] {cat.name}
            </option>
          ))}
        </select>

        {hasActiveFilter && onReset && (
          <FilterResetButton className="col-span-2 sm:col-span-1" onClick={onReset} />
        )}
      </div>
    </FilterBarCard>
  );
}
