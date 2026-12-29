import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router';
import { InspectionActivitiesSection } from './InspectionActivitiesSection.jsx';
import { api } from '../../../lib/api/axios.js';

vi.mock('../../../lib/api/axios.js', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn()
  }
}));

vi.mock('../../../components/ui/FeedbackProvider.jsx', () => ({
  useToast: () => vi.fn()
}));

describe('InspectionActivitiesSection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockResolvedValue({
      data: {
        items: [
          { code: 'PERTAMA', name: 'Baru' },
          { code: 'BERKALA', name: 'Berkala' },
          { code: 'KHUSUS', name: 'Khusus' }
        ]
      }
    });
    api.post.mockResolvedValue({ data: {} });
  });

  it('shows only available team units and this Inspector’s own units', () => {
    const team = [{ id: 'a', fullName: 'Inspector A' }, { id: 'b', fullName: 'Inspector B' }];
    render(<MemoryRouter><InspectionActivitiesSection
      order={{ id: 'booking-1', status: 'DITUGASKAN' }} user={{ id: 'a', role: 'INSPECTOR' }}
      activities={[null, 'a', 'b'].map((owner, idx) => ({
        id: String(idx), object_id: String(idx), object_name: 'Unit ' + idx,
        inspector_id: owner, team_inspectors: team, planned_date: '2027-01-12', status: 'DITUGASKAN'
      }))}
    /></MemoryRouter>);
    expect(screen.getAllByRole('button', { name: 'Mulai Pemeriksaan' })).toHaveLength(2);
    expect(screen.getByText(/menjadikan Anda penanggung jawab/)).toBeInTheDocument();
    expect(screen.queryByText(/Unit 2/)).not.toBeInTheDocument();
  });

  it('lets Marketing create a unit-level activity with date and optional start time only', async () => {
    render(
      <MemoryRouter>
        <InspectionActivitiesSection
          order={{ id: 'booking-1', status: 'TERJADWAL' }}
          units={[{ object_id: 'unit-1', name: 'Boiler', serial_number: 'SN-1' }]}
          user={{ id: 'marketing-1', role: 'MARKETING' }}
        />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Tambah Aktivitas' }));
    await screen.findByText('Jenis Pemeriksaan *');

    const selects = screen.getAllByRole('combobox');
    fireEvent.change(selects[0], { target: { value: 'unit-1' } });
    fireEvent.change(document.querySelector('input[type="date"]'), {
      target: { value: '2026-11-10' }
    });

    expect(document.querySelector('input[type="time"]')).not.toBeRequired();
    expect(screen.queryByText(/Jam Selesai/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Simpan Aktivitas' }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/orders/booking-1/activities', {
        objectId: 'unit-1',
        inspectionTypeCode: 'BERKALA',
        plannedDate: '2026-11-10',
        plannedStartTime: null,
        notes: null
      });
    });
  });

  it('lets Marketing assign an Inspector to the matching scheduled activity', async () => {
    render(
      <MemoryRouter>
        <InspectionActivitiesSection
          order={{ id: 'booking-1', status: 'TERJADWAL' }}
          user={{ id: 'marketing-1', role: 'MARKETING' }}
          inspectors={[{ id: 'inspector-1', fullName: 'Inspector Satu' }]}
          activities={[
            {
              id: 'activity-1',
              object_id: 'unit-1',
              object_name: 'Boiler',
              inspection_type_name: 'Berkala',
              planned_date: '2026-11-10',
              planned_start_time: null,
              schedule_status: 'DISETUJUI',
              status: 'TERJADWAL'
            }
          ]}
        />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Tugaskan Inspector' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Inspector' }), {
      target: { value: 'inspector-1' }
    });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan Penugasan' }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/orders/booking-1/activities/activity-1/assign', {
        inspectorId: 'inspector-1'
      });
    });
  });
});
