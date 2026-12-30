import { ROLE_OPTIONS } from '../../../lib/utils/format.js';
import {
  FilterBarCard,
  FILTER_SELECT_CLASS,
  FilterResetButton,
  SearchInput
} from '../../../components/ui/SearchFilterBar.jsx';

export function UserFilterBar({ q, setQ, roleFilter, setRoleFilter }) {
  const hasFilter = Boolean(q || roleFilter);

  return (
    <FilterBarCard>
      <SearchInput
        value={q}
        onChange={setQ}
        ariaLabel="Cari pengguna"
        placeholder="Cari nama atau email"
      />
      <div className="flex items-center gap-2 w-full sm:w-auto">
        <select
          aria-label="Filter Peran Pengguna"
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className={`${FILTER_SELECT_CLASS} flex-1 sm:flex-initial`}
        >
          <option value="">Semua peran</option>
          {ROLE_OPTIONS.map(({ value, label }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        {hasFilter && (
          <FilterResetButton
            onClick={() => {
              setQ('');
              setRoleFilter('');
            }}
          />
        )}
      </div>
    </FilterBarCard>
  );
}

