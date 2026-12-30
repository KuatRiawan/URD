import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { StepDataUmum } from './components/StepDataUmum.jsx';
import { StepDocumentation } from './components/StepDocumentation.jsx';
import { InspectionHeaderSection } from './components/InspectionHeaderSection.jsx';
import { ShareBapModal } from '../bap/components/ShareBapModal.jsx';
import { BapDetailModal } from '../bap/components/BapDetailModal.jsx';
import { SignatureTab } from '../settings/components/SignatureTab.jsx';
import { OrderDetailModal } from '../orders/components/OrderDetailModal.jsx';

vi.mock('../../components/ui/FeedbackProvider.jsx', () => ({
  useToast: () => vi.fn(),
  useConfirm: () => vi.fn().mockResolvedValue(true),
  useFeedback: () => ({ confirm: vi.fn().mockResolvedValue(true) })
}));

describe('Inspector Remediation Frontend Verification', () => {
  it('menampilkan tanda kosong tanpa menjadikannya isi nomor seri atau menyalin alamat pemilik ke pemakai', () => {
    const update = vi.fn();
    render(<StepDataUmum inspection={{ serial_number: '-', client_address: 'Alamat pemilik' }} setDraftGeneralData={update} />);
    const serial = screen.getByLabelText('Nomor Seri Unit');
    expect(serial).toHaveValue('');
    expect(serial).toHaveAttribute('placeholder', '-');
    expect(screen.getByLabelText('Alamat (Pemakai)')).toHaveValue('');
    expect(update).not.toHaveBeenCalled();
    fireEvent.change(serial, { target: { value: 'SN-18' } });
    expect(update.mock.calls[0][0]({})).toEqual({ serial_number: 'SN-18' });
  });

  it('tidak mengisi nilai asal-asalan pada Data Umum (Pemakai, Standar Acuan, suffix Unit #N)', () => {
    render(
      <StepDataUmum
        inspection={{
          category_code: 'IPK',
          domain_code: 'IPK',
          object_name: 'hydrant (Unit #4)',
          location_name: 'Lokasi Utama Pabrik / Site',
          location_address: 'Lokasi Utama',
          contact_name: 'PIC K3 / Operasional',
          inspection_type_code: 'BERKALA',
          serial_number: '-'
        }}
        setDraftGeneralData={vi.fn()}
      />
    );

    expect(screen.getByLabelText('Pemakai')).toHaveValue('');
    expect(screen.getByLabelText('Alamat (Pemakai)')).toHaveValue('');
    expect(screen.getByLabelText('Pengurus / Penanggung Jawab')).toHaveValue('');
    expect(screen.getByLabelText('Standar Acuan')).toHaveValue('');
    expect(screen.getByLabelText('Jenis Pesawat / Alat')).toHaveValue('hydrant');
    expect(screen.getByLabelText('Kapasitas')).toHaveValue('');
    expect(screen.getByLabelText('Jenis Pemeriksaan')).toHaveValue('Pemeriksaan Berkala');
  });

  it('StepDataUmum sets null when resetting modified field so backend strips override', () => {
    const setDraftGeneralData = vi.fn();
    render(
      <StepDataUmum
        inspection={{ client_name: 'PT Asli', manufacturer: 'Demag', model: 'DH-5' }}
        draftGeneralData={{ owner_name: 'PT Override' }}
        setDraftGeneralData={setDraftGeneralData}
        readOnly={false}
      />
    );

    expect(screen.getByDisplayValue('Demag / DH-5')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Kembalikan Pemilik ke nilai Booking' }));
    const updater = setDraftGeneralData.mock.calls[0][0];
    expect(updater({ owner_name: 'PT Override' })).toEqual({ owner_name: null });
  });

  it('StepDocumentation supports custom category creation, grouping, camera capture & multi-gallery', async () => {
    const onCreateCategory = vi.fn().mockResolvedValue(true);
    const { container } = render(
      <StepDocumentation
        photos={[
          { id: 'p-1', docCategoryId: 'cat-1', caption: 'Foto Nameplate', createdAt: '2026-12-25' }
        ]}
        docCategories={[{ id: 'cat-1', title: 'Nameplate', display_order: 1 }]}
        online={true}
        readOnly={false}
        onCreateCategory={onCreateCategory}
        onUploadPhotosBatch={vi.fn()}
      />
    );

    expect(container.querySelector('input[capture="environment"]')).toBeTruthy();
    expect(container.querySelector('input[multiple]')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Nameplate' })).toBeInTheDocument();
    expect(screen.getByDisplayValue('Foto Nameplate')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Nama kategori dokumentasi baru'), {
      target: { value: 'Area Kerja' }
    });
    fireEvent.click(screen.getByRole('button', { name: 'Tambah Kategori' }));
    expect(onCreateCategory).toHaveBeenCalledWith('Area Kerja');
  });

  it('InspectionHeaderSection shows Perlu Revisi badge & notes for REVISI_INSPECTOR', () => {
    render(
      <MemoryRouter>
        <InspectionHeaderSection
          activeDetail={{
            inspection: {
              object_name: 'Overhead Crane',
              status: 'DRAF',
              lhpp_status: 'REVISI_INSPECTOR',
              lhpp_review_notes: 'Perbaiki foto nameplate yang buram.'
            },
            revisions: []
          }}
          user={{ role: 'INSPECTOR' }}
        />
      </MemoryRouter>
    );

    expect(screen.getByText('Perlu Revisi')).toBeInTheDocument();
    expect(screen.getByText('Perbaiki foto nameplate yang buram.')).toBeInTheDocument();
  });

  it('ShareBapModal prefills contact_phone and resets phone when switching BAP', () => {
    const bapA = { id: 'bap-a', bap_no: 'BAP/001', contact_phone: '081111111111', status: 'FINAL' };
    const bapB = { id: 'bap-b', bap_no: 'BAP/002', contact_phone: '082222222222', status: 'FINAL' };

    const { rerender } = render(
      <ShareBapModal open={true} onClose={vi.fn()} bap={bapA} onDownloadPdf={vi.fn()} />
    );
    expect(screen.getByDisplayValue('081111111111')).toBeInTheDocument();

    rerender(<ShareBapModal open={true} onClose={vi.fn()} bap={bapB} onDownloadPdf={vi.fn()} />);
    expect(screen.getByDisplayValue('082222222222')).toBeInTheDocument();
    expect(screen.queryByDisplayValue('081111111111')).not.toBeInTheDocument();
  });

  it('BapDetailModal hides PIC signature form for read-only roles on unsigned Draft BAP', () => {
    render(
      <BapDetailModal
        user={{ role: 'PIMPINAN' }}
        selectedBap={{
          id: 'bap-ro-1',
          bap_no: 'BAP/RO/01',
          status: 'DRAF',
          scope_items: [],
          inspector_signature_file_id: 'sig-1',
          inspector_signer_name: 'Inspector A'
        }}
        bapEditForm={{ bap_no: 'BAP/RO/01', is_compliant: true, scope_items: [] }}
        setBapEditForm={vi.fn()}
        sigForm={{ signerName: '', signerTitle: '' }}
        setSigForm={vi.fn()}
        canManage={false}
        canFinalize={false}
        onClose={vi.fn()}
        handleDownloadPdf={vi.fn()}
        handlePreviewPdf={vi.fn()}
        handleDownloadBatchPoPdf={vi.fn()}
      />
    );

    expect(screen.getByText('Belum ditandatangani PIC perusahaan.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Simpan Tanda Tangan PIC' })).not.toBeInTheDocument();
  });

  it('SignatureTab renders bg-white preview container for dark-mode readability', () => {
    render(
      <SignatureTab
        user={{ fullName: 'Inspector A', signatureUrl: '/api/v1/dashboard/files/sig-1', signerTitle: 'Ahli K3' }}
        profileForm={{ signerTitle: 'Ahli K3' }}
        onSaveSignature={vi.fn()}
        onDeleteSignature={vi.fn()}
        signatureLoading={false}
      />
    );

    const img = screen.getByAltText('Tanda Tangan Tersimpan');
    expect(img.parentElement?.className).toContain('bg-white');
  });

  it('OrderDetailModal opens SCHEDULE tab with unit activities for Inspector & hides Cetak BAST', () => {
    const order = {
      id: 'ord-insp-1',
      order_no: 'ORD/202612/999',
      po_number: 'PO-INSP-999',
      client_name: 'PT Uji Inspector',
      service_type: 'PEMERIKSAAN_BERKALA',
      status: 'SELESAI'
    };

    render(
      <MemoryRouter>
        <OrderDetailModal
          open={true}
          onClose={vi.fn()}
          activeOrder={order}
          initialActivityId="act-1"
          detailData={{
            order,
            objects: [{ id: 'obj-1', name: 'Crane QA', category_code: 'PAA' }],
            activities: [
              {
                id: 'act-1',
                object_id: 'obj-1',
                object_name: 'Crane QA',
                inspector_id: 'insp-1',
                inspector_name: 'Inspector A',
                inspection_type_name: 'Pemeriksaan Berkala',
                status: 'DITUGASKAN',
                planned_date: '2026-12-28'
              }
            ],
            assignments: []
          }}
          unitProgress={{ totalUnits: 1, completed: 1 }}
          canManage={false}
          user={{ id: 'insp-1', role: 'INSPECTOR' }}
          inspectors={[]}
          scheduleConflicts={[]}
          scheduleForm={{ startAt: '', endAt: '', notes: '', reason: '' }}
          setScheduleForm={vi.fn()}
          selectedInspectorIds={[]}
          setSelectedInspectorIds={vi.fn()}
          statusNote=""
          setStatusNote={vi.fn()}
          submitting={false}
          error=""
          setError={vi.fn()}
          handleDownloadBastPdf={vi.fn()}
        />
      </MemoryRouter>
    );

    expect(screen.queryByRole('button', { name: 'Cetak BAST' })).not.toBeInTheDocument();
    expect(screen.getAllByText('Crane QA').length).toBeGreaterThanOrEqual(1);
  });
});
