import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { OpenWaSession } from './OpenWaSession.jsx';
import { api } from '../../../lib/api/axios.js';

vi.mock('../../../lib/api/axios.js', () => ({ api: { get: vi.fn() } }));
afterEach(cleanup);

it('hanya memeriksa OpenWA saat diminta dan dapat mencoba lagi setelah gangguan', async () => {
  api.get.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ data: { connected: true } });
  render(<OpenWaSession />);
  expect(api.get).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Lihat status dan QR' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Coba lagi' }));
  expect(await screen.findByText('WhatsApp terhubung')).toBeDefined();
  expect(api.get).toHaveBeenCalledTimes(2);
  fireEvent.click(screen.getByRole('button', { name: 'Tutup penautan' }));
  expect(screen.queryByRole('status')).toBeNull();
});

it('menampilkan alasan dari server tanpa mencoba ulang kunci yang salah', async () => {
  api.get.mockRejectedValueOnce({ response: { data: {
    code: 'OPENWA_KEY_MISMATCH', message: 'Kunci OpenWA berbeda.'
  } } });
  render(<OpenWaSession />);
  fireEvent.click(screen.getByRole('button', { name: 'Lihat status dan QR' }));
  expect(await screen.findByText('Kunci OpenWA berbeda.')).toBeDefined();
  expect(screen.queryByRole('img')).toBeNull();
});
