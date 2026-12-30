import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from '@phosphor-icons/react';
import { useDialogFocus } from './useDialogFocus.js';

const SIZE_CLASSES = {
  sm: 'max-w-md',        // 448px (Konfirmasi, dialog singkat)
  md: 'max-w-lg',        // 512px (Form standar ringkas)
  lg: 'max-w-2xl',       // 672px (Form 2-kolom standar)
  xl: 'max-w-4xl',       // 896px (Form wizard multi-step, import)
  '2xl': 'max-w-5xl',    // 1024px (Pratinjau berkas/review)
  full: 'max-w-6xl'      // 1152px (Lembar kerja inspeksi teknis)
};

// R-26 & R-32: Modal dapat ditutup dengan Escape, klik latar, atau geser bawah (mobile bottom sheet).
export function Modal({
  open,
  isOpen,
  onClose,
  title,
  subtitle,
  children,
  footer,
  maxWidth,
  size = 'md',
  closeOnBackdrop = true,
  closeOnEscape = true,
  fullScreenMobile = false,
  noBodyScroll = false,
  closeAriaLabel = 'Tutup dialog'
}) {
  const visible = Boolean(open ?? isOpen);
  const panelRef = useRef(null);
  const dragStartYRef = useRef(null);
  const [dragOffset, setDragOffset] = useState(0);
  useDialogFocus(visible, panelRef, onClose, closeOnEscape);

  useEffect(() => {
    if (!visible) return undefined;
    setDragOffset(0);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [visible]);

  if (!visible) return null;

  const widthClass = maxWidth || SIZE_CLASSES[size] || SIZE_CLASSES.md;
  const isMobileFull = fullScreenMobile;

  const handleTouchStart = (e) => {
    if (!closeOnBackdrop || typeof window === 'undefined' || window.innerWidth >= 640) return;
    dragStartYRef.current = e.touches?.[0]?.clientY ?? null;
  };

  const handleTouchMove = (e) => {
    if (dragStartYRef.current === null) return;
    const currentY = e.touches?.[0]?.clientY;
    if (typeof currentY !== 'number') return;
    const delta = currentY - dragStartYRef.current;
    setDragOffset(delta > 0 ? Math.min(200, delta) : 0);
  };

  const handleTouchEnd = () => {
    if (dragStartYRef.current === null) return;
    dragStartYRef.current = null;
    if (dragOffset > 70 && closeOnBackdrop) {
      setDragOffset(0);
      onClose?.();
    } else {
      setDragOffset(0);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex justify-center items-end p-0 sm:items-center sm:p-5 md:p-6 overflow-y-auto overscroll-contain"
      role="dialog"
      aria-modal="true"
      aria-label={title || 'Dialog'}
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-950/40 dark:bg-black/55 backdrop-blur-[1.5px] transition-opacity duration-200 animate-fade-in"
        onClick={(e) => {
          if (e.target === e.currentTarget && closeOnBackdrop) {
            onClose?.();
          }
        }}
        aria-hidden="true"
      />

      {/* Panel Modal: Bottom Sheet konsisten di mobile, centered dialog di tablet/desktop */}
      <div
        ref={panelRef}
        tabIndex={-1}
        style={dragOffset > 0 ? { transform: `translateY(${dragOffset}px)`, transition: 'none' } : undefined}
        className={`relative min-w-0 w-full ${widthClass} sm:my-auto text-left bg-white dark:bg-[#161922] border border-slate-200/90 dark:border-slate-800 shadow-[0_20px_60px_-15px_rgba(0,0,0,0.14),0_0_0_1px_rgba(0,0,0,0.03)] dark:shadow-[0_25px_65px_-15px_rgba(0,0,0,0.55),0_0_0_1px_rgba(255,255,255,0.06)] flex flex-col ${
          isMobileFull
            ? 'h-[95dvh] sm:h-auto sm:max-h-[88vh]'
            : 'max-h-[92dvh] sm:max-h-[86vh]'
        } rounded-t-[24px] sm:rounded-2xl animate-sheet-up sm:animate-pop-in overflow-hidden z-10 focus:outline-none`}
      >
        {/* Handle bar khusus mobile bottom sheet */}
        <div
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={handleTouchEnd}
          className="sm:hidden flex justify-center pt-2.5 pb-0.5 shrink-0 touch-pan-y"
          aria-hidden="true"
        >
          <span className="w-10 h-1 rounded-full bg-black/20 dark:bg-white/25" />
        </div>

        {/* Header Modal */}
        <div
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={handleTouchEnd}
          className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800/80 px-4 py-3 sm:px-6 sm:py-4 shrink-0 bg-white dark:bg-[#161922]"
        >
          <div className="min-w-0 pr-2">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 tracking-[-0.015em] leading-snug line-clamp-2 sm:truncate break-words">
              {title}
            </h2>
            {subtitle && (
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 line-clamp-1 sm:truncate">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={closeAriaLabel}
            className="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 sm:h-9 sm:w-9 shrink-0 inline-flex items-center justify-center rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C81E1E]"
          >
            <X size={16} weight="bold" aria-hidden="true" />
          </button>
        </div>

        {/* Konten Scrollable */}
        <div
          className={
            noBodyScroll
              ? 'p-2 sm:p-4 overflow-hidden flex-1 flex flex-col min-h-0 bg-white dark:bg-[#161922]'
              : 'px-4 py-4 sm:px-6 sm:py-5 overflow-y-auto flex-1 overscroll-contain min-h-0 bg-white dark:bg-[#161922]'
          }
        >
          {children}
        </div>

        {/* Footer Modal */}
        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-100 dark:border-slate-800/80 bg-slate-50/75 dark:bg-[#12151D]/80 px-4 py-3 sm:px-6 sm:py-4 pb-[max(0.875rem,env(safe-area-inset-bottom))] rounded-b-none sm:rounded-b-2xl shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
