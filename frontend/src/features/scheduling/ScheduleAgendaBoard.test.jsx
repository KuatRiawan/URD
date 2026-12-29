import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { ScheduleAgendaBoard } from './components/ScheduleAgendaBoard.jsx';
import { ScheduleActivityDetailModal } from './components/ScheduleActivityDetailModal.jsx';
import { ScheduleCalendarView } from './components/ScheduleCalendarView.jsx';
import { BatchScheduleModal } from './components/BatchScheduleModal.jsx';
import { api } from '../../lib/api/axios.js';

vi.mock('../../lib/api/axios.js', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn()
  }
}));

vi.mock('../../components/ui/FeedbackProvider.jsx', () => ({
  useToast: () => vi.fn()
}));

const sampleBoard = [
  {
    groupKey: 'o1|2027-01-12',
    orderId: 'order-1',
    orderNo: 'ORD/202701/0001',
    poNumber: 'PO-001',
    clientName: 'PT PDG JC1',
    locationName: 'Plant 1',
    locationCity: 'Cibitung',
    contactName: 'Bu Nadiyah',
    contactPhone: '08123456',
    plannedDate: '2027-01-12',
    plannedEndDate: '2027-01-13',
    plannedStartTime: '09:00',
    confirmationStatus: 'CONFIRMED',
    inspectors: [
      { id: 'i1', fullName: 'Heru Dwi Cahyono', initials: 'HD' },
      { id: 'i2', fullName: 'Fajar Nugroho', initials: 'FN' }
    ],
    unitSummaries: [
      { name: 'Genset', categoryCode: 'PTP', count: 2, objectIds: ['u1', 'u2'] },
      { name: 'Lift', categoryCode: 'PAA', count: 1, objectIds: ['u3'] }
    ],
    totalUnits: 3,
    objectIds: ['u1', 'u2', 'u3']
  },
  {
    groupKey: 'o2|UNSCHEDULED',
    orderId: 'order-2',
    orderNo: 'ORD/202701/0002',
    poNumber: 'PO-002',
    clientName: 'PT Mastersystem',
    locationName: 'Kantor Pusat',
    locationCity: 'Jakarta',
    contactName: null,
    plannedDate: null,
    plannedEndDate: null,
    plannedStartTime: null,
    confirmationStatus: 'UNSCHEDULED',
    inspectors: [],
    unitSummaries: [
      { name: 'Listrik', categoryCode: 'IL', count: 4, objectIds: ['u4', 'u5', 'u6', 'u7'] }
    ],
    totalUnits: 4,
    objectIds: ['u4', 'u5', 'u6', 'u7']
  },
  {
    groupKey: 'o3|2027-01-05',
    orderId: 'order-3',
    orderNo: 'ORD/202701/0003',
    poNumber: 'PO-003',
    clientName: 'PT Bravo Selesai',
    locationName: 'Pabrik Timur',
    locationCity: 'Bekasi',
    contactName: 'Pak Budi',
    plannedDate: '2027-01-05',
    plannedEndDate: null,
    plannedStartTime: '08:00',
    confirmationStatus: 'DONE',
    inspectors: [
      { id: 'i1', fullName: 'Heru Dwi Cahyono', initials: 'HD' }
    ],
    unitSummaries: [
      { name: 'Hydrant', categoryCode: 'IPK', count: 1, objectIds: ['u8'] }
    ],
    totalUnits: 1,
    objectIds: ['u8']
  }
];

describe('ScheduleAgendaBoard & BatchScheduleModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.post.mockResolvedValue({ data: { updatedCount: 3, skippedCount: 0 } });
  });

  it('renders grouped agenda rows with date ranges, initials, unit counts, and ? placeholders', () => {
    const onEditRow = vi.fn();
    render(
      <MemoryRouter>
        <ScheduleAgendaBoard
          boardItems={sampleBoard}
          canBatchSchedule={true}
          onEditRow={onEditRow}
        />
      </MemoryRouter>
    );

    expect(screen.getAllByText('PT PDG JC1').length).toBeGreaterThan(0);
    expect(screen.getAllByText('12–13 Jan 2027').length).toBeGreaterThan(0);
    expect(screen.getAllByText('HD').length).toBeGreaterThan(0);
    expect(screen.getAllByText('FN').length).toBeGreaterThan(0);
    expect(screen.getAllByText('×2').length).toBeGreaterThan(0);
    expect(screen.getAllByText('PT Mastersystem').length).toBeGreaterThan(0);

    fireEvent.click(screen.getAllByRole('button', { name: 'Atur Jadwal' })[0]);
    expect(onEditRow).toHaveBeenCalledWith(sampleBoard[1]);
  });

  it('removes stacked status filter tab buttons and separates DONE rows', () => {
    render(
      <MemoryRouter>
        <ScheduleAgendaBoard boardItems={sampleBoard} canBatchSchedule={false} />
      </MemoryRouter>
    );

    expect(screen.queryByRole('button', { name: 'Atur Jadwal' })).not.toBeInTheDocument();
    // Stacked status filter pill buttons must not appear above the table
    expect(screen.queryByRole('button', { name: /Belum Dijadwalkan/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Sudah Ditugaskan/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Tentatif/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Selesai/i })).not.toBeInTheDocument();

    // Active view heading + DONE row excluded
    expect(screen.getByRole('heading', { name: 'Agenda Aktif' })).toBeInTheDocument();
    expect(screen.queryByText('PT Bravo Selesai')).not.toBeInTheDocument();

    // Search filters active items
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Nadiyah' } });
    expect(screen.getAllByText('PT PDG JC1').length).toBeGreaterThan(0);
    expect(screen.queryByText('PT Mastersystem')).not.toBeInTheDocument();
  });

  it('syncs with sidebar URL ?status= for ASSIGNED, UNASSIGNED, UNSCHEDULED, and DONE', () => {
    const { unmount } = render(
      <MemoryRouter initialEntries={['/app/schedule?status=ASSIGNED']}>
        <ScheduleAgendaBoard boardItems={sampleBoard} canBatchSchedule={true} />
      </MemoryRouter>
    );
    expect(screen.getByRole('heading', { name: 'Sudah Ditugaskan' })).toBeInTheDocument();
    expect(screen.getAllByText('PT PDG JC1').length).toBeGreaterThan(0);
    expect(screen.queryByText('PT Mastersystem')).not.toBeInTheDocument();
    expect(screen.queryByText('PT Bravo Selesai')).not.toBeInTheDocument();
    unmount();

    const { unmount: unmountUnassigned } = render(
      <MemoryRouter initialEntries={['/app/schedule?status=UNASSIGNED']}>
        <ScheduleAgendaBoard boardItems={[...sampleBoard, {
          ...sampleBoard[1], groupKey: 'o4|2027-01-06', clientName: 'PT Tanpa Tim',
          plannedDate: '2027-01-06', confirmationStatus: 'TENTATIF'
        }]} canBatchSchedule={true} />
      </MemoryRouter>
    );
    expect(screen.getByRole('heading', { name: 'Belum Ditugaskan' })).toBeInTheDocument();
    expect(screen.queryByText('PT Mastersystem')).not.toBeInTheDocument();
    expect(screen.getAllByText('PT Tanpa Tim').length).toBeGreaterThan(0);
    expect(screen.queryByText('PT PDG JC1')).not.toBeInTheDocument();
    unmountUnassigned();

    const { unmount: unmountUnsched } = render(
      <MemoryRouter initialEntries={['/app/schedule?status=UNSCHEDULED']}>
        <ScheduleAgendaBoard boardItems={sampleBoard} canBatchSchedule={true} />
      </MemoryRouter>
    );
    expect(screen.getByRole('heading', { name: 'Belum Dijadwalkan' })).toBeInTheDocument();
    expect(screen.getAllByText('PT Mastersystem').length).toBeGreaterThan(0);
    expect(screen.queryByText('PT PDG JC1')).not.toBeInTheDocument();
    unmountUnsched();

    render(
      <MemoryRouter initialEntries={['/app/schedule?status=DONE']}>
        <ScheduleAgendaBoard boardItems={sampleBoard} canBatchSchedule={true} />
      </MemoryRouter>
    );
    expect(screen.getByRole('heading', { name: 'Agenda Selesai' })).toBeInTheDocument();
    expect(screen.getAllByText('PT Bravo Selesai').length).toBeGreaterThan(0);
    expect(screen.queryByText('PT PDG JC1')).not.toBeInTheDocument();
    expect(screen.queryByText('PT Mastersystem')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Agenda Aktif' })).toBeInTheDocument();
  });

  it('sorts rows by clicking Finder-style table column headers and updates aria-sort', () => {
    const sortableBoard = [
      ...sampleBoard.filter((r) => r.confirmationStatus !== 'DONE'),
      {
        groupKey: 'o4|2027-02-01',
        orderId: 'order-4',
        orderNo: 'ORD/202702/0004',
        poNumber: 'PO-004',
        clientName: 'PT Alpha Jaya',
        locationName: 'Plant 2',
        locationCity: 'Karawang',
        contactName: 'Bu Sari',
        plannedDate: '2027-02-01',
        plannedEndDate: null,
        plannedStartTime: '10:00',
        confirmationStatus: 'CONFIRMED',
        inspectors: [{ id: 'i2', fullName: 'Fajar Nugroho', initials: 'FN' }],
        unitSummaries: [{ name: 'Boiler', categoryCode: 'PUBT', count: 10, objectIds: ['u9'] }],
        totalUnits: 10,
        objectIds: ['u9']
      }
    ];

    render(
      <MemoryRouter>
        <ScheduleAgendaBoard boardItems={sortableBoard} canBatchSchedule={false} />
      </MemoryRouter>
    );

    const getTableCompanyOrder = () => {
      const table = screen.getByRole('table');
      return Array.from(table.querySelectorAll('tbody tr')).map((row) => {
        const btn = row.querySelector('td:nth-child(2) button');
        return btn?.textContent?.trim();
      });
    };

    const dateTh = screen.getByRole('columnheader', { name: 'Tanggal' });
    const companyTh = screen.getByRole('columnheader', { name: 'Perusahaan' });
    const unitsTh = screen.getByRole('columnheader', { name: 'Unit & Jumlah' });
    const statusTh = screen.getByRole('columnheader', { name: 'Ket' });

    // Default plannedDate asc: earliest -> latest -> unscheduled (?)
    expect(dateTh).toHaveAttribute('aria-sort', 'ascending');
    expect(getTableCompanyOrder()).toEqual(['PT PDG JC1', 'PT Alpha Jaya', 'PT Mastersystem']);

    // Click Tanggal again -> descending (latest -> earliest -> unscheduled)
    fireEvent.click(screen.getByRole('button', { name: 'Tanggal' }));
    expect(dateTh).toHaveAttribute('aria-sort', 'descending');
    expect(getTableCompanyOrder()).toEqual(['PT Alpha Jaya', 'PT PDG JC1', 'PT Mastersystem']);

    // Click Perusahaan -> ascending A-Z, click again -> descending Z-A
    fireEvent.click(screen.getByRole('button', { name: 'Perusahaan' }));
    expect(companyTh).toHaveAttribute('aria-sort', 'ascending');
    expect(getTableCompanyOrder()).toEqual(['PT Alpha Jaya', 'PT Mastersystem', 'PT PDG JC1']);

    fireEvent.click(screen.getByRole('button', { name: 'Perusahaan' }));
    expect(companyTh).toHaveAttribute('aria-sort', 'descending');
    expect(getTableCompanyOrder()).toEqual(['PT PDG JC1', 'PT Mastersystem', 'PT Alpha Jaya']);

    // Click Unit & Jumlah -> descending first (most units first)
    fireEvent.click(screen.getByRole('button', { name: 'Unit & Jumlah' }));
    expect(unitsTh).toHaveAttribute('aria-sort', 'descending');
    expect(getTableCompanyOrder()).toEqual(['PT Alpha Jaya', 'PT Mastersystem', 'PT PDG JC1']);

    // Click Ket -> ascending (UNSCHEDULED first)
    fireEvent.click(screen.getByRole('button', { name: 'Ket' }));
    expect(statusTh).toHaveAttribute('aria-sort', 'ascending');
    expect(getTableCompanyOrder()).toEqual(['PT Mastersystem', 'PT PDG JC1', 'PT Alpha Jaya']);
  });

  it('paginates agenda rows and resets to page 1 when search or filter changes', () => {
    const manyRows = Array.from({ length: 18 }, (_, idx) => {
      const day = String(idx + 1).padStart(2, '0');
      return {
        groupKey: `pg-${idx}`,
        orderId: `order-pg-${idx}`,
        orderNo: `ORD/202703/${String(idx + 1).padStart(4, '0')}`,
        poNumber: `PO-PG-${idx + 1}`,
        clientName: `PT Agenda ${String(idx + 1).padStart(2, '0')}`,
        locationName: 'Site',
        locationCity: 'Jakarta',
        contactName: 'PIC',
        plannedDate: `2027-03-${day}`,
        plannedEndDate: null,
        plannedStartTime: '09:00',
        confirmationStatus: 'CONFIRMED',
        inspectors: [{ id: 'i1', fullName: 'Heru Dwi Cahyono', initials: 'HD' }],
        unitSummaries: [{ name: 'Genset', categoryCode: 'PTP', count: 1, objectIds: [`u-${idx}`] }],
        totalUnits: 1,
        objectIds: [`u-${idx}`]
      };
    });

    render(
      <MemoryRouter>
        <ScheduleAgendaBoard boardItems={manyRows} canBatchSchedule={false} />
      </MemoryRouter>
    );

    expect(screen.getByText('Hal. 1 / 2')).toBeInTheDocument();
    expect(screen.getAllByText('PT Agenda 01').length).toBeGreaterThan(0);
    expect(screen.queryByText('PT Agenda 16')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Berikutnya/i }));
    expect(screen.getByText('Hal. 2 / 2')).toBeInTheDocument();
    expect(screen.getAllByText('PT Agenda 16').length).toBeGreaterThan(0);
    expect(screen.queryByText('PT Agenda 01')).not.toBeInTheDocument();

    // Changing search resets back to page 1
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Agenda 02' } });
    expect(screen.getByText('Hal. 1 / 1')).toBeInTheDocument();
    expect(screen.getAllByText('PT Agenda 02').length).toBeGreaterThan(0);
  });

  it('auto-filters board items from URL query ?q=', () => {
    render(
      <MemoryRouter initialEntries={['/app/schedule?q=PO-002']}>
        <ScheduleAgendaBoard boardItems={sampleBoard} canBatchSchedule={true} />
      </MemoryRouter>
    );

    expect(screen.getAllByText('PT Mastersystem').length).toBeGreaterThan(0);
    expect(screen.queryByText('PT PDG JC1')).not.toBeInTheDocument();
  });

  it('BatchScheduleModal submits multi-unit schedule with date range, Tentatif status, and multi-inspector team', async () => {
    const onSaved = vi.fn();
    const onClose = vi.fn();
    render(
      <MemoryRouter>
        <BatchScheduleModal
          open={true}
          onClose={onClose}
          order={{ id: 'ord-batch', order_no: 'ORD-01', po_number: 'PO-01', client_name: 'PT Uji Massal' }}
          units={[
            { object_id: 'u1', name: 'Forklift 1', serial_number: 'SN-1', category_code: 'PAA', unit_status: 'BELUM_DIJADWALKAN' },
            { object_id: 'u2', name: 'Forklift 2', serial_number: 'SN-2', category_code: 'PAA', unit_status: 'BELUM_DIJADWALKAN' },
            { object_id: 'u3', name: 'Panel MDP', serial_number: 'SN-3', category_code: 'IL', unit_status: 'BELUM_DIJADWALKAN' }
          ]}
          activities={[]}
          inspectors={[
            { id: 'i1', fullName: 'Heru Dwi Cahyono', role: 'INSPECTOR' },
            { id: 'i2', fullName: 'Fajar Nugroho', role: 'INSPECTOR' }
          ]}
          onSaved={onSaved}
        />
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText('Tanggal Mulai'), { target: { value: '2027-01-12' } });
    fireEvent.change(screen.getByLabelText('Tanggal Selesai (Opsional)'), { target: { value: '2027-01-13' } });
    fireEvent.change(screen.getByLabelText('Jam Mulai (Opsional)'), { target: { value: '09:00' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tentatif (?)' }));
    fireEvent.click(screen.getByRole('button', { name: /Heru Dwi Cahyono/i }));
    fireEvent.click(screen.getByRole('button', { name: /Fajar Nugroho/i }));

    fireEvent.click(screen.getByRole('button', { name: 'Simpan Jadwal (3 Unit)' }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/orders/ord-batch/activities/batch', {
        objectIds: ['u1', 'u2', 'u3'],
        plannedDate: '2027-01-12',
        plannedEndDate: '2027-01-13',
        plannedStartTime: '09:00',
        confirmationStatus: 'TENTATIF',
        inspectorIds: ['i1', 'i2'],
        notes: null
      });
    });
    expect(onSaved).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('ScheduleActivityDetailModal displays full activity details, closes cleanly, and supports editing', () => {
    const onClose = vi.fn();
    const onEdit = vi.fn();
    const schedule = {
      id: 'act-1',
      activityId: 'act-1',
      order_id: 'ord-1',
      order_no: 'ORD/202701/0010',
      po_number: 'PO-999',
      client_name: 'PT Kalender Mandiri',
      location_name: 'Plant Cikarang',
      location_city: 'Bekasi',
      contact_name: 'Pak Anton',
      contact_phone: '08111222333',
      object_name: 'Cargo Lift 2T',
      category_name: 'Pesawat Angkat dan Angkut',
      category_code: 'PAA',
      inspection_type_name: 'Pemeriksaan Berkala',
      serial_number: 'CL-2027-01',
      install_location: 'Gedung B',
      planned_date: '2027-01-12',
      planned_end_date: '2027-01-13',
      planned_start_time: '09:00',
      confirmation_status: 'CONFIRMED',
      activity_status: 'TERJADWAL',
      assignments: [
        { id: 'i1', inspectorId: 'i1', fullName: 'Heru Dwi Cahyono', status: 'DITERIMA' }
      ],
      notes: 'Bawa alat uji beban'
    };

    const { rerender } = render(
      <MemoryRouter>
        <ScheduleActivityDetailModal
          schedule={schedule}
          onClose={onClose}
          canEdit={true}
          onEdit={onEdit}
        />
      </MemoryRouter>
    );

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('PT Kalender Mandiri')).toBeInTheDocument();
    expect(screen.getByText(/PO-999/)).toBeInTheDocument();
    expect(screen.getByText(/ORD\/202701\/0010/)).toBeInTheDocument();
    expect(screen.getByText(/12–13 Jan 2027 · 09:00 WIB/)).toBeInTheDocument();
    expect(screen.getByText('Heru Dwi Cahyono')).toBeInTheDocument();
    expect(screen.getByText('Bawa alat uji beban')).toBeInTheDocument();
    expect(screen.getByText('CL-2027-01')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Ubah Jadwal & Tim' }));
    expect(onEdit).toHaveBeenCalledWith(schedule);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalled();

    // Unassigned & raw team_inspectors empty case
    rerender(
      <MemoryRouter>
        <ScheduleActivityDetailModal
          schedule={{
            ...schedule,
            assignments: [],
            team_inspectors: [],
            inspector_name: null
          }}
          onClose={onClose}
          canEdit={false}
        />
      </MemoryRouter>
    );
    expect(screen.getAllByText('Belum ditugaskan').length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'Ubah Jadwal & Tim' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Tutup' }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('opens calendar event detail in modal without navigating to /app/orders', () => {
    const today = new Date();
    const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const calendarSchedule = {
      id: 'act-cal-1',
      activityId: 'act-cal-1',
      order_id: 'ord-cal-1',
      order_no: 'ORD/CAL/0001',
      client_name: 'PT Modal Kalender',
      object_name: 'Genset 500 kVA',
      planned_date: todayKey,
      planned_start_time: '08:30',
      activity_status: 'TERJADWAL',
      assignments: []
    };

    const onSelectSchedule = vi.fn();
    render(
      <MemoryRouter>
        <ScheduleCalendarView schedules={[calendarSchedule]} onSelectSchedule={onSelectSchedule} />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /Detail jadwal Genset 500 kVA ORD\/CAL\/0001/i }));
    expect(onSelectSchedule).toHaveBeenCalledWith(calendarSchedule);
  });

  it('groups 15 units from the same visit into one calendar pill and one card with Qty', () => {
    const today = new Date();
    const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const manyUnits = [
      ...Array.from({ length: 10 }, (_, idx) => ({
        id: `act-fk-${idx + 1}`,
        activityId: `act-fk-${idx + 1}`,
        object_id: `obj-fk-${idx + 1}`,
        order_id: 'ord-multi-15',
        order_no: 'ORD/202612/0057',
        client_name: 'PT Berkah Manufaktur Indonesia',
        location_name: 'Jakarta',
        location_city: 'Jakarta Barat',
        object_name: `forklift (Unit #${idx + 1})`,
        category_code: 'PAA',
        category_name: 'Pesawat Angkat dan Angkut',
        inspection_type_name: 'Pemeriksaan Berkala',
        planned_date: todayKey,
        activity_status: 'TERJADWAL',
        assignments: [{ id: 'i1', inspectorId: 'i1', fullName: 'Ir. Budi Santoso', status: 'DITERIMA' }]
      })),
      ...Array.from({ length: 5 }, (_, idx) => ({
        id: `act-hy-${idx + 1}`,
        activityId: `act-hy-${idx + 1}`,
        object_id: `obj-hy-${idx + 1}`,
        order_id: 'ord-multi-15',
        order_no: 'ORD/202612/0057',
        client_name: 'PT Berkah Manufaktur Indonesia',
        location_name: 'Jakarta',
        location_city: 'Jakarta Barat',
        object_name: `hydrant (Unit #${idx + 1})`,
        category_code: 'IPK',
        category_name: 'Instalasi Proteksi Kebakaran',
        inspection_type_name: 'Pemeriksaan Berkala',
        planned_date: todayKey,
        activity_status: 'TERJADWAL',
        assignments: [{ id: 'i1', inspectorId: 'i1', fullName: 'Ir. Budi Santoso', status: 'DITERIMA' }]
      }))
    ];

    const onSelectSchedule = vi.fn();
    render(
      <MemoryRouter>
        <ScheduleCalendarView schedules={manyUnits} onSelectSchedule={onSelectSchedule} />
      </MemoryRouter>
    );

    // Only 1 grouped calendar pill and 1 detail card (not 15)
    expect(screen.getByText(/1 kunjungan · 15 unit/i)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Detail Jadwal' })).toHaveLength(1);
    expect(screen.getByText('×10')).toBeInTheDocument();
    expect(screen.getByText('×5')).toBeInTheDocument();
    expect(screen.getByText('Total 15 unit')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', {
      name: /Detail jadwal PT Berkah Manufaktur Indonesia 15 unit ORD\/202612\/0057/i
    }));
    expect(onSelectSchedule).toHaveBeenCalledTimes(1);
    const groupedArg = onSelectSchedule.mock.calls[0][0];
    expect(groupedArg.isGroupedVisit).toBe(true);
    expect(groupedArg.totalUnits).toBe(15);
    expect(groupedArg.objectIds).toHaveLength(15);

    // Modal renders grouped Qty breakdown
    render(
      <MemoryRouter>
        <ScheduleActivityDetailModal schedule={groupedArg} onClose={vi.fn()} />
      </MemoryRouter>
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getAllByText('×10').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('×5').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('15 unit')).toBeInTheDocument();
  });
});
