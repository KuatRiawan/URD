import { useEffect, useRef, useState } from 'react';

function prefersReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function formatNumber(num, { decimals = 0, formatLocale = false }) {
  const fixed = decimals > 0 ? Number(num.toFixed(decimals)) : Math.round(num);
  if (formatLocale) {
    return fixed.toLocaleString('id-ID', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    });
  }
  return decimals > 0 ? fixed.toFixed(decimals) : String(fixed);
}

/**
 * Menampilkan angka KPI dengan animasi hitung halus (cubic ease-out) saat pertama
 * kali dimuat atau ketika nilai berubah (mis. ganti filter periode).
 * Menghormati preferensi `prefers-reduced-motion` dan deterministik pada mode test.
 */
export function AnimatedCounter({
  value,
  duration = 550,
  decimals = 0,
  prefix = '',
  suffix = '',
  fallback = '0',
  className = '',
  formatLocale = false,
  forceAnimate = false
}) {
  const isInvalid =
    value === null ||
    value === undefined ||
    value === '' ||
    !Number.isFinite(Number(value));
  const target = isInvalid ? null : Number(value);

  const isTestMode =
    typeof import.meta !== 'undefined' &&
    import.meta.env?.MODE === 'test' &&
    !forceAnimate;

  const shouldAnimate =
    target !== null &&
    duration > 0 &&
    typeof window !== 'undefined' &&
    typeof window.requestAnimationFrame === 'function' &&
    !prefersReducedMotion() &&
    !isTestMode;

  const [displayValue, setDisplayValue] = useState(() =>
    target === null ? null : shouldAnimate ? 0 : target
  );
  const previousRef = useRef(target === null ? 0 : shouldAnimate ? 0 : target);

  useEffect(() => {
    if (target === null) {
      setDisplayValue(null);
      previousRef.current = 0;
      return undefined;
    }

    if (!shouldAnimate) {
      setDisplayValue(target);
      previousRef.current = target;
      return undefined;
    }

    const from = previousRef.current;
    if (from === target) {
      setDisplayValue(target);
      return undefined;
    }

    let rafId = null;
    let startTime = null;

    const tick = (timestamp) => {
      if (startTime === null) startTime = timestamp;
      const elapsed = timestamp - startTime;
      const progress = Math.min(1, elapsed / duration);
      // Cubic ease-out: mulai responsif, melambat halus saat mendekati angka akhir
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = from + (target - from) * eased;

      if (progress < 1) {
        setDisplayValue(current);
        rafId = window.requestAnimationFrame(tick);
      } else {
        setDisplayValue(target);
        previousRef.current = target;
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [target, duration, shouldAnimate]);

  const combinedClass = `tabular-nums ${className}`.trim();

  if (target === null || displayValue === null) {
    return <span className={combinedClass}>{fallback}</span>;
  }

  return (
    <span className={combinedClass}>
      {prefix}
      {formatNumber(displayValue, { decimals, formatLocale })}
      {suffix}
    </span>
  );
}
