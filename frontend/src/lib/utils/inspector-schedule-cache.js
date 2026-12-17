const scheduleKey = (userId) => `urd_offline_inspector_schedule_${userId}`;
const inFlight = new Map();

export function readInspectorSchedule(userId) {
  try {
    return JSON.parse(localStorage.getItem(scheduleKey(userId)) || 'null');
  } catch {
    return null;
  }
}

export function refreshInspectorSchedule(api, userId) {
  if (inFlight.has(userId)) return inFlight.get(userId);
  const request = api.get('/schedules', { timeout: 8000 }).then(({ data }) => {
    const snapshot = { items: data?.items || [], cachedAt: Date.now() };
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
