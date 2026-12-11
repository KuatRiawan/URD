import { useEffect, useRef } from 'react';

/**
 * Sinkronisasi data otomatis tanpa tombol refresh manual:
 * - Memuat ulang otomatis ketika ada mutasi API sukses (`urd:work-updated`)
 * - Memuat ulang ketika pengguna kembali ke tab/jendela (`focus` / `visibilitychange`)
 * - Polling latar belakang ringan (default 30 detik) hanya saat tab aktif
 */
export function useAutoSync(callback, { enabled = true, intervalMs = 30000 } = {}) {
  const cbRef = useRef(callback);
  cbRef.current = callback;

  useEffect(() => {
    if (!enabled) return undefined;

    let debounceTimer = null;
    const trigger = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        cbRef.current?.();
      }, 250);
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') trigger();
    };

    const interval = intervalMs > 0 ? setInterval(trigger, intervalMs) : null;
    window.addEventListener('urd:work-updated', trigger);
    window.addEventListener('focus', trigger);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      if (interval) clearInterval(interval);
      window.removeEventListener('urd:work-updated', trigger);
      window.removeEventListener('focus', trigger);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [enabled, intervalMs]);
}
