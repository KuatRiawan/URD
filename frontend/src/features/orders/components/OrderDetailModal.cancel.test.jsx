import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { OrderDetailModal } from './OrderDetailModal.jsx';

const baseOrder = {
  id: 'order-cancel-1',
  order_no: 'ORD/202612/0999',
  po_number: 'PO-TEST-CANCEL',
  client_name: 'PT Contoh Klien',
  service_type: 'PEMERIKSAAN_BERKALA',
  status: 'TERJADWAL',
  requested_date: '2027-01-20',
  po_date: '2026-12-30'
};

const baseDetail = {
  order: baseOrder,
  objects: [
    {
      id: 'obj-1',
      order_object_id: 'oo-1',
      name: 'Forklift 3 Ton',
      serial_number: 'SN-001',
      unit_status: 'TERJADWAL',
      bap_status: 'DRAF',
      lhpp_status: 'DRAF'
    }
  ],
  activities: [],
  assignments: [],
  history: [],
  revisions: []
};

function renderModal(overrides = {}) {
  const handleStatusChange = vi.fn().mockResolvedValue(true);
  const props = {
    open: true,
    onClose: vi.fn(),
    activeOrder: baseOrder,
    detailData: baseDetail,
    unitProgress: { totalUnits: 1, completed: 0, unscheduled: 0, scheduled: 1 },
    nextStatuses: ['DITUGASKAN', 'DIBATALKAN'],
    canManage: true,
    canManageSchedule: false,
    canManageActivitySchedule: true,
    canManageStatus: false,
    canCancelOrder: true,
    user: { id: 'mkt-1', role: 'MARKETING', fullName: 'Marketing QA' },
    inspectors: [],
    scheduleConflicts: [],
    scheduleForm: { startAt: '', endAt: '', notes: '', reason: '' },
    setScheduleForm: vi.fn(),
    selectedInspectorIds: [],
    setSelectedInspectorIds: vi.fn(),
    statusNote: '',
    setStatusNote: vi.fn(),
    submitting: false,
    error: '',
    setError: vi.fn(),
    handleOpenCsvImport: vi.fn(),
    handleStatusChange,
    ...overrides
  };

  render(
    <MemoryRouter>
      <OrderDetailModal {...props} />
    </MemoryRouter>
  );

  return { handleStatusChange };
}

describe('OrderDetailModal Booking Cancellation (Marketing)', () => {
  it('validates cancellation reason and calls handleStatusChange with DIBATALKAN and reason', async () => {
    const { handleStatusChange } = renderModal();

    fireEvent.click(screen.getByRole('button', { name: /Status & Riwayat/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Batalkan Booking' }));

    const reasonInput = await screen.findByLabelText(/Alasan Pembatalan/i);
    const confirmBtn = screen.getByRole('button', { name: 'Ya, Batalkan Booking' });
    expect(confirmBtn).toBeDisabled();

    fireEvent.change(reasonInput, { target: { value: 'abc' } });
    expect(screen.getByRole('alert')).toHaveTextContent(/minimal 5 karakter/i);
    expect(confirmBtn).toBeDisabled();

    fireEvent.change(reasonInput, { target: { value: 'Klien membatalkan jadwal riksa uji' } });
    expect(confirmBtn).not.toBeDisabled();

    fireEvent.click(confirmBtn);
    await waitFor(() => {
      expect(handleStatusChange).toHaveBeenCalledWith('DIBATALKAN', 'Klien membatalkan jadwal riksa uji');
    });
  });

  it('displays cancelled banner with reason and hides cancellation button for DIBATALKAN booking', () => {
    renderModal({
      activeOrder: {
        ...baseOrder,
        status: 'DIBATALKAN',
        cancel_reason: 'Proyek klien ditunda'
      },
      detailData: {
        ...baseDetail,
        order: {
          ...baseOrder,
          status: 'DIBATALKAN',
          cancel_reason: 'Proyek klien ditunda'
        }
      },
      nextStatuses: []
    });

    expect(screen.getByText('Booking Dibatalkan')).toBeInTheDocument();
    expect(screen.getByText(/Proyek klien ditunda/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Aksi Booking' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Status & Riwayat/i }));
    expect(screen.queryByRole('button', { name: 'Batalkan Booking' })).not.toBeInTheDocument();
  });
});
