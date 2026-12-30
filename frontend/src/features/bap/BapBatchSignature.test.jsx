import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { BapDetailModal } from './components/BapDetailModal.jsx';
import { BatchPicSignatureModal } from './components/BatchPicSignatureModal.jsx';

function mockCanvasContext() {
  const ctx = {
    strokeStyle: '',
    lineWidth: 1,
    lineCap: '',
    lineJoin: '',
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(),
    clearRect: vi.fn()
  };
  HTMLCanvasElement.prototype.getContext = vi.fn(() => ctx);
  HTMLCanvasElement.prototype.toDataURL = vi.fn(() => 'data:image/png;base64,MOCKSIG1234567890');
  return ctx;
}

describe('BAP Multi-Unit PIC Signature (Opsi 1)', () => {
  beforeEach(() => {
    mockCanvasContext();
  });

  it('BapDetailModal toggles sibling draft BAPs and passes selected sibling IDs to handleSaveSignature', async () => {
    const handleSaveSignature = vi.fn().mockResolvedValue(true);
    const siblings = [
      { id: 'bap-2', bap_no: 'BAP-002', object_name: 'Forklift B', serial_number: 'SN-002', client_signed_at: null },
      { id: 'bap-3', bap_no: 'BAP-003', object_name: 'Forklift C', serial_number: 'SN-003', client_signed_at: '2026-12-30T01:00:00Z' }
    ];

    render(
      <BapDetailModal
        selectedBap={{
          id: 'bap-1',
          bap_no: 'BAP-001',
          status: 'DRAF',
          order_id: 'ord-1',
          order_no: 'ORD-001',
          object_name: 'Forklift A',
          client_name: 'PT Uji K3',
          inspector_name: 'Budi Inspector',
          inspector_signed_at: '2026-12-30T00:00:00Z',
          inspector_signature_file_id: 'sig-insp',
          client_signed_at: null
        }}
        onClose={() => {}}
        canManage
        canFinalize
        bapEditForm={{ bap_no: 'BAP-001', scope_items: ['Visual'], is_compliant: true }}
        setBapEditForm={() => {}}
        toggleScopeItem={() => {}}
        scopeCatalog={['Visual']}
        handleSaveDraft={vi.fn()}
        sigForm={{ signerRole: 'PERWAKILAN_KLIEN', signerName: 'Pak Akbar', signerTitle: 'HSE Manager' }}
        setSigForm={() => {}}
        handleSaveSignature={handleSaveSignature}
        handleFinalizeBap={vi.fn()}
        reopenReason=""
        setReopenReason={() => {}}
        handleReopenBap={vi.fn()}
        handlePreviewPdf={vi.fn()}
        handleDownloadPdf={vi.fn()}
        handleDownloadBatchPoPdf={vi.fn()}
        siblingDraftBaps={siblings}
        submitting={false}
      />
    );

    const toggle = screen.getByLabelText(/Terapkan juga ke unit lain dalam Booking ini/i);
    fireEvent.click(toggle);

    // Secara default hanya unit yang belum TTD yang dicentang (Forklift B)
    expect(screen.getByRole('button', { name: /Simpan Tanda Tangan PIC \(2 Unit\)/i })).toBeInTheDocument();

    // Centang juga Forklift C -> menjadi 3 unit total
    fireEvent.click(screen.getByText('Forklift C'));
    const submitBtn = screen.getByRole('button', { name: /Simpan Tanda Tangan PIC \(3 Unit\)/i });

    const canvas = screen.getByLabelText('Kanvas tanda tangan PIC perusahaan');
    fireEvent.pointerDown(canvas, { clientX: 10, clientY: 10, pointerId: 1 });
    fireEvent.pointerMove(canvas, { clientX: 40, clientY: 30, pointerId: 1 });
    fireEvent.pointerUp(canvas, { pointerId: 1 });

    fireEvent.click(submitBtn);
    expect(handleSaveSignature).toHaveBeenCalledWith(
      expect.anything(),
      'data:image/png;base64,MOCKSIG1234567890',
      ['bap-2', 'bap-3']
    );
  });

  it('BatchPicSignatureModal submits selected BAP IDs with PIC signature', async () => {
    const onSubmit = vi.fn().mockResolvedValue(true);
    const onClose = vi.fn();

    render(
      <BatchPicSignatureModal
        open
        onClose={onClose}
        initialSignerName="Bu Rina"
        targets={[
          { id: 'bap-1', bap_no: 'BAP-001', po_number: 'PO-99', object_name: 'Crane 1', serial_number: 'SN-1', client_signed_at: null },
          { id: 'bap-2', bap_no: 'BAP-002', po_number: 'PO-99', object_name: 'Crane 2', serial_number: 'SN-2', client_signed_at: null }
        ]}
        onSubmit={onSubmit}
      />
    );

    expect(screen.getByRole('button', { name: /Simpan TTD PIC \(2 Unit\)/i })).toBeDisabled();

    // Batalkan centang Crane 2 -> tinggal 1 unit
    fireEvent.click(screen.getByText('Crane 2'));

    const canvas = screen.getByLabelText('Kanvas tanda tangan massal PIC perusahaan');
    fireEvent.pointerDown(canvas, { clientX: 15, clientY: 15, pointerId: 1 });
    fireEvent.pointerMove(canvas, { clientX: 50, clientY: 40, pointerId: 1 });
    fireEvent.pointerUp(canvas, { pointerId: 1 });

    const submitBtn = screen.getByRole('button', { name: /Simpan TTD PIC \(1 Unit\)/i });
    expect(submitBtn).toBeEnabled();
    fireEvent.click(submitBtn);

    expect(onSubmit).toHaveBeenCalledWith({
      bapIds: ['bap-1'],
      signerName: 'Bu Rina',
      signerTitle: 'Perwakilan Klien',
      dataUrl: 'data:image/png;base64,MOCKSIG1234567890'
    });
  });
});
