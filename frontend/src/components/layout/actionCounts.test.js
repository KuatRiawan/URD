import { describe, expect, it } from 'vitest';
import { buildActionCounts } from './actionCounts';

describe('Badge tindakan per peran', () => {
  const metrics = { awaitingScheduleOrders: 2, unassignedSchedules: 1, newOrders: 3,
    lhppWaitingAdminReview: 4, lhppWaitingAk3: 3, lhppWaitingDistribution: 5 };
  it('membedakan Booking tanpa tanggal dan jadwal tanpa tim, tanpa badge Agenda Aktif', () => {
    expect(buildActionCounts('MARKETING', { metrics })).toEqual({
      '/app/schedule?status=UNSCHEDULED': 2, '/app/schedule?status=UNASSIGNED': 1
    });
    expect(buildActionCounts('ADMIN_KANTOR', { metrics })).toEqual({
      '/app/lhpp?status=MENUNGGU_REVIEW_ADMIN': 4, '/app/lhpp?status=MENUNGGU_DISTRIBUSI_ADMIN': 5
    });
  });
  it('menampilkan badge tindak lanjut lintas peran untuk Manager dan Pimpinan', () => {
    const managerMetrics = {
      ...metrics,
      lhppReturned: 2,
      bapDraft: 1,
      suketUnregistered: 3,
      suketUnpaid: 2,
      suketReadyToSend: 1,
      distPending: 4,
      openIssues: 2,
      pendingFollowups: 5,
      calibrationNeedsAttention: 3
    };
    const expected = {
      '/app/schedule?status=UNSCHEDULED': 2,
      '/app/schedule?status=UNASSIGNED': 1,
      '/app/lhpp?status=MENUNGGU_REVIEW_ADMIN': 4,
      '/app/lhpp?status=REVISI_INSPECTOR': 2,
      '/app/lhpp?status=MENUNGGU_PENGESAHAN_AK3': 3,
      '/app/lhpp?status=MENUNGGU_DISTRIBUSI_ADMIN': 5,
      '/app/bap?status=DRAF': 1,
      '/app/suket?stage=SIAP_AJUKAN': 3,
      '/app/suket?stage=BELUM_BAYAR': 2,
      '/app/suket?stage=SIAP_KIRIM': 1,
      '/app/distributions?status=SIAP_DIKIRIM': 4,
      '/app/issues?tab=ACTION_NEEDED': 2,
      '/app/reminders?tab=expiring': 5,
      '/app/reminders?tab=calibration': 3
    };
    expect(buildActionCounts('MANAGER', { metrics: managerMetrics })).toEqual(expected);
    expect(buildActionCounts('PIMPINAN', { metrics: managerMetrics })).toEqual(expected);
  });
  it('mengabaikan LHPP yang menunggu tindakan orang lain', () => {
    expect(buildActionCounts('INSPECTOR', { metrics, assignedUnits: [
      { lhpp_status: 'MENUNGGU_REVIEW_ADMIN' }, { lhpp_status: 'FINAL' }, { team_available: true }
    ] })).toEqual({ '/app/dashboard': 1 });
  });
});
