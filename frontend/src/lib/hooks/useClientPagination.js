import { useEffect, useMemo, useRef, useState } from 'react';

/**
 * Pagination client-side yang seragam dengan PaginationBar.
 * Otomatis kembali ke halaman 1 ketika resetKey berubah dan menjaga
 * nomor halaman tetap valid bila jumlah data menyusut setelah filter/mutasi.
 */
export function useClientPagination(items = [], pageSize = 15, resetKey = '') {
  const [page, setPage] = useState(1);
  const prevResetKeyRef = useRef(resetKey);

  useEffect(() => {
    if (prevResetKeyRef.current !== resetKey) {
      prevResetKeyRef.current = resetKey;
      setPage(1);
    }
  }, [resetKey]);

  const total = Array.isArray(items) ? items.length : 0;
  const limit = Math.max(1, Number(pageSize) || 15);
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const safePage = Math.min(Math.max(1, page), totalPages);

  const paginatedItems = useMemo(() => {
    if (!Array.isArray(items) || items.length === 0) return [];
    const start = (safePage - 1) * limit;
    return items.slice(start, start + limit);
  }, [items, safePage, limit]);

  return {
    page: safePage,
    setPage,
    limit,
    total,
    totalPages,
    paginatedItems
  };
}
