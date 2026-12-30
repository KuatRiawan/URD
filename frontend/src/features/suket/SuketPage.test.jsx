import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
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

describe('SuketPage unified workflow (Opsi 1)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('submits a SIAP_AJUKAN unit to Disnaker via POST /suket/workflow/submit-dinas', async () => {
    api.get.mockImplementation((path) => {
      if (path === '/suket/workflow') {
        return Promise.resolve({
          data: {
            total: 1,
            counts: { all: 1, siapAjukan: 1, prosesDisnaker: 0, belumBayar: 0, siapKirim: 0, terkirim: 0, expiringSoon: 0 },
            items: [
              {
                row_key: 'lhpp-1',
                stage: 'SIAP_AJUKAN',
                lhpp_id: 'lhpp-1',
                lhpp_no: 'LHPP/2026/001',
                lhpp_approved_at: '2026-10-25T02:00:00Z',
                object_id: 'object-1',
                object_name: 'Forklift',
                serial_number: 'SN-1',
                client_name: 'PT Klien',
                po_number: 'PO-001',
                payment_status: 'BELUM_BAYAR'
              }
            ]
          }
        });
      }
      return Promise.resolve({ data: { items: [] } });
    });
    api.post.mockResolvedValue({ data: { updatedCount: 1, items: [] } });

    render(
      <FeedbackProvider>
        <MemoryRouter initialEntries={['/app/suket?stage=SIAP_AJUKAN']}>
          <Routes>
            <Route path="/app/suket" element={<SuketPage />} />
          </Routes>
        </MemoryRouter>
      </FeedbackProvider>
    );

    const [btn] = await screen.findAllByRole('button', { name: /Catat Ajukan/i });
    fireEvent.click(btn);
    expect(await screen.findByRole('dialog', { name: /Catat Pengajuan ke Disnaker/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Simpan Pengajuan/i }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        '/suket/workflow/submit-dinas',
        expect.objectContaining({
          items: [expect.objectContaining({ lhppId: 'lhpp-1', objectId: 'object-1' })]
        })
      );
    });
  });

  it('requires Nomor Suket when recording TERBIT and calls PATCH /suket/:id', async () => {
    api.get.mockImplementation((path) => {
      if (path === '/suket/workflow') {
        return Promise.resolve({
          data: {
            total: 1,
            counts: { all: 1, siapAjukan: 0, prosesDisnaker: 1, belumBayar: 0, siapKirim: 0, terkirim: 0, expiringSoon: 0 },
            items: [
              {
                row_key: 'lhpp-2',
                stage: 'PROSES_DISNAKER',
                suket_id: 'suket-2',
                suket_status: 'DIAJUKAN',
                submitted_date: '2026-10-26',
                lhpp_id: 'lhpp-2',
                lhpp_no: 'LHPP/2026/002',
                object_id: 'object-2',
                object_name: 'Crane',
                serial_number: 'SN-2',
                client_name: 'PT Klien 2',
                processDuration: { days: 12, color: 'green', label: 'Normal' }
              }
            ]
          }
        });
      }
      return Promise.resolve({ data: { items: [] } });
    });
    api.patch.mockResolvedValue({ data: { suket: { id: 'suket-2', status: 'TERBIT' } } });

    render(
      <FeedbackProvider>
        <MemoryRouter initialEntries={['/app/suket?stage=PROSES_DISNAKER']}>
          <Routes>
            <Route path="/app/suket" element={<SuketPage />} />
          </Routes>
        </MemoryRouter>
      </FeedbackProvider>
    );

    const [btn] = await screen.findAllByRole('button', { name: /Catat Terbit/i });
    fireEvent.click(btn);

    const noInput = screen.getByLabelText(/Nomor Sertifikat \/ Suket/i);
    expect(noInput).toBeRequired();
    fireEvent.change(noInput, { target: { value: '566/OPSI-1/2026' } });
    fireEvent.click(screen.getByRole('button', { name: /Simpan Suket Terbit/i }));

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith(
        '/suket/suket-2',
        expect.objectContaining({ suketNo: '566/OPSI-1/2026', status: 'TERBIT' })
      );
    });
  });

  it('uses Belum Bayar (never Hold) and calls POST /suket/workflow/payment', async () => {
    api.get.mockImplementation((path) => {
      if (path === '/suket/workflow') {
        return Promise.resolve({
          data: {
            total: 1,
            counts: { all: 1, siapAjukan: 0, prosesDisnaker: 0, belumBayar: 1, siapKirim: 0, terkirim: 0, expiringSoon: 0 },
            items: [
              {
                row_key: 'lhpp-3',
                stage: 'BELUM_BAYAR',
                suket_id: 'suket-3',
                suket_no: '566/BB/2026',
                suket_status: 'TERBIT',
                issued_date: '2026-12-20',
                valid_until: '2027-12-20',
                days_remaining: 356,
                payment_status: 'BELUM_BAYAR',
                distribution_status: 'BELUM_DIKIRIM',
                client_email: 'pic@klien.co.id',
                object_name: 'Boiler',
                serial_number: 'SN-3',
                client_name: 'PT Klien 3'
              }
            ]
          }
        });
      }
      return Promise.resolve({ data: { items: [] } });
    });
    api.post.mockResolvedValue({ data: { updatedCount: 1, items: [] } });

    render(
      <FeedbackProvider>
        <MemoryRouter initialEntries={['/app/suket?stage=BELUM_BAYAR']}>
          <Routes>
            <Route path="/app/suket" element={<SuketPage />} />
          </Routes>
        </MemoryRouter>
      </FeedbackProvider>
    );

    expect((await screen.findAllByText('Belum Bayar')).length).toBeGreaterThan(0);
    expect(screen.queryByText(/\bHold\b/i)).not.toBeInTheDocument();

    const [btn] = await screen.findAllByRole('button', { name: /Sudah Dibayar/i });
    fireEvent.click(btn);
    fireEvent.click(await screen.findByRole('button', { name: /Simpan Sudah Dibayar/i }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        '/suket/workflow/payment',
        expect.objectContaining({ suketIds: ['suket-3'], paymentStatus: 'SUDAH_DIBAYAR' })
      );
    });
  });

  it('delivers SIAP_KIRIM unit via POST /suket/workflow/deliver-client and shows reminder status on TERKIRIM', async () => {
    api.get.mockImplementation((path) => {
      if (path === '/suket/workflow') {
        return Promise.resolve({
          data: {
            total: 2,
            counts: { all: 2, siapAjukan: 0, prosesDisnaker: 0, belumBayar: 0, siapKirim: 1, terkirim: 1, expiringSoon: 1 },
            items: [
              {
                row_key: 'lhpp-4',
                stage: 'SIAP_KIRIM',
                suket_id: 'suket-4',
                suket_no: '566/SK/2026',
                suket_status: 'TERBIT',
                issued_date: '2026-12-20',
                valid_until: '2027-12-20',
                days_remaining: 356,
                payment_status: 'SUDAH_DIBAYAR',
                distribution_status: 'BELUM_DIKIRIM',
                order_id: 'ord-4',
                client_email: 'pic4@klien.co.id',
                object_name: 'Elevator',
                serial_number: 'SN-4',
                client_name: 'PT Klien 4'
              },
              {
                row_key: 'lhpp-5',
                stage: 'TERKIRIM',
                suket_id: 'suket-5',
                suket_no: '566/TK/2026',
                suket_status: 'TERBIT',
                issued_date: '2026-01-10',
                valid_until: '2027-01-10',
                distributed_date: '2026-01-15',
                days_remaining: 12,
                payment_status: 'SUDAH_DIBAYAR',
                distribution_status: 'DITERIMA_KLIEN',
                order_id: 'ord-5',
                last_reminder_stage: 'H14',
                last_reminder_channel: 'EMAIL',
                client_email: 'pic5@klien.co.id',
                object_name: 'Generator',
                serial_number: 'SN-5',
                client_name: 'PT Klien 5'
              }
            ]
          }
        });
      }
      return Promise.resolve({ data: { items: [] } });
    });
    api.post.mockResolvedValue({ data: { updatedCount: 1, items: [] } });

    render(
      <FeedbackProvider>
        <MemoryRouter initialEntries={['/app/suket']}>
          <Routes>
            <Route path="/app/suket" element={<SuketPage />} />
          </Routes>
        </MemoryRouter>
      </FeedbackProvider>
    );

    expect((await screen.findAllByText(/Email H-14 terkirim/i)).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: /Cetak BAST/i }).length).toBeGreaterThan(0);

    const [btn] = await screen.findAllByRole('button', { name: /Catat Kirim/i });
    fireEvent.click(btn);
    fireEvent.click(await screen.findByRole('button', { name: /Simpan Pengiriman/i }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        '/suket/workflow/deliver-client',
        expect.objectContaining({ suketIds: ['suket-4'] })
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
