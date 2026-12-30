import { BapTable } from '../bap/components/BapTable.jsx';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { getVisibleNav, getMobileNavConfig } from '../../components/layout/navConfig.js';
import { BapDetailModal } from '../bap/components/BapDetailModal.jsx';
import { DistributionTable } from '../distributions/components/DistributionTable.jsx';
import { ManagementDashboardView } from './components/ManagementDashboardView.jsx';

vi.mock('../../lib/api/axios.js', () => ({
  api: { get: vi.fn().mockResolvedValue({ data: { items: [] } }) }
}));

describe('Admin Kantor Workspace V2 UI & Workflow Verification', () => {
  it('1. menyertakan rute /app/bap (Berita Acara (BAP)) pada menu navigasi ADMIN_KANTOR dan tidak menampilkan Tinjauan Hasil Inspeksi', () => {
    const desktopNav = getVisibleNav('ADMIN_KANTOR');
    const bapItem = desktopNav.find((item) => item.to === '/app/bap');
    expect(bapItem).toBeDefined();
    expect(bapItem.label).toContain('Berita Acara (BAP)');

    const inspectionItem = desktopNav.find((item) => item.to === '/app/inspections');
    expect(inspectionItem).toBeUndefined();

    const mobileNav = getMobileNavConfig('ADMIN_KANTOR');
    const allMobileItems = [
      ...mobileNav.primary,
      ...mobileNav.moreGroups.flatMap((g) => g.items)
    ];
    expect(allMobileItems.some((item) => item.to === '/app/bap')).toBe(true);
    expect(allMobileItems.some((item) => item.to === '/app/inspections')).toBe(false);
  });

  it('2. BapDetailModal menampilkan tombol Finalisasi BAP untuk ADMIN_KANTOR saat LHPP sudah FINAL dan menyembunyikannya untuk INSPECTOR', () => {
    const baseBap = {
      id: 'bap-1',
      bap_no: '0001/BAP-PAA/URD/XI/2026',
      status: 'DRAF',
      version: 1,
      object_name: 'Overhead Crane 10 Ton',
      category_code: 'PAA',
      category_name: 'Pesawat Angkat dan Angkut',
      client_name: 'PT Industri Baja Nusantara',
      serial_number: 'SN-PAA-001',
      po_number: 'PO-2026-001',
      order_no: 'ORD-2026-001',
      lhpp_id: 'lhpp-1',
      lhpp_status: 'FINAL',
      conclusion: 'MEMENUHI_SYARAT',
      inspector_sig_file_id: 'sig-1',
      client_sig_file_id: 'sig-2',
      revisions: [
        {
          id: 'rev-1',
          version: 1,
          action: 'CREATED_FROM_LHPP',
          reason: 'Dibuat otomatis saat LHPP difinalisasi',
          actor_name: 'Admin Kantor',
          created_at: '2026-11-05T08:00:00Z'
        }
      ]
    };

    const noop = vi.fn();

    // Render sebagai ADMIN_KANTOR (canFinalize = true)
    const { unmount } = render(
      <MemoryRouter>
        <BapDetailModal
          selectedBap={baseBap}
          onClose={noop}
          detailLoading={false}
          feedback={null}
          canManage={true}
          canFinalize={true}
          draftForm={{
            inspectionDate: '2026-11-05',
            scopeItems: ['Pemeriksaan Visual'],
            isCompliant: true,
            inspectionNotes: 'Aman'
          }}
          setDraftForm={noop}
          toggleScopeItem={noop}
          scopeCatalog={['Pemeriksaan Visual']}
          handleSaveDraft={noop}
          sigForm={{ signerRole: 'AHLI_K3', signerName: 'Budi', signerTitle: 'Ahli K3' }}
          setSigForm={noop}
          handleSaveSignature={noop}
          handleFinalizeBap={noop}
          reopenReason=""
          setReopenReason={noop}
          handleReopenBap={noop}
          handlePreviewPdf={noop}
          handleDownloadPdf={noop}
          handleDownloadDocx={noop}
          handleDownloadBatchPoPdf={noop}
          submitting={false}
          navigate={noop}
        />
      </MemoryRouter>
    );

    const finalizeBtn = screen.getByRole('button', {
      name: /Finalisasi & Kunci BAP/i
    });
    expect(finalizeBtn).toBeInTheDocument();
    expect(finalizeBtn).not.toBeDisabled();
    expect(screen.getAllByText(/Versi #1/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/Riwayat Versi & Revisi BAP/i)).toBeInTheDocument();
    unmount();

    // Render sebagai INSPECTOR (canFinalize = false) -> tombol Finalisasi BAP tidak boleh muncul
    render(
      <MemoryRouter>
        <BapDetailModal
          selectedBap={baseBap}
          onClose={noop}
          detailLoading={false}
          feedback={null}
          canManage={true}
          canFinalize={false}
          draftForm={{
            inspectionDate: '2026-11-05',
            scopeItems: ['Pemeriksaan Visual'],
            isCompliant: true,
            inspectionNotes: 'Aman'
          }}
          setDraftForm={noop}
          toggleScopeItem={noop}
          scopeCatalog={['Pemeriksaan Visual']}
          handleSaveDraft={noop}
          sigForm={{ signerRole: 'AHLI_K3', signerName: 'Budi', signerTitle: 'Ahli K3' }}
          setSigForm={noop}
          handleSaveSignature={noop}
          handleFinalizeBap={noop}
          reopenReason=""
          setReopenReason={noop}
          handleReopenBap={noop}
          handlePreviewPdf={noop}
          handleDownloadPdf={noop}
          handleDownloadDocx={noop}
          handleDownloadBatchPoPdf={noop}
          submitting={false}
          navigate={noop}
        />
      </MemoryRouter>
    );

    expect(
      screen.queryByRole('button', {
        name: /Finalisasi & Kunci BAP/i
      })
    ).toBeNull();
  });

  it('3. BapDetailModal menampilkan identitas 1 Unit = 1 BAP dan tombol Finalisasi BAP mandiri', () => {
    const noop = vi.fn();
    render(
      <MemoryRouter>
        <BapDetailModal
          selectedBap={{
            id: 'bap-2',
            bap_no: '0002/BAP-PUBT/URD/XI/2026',
            status: 'DRAF',
            version: 1,
            object_name: 'Steam Boiler 5 Ton',
            category_code: 'PUBT',
            category_name: 'Pesawat Uap dan Bejana Tekan',
            client_name: 'PT Energi Nusantara',
            lhpp_id: 'lhpp-2',
            lhpp_status: 'SIAP_PREVIEW'
          }}
          onClose={noop}
          detailLoading={false}
          feedback={null}
          canManage={true}
          canFinalize={true}
          bapEditForm={{
            object_name: 'Steam Boiler 5 Ton',
            client_name: 'PT Energi Nusantara',
            client_address: 'Jl. Industri No. 5',
            bap_no: '0002/BAP-PUBT/URD/XI/2026',
            inspection_date: '2026-11-05',
            scope_items: ['Pemeriksaan Visual'],
            is_compliant: true,
            inspection_notes: ''
          }}
          setBapEditForm={noop}
          toggleScopeItem={noop}
          scopeCatalog={['Pemeriksaan Visual']}
          handleSaveDraft={noop}
          sigForm={{ signerRole: 'AHLI_K3', signerName: '', signerTitle: '' }}
          setSigForm={noop}
          handleSaveSignature={noop}
          handleFinalizeBap={noop}
          reopenReason=""
          setReopenReason={noop}
          handleReopenBap={noop}
          handlePreviewPdf={noop}
          handleDownloadPdf={noop}
          handleDownloadDocx={noop}
          handleDownloadBatchPoPdf={noop}
          submitting={false}
          navigate={noop}
        />
      </MemoryRouter>
    );

    expect(screen.getByText(/1 Unit = 1 BAP/i)).toBeInTheDocument();
    expect(screen.getAllByText(/STEAM BOILER 5 TON/i).length).toBeGreaterThanOrEqual(1);
    const finalizeBtn = screen.getByRole('button', {
      name: /Finalisasi & Kunci BAP/i
    });
    expect(finalizeBtn).toBeInTheDocument();
  });

  it('4. DistributionTable menampilkan nomor dokumen kanonis, target penerima, resi, dan tombol Pratinjau BAST', () => {
    const onPreviewBast = vi.fn();
    const onDownloadBast = vi.fn();
    const onOpenUpdateModal = vi.fn();

    render(
      <DistributionTable
        distributions={[
          {
            id: 'dist-1',
            document_type: 'BAP',
            document_no: '0099/BAP-PAA/URD/XI/2026',
            target_destination: 'DISNAKER',
            recipient_name: 'Seksi Pengawasan K3 Disnaker',
            client_name: 'PT Maju Bersama',
            po_number: 'PO-MB-2026-01',
            order_id: 'order-99',
            object_name: 'Forklift 3 Ton',
            serial_number: 'FL-3T-99',
            dispatch_media: 'KURIR_FISIK',
            tracking_reference: 'JNE-88990011',
            dispatch_date: '2026-11-05T09:00:00Z',
            status: 'DIKIRIM'
          }
        ]}
        isMarketingOrAdmin={true}
        onOpenUpdateModal={onOpenUpdateModal}
        onPreviewBast={onPreviewBast}
        onDownloadBast={onDownloadBast}
      />
    );

    expect(screen.getAllByText(/0099\/BAP-PAA\/URD\/XI\/2026/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/JNE-88990011/i).length).toBeGreaterThan(0);

    const previewBtns = screen.getAllByRole('button', { name: /Pratinjau BAST/i });
    expect(previewBtns.length).toBeGreaterThan(0);
    fireEvent.click(previewBtns[0]);
    expect(onPreviewBast).toHaveBeenCalledWith('order-99', 'PO-MB-2026-01');
  });
});

it('menampilkan status revisi BAP pada kartu seluler dan tabel desktop', () => {
  render(<BapTable bapList={[{ id: 'bap-revisi', status: 'REVISI', bap_no: 'BAP-01' }]} />);
  expect(screen.getAllByText('Revisi')).toHaveLength(2);
  expect(screen.queryByText('Draf')).not.toBeInTheDocument();
});

it('5. Dasbor Admin Kantor tidak menampilkan Aksi Cepat dan memiliki pagination ringkas Beban Kerja', async () => {
  const workload = Array.from({ length: 8 }, (_, idx) => ({
    id: `insp-${idx + 1}`,
    full_name: `Inspector ${idx + 1}`,
    completed_inspections: idx,
    active_assignments: idx % 3
  }));

  render(
    <MemoryRouter>
      <ManagementDashboardView
        user={{ role: 'ADMIN_KANTOR', fullName: 'Melina' }}
        data={{
          metrics: {
            newOrders: 1,
            activeOrders: 4,
            inspectingUnits: 0,
            waitingInspectionUnits: 17,
            lhppWaitingReview: 0,
            revisionUnits: 0,
            lhppPublished: 3,
            suketReadyToSend: 0,
            suketUnpaid: 1
          },
          inspectorWorkload: workload,
          analytics: { monthlyTrend: [], regionalMapping: [] }
        }}
        loadSummary={vi.fn()}
        refreshing={false}
        period="30D"
        setPeriod={vi.fn()}
      />
    </MemoryRouter>
  );

  expect(screen.queryByText(/Aksi Cepat Operasional Kantor/i)).toBeNull();
  expect(await screen.findByText(/Beban Kerja Ahli K3/i)).toBeInTheDocument();
  expect(screen.getByText(/Tren & Volume Riksa Uji/i)).toBeInTheDocument();
  expect(screen.getByText(/Kalender Penjadwalan/i)).toBeInTheDocument();
  expect(screen.getByText('Hal. 1 / 2')).toBeInTheDocument();
  expect(screen.getByText('1–6 dari 8')).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: /Halaman personel berikutnya/i }));
  expect(screen.getByText('Hal. 2 / 2')).toBeInTheDocument();
  expect(screen.getByText('Inspector 7')).toBeInTheDocument();
});

it('6. BapDetailModal menyembunyikan kanvas dan tombol TTD PIC untuk ADMIN_KANTOR', () => {
  const noop = vi.fn();
  render(
    <MemoryRouter>
      <BapDetailModal
        user={{ role: 'ADMIN_KANTOR', fullName: 'Melina' }}
        selectedBap={{
          id: 'bap-admin-no-pic',
          bap_no: '0005/BAP-PAA/URD/XII/2026',
          status: 'DRAF',
          version: 1,
          object_name: 'Overhead Crane',
          client_name: 'PT Klien Uji',
          inspector_signature_file_id: 'sig-insp',
          inspector_signer_name: 'Ir. Budi'
        }}
        onClose={noop}
        detailLoading={false}
        canManage={true}
        canSignPic={false}
        canFinalize={true}
        bapEditForm={{
          object_name: 'Overhead Crane',
          scope_items: ['Pemeriksaan Visual'],
          is_compliant: true
        }}
        setBapEditForm={noop}
        toggleScopeItem={noop}
        scopeCatalog={['Pemeriksaan Visual']}
        handleSaveDraft={noop}
        sigForm={{ signerRole: 'PERWAKILAN_KLIEN', signerName: '', signerTitle: '' }}
        setSigForm={noop}
        handleSaveSignature={noop}
        handleFinalizeBap={noop}
        reopenReason=""
        setReopenReason={noop}
        handleReopenBap={noop}
        handlePreviewPdf={noop}
        handleDownloadPdf={noop}
        handleDownloadDocx={noop}
        handleDownloadBatchPoPdf={noop}
        submitting={false}
        navigate={noop}
      />
    </MemoryRouter>
  );

  expect(screen.queryByRole('button', { name: /Isi Tanda Tangan PIC/i })).toBeNull();
  expect(screen.queryByLabelText(/Kanvas tanda tangan PIC perusahaan/i)).toBeNull();
  expect(screen.getByText(/Menunggu tanda tangan PIC perusahaan dari Inspector di lapangan/i)).toBeInTheDocument();
});
