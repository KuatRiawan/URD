import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { BapDetailModal } from './components/BapDetailModal.jsx';

describe('BapDetailModal editable date and notes', () => {
  it('allows editing Tanggal BAP and Catatan Pemeriksaan Lapangan and saves via handleSaveDraft', () => {
    const handleSaveDraft = vi.fn();
    let formState = {
      bap_no: 'BAP-URD-202612-0013',
      inspection_date: '2026-12-30',
      scope_items: ['Pemeriksaan Visual'],
      is_compliant: null,
      inspection_notes: ''
    };
    const setBapEditForm = (updater) => {
      formState = typeof updater === 'function' ? updater(formState) : updater;
      rerenderModal();
    };

    const renderModal = () => (
      <BapDetailModal
        user={{ role: 'INSPECTOR' }}
        selectedBap={{
          id: 'bap-1',
          bap_no: 'BAP-URD-202612-0013',
          status: 'DRAF',
          order_id: 'ord-1',
          order_no: 'ORD-001',
          object_name: 'Overhead Crane',
          category_code: 'PAA',
          category_name: 'Pesawat Angkat dan Angkut',
          client_name: 'PT Jotun',
          inspection_date: '2026-12-30',
          inspector_name: 'Heru Dwi Cahyono',
          client_signed_at: null
        }}
        onClose={() => {}}
        canManage
        canFinalize
        bapEditForm={formState}
        setBapEditForm={setBapEditForm}
        toggleScopeItem={() => {}}
        scopeCatalog={['Pemeriksaan Visual']}
        handleSaveDraft={handleSaveDraft}
        sigForm={{ signerRole: 'PERWAKILAN_KLIEN', signerName: 'Pak Kuat', signerTitle: 'PIC' }}
        setSigForm={() => {}}
        handleSaveSignature={vi.fn()}
        handleFinalizeBap={vi.fn()}
        reopenReason=""
        setReopenReason={() => {}}
        handleReopenBap={vi.fn()}
        handlePreviewPdf={vi.fn()}
        handleDownloadPdf={vi.fn()}
        handleDownloadBatchPoPdf={vi.fn()}
        submitting={false}
      />
    );

    const { rerender } = render(renderModal());
    const rerenderModal = () => rerender(renderModal());

    // Tanggal BAP tampil di ringkasan utama tanpa pergeseran UTC
    expect(screen.getByText('30 Des 2026')).toBeInTheDocument();

    // Ubah tanggal BAP
    const dateInput = screen.getByDisplayValue('2026-12-30');
    fireEvent.change(dateInput, { target: { value: '2026-12-22' } });
    expect(screen.getByText('22 Des 2026')).toBeInTheDocument();

    // Isi catatan pemeriksaan lapangan
    const notesArea = screen.getByPlaceholderText(/Catatan hasil riksa uji/i);
    fireEvent.change(notesArea, { target: { value: 'Uji fungsi baik, catatan disimpan.' } });

    fireEvent.click(screen.getByRole('button', { name: /Simpan Perubahan Dokumen BAP/i }));
    expect(handleSaveDraft).toHaveBeenCalledTimes(1);
    expect(handleSaveDraft.mock.calls[0][1]).toMatchObject({
      inspection_date: '2026-12-22',
      inspection_notes: 'Uji fungsi baik, catatan disimpan.'
    });
  });
});
