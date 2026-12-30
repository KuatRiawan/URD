import {
  FilterBarCard,
  FILTER_SELECT_CLASS,
  FilterResetButton,
  SearchInput
} from '../../../components/ui/SearchFilterBar.jsx';

export function ObjectFilterBar({
  q,
  setQ,
  categoryId,
  setCategoryId,
  clientId,
  setClientId,
  categories,
  clients,
  onResetPage
}) {
  const hasFilter = Boolean(q.trim() || categoryId || clientId);

  return (
    <FilterBarCard className="sm:flex-col lg:flex-row lg:items-center">
      <SearchInput
        ariaLabel="Cari nama objek, merek, atau nomor seri"
        value={q}
        onChange={(value) => {
          onResetPage();
          setQ(value);
        }}
        placeholder="Cari nama alat, merek, atau nomor seri..."
      />

      <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full lg:w-auto">
        <select
          aria-label="Filter kategori objek K3"
          value={categoryId}
          onChange={(e) => {
            onResetPage();
            setCategoryId(e.target.value);
          }}
          className={`${FILTER_SELECT_CLASS} min-w-0 sm:w-48`}
        >
          <option value="">Semua Kategori</option>
          {categories.map((cat) => (
            <option key={cat.id} value={cat.id}>
              [{cat.code}] {cat.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter perusahaan klien"
          value={clientId}
          onChange={(e) => {
            onResetPage();
            setClientId(e.target.value);
          }}
          className={`${FILTER_SELECT_CLASS} min-w-0 sm:w-52`}
        >
          <option value="">Semua Klien</option>
          {clients.map((cl) => (
            <option key={cl.id} value={cl.id}>
              {cl.name}
            </option>
          ))}
        </select>

        {hasFilter && (
          <FilterResetButton
            className="col-span-2 sm:col-span-1"
            onClick={() => {
              onResetPage();
              setQ('');
              setCategoryId('');
              setClientId('');
            }}
          />
        )}
      </div>
    </FilterBarCard>
  );
}
