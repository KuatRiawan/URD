import { describe, expect, it } from 'vitest';
import { buildActionCounts } from './actionCounts';

describe('Badge tindakan per peran', () => {
  const metrics = { awaitingScheduleOrders: 2, unassignedSchedules: 1, newOrders: 3,
    lhppWaitingAdminReview: 4, lhppWaitingAk3: 3, lhppWaitingDistribution: 5 };
  it('membedakan Booking tanpa tanggal dan jadwal tanpa tim, tanpa badge Agenda Aktif', () => {
    expect(buildActionCounts('MARKETING', { metrics })).toEqual({
      '/app/schedule?status=UNSCHEDULED': 2, '/app/schedule?status=UNASSIGNED': 1
    });
    expect(buildActionCounts('MANAGER', { metrics })).toEqual({});
    expect(buildActionCounts('ADMIN_KANTOR', { metrics })).toEqual({
      '/app/lhpp?status=MENUNGGU_REVIEW_ADMIN': 4, '/app/lhpp?status=MENUNGGU_DISTRIBUSI_ADMIN': 5
    });
  });
  it('mengabaikan LHPP yang menunggu tindakan orang lain', () => {
    expect(buildActionCounts('INSPECTOR', { metrics, assignedUnits: [
      { lhpp_status: 'MENUNGGU_REVIEW_ADMIN' }, { lhpp_status: 'FINAL' }, { team_available: true }
    ] })).toEqual({ '/app/dashboard': 1 });
  });
});
