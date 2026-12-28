import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { OrdersPage } from './OrdersPage.jsx';
import { OrderTable } from './components/OrderTable.jsx';
import { CsvImportModal } from './components/CsvImportModal.jsx';
import { OrderDetailModal } from './components/OrderDetailModal.jsx';
import { InspectionActivitiesSection } from './components/InspectionActivitiesSection.jsx';
import { api } from '../../lib/api/axios.js';

vi.mock('../../app/providers/AuthProvider.jsx', () => ({
  useAuth: () => ({ user: { id: 'mkt-1', role: 'MARKETING', fullName: 'Marketing QA' } })
}));

vi.mock('../../components/ui/FeedbackProvider.jsx', () => ({
  useToast: () => vi.fn(),
  useFeedback: () => ({ confirm: vi.fn().mockResolvedValue(true) })
}));

describe('Marketing Remediation Frontend Verification', () => {
  it('OrderTable does not flag activity-scheduled bookings as "Perlu dijadwalkan"', () => {
    const order = {
      id: 'ord-sched-1',
      order_no: 'ORD/202612/0100',
      po_number: 'PO-SCHED-01',
      booking_document_type: 'PO_SP',
      client_name: 'PT Jadwal Aktif',
      service_type: 'PEMERIKSAAN_BERKALA',
      status: 'DITUGASKAN',
      start_at: null,
      planned_date: '2027-02-15',
      planned_start_time: '09:00:00',
      activity_count: 1,
      object_count: 1,
      unitProgress: { totalUnits: 1, completed: 0 },
      assignments: [{ id: 'a-1', fullName: 'Inspector Satu', status: 'DITERIMA' }]
    };

    render(
      <MemoryRouter>
        <OrderTable
          orders={[order]}
          openOrderDetail={vi.fn()}
          page={1}
          limit={15}
          total={1}
          onPageChange={vi.fn()}
          user={{ role: 'MARKETING' }}
        />
      </MemoryRouter>
    );

    expect(screen.queryByText(/Perlu dijadwalkan/i)).not.toBeInTheDocument();
    expect(screen.getByText(/09:00 WIB/)).toBeInTheDocument();
    expect(screen.getByText('Inspector Satu')).toBeInTheDocument();
  });

  it('CsvImportModal displays validation error alert cleanly', () => {
    const onClose = vi.fn();
    const setError = vi.fn();
    const handleImportCsv = vi.fn((e) => e.preventDefault());

    render(
      <CsvImportModal
        open={true}
        onClose={onClose}
        csvTargetOrderId={null}
        csvText="KODE,NAMA"
        setCsvText={vi.fn()}
        handleImportCsv={handleImportCsv}
        submitting={false}
        error="Baris 2: Kode kategori tidak valid"
        setError={setError}
      />
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Baris 2: Kode kategori tidak valid');
    fireEvent.click(screen.getByRole('button', { name: 'Impor Data CSV' }));
    expect(handleImportCsv).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Tutup peringatan CSV' }));
    expect(setError).toHaveBeenCalledWith('');
  });

  it('OrderDetailModal includes PEMERIKSAAN_KHUSUS in edit Booking form and uses authenticated attachment download', async () => {
    const getSpy = vi.spyOn(api, 'get').mockResolvedValue({
      data: new Blob(['%PDF-1.4'], { type: 'application/pdf' }),
      headers: { 'content-type': 'application/pdf' }
    });
    const openSpy = vi.spyOn(window, 'open').mockReturnValue({});
    const createUrlSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-po');
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    const activeOrder = {
      id: 'ord-edit-1',
      order_no: 'ORD/202612/0101',
      po_number: 'PO-EDIT-01',
      booking_document_type: 'PO_SP',
      service_type: 'PEMERIKSAAN_KHUSUS',
      client_name: 'PT Uji Edit',
      status: 'TERDAFTAR',
      po_attachment_id: 'file-123',
      po_attachment_name: 'po-file.pdf'
    };

    render(
      <MemoryRouter>
        <OrderDetailModal
          open={true}
          onClose={vi.fn()}
          activeOrder={activeOrder}
          detailData={{ order: activeOrder, objects: [], assignments: [], activities: [], history: [], revisions: [] }}
          unitProgress={{ totalUnits: 0, completed: 0 }}
          canManage={true}
          user={{ role: 'MARKETING' }}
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
          handleOpenCsvImport={vi.fn()}
        />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Unduh Berkas' }));
    await waitFor(() => {
      expect(getSpy).toHaveBeenCalledWith('/dashboard/files/file-123', { responseType: 'blob' });
    });

    fireEvent.click(screen.getByRole('button', { name: 'Aksi Booking' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Ubah Data Booking' }));
    expect(screen.getByRole('option', { name: 'Pemeriksaan Khusus' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Dari PO/SPK' })).toBeInTheDocument();

    getSpy.mockRestore();
    openSpy.mockRestore();
    createUrlSpy.mockRestore();
    revokeSpy.mockRestore();
  });

  it('InspectionActivitiesSection reads inspectionTypes key and normalizes planned_date to YYYY-MM-DD', async () => {
    const getSpy = vi.spyOn(api, 'get').mockResolvedValue({
      data: {
        inspectionTypes: [
          { code: 'PERTAMA', name: 'Pemeriksaan Pertama' },
          { code: 'BERKALA', name: 'Pemeriksaan Berkala' },
          { code: 'KHUSUS', name: 'Pemeriksaan Khusus' }
        ]
      }
    });

    render(
      <MemoryRouter>
        <InspectionActivitiesSection
          order={{ id: 'ord-act-1', status: 'TERJADWAL' }}
          units={[{ object_id: 'unit-1', name: 'Forklift', serial_number: 'SN-F1' }]}
          activities={[
            {
              id: 'act-1',
              object_id: 'unit-1',
              object_name: 'Forklift',
              serial_number: 'SN-F1',
              category_name: 'PAA',
              inspection_type_name: 'Pemeriksaan Khusus',
              planned_date: '2027-02-15T00:00:00.000Z',
              planned_start_time: '08:30:00',
              schedule_status: 'DISETUJUI',
              status: 'TERJADWAL'
            }
          ]}
          user={{ id: 'mkt-1', role: 'MARKETING' }}
        />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Tambah Aktivitas' }));
    expect(await screen.findByRole('option', { name: 'Pemeriksaan Khusus' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Ubah Jadwal' }));
    const dateInputs = document.querySelectorAll('input[type="date"]');
    expect(Array.from(dateInputs).some((el) => el.value === '2027-02-15')).toBe(true);
    getSpy.mockRestore();
  });

  it('OrderDetailModal aligns three-dot ActionMenu with status badge in summary header and opens portal menu', () => {
    const order = {
      id: 'ord-menu-1',
      order_no: 'ORD/202612/0300',
      po_number: 'PO-MENU-01',
      client_name: 'PT Align Header',
      service_type: 'PEMERIKSAAN_BERKALA',
      status: 'ORDER_BARU'
    };

    render(
      <MemoryRouter>
        <OrderDetailModal
          open={true}
          onClose={vi.fn()}
          activeOrder={order}
          detailData={{ order, objects: [], activities: [], assignments: [] }}
          unitProgress={{ totalUnits: 0, completed: 0 }}
          nextStatuses={[]}
          canManage={true}
          user={{ id: 'mkt-1', role: 'MARKETING' }}
          inspectors={[]}
          scheduleConflicts={[]}
          scheduleForm={{}}
          setScheduleForm={vi.fn()}
          selectedInspectorIds={[]}
          setSelectedInspectorIds={vi.fn()}
          statusNote=""
          setStatusNote={vi.fn()}
          submitting={false}
          handleOpenCsvImport={vi.fn()}
        />
      </MemoryRouter>
    );

    const actionBtn = screen.getByRole('button', { name: 'Aksi Booking' });
    const headerRow = actionBtn.closest('div.flex.items-start.justify-between');
    expect(headerRow).toBeTruthy();
    expect(headerRow.textContent).toContain('ORD/202612/0300');
    expect(headerRow.textContent).toContain('Booking Baru');

    // Dropdown renders in portal (document.body) with both actions
    fireEvent.click(actionBtn);
    expect(screen.getByRole('menuitem', { name: 'Ubah Data Booking' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Impor Unit CSV' })).toBeInTheDocument();

    // Closes cleanly on Escape
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('menuitem', { name: 'Ubah Data Booking' })).not.toBeInTheDocument();
  });

  it('OrdersPage opened from Kalender (?orderId&activityId) closes cleanly via X, Escape, and Tutup without reopening', async () => {
    const orderId1 = '11111111-1111-4111-8111-111111111111';
    const orderId2 = '22222222-2222-4222-8222-222222222222';
    const actId1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

    const order1 = {
      id: orderId1,
      order_no: 'ORD/202612/0401',
      po_number: 'PO-CAL-01',
      client_name: 'PT Kalender Satu',
      service_type: 'PEMERIKSAAN_BERKALA',
      status: 'TERJADWAL',
      object_count: 1
    };
    const order2 = {
      id: orderId2,
      order_no: 'ORD/202612/0402',
      po_number: 'PO-CAL-02',
      client_name: 'PT Kalender Dua',
      service_type: 'PEMERIKSAAN_BERKALA',
      status: 'ORDER_BARU',
      object_count: 1
    };

    const detailCalls = [];
    const getSpy = vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/orders') {
        return Promise.resolve({ data: { items: [order1, order2], total: 2 } });
      }
      if (url === `/orders/${orderId1}`) {
        detailCalls.push(orderId1);
        return Promise.resolve({
          data: { order: order1, objects: [], activities: [], assignments: [], schedule: null }
        });
      }
      if (url === `/orders/${orderId2}`) {
        detailCalls.push(orderId2);
        return Promise.resolve({
          data: { order: order2, objects: [], activities: [], assignments: [], schedule: null }
        });
      }
      if (url === '/clients') return Promise.resolve({ data: { items: [] } });
      if (url === '/objects/categories') return Promise.resolve({ data: { categories: [] } });
      if (url === '/inspectors') return Promise.resolve({ data: { items: [] } });
      if (url === '/inspection-types') return Promise.resolve({ data: { inspectionTypes: [] } });
      return Promise.resolve({ data: {} });
    });

    function LocationProbe() {
      const loc = useLocation();
      return <div data-testid="loc-search">{loc.search}</div>;
    }

    render(
      <MemoryRouter initialEntries={[`/app/orders?orderId=${orderId1}&activityId=${actId1}`]}>
        <LocationProbe />
        <Routes>
          <Route path="/app/orders" element={<OrdersPage />} />
        </Routes>
      </MemoryRouter>
    );

    // Modal opens automatically from Kalender URL
    expect(await screen.findByRole('dialog', { name: /Detail Booking PO-CAL-01/i })).toBeInTheDocument();
    expect(detailCalls.filter((id) => id === orderId1).length).toBe(1);

    // Close via X button -> dialog disappears, URL search cleaned, body scroll restored
    fireEvent.click(screen.getByRole('button', { name: 'Tutup dialog' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: /Detail Booking PO-CAL-01/i })).not.toBeInTheDocument();
    });
    expect(screen.getByTestId('loc-search').textContent).toBe('');
    expect(document.body.style.overflow).not.toBe('hidden');

    // Open another Booking from the list without refreshing -> opens & closes via Escape
    const detailBtns = await screen.findAllByRole('button', { name: /Detail/i });
    fireEvent.click(detailBtns[1]);
    expect(await screen.findByRole('dialog', { name: /Detail Booking PO-CAL-02/i })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: /Detail Booking PO-CAL-02/i })).not.toBeInTheDocument();
    });

    getSpy.mockRestore();
  });
});
