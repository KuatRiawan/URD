import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';

const mockGet = vi.fn();
const mockPost = vi.fn();
const mockPut = vi.fn();
const mockPatch = vi.fn();
const mockDelete = vi.fn();

vi.mock('../../lib/api/axios.js', () => ({
  api: {
    get: (...args) => mockGet(...args),
    post: (...args) => mockPost(...args),
    put: (...args) => mockPut(...args),
    patch: (...args) => mockPatch(...args),
    delete: (...args) => mockDelete(...args)
  }
}));

vi.mock('../../components/ui/FeedbackProvider.jsx', () => ({
  useToast: () => vi.fn(),
  useConfirm: () => async () => true,
  useFeedback: () => ({
    toast: vi.fn(),
    confirm: async () => true
  })
}));

import { LhppDetailModal } from '../lhpp/components/LhppDetailModal.jsx';
import { InspectorCompetencyTab } from '../users/components/InspectorCompetencyTab.jsx';
import { SuperAdminDashboardView } from '../dashboard/components/SuperAdminDashboardView.jsx';
import { AuditLogPage } from '../audit-log/AuditLogPage.jsx';

describe('Stage 5 Frontend — AK3 Competency, Super Admin & Audit Log', () => {
  it('LhppDetailModal shows role + SKP in Admin AK3 dropdown (Inspector & Manager)', async () => {
    mockGet.mockImplementation((url) => {
      if (String(url).startsWith('/lhpp/eligible-ak3')) {
        return Promise.resolve({
          data: {
            items: [
              {
                id: 'u-insp',
                full_name: 'Budi Inspector',
                role: 'INSPECTOR',
                category_code: 'PAA',
                category_name: 'Pesawat Angkat',
                certificate_no: 'SKP-INSP-01',
                valid_until: '2029-12-31'
              },
              {
                id: 'u-mgr',
                full_name: 'Rani Manager',
                role: 'PIMPINAN',
                category_code: 'PAA',
                category_name: 'Pesawat Angkat',
                certificate_no: 'SKP-MGR-02',
                valid_until: '2029-12-31'
              }
            ]
          }
        });
      }
      return Promise.resolve({ data: {} });
    });

    render(
      <MemoryRouter>
        <LhppDetailModal
          open
          onClose={() => {}}
          detailLhpp={{
            id: 'lhpp-1',
            status: 'MENUNGGU_REVIEW_ADMIN',
            category_code: 'PAA',
            category_name: 'Pesawat Angkat',
            source_file_name: 'draft.pdf',
            inspectorDuration: { status: 'NORMAL', label: 'Normal', color: 'green', days: 4, stopped: true }
          }}
          currentUserId="u-admin"
          canManage
          isInspector={false}
          isPimpinan={false}
          isMarketing={false}
          submitting={false}
        />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Budi Inspector.*SKP-INSP-01/)).toBeInTheDocument();
      expect(screen.getByText(/Rani Manager.*SKP-MGR-02/)).toBeInTheDocument();
    });
  });

  it('LhppDetailModal shows AK3 approval controls to assigned Manager and read-only to unassigned Manager', () => {
    const baseLhpp = {
      id: 'lhpp-2',
      status: 'MENUNGGU_PENGESAHAN_AK3',
      specialist_ak3_id: 'u-mgr-assigned',
      specialist_ak3_name: 'Rani Manager',
      category_code: 'PAA',
      category_name: 'Pesawat Angkat',
      source_file_name: 'review.pdf',
      inspectorDuration: { status: 'NORMAL', label: 'Normal', color: 'green', days: 5, stopped: true }
    };

    const { rerender } = render(
      <MemoryRouter>
        <LhppDetailModal
          open
          onClose={() => {}}
          detailLhpp={baseLhpp}
          currentUserId="u-mgr-assigned"
          canManage={false}
          isInspector={false}
          isPimpinan
          isMarketing={false}
          submitting={false}
        />
      </MemoryRouter>
    );
    expect(screen.getByText(/Pengesahan LHPP \(AK3 Spesialis\)/)).toBeInTheDocument();
    expect(screen.queryByText(/Mode Pantau Eksekutif \(Hanya Baca\)/)).not.toBeInTheDocument();

    rerender(
      <MemoryRouter>
        <LhppDetailModal
          open
          onClose={() => {}}
          detailLhpp={baseLhpp}
          currentUserId="u-mgr-other"
          canManage={false}
          isInspector={false}
          isPimpinan
          isMarketing={false}
          submitting={false}
        />
      </MemoryRouter>
    );
    expect(screen.queryByText(/Pengesahan LHPP \(AK3 Spesialis\)/)).not.toBeInTheDocument();
    expect(screen.getByText(/Mode Pantau Eksekutif \(Hanya Baca\)/)).toBeInTheDocument();
  });

  it('InspectorCompetencyTab loads live categories including ID 8 (ANCHOR)', async () => {
    mockGet.mockImplementation((url) => {
      if (url === '/inspectors') {
        return Promise.resolve({
          data: {
            items: [
              {
                id: 'ins-1',
                fullName: 'Eko Inspector',
                email: 'eko@urd.local',
                role: 'INSPECTOR',
                isActive: true,
                competencies: []
              }
            ]
          }
        });
      }
      if (url === '/objects/categories') {
        return Promise.resolve({
          data: {
            items: [
              { id: 1, code: 'PAA', name: 'Pesawat Angkat' },
              { id: 8, code: 'ANCHOR', name: 'Anchor dan Lifeline' }
            ]
          }
        });
      }
      return Promise.resolve({ data: {} });
    });

    render(<InspectorCompetencyTab />);
    await waitFor(() => expect(screen.getByText('Eko Inspector')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: /Tambah Lisensi SKP/i }));
    await waitFor(() => {
      expect(screen.getByText(/\[ANCHOR\] Anchor dan Lifeline/)).toBeInTheDocument();
      expect(screen.getByText(/Ruang Lingkup Kompetensi/)).toBeInTheDocument();
    });
  });

  it('SuperAdminDashboardView displays honest "Belum Ada Backup" when totalBackups is 0', () => {
    render(
      <MemoryRouter>
        <SuperAdminDashboardView
          user={{ role: 'ADMIN_SISTEM', fullName: 'Admin Sistem' }}
          data={{
            metrics: { totalUsers: 5, totalInspectors: 2, totalBackups: 0, totalDomains: 7, totalAuditLogs: 12 },
            systemInfo: { databaseVersion: 'PostgreSQL 18.3', databaseSize: '12 MB', auditTriggerActive: true, configuredRolesCount: 5 },
            recentAudits: []
          }}
        />
      </MemoryRouter>
    );
    expect(screen.getByText(/Belum Ada Backup/)).toBeInTheDocument();
    expect(screen.getByText('7 Bidang K3')).toBeInTheDocument();
    expect(screen.getByText('PostgreSQL 18.3')).toBeInTheDocument();
  });

  it('AuditLogPage renders real entity options and formatted audit summary', async () => {
    mockGet.mockResolvedValueOnce({
      data: {
        items: [
          {
            id: 1,
            created_at: '2026-12-25T10:00:00Z',
            user_name: 'Admin Sistem',
            user_role: 'ADMIN_SISTEM',
            action: 'LHPP_AK3_APPROVE',
            entity: 'lhpp_documents',
            summary: { lhppNo: '0001/LHPP', certificateNo: 'SKP-123' },
            ip_address: '127.0.0.1'
          }
        ],
        total: 1
      }
    });

    render(
      <MemoryRouter>
        <AuditLogPage />
      </MemoryRouter>
    );
    await waitFor(() => {
      expect(screen.getAllByText('LHPP_AK3_APPROVE').length).toBeGreaterThanOrEqual(1);
      expect(screen.getByRole('option', { name: 'Kategori Alat K3' }).value).toBe('object_categories');
      expect(screen.getByRole('option', { name: 'Laporan LHPP' }).value).toBe('lhpp_documents');
    });
  });
});
