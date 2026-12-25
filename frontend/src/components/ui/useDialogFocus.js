import { useEffect, useRef } from 'react';

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const dialogStack = [];

export function useDialogFocus(open, dialogRef, onClose, closeOnEscape = true) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return undefined;
    const previousFocus = document.activeElement;
    dialogStack.push(dialogRef);
    const isTop = () => dialogStack.at(-1) === dialogRef;

    const getFocusable = () => [
      ...(dialogRef.current?.querySelectorAll(FOCUSABLE_SELECTOR) || [])
    ].filter(el => !el.closest('[hidden], [inert], [aria-hidden="true"]') &&
      !el.matches('input[type="hidden"], :disabled') && (el.checkVisibility?.({ visibilityProperty: true }) ?? getComputedStyle(el).display !== 'none'));

    // Fokus awal yang cerdas: prioritaskan input form, hindari tombol tutup header
    const focusTimer = window.setTimeout(() => {
      const panel = dialogRef.current;
      // Pengguna mungkin sudah mengetik sebelum transisi pembuka selesai.
      if (!panel || !isTop() || panel.contains(document.activeElement)) return;

      // 1. Elemen input/select/textarea pertama yang aktif (untuk form/wizard)
      const firstField = getFocusable().find(el => el.matches('select, input:not([type=file]), textarea'));
      if (firstField) {
        firstField.focus({ preventScroll: true });
        return;
      }

      // 2. Jika bukan formulir input, ambil elemen fokusabel pertama yang BUKAN tombol tutup dialog
      const items = getFocusable();
      const nonCloseItem = items.find((el) => {
        const aria = (el.getAttribute('aria-label') || '').toLowerCase();
        return !aria.includes('tutup') && !aria.includes('close');
      });

      if (nonCloseItem) {
        nonCloseItem.focus({ preventScroll: true });
        return;
      }

      // 3. Fallback: fokus pada panel modal itu sendiri, jangan tombol tutup
      panel.focus?.({ preventScroll: true });
    }, 40);

    const handleKeyDown = (event) => {
      if (!isTop() || event.defaultPrevented) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        if (!closeOnEscape) return;
        onCloseRef.current?.();
        return;
      }
      if (event.key !== 'Tab') return;
      const items = getFocusable();
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', handleKeyDown);
      const restore = isTop();
      dialogStack.splice(dialogStack.lastIndexOf(dialogRef), 1);
      if (restore && previousFocus instanceof HTMLElement && previousFocus.isConnected) {
        previousFocus.focus();
      }
    };
  }, [open, dialogRef, closeOnEscape]);
}
