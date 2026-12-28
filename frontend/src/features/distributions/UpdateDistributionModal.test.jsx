import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UpdateDistributionModal } from './components/UpdateDistributionModal.jsx';
import { DocumentDistributionPage } from './DocumentDistributionPage.jsx';
import { DocumentNumberingSection } from '../settings/components/DocumentNumberingSection.jsx';

const mockApiGet = vi.fn();
const mockApiPatch = vi.fn();
const mockToast = vi.fn();

vi.mock('../../lib/api/axios.js', () => ({
  api: {
    get: (...args) => mockApiGet(...args),
    patch: (...args) => mockApiPatch(...args)
  }
}));

vi.mock('../../app/providers/AuthProvider.jsx', () => ({
  useAuth: () => ({ user: { id: 'u-adm', role: 'ADMIN_KANTOR', fullName: 'QA Admin' } })
}));

vi.mock('../../components/ui/FeedbackProvider.jsx', () => ({
  useToast: () => mockToast
}));

vi.mock('../../lib/hooks/useAutoSync.js', () => ({
  useAutoSync: () => {}
}));

const sampleItem = {
  id: 'dist-1',
  order_id: 'ord-1',
  order_no: 'ORD/202612/0001',
  po_number: 'PO-QA-S62-01',
  object_name: 'Crane QA',
  serial_number: 'SN-QA-01',
  client_name: 'PT QA Stage 6.2',
  recipient_name: 'PT QA Stage 6.2',
  document_type: 'LHPP',
  document_no: 'LHPP-URD/2026/XII/0006',
  target_destination: 'KLIEN',
  status: 'SIAP_DIKIRIM',
  dispatch_media: 'KURIR_FISIK'
};

describe('Stage 6.2 — Distribution Modal, Error Recovery & Numbering Save Readiness', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockApiGet.mockResolvedValue({ data: { items: [sampleItem] } });
  });

  it('UpdateDistributionModal menonaktifkan Batal dan input saat submitting=true', () => {
    render(
      <UpdateDistributionModal
        open={true}
        onClose={vi.fn()}
        error=""
        selectedItem={sampleItem}
        updateStatus="DIKIRIM"
        setUpdateStatus={vi.fn()}
        dispatchMedia="KURIR_FISIK"
        setDispatchMedia={vi.fn()}
        dispatchDate="2026-12-28"
        setDispatchDate={vi.fn()}
        reason=""
        setReason={vi.fn()}
        trackingNumber="RESI-123"
        setTrackingNumber={vi.fn()}
        dispatchNotes=""
        setDispatchNotes={vi.fn()}
        submitting={true}
        onSubmit={vi.fn()}
      />
    );

    expect(screen.getByRole('button', { name: 'Batal' }).disabled).toBe(true);
    expect(screen.getByLabelText(/Nomor Resi/i).disabled).toBe(true);
    expect(screen.getByLabelText(/Tanggal kirim aktual/i).disabled).toBe(true);
    expect(screen.getByRole('button', { name: /Simpan Pengiriman/i }).disabled).toBe(true);
  });

  it('DocumentDistributionPage menolak resi kosong, memulihkan state saat API 500, dan memblokir double submit', async () => {
    let resolvePatch;
    mockApiPatch
      .mockRejectedValueOnce({ response: { data: { error: { message: 'Server sibuk (500)' } } } })
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolvePatch = resolve;
          })
      );

    render(
      <MemoryRouter>
        <DocumentDistributionPage />
      </MemoryRouter>
    );

    const [openBtn] = await screen.findAllByRole('button', { name: /Catat Pengiriman/i });
    fireEvent.click(openBtn);

    fireEvent.change(screen.getByLabelText(/Tanggal kirim aktual/i), { target: { value: '2026-12-28' } });

    // Empty resi + empty notes for KURIR_FISIK
    fireEvent.click(screen.getByRole('button', { name: /Simpan Pengiriman/i }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(mockApiPatch).not.toHaveBeenCalled();

    // Fill valid resi -> API 500 error recovery preserves input
    const trackingInput = screen.getByLabelText(/Nomor Resi/i);
    fireEvent.change(trackingInput, { target: { value: 'RESI-QA-S62-999' } });
    fireEvent.click(screen.getByRole('button', { name: /Simpan Pengiriman/i }));
    expect((await screen.findByRole('alert')).textContent).toContain('Server sibuk (500)');
    expect(trackingInput.value).toBe('RESI-QA-S62-999');

    // Retry submit twice rapidly -> only 1 PATCH fires while in-flight
    const submitBtn = screen.getByRole('button', { name: /Simpan Pengiriman/i });
    fireEvent.click(submitBtn);
    fireEvent.click(submitBtn);
    expect(mockApiPatch).toHaveBeenCalledTimes(2);

    resolvePatch({ data: { distribution: { ...sampleItem, status: 'DIKIRIM' } } });
    await waitFor(() => {
      expect(mockToast).toHaveBeenCalledWith(expect.stringContaining('berhasil diperbarui'), 'success');
    });
  });

  it('DocumentDistributionPage auto-fills tanggal kirim hari ini (WIB) dan dapat memperbarui dokumen sepaket sekaligus', async () => {
    const siblingItem = {
      ...sampleItem,
      id: 'dist-2',
      document_type: 'BAP',
      document_no: 'BAP-URD/2026/XII/0010'
    };
    mockApiGet.mockImplementation(async (url) => {
      if (url === '/distributions/summary') {
        return { data: { summary: { total_records: 2, ready_to_dispatch: 2, dispatched: 0, received: 0 } } };
      }
      return { data: { items: [sampleItem, siblingItem] } };
    });
    mockApiPatch.mockResolvedValue({ data: { distribution: { ...sampleItem, status: 'DIKIRIM' } } });

    render(
      <MemoryRouter>
        <DocumentDistributionPage />
      </MemoryRouter>
    );

    const [openBtn] = await screen.findAllByRole('button', { name: /Catat Pengiriman/i });
    fireEvent.click(openBtn);

    const dateInput = screen.getByLabelText(/Tanggal kirim aktual/i);
    expect(dateInput.value).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(screen.getByText(/Sekaligus perbarui 1 dokumen lain dalam paket/i)).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/Nomor Resi/i), { target: { value: 'RESI-BUNDLE-1' } });
    fireEvent.click(screen.getByRole('button', { name: /Simpan Pengiriman/i }));

    await waitFor(() => {
      expect(mockApiPatch).toHaveBeenCalledTimes(2);
    });
    expect(mockApiPatch).toHaveBeenCalledWith('/distributions/dist-1/status', expect.objectContaining({ status: 'DIKIRIM', trackingReference: 'RESI-BUNDLE-1' }));
    expect(mockApiPatch).toHaveBeenCalledWith('/distributions/dist-2/status', expect.objectContaining({ status: 'DIKIRIM', trackingReference: 'RESI-BUNDLE-1' }));
    expect(mockToast).toHaveBeenCalledWith(expect.stringContaining('2 dokumen berhasil diperbarui'), 'success');
  });

  it('DocumentNumberingSection mengaktifkan tombol Simpan saat menerima 6 pola ter-normalisasi', () => {
    render(
      <DocumentNumberingSection
        numberingForm={{
          order_prefix: 'PO-URD-{YEAR}-{COUNTER}',
          assignment_prefix: 'ST-URD/{YEAR}/{ROMAN_MONTH}/{COUNTER}',
          bap_prefix: 'BAP-URD-{YEAR}{MONTH}-{COUNTER}',
          lhpp_prefix: 'LHPP-URD-{BIDANG_CODE}-{YEAR}-{COUNTER}',
          suket_prefix: '560/URD/SUKET-K3/{YEAR}/{COUNTER}',
          bast_prefix: 'BAST-URD/{YEAR}/{MONTH}/{COUNTER}'
        }}
        setNumberingForm={vi.fn()}
        handleSaveNumbering={vi.fn()}
        savingKey=""
      />
    );

    expect(screen.queryByText(/Wajib ada \{COUNTER\}/i)).toBeNull();
    expect(screen.getByRole('button', { name: /Simpan Format Nomor Dokumen/i }).disabled).toBe(false);
  });
});
