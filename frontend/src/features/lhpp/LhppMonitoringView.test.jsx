import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { BrowserRouter, MemoryRouter } from 'react-router';
import { LhppMonitoringView } from './components/LhppMonitoringView.jsx';
import { api } from '../../lib/api/axios.js';

vi.mock('../../lib/api/axios.js', () => ({
  api: {
    get: vi.fn()
  }
}));

const MOCK_MONITORING_ITEMS = [
  {
    id: 'lhpp-1',
    po_number: 'PO-2026-001',
    order_no: 'ORD/202612/0001',
    lhpp_no: 'LHPP-URD/2026/XII/0001',
    status: 'MENUNGGU_REVIEW_ADMIN',
    client_name: 'PT Uji Maju Jaya',
    object_name: 'Forklift Counterbalance 3T',
    serial_number: 'SN-FL-001',
    inspection_type_name: 'Pemeriksaan Berkala',
    inspector_name: 'Ir. Budi Santoso',
    inspected_at: '2026-12-01T02:00:00Z',
    submitted_to_admin_at: '2026-12-05T02:00:00Z',
    admin_review_status: 'BELUM_DIREVIEW',
    admin_reviewer_name: null,
    specialist_ak3_name: null,
    ak3_approval_status: 'BELUM_DISAHKAN',
    ak3_approved_at: null,
    client_distribution_status: 'BELUM_DIKIRIM',
    dinas_distribution_status: 'BELUM_DIKIRIM',
    inspectorDuration: { status: 'NORMAL', label: 'Normal', color: 'green', days: 5, stopped: true, revisionPeriods: [] },
    clientDistributionDuration: { status: 'BELUM_DIKIRIM', label: 'Belum Dikirim', color: 'neutral', days: null },
    dinasDistributionDuration: { status: 'BELUM_DIKIRIM', label: 'Belum Dikirim', color: 'neutral', days: null },
    distributionPhase: { code: 'BELUM_SIAP_DISTRIBUSI', label: 'Menunggu Pengesahan', isComplete: false },
    isDelayed: false,
    timeline: {
      stages: [
        { key: 'INSPECTION_STARTED', step: 1, label: 'Pemeriksaan dimulai', at: '2026-12-01T02:00:00Z', actor: 'Ir. Budi Santoso', done: true },
        { key: 'INSPECTOR_SUBMITTED', step: 2, label: 'Inspector mengirim LHPP', at: '2026-12-05T02:00:00Z', actor: 'Ir. Budi Santoso', done: true }
      ]
    }
  },
  {
    id: 'lhpp-2',
    po_number: 'PO-2026-002',
    order_no: 'ORD/202612/0002',
    lhpp_no: 'LHPP-URD/2026/XII/0002',
    status: 'REVISI_INSPECTOR',
    client_name: 'PT Konstruksi Utama',
    object_name: 'Overhead Crane 10T',
    serial_number: 'SN-OC-002',
    inspection_type_name: 'Pemeriksaan Pertama',
    inspector_name: 'Andi Wijaya',
    inspected_at: '2026-11-01T02:00:00Z',
    submitted_to_admin_at: null,
    admin_review_status: 'REVISI',
    admin_reviewer_name: 'Siti Admin',
    specialist_ak3_name: 'Ir. Rahmat AK3',
    ak3_approval_status: 'BELUM_DISAHKAN',
    ak3_approved_at: null,
    client_distribution_status: 'DIKIRIM',
    dinas_distribution_status: 'BELUM_DIKIRIM',
    inspectorDuration: {
      status: 'TERLAMBAT',
      label: 'Terlambat',
      color: 'red',
      days: 28,
      stopped: false,
      revisionPeriods: [{ returnedAt: '2026-11-20T02:00:00Z', resubmittedAt: null, reason: 'Uji defleksi belum dilampirkan', days: 6 }]
    },
    clientDistributionDuration: { status: 'PERLU_PERHATIAN', label: 'Perlu Perhatian', color: 'yellow', days: 25 },
    dinasDistributionDuration: { status: 'BELUM_DIKIRIM', label: 'Belum Dikirim', color: 'neutral', days: null },
    distributionPhase: { code: 'DIKIRIM_KLIEN', label: 'Sudah Dikirim ke Klien', isComplete: false },
    isDelayed: true,
    timeline: {
      stages: [
        { key: 'INSPECTION_STARTED', step: 1, label: 'Pemeriksaan dimulai', at: '2026-11-01T02:00:00Z', actor: 'Andi Wijaya', done: true }
      ]
    }
  }
];

describe('LhppMonitoringView Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockImplementation((url) => {
      if (url === '/lhpp/monitoring') {
        return Promise.resolve({
          data: {
            items: MOCK_MONITORING_ITEMS,
            total: 2,
            page: 1,
            limit: 20,
            summary: {
              total: 2,
              waitingInspector: 0,
              waitingAdminReview: 1,
              inspectorRevision: 1,
              waitingAk3Approval: 0,
              waitingAdminDistribution: 0,
              sentClient: 1,
              sentDinas: 0,
              distributionCompleted: 0,
              delayed: 1
            }
          }
        });
      }
      return Promise.resolve({ data: { items: [] } });
    });
  });

  it('menolak rentang terbalik dan menampilkan ambang durasi yang berbeda', async () => {
    render(<BrowserRouter><LhppMonitoringView onOpenDetail={vi.fn()} /></BrowserRouter>);
    expect(screen.getByText(/mulai hari ke-11,/)).toBeTruthy();
    expect(screen.getByText(/mulai hari ke-31,/)).toBeTruthy();
    fireEvent.click(screen.getByText('Filter'));
    fireEvent.change(screen.getByLabelText('Pemeriksaan dari'), {target:{value:'2026-12-05'}});
    fireEvent.change(screen.getByLabelText('Pemeriksaan sampai'), {target:{value:'2026-12-01'}});
    expect(await screen.findByText('Tanggal akhir mendahului tanggal awal.')).toBeTruthy();
  });

  it('menampilkan kegagalan pilihan filter tanpa menghapus laporan', async () => {
    api.get.mockRejectedValueOnce(new Error('offline'));
    render(<BrowserRouter><LhppMonitoringView onOpenDetail={vi.fn()} /></BrowserRouter>);
    expect(await screen.findByText(/Sebagian pilihan filter/)).toBeTruthy();
    expect((await screen.findAllByText('Perlu Perhatian · 25 hari')).length).toBeGreaterThan(0);
  });

  it('membedakan penerimaan klien dari pengiriman ke Dinas', async () => {
    api.get.mockImplementation(async url => ({ data: { items: url === '/lhpp/monitoring'
      ? [{ ...MOCK_MONITORING_ITEMS[1], status: 'DISTRIBUSI_PROSES',
           client_distribution_status: 'DITERIMA', dinas_distribution_status: 'DIKIRIM' }]
      : [] } }));
    render(<BrowserRouter><LhppMonitoringView onOpenDetail={vi.fn()} /></BrowserRouter>);
    expect((await screen.findAllByText('Klien · Diterima')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Dinas · Dikirim').length).toBeGreaterThan(0);
  });

  it('renders summary counts, SLA duration badges with text labels, and opens Timeline modal', async () => {
    const onOpenDetail = vi.fn();
    render(
      <BrowserRouter>
        <LhppMonitoringView onOpenDetail={onOpenDetail} />
      </BrowserRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByText('PO-2026-001 / ORD/202612/0001').length).toBeGreaterThan(0);
    });

    // Summary card labels present
    expect(screen.getByText('Total LHPP')).toBeDefined();
    expect(screen.getByText('Dokumen Terlambat')).toBeDefined();

    // SLA badges always show text + days alongside color
    expect(screen.getAllByText('Normal · 5 hari').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Terlambat · 28 hari').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Perlu Perhatian · 25 hari').length).toBeGreaterThan(0);

    // Open Timeline modal on second row
    const timelineButtons = screen.getAllByRole('button', { name: /Timeline/i });
    fireEvent.click(timelineButtons[0]);

    await waitFor(() => {
      expect(screen.getByText(/1\. Pemeriksaan dimulai/i)).toBeDefined();
      expect(screen.getByText(/2\. Inspector mengirim LHPP/i)).toBeDefined();
    });

    // Clicking delay summary filter passes delayCategory param
    fireEvent.click(screen.getByText('Dokumen Terlambat'));
    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith(
        '/lhpp/monitoring',
        expect.objectContaining({
          params: expect.objectContaining({ delayCategory: 'TERLAMBAT' })
        })
      );
    });
  });

  it('reads ?status= from sidebar submenu URL and removes duplicate in-page stage tab bar', async () => {
    render(
      <MemoryRouter initialEntries={['/app/lhpp-monitoring?status=MENUNGGU_REVIEW_ADMIN']}>
        <LhppMonitoringView onOpenDetail={vi.fn()} />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith(
        '/lhpp/monitoring',
        expect.objectContaining({
          params: expect.objectContaining({ status: 'MENUNGGU_REVIEW_ADMIN' })
        })
      );
    });

    expect(screen.getByRole('heading', { name: 'Pemeriksaan Admin' })).toBeDefined();
    expect(screen.queryByRole('group', { name: 'Tahap LHPP' })).toBeNull();
  });
});
