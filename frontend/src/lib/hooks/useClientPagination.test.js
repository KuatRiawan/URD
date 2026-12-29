import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useClientPagination } from './useClientPagination.js';

describe('useClientPagination', () => {
  it('slices items by pageSize and navigates between pages', () => {
    const items = Array.from({ length: 18 }, (_, i) => i + 1);
    const { result } = renderHook(() => useClientPagination(items, 15, 'all'));

    expect(result.current.page).toBe(1);
    expect(result.current.total).toBe(18);
    expect(result.current.totalPages).toBe(2);
    expect(result.current.paginatedItems).toHaveLength(15);
    expect(result.current.paginatedItems[0]).toBe(1);
    expect(result.current.paginatedItems[14]).toBe(15);

    act(() => {
      result.current.setPage(2);
    });
    expect(result.current.page).toBe(2);
    expect(result.current.paginatedItems).toEqual([16, 17, 18]);
  });

  it('clamps page when items shrink and resets to page 1 when resetKey changes', () => {
    const full = Array.from({ length: 20 }, (_, i) => i + 1);
    const { result, rerender } = renderHook(
      ({ items, resetKey }) => useClientPagination(items, 10, resetKey),
      { initialProps: { items: full, resetKey: 'k1' } }
    );

    act(() => {
      result.current.setPage(2);
    });
    expect(result.current.page).toBe(2);

    // Shrink total to 5 without changing resetKey -> clamps to page 1
    rerender({ items: [1, 2, 3, 4, 5], resetKey: 'k1' });
    expect(result.current.page).toBe(1);
    expect(result.current.totalPages).toBe(1);
    expect(result.current.paginatedItems).toEqual([1, 2, 3, 4, 5]);

    // Grow back, go to page 2, then change resetKey -> resets to page 1
    rerender({ items: full, resetKey: 'k1' });
    act(() => {
      result.current.setPage(2);
    });
    expect(result.current.page).toBe(2);

    rerender({ items: full, resetKey: 'k2' });
    expect(result.current.page).toBe(1);
    expect(result.current.paginatedItems).toHaveLength(10);
  });
});
