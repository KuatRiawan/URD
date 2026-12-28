import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router';
import { FeedbackProvider } from '../../components/ui/FeedbackProvider.jsx';
import { api } from '../../lib/api/axios.js';
import { SuketPage } from './SuketPage.jsx';
import { CertificateMonitoringView } from './components/CertificateMonitoringView.jsx';

vi.mock('../../app/providers/AuthProvider.jsx', () => ({
  useAuth: () => ({ user: { id: 'admin-1', role: 'ADMIN_KANTOR' } })
}));

vi.mock('../../lib/api/axios.js', () => ({
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn() }
}));

describe('SuketPage registration queue', () => {
  it('opens the selected LHPP task with the matching object prefilled', async () => {
    api.get.mockImplementation((path) => {
      if (path === '/suket') return Promise.resolve({ data: { items: [] } });
      if (path === '/objects') {
        return Promise.resolve({
          data: { items: [{ id: 'object-1', name: 'Forklift', client_name: 'PT Klien', serial_number: 'SN-1' }] }
        });
      }
      if (path === '/lhpp') {
        return Promise.resolve({
          data: {
            items: [
              { id: 'lhpp-1', object_id: 'object-1', lhpp_no: 'LHPP/2026/001', object_name: 'Forklift', status: 'FINAL' }
            ]
          }
        });
      }
      if (path === '/dashboard/work-queue') {
        return Promise.resolve({
          data: {
            items: [
              {
                id: 'suket-pending-1',
                type: 'SUKET_RECORDING',
                title: 'Suket Disnaker Belum Dicatat: Forklift',
                description: 'LHPP LHPP/2026/001 terbit tapi belum memiliki registrasi Suket.',
                objectId: 'object-1',
                lhppId: 'lhpp-1',
                lhppNo: 'LHPP/2026/001'
              }
            ]
          }
        });
      }
      return Promise.reject(new Error(`Unexpected API request: ${path}`));
    });

    render(
      <FeedbackProvider>
        <MemoryRouter initialEntries={['/app/suket?view=register&lhppId=lhpp-1&objectId=object-1']}>
          <Routes>
            <Route path="/app/suket" element={<SuketPage />} />
          </Routes>
        </MemoryRouter>
      </FeedbackProvider>
    );

    const task = await screen.findByText('Suket Disnaker Belum Dicatat: Forklift');
    expect(task.closest('[data-highlighted="true"]')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Print \/ Unduh LHPP/i })).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: 'Catat Suket' }));

    expect(await screen.findByRole('dialog', { name: 'Catat Pengajuan ke Disnaker' })).toBeInTheDocument();
    expect(screen.getByLabelText('Objek Uji K3 *')).toHaveValue('object-1');
    expect(screen.getByLabelText('Referensi Dokumen LHPP')).toHaveValue('lhpp-1');
    expect(screen.getByLabelText('Status Pengajuan *')).toHaveValue('DIAJUKAN');
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/dashboard/work-queue'));
  });

  it('supports 1-click Catat Suket Terbit from Suket list and calls PATCH /suket/:id', async () => {
    api.get.mockImplementation((path) => {
      if (path === '/suket') {
        return Promise.resolve({
          data: {
            total: 1,
            items: [
              {
                id: 'suket-pending-row',
                object_name: 'Forklift',
                client_name: 'PT Klien',
                serial_number: 'SN-1',
                category_code: 'PAA',
                status: 'DIAJUKAN',
                issuer: 'Disnakertrans'
              }
            ]
          }
        });
      }
      if (path === '/dashboard/work-queue') return Promise.resolve({ data: { items: [] } });
      return Promise.resolve({ data: { items: [] } });
    });
    api.patch.mockResolvedValue({ data: { suket: { id: 'suket-pending-row', status: 'TERBIT' } } });

    render(
      <FeedbackProvider>
        <MemoryRouter initialEntries={['/app/suket']}>
          <Routes>
            <Route path="/app/suket" element={<SuketPage />} />
          </Routes>
        </MemoryRouter>
      </FeedbackProvider>
    );

    const [btn] = await screen.findAllByRole('button', { name: /Catat Suket Terbit/i });
    fireEvent.click(btn);

    fireEvent.change(screen.getByLabelText(/Nomor Sertifikat \/ Suket/i), {
      target: { value: '566/OPSI-A/2026' }
    });
    fireEvent.click(screen.getByRole('button', { name: /Simpan Suket Terbit/i }));

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith(
        '/suket/suket-pending-row',
        expect.objectContaining({ suketNo: '566/OPSI-A/2026', status: 'TERBIT' })
      );
    });
  });

  it('renders Disnaker Suket SLA pills using 1-20 green, 21-30 yellow, and >30 red thresholds', async () => {
    api.get.mockImplementation((path) => {
      if (path === '/clients') return Promise.resolve({ data: { items: [] } });
      if (path === '/suket/monitoring') {
        return Promise.resolve({
          data: {
            total: 3,
            summary: { total: 3, berkasDisiapkan: 0, diajukan: 1, dalamProses: 2, perluPerbaikan: 0, terbit: 0, distributed: 0 },
            items: [
              { id: 's-1', object_name: 'Forklift A', client_name: 'PT A', status: 'DIAJUKAN', process_days: 20 },
              { id: 's-2', object_name: 'Crane B', client_name: 'PT B', status: 'DALAM_PROSES', process_days: 25 },
              { id: 's-3', object_name: 'Boiler C', client_name: 'PT C', status: 'DALAM_PROSES', process_days: 31 }
            ]
          }
        });
      }
      return Promise.resolve({ data: { items: [] } });
    });

    render(
      <FeedbackProvider>
        <MemoryRouter>
          <CertificateMonitoringView />
        </MemoryRouter>
      </FeedbackProvider>
    );

    expect((await screen.findAllByText('Normal · 20 hari')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Perlu Perhatian · 25 hari').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Terlambat · 31 hari').length).toBeGreaterThan(0);
  });
});
