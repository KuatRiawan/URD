import {
  FilterBarCard,
  FILTER_SELECT_CLASS,
  FilterResetButton,
  SearchInput
} from '../../../components/ui/SearchFilterBar.jsx';

export function DistributionFilterBar({
  searchQuery,
  setSearchQuery,
  targetFilter,
  setTargetFilter,
  statusFilter,
  setStatusFilter,
  onReset
}) {
  const hasFilter = Boolean(searchQuery || targetFilter || statusFilter);

  return (
    <FilterBarCard className="sm:flex-col lg:flex-row lg:items-center">
      <SearchInput
        value={searchQuery}
        onChange={setSearchQuery}
        ariaLabel="Cari nomor resi, Booking, PO, BAP, klien, atau objek uji"
        placeholder="Cari nomor resi, Booking, nomor PO/SPK, BAP, klien, atau objek uji..."
      />
      <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full lg:w-auto">
        <select
          value={targetFilter}
          onChange={(e) => setTargetFilter(e.target.value)}
          aria-label="Filter Target Penerima"
          className={`${FILTER_SELECT_CLASS} min-w-0`}
        >
          <option value="">Semua Target</option>
          <option value="KLIEN">Klien</option>
          <option value="DISNAKER">Disnaker</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter Status Pengiriman"
          className={`${FILTER_SELECT_CLASS} min-w-0`}
        >
          <option value="">Semua Status</option>
          <option value="SIAP_DIKIRIM">Siap Dikirim</option>
          <option value="DIKIRIM">Dalam Pengiriman</option>
          <option value="DITERIMA">Telah Diterima</option>
        </select>
        {hasFilter && onReset && (
          <FilterResetButton className="col-span-2 sm:col-span-1" onClick={onReset} />
        )}
      </div>
    </FilterBarCard>
  );
}
