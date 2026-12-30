import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { FilterBarCard, FilterResetButton, SearchInput } from './SearchFilterBar.jsx';

describe('SearchFilterBar primitives', () => {
  it('renders SearchInput, emits onChange, and clears value when clear button is clicked', () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <FilterBarCard>
        <SearchInput
          value=""
          onChange={onChange}
          placeholder="Cari data..."
          ariaLabel="Cari data"
        />
      </FilterBarCard>
    );

    const input = screen.getByRole('searchbox', { name: 'Cari data' });
    expect(screen.queryByRole('button', { name: 'Hapus pencarian' })).toBeNull();

    fireEvent.change(input, { target: { value: 'Forklift' } });
    expect(onChange).toHaveBeenCalledWith('Forklift');

    rerender(
      <FilterBarCard>
        <SearchInput
          value="Forklift"
          onChange={onChange}
          placeholder="Cari data..."
          ariaLabel="Cari data"
        />
      </FilterBarCard>
    );

    const clearBtn = screen.getByRole('button', { name: 'Hapus pencarian' });
    fireEvent.click(clearBtn);
    expect(onChange).toHaveBeenCalledWith('');
  });

  it('invokes FilterResetButton onClick', () => {
    const onClick = vi.fn();
    render(<FilterResetButton onClick={onClick} />);
    fireEvent.click(screen.getByRole('button', { name: 'Atur ulang filter' }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
