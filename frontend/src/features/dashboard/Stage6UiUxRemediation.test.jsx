import { useRef, useState } from 'react';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { TopHeader } from '../../components/layout/TopHeader.jsx';
import { Badge, statusTone } from '../../components/ui/Badge.jsx';
import { ManagementDashboardView } from './components/ManagementDashboardView.jsx';
import { DistributionTable } from '../distributions/components/DistributionTable.jsx';
import { ClientPortalPage } from '../public/ClientPortalPage.jsx';
import { VerificationPage } from '../public/VerificationPage.jsx';
import { LhppTable } from '../lhpp/components/LhppTable.jsx';
import { IssuesPage } from '../issues/IssuesPage.jsx';
import { api } from '../../lib/api/axios.js';

let mockAuthUser = { id: 'u-1', role: 'ADMIN_KANTOR', fullName: 'Admin Kantor Test' };

vi.mock('../../app/providers/AuthProvider.jsx', () => ({
  useAuth: () => ({ user: mockAuthUser })
}));

vi.mock('../../app/providers/ThemeProvider.jsx', () => ({
  useTheme: () => ({ theme: 'light', preference: 'light', setPreference: vi.fn(), toggleTheme: vi.fn() })
}));

vi.mock('../../components/ui/FeedbackProvider.jsx', () => ({
  useToast: () => vi.fn(),
  useConfirm: () => vi.fn().mockResolvedValue(true),
  useFeedback: () => ({ toast: vi.fn(), confirm: vi.fn().mockResolvedValue(true) })
}));

vi.mock('../../lib/hooks/useAutoSync.js', () => ({
  useAutoSync: () => {}
}));

vi.mock('../inspections/components/OfflineSyncDrawer.jsx', () => ({
  OfflineSyncDrawer: () => null
}));

function TopHeaderHarness({ user }) {
  const [open, setOpen] = useState(true);
  const ref = useRef(null);
  return (
    <MemoryRouter>
      <TopHeader
        collapsed={false}
        toggleSidebar={vi.fn()}
        setSearchOpen={vi.fn()}
        unreadCount={0}
        setUnreadCount={vi.fn()}
        userMenuOpen={open}
        setUserMenuOpen={setOpen}
        userMenuRef={ref}
        user={user}
        handleLogout={vi.fn()}
        currentNav={{ label: 'Dashboard' }}
      />
    </MemoryRouter>
  );
}

describe('Stage 6 — UI/UX Audit & Remediation Regression Suite', () => {
  beforeEach(() => {
    mockAuthUser = { id: 'u-1', role: 'ADMIN_KANTOR', fullName: 'Admin Kantor Test' };
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('TopHeader profile dropdown excludes misplaced Notification Push link and closes on Escape', () => {
    render(<TopHeaderHarness user={{ id: 'sa-1', role: 'ADMIN_SISTEM', fullName: 'Super Admin' }} />);

    expect(screen.queryByText(/Lihat Semua & Pengaturan Push/i)).not.toBeInTheDocument();
    const trigger = screen.getByRole('button', { name: /Menu profil pengguna/i });
    expect(trigger).toHaveAttribute('aria-expanded', 'true');

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });

  it('Badge maps all 5-stage LHPP workflow statuses to distinct semantic tones', () => {
    expect(statusTone('SELESAI_DISTRIBUSI')).toBe('success');
    expect(statusTone('REVISI_INSPECTOR')).toBe('danger');
    expect(statusTone('MENUNGGU_REVIEW_ADMIN')).toBe('warning');
    expect(statusTone('MENUNGGU_PENGESAHAN_AK3')).toBe('warning');
    expect(statusTone('MENUNGGU_DISTRIBUSI_ADMIN')).toBe('warning');
    expect(statusTone('DISTRIBUSI_PROSES')).toBe('info');

    const { container } = render(<Badge status="SELESAI_DISTRIBUSI" />);
    expect(container.firstChild.className).toMatch(/emerald/);
  });

  it('ManagementDashboardView hides CSV export link for MARKETING and shows it for ADMIN_KANTOR', () => {
    const baseData = {
      metrics: { totalOrders: 3, activeOrders: 2, completedOrders: 1 },
      recentOrders: [],
      recentActivities: [],
      inspectorWorkload: []
    };
    vi.spyOn(api, 'get').mockResolvedValue({ data: { total: 0, shown: 0, items: [] } });

    const { unmount } = render(
      <MemoryRouter>
        <ManagementDashboardView
          user={{ id: 'mkt-1', role: 'MARKETING', fullName: 'Marketing Test' }}
          data={baseData}
          loadSummary={vi.fn()}
          refreshing={false}
          period="30d"
          setPeriod={vi.fn()}
        />
      </MemoryRouter>
    );
    const linksAsMarketing = screen.queryAllByRole('link');
    expect(linksAsMarketing.some((a) => (a.getAttribute('href') || '').includes('export-recap.csv'))).toBe(false);
    unmount();

    render(
      <MemoryRouter>
        <ManagementDashboardView
          user={{ id: 'adm-1', role: 'ADMIN_KANTOR', fullName: 'Admin Kantor Test' }}
          data={baseData}
          loadSummary={vi.fn()}
          refreshing={false}
          period="30d"
          setPeriod={vi.fn()}
        />
      </MemoryRouter>
    );
    const linksAsAdmin = screen.queryAllByRole('link');
    expect(linksAsAdmin.some((a) => (a.getAttribute('href') || '').includes('export-recap.csv?period=30d'))).toBe(true);
  });

  it('DistributionTable hides Catat Suket CTA for read-only Manager and shows it for Admin Kantor', () => {
    const distributions = [
      {
        id: 'dist-1',
        document_type: 'LHPP',
        document_id: 'lhpp-1',
        object_id: 'obj-1',
        target_destination: 'DISNAKER',
        status: 'DIKIRIM',
        suket_registered: false,
        client_name: 'PT Uji',
        order_no: 'ORD-10',
        object_name: 'Overhead Crane',
        serial_number: 'SN-01'
      }
    ];

    const { unmount } = render(
      <MemoryRouter>
        <DistributionTable
          distributions={distributions}
          canManageDistribution={false}
          onOpenUpdateModal={vi.fn()}
          onPreviewBast={vi.fn()}
          onDownloadBast={vi.fn()}
        />
      </MemoryRouter>
    );
    expect(screen.queryByRole('link', { name: /Catat Suket/i })).not.toBeInTheDocument();
    unmount();

    render(
      <MemoryRouter>
        <DistributionTable
          distributions={distributions}
          canManageDistribution={true}
          onOpenUpdateModal={vi.fn()}
          onPreviewBast={vi.fn()}
          onDownloadBast={vi.fn()}
        />
      </MemoryRouter>
    );
    expect(screen.getAllByRole('link', { name: /Catat Suket/i }).length).toBeGreaterThan(0);
  });

  it('ClientPortalPage renders single non-nested table, Indonesian status labels, and Verifikasi LHPP link', async () => {
    vi.spyOn(api, 'get').mockResolvedValue({
      data: {
        client: { name: 'PT Portal Uji', city: 'Jakarta' },
        orders: [
          {
            id: 'ord-1',
            order_no: 'ORD-01',
            po_number: 'PO-01',
            status: 'SELESAI',
            objects: [
              {
                objectId: 'obj-1',
                name: 'Forklift 3 Ton',
                serialNumber: 'FL-001',
                categoryCode: 'PAA',
                lhppStatus: 'SELESAI_DISTRIBUSI',
                lhppNo: '001/LHPP/2026',
                lhppVerificationCode: 'VER-ABC'
              }
            ]
          }
        ]
      }
    });

    const { container } = render(
      <MemoryRouter initialEntries={['/portal/tok-123']}>
        <Routes>
          <Route path="/portal/:token" element={<ClientPortalPage />} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText(/Verifikasi LHPP/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Selesai Distribusi/i).length).toBeGreaterThan(0);
    expect(container.querySelectorAll('table table').length).toBe(0);
  });

  it('IssuesPage keeps open detail form mounted when update fails instead of wiping page', async () => {
    vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/issues') {
        return Promise.resolve({
          data: {
            total: 1,
            items: [
              {
                id: 'iss-1',
                issue_no: 'KDL-001',
                title: 'Unit tidak siap di lokasi',
                description: 'Akses area belum dibuka',
                issue_type: 'UNIT_UNAVAILABLE',
                priority: 'NORMAL',
                status: 'DILAPORKAN',
                order_no: 'ORD-01',
                client_name: 'PT Uji',
                created_at: '2026-12-01T08:00:00Z'
              }
            ]
          }
        });
      }
      if (url === '/issues/iss-1') {
        return Promise.resolve({ data: { events: [], evidence: [] } });
      }
      return Promise.resolve({ data: { items: [] } });
    });

    vi.spyOn(api, 'patch').mockRejectedValue({
      response: { data: { error: { message: 'Server menolak pembaruan uji' } } }
    });

    render(
      <MemoryRouter initialEntries={['/app/issues']}>
        <IssuesPage />
      </MemoryRouter>
    );

    const openBtn = await screen.findByRole('button', { name: /Rincian & Tindak Lanjut/i });
    fireEvent.click(openBtn);

    const statusSelect = await screen.findByLabelText(/Status baru/i);
    fireEvent.change(statusSelect, { target: { value: 'SEDANG_DITANGANI' } });
    const noteInput = screen.getByLabelText(/Catatan tindakan/i);
    fireEvent.change(noteInput, { target: { value: 'Menghubungi PIC klien' } });

    fireEvent.click(screen.getByRole('button', { name: /Simpan tindak lanjut/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/Server menolak pembaruan uji/i);
    });
    expect(screen.getByText(/KDL-001/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Catatan tindakan/i)).toBeInTheDocument();
  });

  it('VerificationPage calls /verify/:code and renders backend documentTitle, clientName, unit, signers, and Terbit Resmi badge', async () => {
    const getSpy = vi.spyOn(api, 'get').mockResolvedValue({
      data: {
        verified: true,
        documentType: 'BAP',
        documentTitle: 'Berita Acara Riksa Uji (BAP)',
        documentNo: 'BAP/URD/XII/2026/0099',
        verificationCode: 'BAP-CODE-99',
        clientName: 'PT Verifikasi Uji',
        unit: { name: 'Overhead Crane 10T', serialNumber: 'OC-99', category: 'PAA - Pesawat Angkat' },
        signers: { inspector: 'Ir. Budi', client: 'Pak Andi' },
        inspectionDate: '2026-12-20',
        status: 'TERBIT_RESMI'
      }
    });

    render(
      <MemoryRouter initialEntries={['/verifikasi/BAP-CODE-99']}>
        <Routes>
          <Route path="/verifikasi/:code" element={<VerificationPage />} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText(/Berita Acara Riksa Uji \(BAP\)/i)).toBeInTheDocument();
    expect(getSpy).toHaveBeenCalledWith('/verify/BAP-CODE-99');
    expect(screen.getByText('PT Verifikasi Uji')).toBeInTheDocument();
    expect(screen.getByText('Overhead Crane 10T')).toBeInTheDocument();
    expect(screen.getByText(/Terbit Resmi/i)).toBeInTheDocument();
    expect(screen.getByText(/PIC Klien \(Pak Andi\): Tertanda/i)).toBeInTheDocument();
  });

  it('LhppTable shows Periksa & Sahkan for assigned AK3 Manager with SKP and Detail for Manager without SKP', () => {
    const items = [
      {
        id: 'lhpp-ak3-99',
        lhpp_no: 'DRAF-99',
        status: 'MENUNGGU_PENGESAHAN_AK3',
        specialist_ak3_id: 'mgr-skp-1',
        object_name: 'Forklift 3 Ton',
        category_code: 'PAA',
        serial_number: 'FL-99',
        client_name: 'PT Uji AK3',
        order_no: 'ORD-99',
        inspector_name: 'Inspector QA'
      }
    ];

    const { unmount } = render(
      <LhppTable
        items={items}
        inspectorId={null}
        currentUserId="mgr-no-skp-1"
        isAdmin={false}
        openDetail={vi.fn()}
        handlePreviewPdf={vi.fn()}
      />
    );
    expect(screen.queryByRole('button', { name: /Periksa & Sahkan/i })).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Detail/i }).length).toBeGreaterThan(0);
    unmount();

    render(
      <LhppTable
        items={items}
        inspectorId={null}
        currentUserId="mgr-skp-1"
        isAdmin={false}
        openDetail={vi.fn()}
        handlePreviewPdf={vi.fn()}
      />
    );
    expect(screen.getAllByRole('button', { name: /Periksa & Sahkan/i }).length).toBeGreaterThan(0);
  });
});
