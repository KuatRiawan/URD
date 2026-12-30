import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router';
import { OrderDetailModal } from './components/OrderDetailModal.jsx';
import { ManagementDashboardView } from '../dashboard/components/ManagementDashboardView.jsx';
import { ScheduleCalendarView } from '../scheduling/components/ScheduleCalendarView.jsx';
import { getMobileNavConfig, getVisibleNav } from '../../components/layout/navConfig.js';
import { api } from '../../lib/api/axios.js';

describe('URD Business Workflow & Role Separation Tests', () => {
  const sampleInspectors = [
    {
      id: 'insp-1',
      fullName: 'Ir. Budi Santoso',
      competencies: [{ isValid: true, categoryCode: 'PAPA' }]
    }
  ];

  it('OrderDetailModal: directs Marketing to Papan Agenda instead of duplicating inline scheduling forms', () => {
    const activeOrder = {
      id: 'ord-1',
      order_no: 'ORD/202611/0001',
      po_number: 'PO-AGENDA-01',
      status: 'ORDER_BARU',
      requested_date: '2026-11-10'
    };
    const detailData = {
      order: activeOrder,
      schedule: null,
      assignments: [],
      objects: [],
      activities: []
    };

    render(
      <BrowserRouter>
        <OrderDetailModal
          open={true}
          onClose={vi.fn()}
          activeOrder={activeOrder}
          detailData={detailData}
          canManage={true}
          canManageSchedule={false}
          canManageStatus={false}
          user={{ role: 'MARKETING' }}
          inspectors={sampleInspectors}
          scheduleConflicts={[]}
          scheduleForm={{ startAt: '', endAt: '', reason: '', notes: '' }}
          setScheduleForm={vi.fn()}
          selectedInspectorIds={[]}
          setSelectedInspectorIds={vi.fn()}
          statusNote=""
          setStatusNote={vi.fn()}
          rejectReason=""
          setRejectReason={vi.fn()}
          submitting={false}
          error=""
          setError={vi.fn()}
        />
      </BrowserRouter>
    );

    expect(screen.queryByText(/Jadwal & Tim K3/i)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Jadwalkan Inspeksi' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Jadwalkan Massal' })).toBeNull();
    expect(screen.queryByText(/Simpan Aktivitas/i)).toBeNull();
    expect(screen.queryByText(/Simpan Jadwal Inspeksi/i)).toBeNull();
    expect(screen.queryByText(/Simpan Penugasan Ahli K3/i)).toBeNull();

    const agendaLink = screen.getByRole('link', { name: 'Atur di Papan Agenda' });
    expect(agendaLink.getAttribute('href')).toBe('/app/schedule?q=PO-AGENDA-01');
  });

  it('OrderDetailModal: loads schedule history from the Status & Riwayat tab', async () => {
    const historySpy = vi.spyOn(api, 'get').mockResolvedValueOnce({
      data: {
        items: [{
          id: 'history-1',
          action: 'SCHEDULE_ASSIGNED',
          object_name: 'Forklift',
          inspection_type_name: 'Berkala',
          created_at: '2026-12-18T08:00:00.000Z',
          actor_name: 'Marketing URD',
          note: 'Jadwal ditetapkan'
        }]
      }
    });

    render(
      <BrowserRouter>
        <OrderDetailModal
          open={true}
          onClose={vi.fn()}
          activeOrder={{ id: 'ord-1', order_no: 'ORD/202612/0001', status: 'ORDER_BARU' }}
          detailData={{ order: {}, schedule: null, assignments: [], objects: [] }}
          canManage={true}
          user={{ role: 'MARKETING' }}
          inspectors={sampleInspectors}
          scheduleConflicts={[]}
          scheduleForm={{ startAt: '', endAt: '', reason: '', notes: '' }}
          setScheduleForm={vi.fn()}
          selectedInspectorIds={[]}
          setSelectedInspectorIds={vi.fn()}
          statusNote=""
          setStatusNote={vi.fn()}
          rejectReason=""
          setRejectReason={vi.fn()}
          submitting={false}
          error=""
          setError={vi.fn()}
        />
      </BrowserRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Status & Riwayat' }));
    fireEvent.click(screen.getByRole('button', { name: 'Riwayat Jadwal' }));
    expect(await screen.findByText('Jadwal ditetapkan · Forklift · Berkala')).toBeDefined();
    await waitFor(() => expect(historySpy).toHaveBeenCalledWith('/orders/ord-1/activity-history'));
    historySpy.mockRestore();
  });

  it('Marketing can open an inspection detail by selecting a calendar event', () => {
    const onSelectSchedule = vi.fn();
    const date = new Date();
    const plannedDate = [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, '0'),
      String(date.getDate()).padStart(2, '0')
    ].join('-');
    const schedule = {
      id: 'activity-1',
      activityId: 'activity-1',
      order_id: 'ord-1',
      order_no: 'ORD/202612/0001',
      client_name: 'PT Aneka Kimia',
      object_name: 'Forklift',
      inspection_type_name: 'Berkala',
      planned_date: plannedDate,
      planned_start_time: '08:30',
      assignments: [{ id: 'insp-1', fullName: 'Ir. Budi Santoso', status: 'DITERIMA' }]
    };

    render(
      <ScheduleCalendarView schedules={[schedule]} onSelectSchedule={onSelectSchedule} />
    );

    fireEvent.click(screen.getByRole('button', {
      name: 'Detail jadwal Forklift ORD/202612/0001'
    }));
    expect(onSelectSchedule).toHaveBeenCalledWith(schedule);
  });

  it('Marketing navigation includes the inspection calendar', () => {
    const scheduleEntry = getVisibleNav('MARKETING').find((item) => item.to === '/app/schedule');
    expect(scheduleEntry?.label).toBe('Jadwal Pemeriksaan');
    expect(getMobileNavConfig('MARKETING').primary.some((item) => item.to === '/app/schedule')).toBe(true);
  });

  it('OrderDetailModal: lets ADMIN_KANTOR view activity schedules without scheduling controls', async () => {
    const activeOrder = {
      id: 'ord-1',
      order_no: 'ORD/202611/0001',
      status: 'ORDER_BARU'
    };

    render(
      <BrowserRouter>
        <OrderDetailModal
          open={true}
          onClose={vi.fn()}
          activeOrder={activeOrder}
          detailData={{
            order: activeOrder,
            schedule: null,
            assignments: [],
            objects: [],
            activities: [{
              id: 'activity-1',
              object_name: 'Forklift',
              serial_number: 'SN-1',
              category_name: 'PAA',
              inspection_type_name: 'Berkala',
              status: 'TERJADWAL',
              schedule_status: 'DISETUJUI',
              planned_date: '2026-11-10',
              planned_start_time: null,
              inspector_name: 'Inspector A'
            }]
          }}
          canManage={true}
          canManageSchedule={false}
          canManageStatus={true}
          user={{ role: 'ADMIN_KANTOR' }}
          inspectors={sampleInspectors}
          scheduleConflicts={[]}
          scheduleForm={{ startAt: '', endAt: '', reason: '', notes: '' }}
          setScheduleForm={vi.fn()}
          selectedInspectorIds={[]}
          setSelectedInspectorIds={vi.fn()}
          statusNote=""
          setStatusNote={vi.fn()}
          submitting={false}
          error=""
          setError={vi.fn()}
        />
      </BrowserRouter>
    );

    screen.getByText(/Jadwal & Tim K3/i).click();

    expect(await screen.findByText('Forklift')).toBeDefined();
    expect(screen.getByText(/Inspector: Inspector A/i)).toBeDefined();
    expect(screen.queryByRole('button', { name: /Tambah Aktivitas|Atur Jadwal|Ubah Jadwal|Tugaskan Inspector/i })).toBeNull();
    expect(screen.getByText(/Mode Pemantauan Jadwal/i)).toBeDefined();
    expect(screen.queryByRole('button', { name: /Atur Jadwal Per Unit|Tambah Aktivitas|Ubah Jadwal|Tugaskan Inspector/i })).toBeNull();
  });

  it('ManagementDashboardView: renders dedicated Marketing Panel in right column without empty gap', () => {
    const sampleData = {
      metrics: {
        suketExpiring30d: 2,
        suketExpiring90d: 5,
        newOrders: 3,
        activeOrders: 4
      },
      recentOrders: [
        {
          id: 'ord-1',
          order_no: 'ORD/202611/0001',
          client_name: 'PT Aneka Kimia',
          status: 'TERDAFTAR',
          service_type: 'PEMERIKSAAN_BERKALA',
          created_at: new Date().toISOString()
        }
      ]
    };

    render(
      <BrowserRouter>
        <ManagementDashboardView
          user={{ role: 'MARKETING' }}
          data={sampleData}
          loadSummary={vi.fn()}
          refreshing={false}
          period="30D"
          setPeriod={vi.fn()}
        />
      </BrowserRouter>
    );

    // Verify right column elements for Marketing
    expect(screen.getByText(/Pengingat Suket \(Perpanjangan\)/i)).toBeDefined();
    expect(screen.getByText(/Booking Klien Terkini Dipantau/i)).toBeDefined();
    expect(screen.getByText(/Aksi Cepat Marketing/i)).toBeDefined();
    expect(screen.getByText('PT Aneka Kimia')).toBeDefined();
    expect(screen.getByText('ORD/202611/0001')).toBeDefined();
  });

  it('ManagementDashboardView: does not expose Booking creation to ADMIN_KANTOR', async () => {
    const queueSpy = vi.spyOn(api, 'get').mockResolvedValue({
      data: { items: [], total: 0, shown: 0, truncated: false }
    });

    render(
      <BrowserRouter>
        <ManagementDashboardView
          user={{ role: 'ADMIN_KANTOR' }}
          data={{ metrics: {}, recentOrders: [] }}
          loadSummary={vi.fn()}
          refreshing={false}
          period="30D"
          setPeriod={vi.fn()}
        />
      </BrowserRouter>
    );

    expect(screen.queryByText(/Buat Booking Baru/i)).toBeNull();
    expect(screen.queryByText(/Aksi Cepat Operasional Kantor/i)).toBeNull();
    expect(screen.queryByText(/Kelola Jadwal & Penugasan K3/i)).toBeNull();
    expect(screen.getByText(/Buka Jadwal/i)).toBeDefined();
    await waitFor(() => expect(queueSpy).toHaveBeenCalledWith('/dashboard/work-queue'));
    queueSpy.mockRestore();
  });
});
