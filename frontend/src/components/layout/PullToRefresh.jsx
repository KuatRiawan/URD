import { useRef, useState } from 'react';
import { ArrowDown, ArrowsClockwise } from '@phosphor-icons/react';

const PULL_THRESHOLD = 64;
const MAX_PULL = 96;

export function PullToRefresh({ children }) {
  const [pullDistance, setPullDistance] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const startYRef = useRef(null);
  const pullingRef = useRef(false);

  const canStartPull = () => {
    if (typeof window === 'undefined') return false;
    if (window.innerWidth >= 1024) return false;
    if (window.scrollY > 4) return false;
    if (document.querySelector('[role="dialog"]')) return false;
    return true;
  };

  const handleTouchStart = (e) => {
    if (refreshing || !canStartPull()) {
      startYRef.current = null;
      return;
    }
    startYRef.current = e.touches?.[0]?.clientY ?? null;
    pullingRef.current = false;
  };

  const handleTouchMove = (e) => {
    if (refreshing || startYRef.current === null) return;
    if (window.scrollY > 4) {
      startYRef.current = null;
      setPullDistance(0);
      return;
    }
    const currentY = e.touches?.[0]?.clientY;
    if (typeof currentY !== 'number') return;
    const delta = currentY - startYRef.current;
    if (delta > 10) {
      pullingRef.current = true;
      const damped = Math.min(MAX_PULL, Math.round(delta * 0.55));
      setPullDistance(damped);
    } else if (pullingRef.current) {
      setPullDistance(0);
    }
  };

  const handleTouchEnd = () => {
    if (refreshing || startYRef.current === null) {
      startYRef.current = null;
      return;
    }
    startYRef.current = null;
    const shouldRefresh = pullingRef.current && pullDistance >= PULL_THRESHOLD;
    pullingRef.current = false;

    if (!shouldRefresh) {
      setPullDistance(0);
      return;
    }

    setRefreshing(true);
    setPullDistance(48);
    window.dispatchEvent(new Event('urd:refresh'));
    window.dispatchEvent(new Event('urd:work-updated'));

    setTimeout(() => {
      setRefreshing(false);
      setPullDistance(0);
    }, 650);
  };

  const ready = pullDistance >= PULL_THRESHOLD;
  const showIndicator = pullDistance > 8 || refreshing;

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
      className="relative"
    >
      <div
        aria-live="polite"
        className={`lg:hidden flex items-center justify-center overflow-hidden transition-[height,opacity] duration-150 ${
          showIndicator ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
        style={{ height: showIndicator ? `${Math.max(pullDistance, refreshing ? 44 : 0)}px` : '0px' }}
      >
        <div className="inline-flex items-center gap-2 rounded-full bg-white dark:bg-[#1E222D] border border-black/[0.08] dark:border-white/[0.10] px-3.5 py-1.5 text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] shadow-xs">
          {refreshing ? (
            <>
              <ArrowsClockwise size={14} weight="bold" className="animate-spin text-[#C81E1E]" />
              <span>Memuat ulang...</span>
            </>
          ) : (
            <>
              <ArrowDown
                size={14}
                weight="bold"
                className={`text-[#C81E1E] transition-transform duration-150 ${ready ? 'rotate-180' : ''}`}
              />
              <span>{ready ? 'Lepas untuk memuat ulang' : 'Tarik untuk memuat ulang'}</span>
            </>
          )}
        </div>
      </div>
      {children}
    </div>
  );
}
