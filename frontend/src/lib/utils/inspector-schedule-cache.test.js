import { expect, it, vi } from 'vitest';
import { mergeSchedules, readInspectorSchedule, refreshInspectorSchedule } from './inspector-schedule-cache.js';

const first = {
  id: 'a1', order_id: 'booking', object_name: 'Crane', inspector_id: 'inspector',
  inspector_name: 'Inspector QA', planned_date: '2026-12-24', planned_start_time: '08:30:00'
};
const second = { ...first, id: 'a2', object_name: 'Forklift', planned_date: '2026-12-23', inspector_id: null };
const legacy = { id: 'old', order_id: 'old-booking', start_at: '2026-12-22T02:00:00Z' };

it('menampilkan setiap aktivitas sekali dan mempertahankan jadwal Booking lama', () => {
  const items = mergeSchedules([legacy, { order_id: 'booking' }], [first, second]);
  expect(items.map(item => item.id)).toEqual(['old', 'a2', 'a1']);
  expect(items[1].assignments).toEqual([]);
  expect(items[2].assignments[0].inspectorId).toBe('inspector');
  expect(items[2].start_at).toBe('2026-12-24T08:30:00+07:00');
});

it('agenda offline mengikuti data unit dan tetap terpisah untuk setiap akun', async () => {
  const api = { get: vi.fn(async path => ({ data: { items: path === '/schedules/activities' ? [first] : [] } })) };
  const snapshot = await refreshInspectorSchedule(api, 'inspector');
  expect(snapshot.items[0].activityId).toBe(first.id);
  expect(readInspectorSchedule('inspector')).toEqual(snapshot);
  expect(readInspectorSchedule('another-user')).toBeNull();
});
