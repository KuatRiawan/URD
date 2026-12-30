import { ORDER_STATUS_LABELS } from '../../../lib/utils/format.js';
import {
  FilterBarCard,
  FILTER_SELECT_CLASS,
  FilterResetButton,
  SearchInput
} from '../../../components/ui/SearchFilterBar.jsx';

export function OrderFilterBar({ q, setQ, statusFilter, setStatusFilter }) {
  const hasFilter = Boolean(q || statusFilter);

  return (
    <FilterBarCard>
      <SearchInput
        ariaLabel="Cari nomor Booking, nomor PO/SPK, atau nama klien"
        value={q}
        onChange={setQ}
        placeholder="Cari Booking, PO, atau klien"
      />
      <div className="flex items-center gap-2 w-full sm:w-auto">
        <select
          aria-label="Filter Status Booking"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className={`${FILTER_SELECT_CLASS} flex-1 sm:flex-initial`}
        >
          <option value="">Semua Status Booking</option>
          {Object.entries(ORDER_STATUS_LABELS).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
        {hasFilter && (
          <FilterResetButton
            onClick={() => {
              setQ('');
              setStatusFilter('');
            }}
          />
        )}
      </div>
    </FilterBarCard>
  );
}
