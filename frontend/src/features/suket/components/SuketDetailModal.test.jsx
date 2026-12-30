import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { FeedbackProvider } from '../../../components/ui/FeedbackProvider.jsx';
import { SuketDetailModal } from './SuketDetailModal.jsx';

const baseDetail = {
  suket: {
    id: 'suket-1',
    object_name: 'Forklift',
    client_name: 'PT Mencari Cinta Sejati',
    application_no: 'REG-2026-001',
    suket_no: '566/SUKET/2026',
    status: 'TERBIT',
    submitted_date: '2026-12-28',
    issued_date: '2026-12-28',
    valid_until: '2027-12-28',
    payment_status: 'SUDAH_DIBAYAR',
    distribution_status: 'BELUM_DIKIRIM',
    processDuration: { days: 1, color: 'green', label: 'Normal' }
  },
  history: [],
  followups: []
};

function renderModal(editOverrides = {}, extraProps = {}) {
  const handleUpdateSuket = vi.fn((e) => e.preventDefault());
  const setEditForm = vi.fn();
  const editForm = {
    applicationNo: 'REG-2026-001',
    suketNo: '566/SUKET/2026',
    status: 'TERBIT',
    submittedDate: '2026-12-28',
    issuedDate: '2026-12-28',
    validUntil: '2027-12-28',
    receivedDate: '2026-12-28',
    distributedDate: '',
    distributionStatus: 'BELUM_DIKIRIM',
    paymentStatus: 'SUDAH_DIBAYAR',
    requirementNotes: '',
    ...editOverrides
  };

  const view = render(
    <FeedbackProvider>
      <SuketDetailModal
        open
        detailData={baseDetail}
        onClose={vi.fn()}
        canManage
        editForm={editForm}
        setEditForm={setEditForm}
        handleUpdateSuket={handleUpdateSuket}
        handleUploadScan={vi.fn()}
        submitting={false}
        followupForm={{ status: 'SUDAH_DIHUBUNGI', contactPic: '', note: '' }}
        setFollowupForm={vi.fn()}
        handleAddFollowup={vi.fn()}
        error=""
        {...extraProps}
      />
    </FeedbackProvider>
  );

  return { handleUpdateSuket, setEditForm, ...view };
}

describe('SuketDetailModal grouped layout', () => {
  it('groups fields cleanly, hides delivery date when BELUM_DIKIRIM, and collapses extra admin dates', () => {
    renderModal({ distributionStatus: 'BELUM_DIKIRIM' });

    expect(screen.getByText('Penerbitan & Masa Berlaku')).toBeInTheDocument();
    expect(screen.getByText('Pembayaran & Pengiriman ke Klien')).toBeInTheDocument();
    expect(screen.queryByLabelText('Tanggal Kirim ke Klien')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Tutup' })).not.toBeInTheDocument();

    const detailsSummary = screen.getByText(/Rincian Administrasi Tambahan/i);
    const detailsEl = detailsSummary.closest('details');
    expect(detailsEl).not.toHaveAttribute('open');
  });

  it('shows Tanggal Kirim ke Klien when distributionStatus is DITERIMA_KLIEN and submits handleUpdateSuket', () => {
    const { handleUpdateSuket } = renderModal({
      distributionStatus: 'DITERIMA_KLIEN',
      distributedDate: '2026-12-30'
    });

    expect(screen.getByLabelText('Tanggal Kirim ke Klien')).toHaveValue('2026-12-30');
    fireEvent.click(screen.getByRole('button', { name: 'Simpan Perubahan' }));
    expect(handleUpdateSuket).toHaveBeenCalledTimes(1);
  });
});
