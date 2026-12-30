import { FilterBarCard, SearchInput } from '../../../components/ui/SearchFilterBar.jsx';

export function ClientFilterBar({ q, onSearchChange }) {
  return (
    <FilterBarCard>
      <SearchInput
        ariaLabel="Cari nama klien, bidang usaha, atau NPWP"
        value={q}
        onChange={onSearchChange}
        placeholder="Cari nama perusahaan klien, bidang usaha, atau NPWP..."
      />
    </FilterBarCard>
  );
}
