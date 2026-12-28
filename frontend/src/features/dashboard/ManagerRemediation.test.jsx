import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { InspectionHeaderSection } from '../inspections/components/InspectionHeaderSection.jsx';
import { WorkQueueWidget } from './WorkQueueWidget.jsx';
import { ExecutiveDashboardView } from './components/ExecutiveDashboardView.jsx';
import { LhppDetailModal } from '../lhpp/components/LhppDetailModal.jsx';
import { api } from '../../lib/api/axios.js';

vi.mock('../../components/ui/FeedbackProvider.jsx', () => ({
  useToast: () => vi.fn(),
  useConfirm: () => vi.fn().mockResolvedValue(true),
  useFeedback: () => ({ confirm: vi.fn().mockResolvedValue(true) })
}));

describe('Stage 4 — Manager Read-Only & Monitoring Frontend Suite', () => {
  it('InspectionHeaderSection hides "Minta Revisi" mutation button for PIMPINAN and MANAGER', () => {
    const detail = {
      inspection: {
        id: 'insp-1',
        status: 'TERKIRIM',
        object_name: 'Overhead Crane',
        client_name: 'PT Uji',
        order_no: 'ORD-01'
      }
    };

    for (const role of ['PIMPINAN', 'MANAGER']) {
      const { unmount } = render(
        <InspectionHeaderSection
          activeDetail={detail}
          user={{ id: 'u-1', role }}
          onReopenInspection={vi.fn()}
        />
      );
      expect(screen.queryByRole('button', { name: /Minta Revisi/i })).not.toBeInTheDocument();
      unmount();
    }
  });

  it('WorkQueueWidget displays SUKET_EXPIRING and LHPP_AK3_APPROVAL badges and counts SUKET_EXPIRING in Suket & Distribusi tab', async () => {
    const getSpy = vi.spyOn(api, 'get').mockResolvedValue({
      data: {
        total: 2,
        shown: 2,
        truncated: false,
        items: [
          {
            id: 'suket-1',
            type: 'SUKET_EXPIRING',
            urgency: 'TINGGI',
            title: 'Suket K3 Kedaluwarsa dlm 5 Hari: SK-001',
            description: 'Objek: Crane - Klien: PT Uji',
            actionLabel: 'Tinjau Suket',
            link: '/app/suket'
          },
          {
            id: 'lhpp-ak3-1',
            type: 'LHPP_AK3_APPROVAL',
            urgency: 'TINGGI',
            title: 'Pengesahan LHPP Ahli K3: Crane',
            description: 'Klien: PT Uji · Inspector: Budi',
            actionLabel: 'Pantau Pengesahan',
            link: '/app/lhpp?lhppId=1'
          }
        ]
      }
    });

    render(
      <MemoryRouter>
        <WorkQueueWidget summary={{}} />
      </MemoryRouter>
    );

    expect(await screen.findByText('Suket Jatuh Tempo')).toBeInTheDocument();
    expect(screen.getByText('Pengesahan Ahli K3')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Suket & Distribusi/i }));
    expect(screen.getByText(/Suket K3 Kedaluwarsa dlm 5 Hari/i)).toBeInTheDocument();
    expect(screen.queryByText(/Pengesahan LHPP Ahli K3/i)).not.toBeInTheDocument();

    getSpy.mockRestore();
  });

  it('ExecutiveDashboardView maps Proses BAP to bapDraft and links LHPP Terbit to monitoring', () => {
    const summaryData = {
      role: 'MANAGER',
      metrics: {
        totalOrders: 10,
        newOrders: 2,
        activeOrders: 5,
        completedOrders: 3,
        waitingInspectionUnits: 4,
        inspectingUnits: 9,
        bapDraft: 2,
        lhppWaitingReview: 1,
        revisionUnits: 0,
        lhppPublished: 6,
        suketPublished: 4,
        overdueUnits: 0,
        openIssues: 0,
        documentPipeline: { bap_draft: 2, dist_pending: 1, suket_published: 4 }
      },
      fieldOperations: { summary: { total: 0, notStarted: 0, inProgress: 0, completed: 0, delayed: 0 }, units: [] },
      inspectorWorkload: [],
      recentOrders: [],
      recentActivities: []
    };

    const getSpy = vi.spyOn(api, 'get').mockResolvedValue({ data: { total: 0, shown: 0, items: [] } });

    render(
      <MemoryRouter initialEntries={['/app/dashboard?tab=overview']}>
        <ExecutiveDashboardView data={summaryData} user={{ id: 'm-1', role: 'MANAGER', fullName: 'Manager QA' }} />
      </MemoryRouter>
    );

    const bapStepLink = screen.getByRole('link', { name: /3\. Proses BAP/i });
    expect(bapStepLink).toHaveAttribute('href', '/app/bap?status=DRAF');
    expect(bapStepLink.textContent).toContain('2');
    expect(bapStepLink.textContent).not.toContain('9');

    const lhppLink = screen.getByRole('link', { name: /6\. LHPP Terbit/i });
    expect(lhppLink).toHaveAttribute('href', '/app/lhpp?view=monitoring');

    getSpy.mockRestore();
  });

  it('LhppDetailModal renders strictly read-only with a single preview button for MANAGER', () => {
    const lhpp = {
      id: 'lhpp-1',
      lhpp_no: 'LHPP-001',
      status: 'MENUNGGU_REVIEW_ADMIN',
      object_name: 'Forklift 5T',
      client_name: 'PT Uji',
      order_no: 'ORD-01',
      source_file_id: 'file-1',
      source_file_name: 'LHPP-001.docx'
    };

    render(
      <MemoryRouter>
        <LhppDetailModal
          open={true}
          onClose={vi.fn()}
          detailLhpp={lhpp}
          detailRevisions={[]}
          canManage={false}
          isPimpinan={true}
          isInspector={false}
          currentUserId="mgr-1"
          handlePreviewUploadedDoc={vi.fn()}
          handlePreviewPdf={vi.fn()}
        />
      </MemoryRouter>
    );

    expect(screen.getAllByRole('button', { name: /Pratinjau & Unduh LHPP/i })).toHaveLength(1);
    expect(screen.queryByRole('button', { name: /Tinjau berkas Inspector/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Teruskan ke Ahli K3|Sahkan|Kembalikan|Kirim ke Admin/i })).not.toBeInTheDocument();
  });
});
