import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { FeedbackProvider } from '../../components/ui/FeedbackProvider.jsx';
import { RemindersPage } from './RemindersPage.jsx';
import { ExecutiveDashboardView } from '../dashboard/components/ExecutiveDashboardView.jsx';
import { api } from '../../lib/api/axios.js';

vi.mock('../../lib/api/axios.js', () => ({
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() }
}));

const auth = vi.hoisted(() => ({ user: { id: 'mgr-1', role: 'MANAGER' } }));
vi.mock('../../app/providers/AuthProvider.jsx', () => ({ useAuth: () => auth }));

beforeEach(() => {
  vi.resetAllMocks();
  auth.user = { id: 'mgr-1', role: 'MANAGER' };
});

const SAMPLE_TOOLS = [
  {
    code: 'EARTH-TEST-03',
    name: 'Digital Earth Ground Clamp Tester',
    brand: 'Kyoritsu 4200',
    serialNo: 'KYO-4200-3319',
    category: 'ILPP',
    certNo: 'KAL-2025-0944/KAN',
    calibrationLab: 'Lab Kalibrasi KAN - PT Kalibrasi Presisi',
    validUntil: '2026-11-30',
    daysRemaining: -30,
    validityStatus: 'EXPIRED',
    stage: 'H0'
  },
  {
    code: 'UTM-NDT-01',
    name: 'Ultrasonic Thickness Gauge Digital',
    brand: 'Olympus 38DL PLUS',
    serialNo: 'OL-38DL-99281',
    category: 'PUBT / PAA',
    certNo: 'KAL-2026-0081/KAN',
    calibrationLab: 'Lab Kalibrasi KAN - PT Sucofindo',
    validUntil: '2027-01-14',
    daysRemaining: 15,
    validityStatus: 'EXPIRING_SOON',
    stage: 'H30'
  },
  {
    code: 'SOUND-LUX-04',
    name: 'Integrating Sound Level & Lux Meter',
    brand: 'Rion NL-52',
    serialNo: 'RN-NL52-5501',
    category: 'LTK',
    certNo: 'KAL-2026-0205/KAN',
    calibrationLab: 'Lab Kalibrasi KAN - Balai Hiperkes',
    validUntil: '2027-08-10',
    daysRemaining: 223,
    validityStatus: 'VALID',
    stage: null
  }
];

describe('Monitoring Kalibrasi Alat Uji untuk Manager', () => {
  it('RemindersPage tab calibration menampilkan alat uji kedaluwarsa, segera habis, dan berlaku secara read-only', async () => {
    api.get.mockImplementation(async (url) => {
      if (url === '/reminders') {
        return {
          data: {
            unitReminders: [],
            missingValidityItems: [],
            competencyItems: [],
            calibrationItems: SAMPLE_TOOLS,
            calibrationSummary: { total: 3, expired: 1, expiring30d: 1, expiring90d: 1, valid: 1, needsAttention: 2 }
          }
        };
      }
      if (url === '/reminders/client-channels') return { data: null };
      if (url === '/reminders/client-log') return { data: { items: [] } };
      return { data: {} };
    });

    render(
      <FeedbackProvider>
        <MemoryRouter initialEntries={['/app/reminders?tab=calibration']}>
          <RemindersPage />
        </MemoryRouter>
      </FeedbackProvider>
    );

    expect(await screen.findByText(/Kalibrasi Alat Uji & Ukur \(3\)/i)).toBeVisible();
    expect(screen.getAllByText('Digital Earth Ground Clamp Tester').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Kedaluwarsa (30 hr lalu)').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Sisa 15 hari').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Berlaku (223 hari)').length).toBeGreaterThan(0);
    // Manager read-only: tidak ada tautan Kelola Alat Uji
    expect(screen.queryByRole('link', { name: /Kelola Alat Uji/i })).toBeNull();

    // Filter Perlu Kalibrasi -> menyembunyikan alat yang masih berlaku lama
    fireEvent.click(screen.getByRole('button', { name: /Perlu Kalibrasi \(2\)/i }));
    expect(screen.getAllByText('Digital Earth Ground Clamp Tester').length).toBeGreaterThan(0);
    expect(screen.queryByText('Integrating Sound Level & Lux Meter')).toBeNull();
  });

  it('ExecutiveDashboardView menampilkan alert & kartu Kalibrasi Alat Uji untuk Manager', () => {
    api.get.mockResolvedValue({ data: { items: [] } });
    const dashboardData = {
      metrics: {
        calibrationTotal: 3,
        calibrationExpired: 1,
        calibrationExpiring30d: 1,
        calibrationExpiring90d: 1,
        calibrationNeedsAttention: 2,
        documentPipeline: {}
      },
      calibrationTools: SAMPLE_TOOLS,
      recentOrders: [],
      fieldOperations: { units: [], inspectorDurationSummary: [] },
      inspectorWorkload: [],
      recentActivities: []
    };

    const { unmount } = render(
      <MemoryRouter initialEntries={['/app/dashboard?tab=overview']}>
        <ExecutiveDashboardView
          user={{ id: 'mgr-1', role: 'MANAGER', fullName: 'Manager URD' }}
          data={dashboardData}
          period="ALL"
          onPeriodChange={vi.fn()}
          onExportCsv={vi.fn()}
          exportingCsv={false}
        />
      </MemoryRouter>
    );

    expect(screen.getByText(/2 Alat Uji Perlu Kalibrasi/i)).toBeVisible();
    expect(screen.getByRole('link', { name: /Cek Kalibrasi/i })).toHaveAttribute(
      'href',
      '/app/reminders?tab=calibration'
    );
    unmount();

    render(
      <MemoryRouter initialEntries={['/app/dashboard?tab=documents']}>
        <ExecutiveDashboardView
          user={{ id: 'mgr-1', role: 'MANAGER', fullName: 'Manager URD' }}
          data={dashboardData}
          period="ALL"
          onPeriodChange={vi.fn()}
          onExportCsv={vi.fn()}
          exportingCsv={false}
        />
      </MemoryRouter>
    );

    expect(screen.getByText('Kalibrasi Alat Uji & Ukur')).toBeVisible();
    expect(screen.getByText('Digital Earth Ground Clamp Tester')).toBeVisible();
    expect(screen.getByText('Lewat 30 hr')).toBeVisible();
  });
});
