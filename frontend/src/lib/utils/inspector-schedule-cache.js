const scheduleKey = (userId) => `urd_offline_inspector_schedule_${userId}`;
const inFlight = new Map();

export function readInspectorSchedule(userId) {
  try {
    return JSON.parse(localStorage.getItem(scheduleKey(userId)) || 'null');
  } catch {
    return null;
  }
}

// Aktivitas per unit bersifat mandiri. Gunakan jadwal Booking lama bila belum ada aktivitas.
export function mergeSchedules(bookings, activities) {
  const activeOrders = new Set(activities.map(item => item.order_id));
  const units = activities.map(activity => {
    const team = Array.isArray(activity.team_inspectors) && activity.team_inspectors.length > 0
      ? activity.team_inspectors.map(member => ({
          id: member.id || member.inspectorId,
          inspectorId: member.inspectorId || member.id,
          fullName: member.fullName || member.full_name,
          status: 'DITERIMA'
        }))
      : activity.inspector_id
        ? [{ id: activity.inspector_id, inspectorId: activity.inspector_id, fullName: activity.inspector_name, status: 'DITERIMA' }]
        : [];
    return {
      ...activity,
      activityId: activity.id,
      activity_status: activity.status,
      start_at: activity.planned_start_at || (activity.planned_date
        ? `${activity.planned_date}T${activity.planned_start_time || '00:00:00'}+07:00`
        : null),
      end_at: activity.planned_end_at || (activity.planned_end_date
        ? `${activity.planned_end_date}T23:59:59+07:00`
        : null),
      service_type: activity.inspection_type_name || activity.service_type,
      assignments: team
    };
  });
  return [...units, ...bookings.filter(item => !activeOrders.has(item.order_id))]
    .sort((a, b) => Date.parse(a.start_at) - Date.parse(b.start_at));
}

export async function loadAgenda(api) {
  const [bookings, activities] = await Promise.all([
    api.get('/schedules', { timeout: 8000 }),
    api.get('/schedules/activities', { timeout: 8000 })
  ]);
  return mergeSchedules(bookings.data?.items || [], activities.data?.items || []);
}

export function refreshInspectorSchedule(api, userId) {
  if (inFlight.has(userId)) return inFlight.get(userId);
  const request = loadAgenda(api).then(items => {
    const snapshot = { items, cachedAt: Date.now() };
    try {
      localStorage.setItem(scheduleKey(userId), JSON.stringify(snapshot));
    } catch {
      // The online agenda remains usable if device storage is unavailable.
    }
    return snapshot;
  }).finally(() => inFlight.delete(userId));
  inFlight.set(userId, request);
  return request;
}
