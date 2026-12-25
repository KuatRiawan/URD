import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Modal } from './Modal.jsx';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it('mempertahankan fokus saat nomor PO sudah mulai diketik', () => {
  vi.useFakeTimers();
  render(<Modal open title="Booking"><select aria-label="Sumber" /><input aria-label="PO" /></Modal>);
  const input = screen.getByLabelText('PO');
  input.focus();
  fireEvent.change(input, { target: { value: 'P' } });
  vi.advanceTimersByTime(60);
  expect(document.activeElement).toBe(input);
});

it('Escape hanya menutup konfirmasi yang paling atas', () => {
  const close = vi.fn();
  const cancel = vi.fn();
  render(<Modal open title="Detail" onClose={close} />);
  render(<Modal open title="Konfirmasi" onClose={cancel} />);
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(cancel).toHaveBeenCalledOnce();
  expect(close).not.toHaveBeenCalled();
});
