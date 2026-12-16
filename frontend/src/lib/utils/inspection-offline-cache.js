const prefix = 'urd_offline_inspection_';

function cacheKey(userId, inspectionId) {
  return `${prefix}${userId}:${inspectionId}`;
}

export function readInspectionCache(userId, inspectionId) {
  if (!userId || !inspectionId) return null;
  try {
    return JSON.parse(localStorage.getItem(cacheKey(userId, inspectionId)) || 'null');
  } catch {
    return null;
  }
}

export function saveInspectionCache(userId, inspectionId, data) {
  if (!userId || data?.inspection?.id !== inspectionId) return false;
  try {
    localStorage.setItem(cacheKey(userId, inspectionId), JSON.stringify({ data, cachedAt: Date.now() }));
    return true;
  } catch {
    return false;
  }
}

export function clearInspectionCache({ legacyOnly = false } = {}) {
  try {
    for (let index = localStorage.length - 1; index >= 0; index -= 1) {
      const key = localStorage.key(index);
      if (key?.startsWith(prefix) && (!legacyOnly || !key.slice(prefix.length).includes(':'))) {
        localStorage.removeItem(key);
      }
    }
    if (!legacyOnly) sessionStorage.removeItem('urd_active_inspection_id');
  } catch {
    // Storage can be unavailable in restricted browsing contexts.
  }
}

export async function prepareOfflineInspections({ api, userId, assignedUnits, force = false, cancelled = () => false }) {
  const active = assignedUnits.filter((unit) =>
    !['SELESAI', 'DIBATALKAN'].includes(unit.unit_status) &&
    !['SELESAI', 'DIBATALKAN'].includes(unit.activity_status));
  const ids = [...new Set(active.filter(unit => unit.inspection_status === 'DRAF').map(unit => unit.inspection_id).filter(Boolean))].slice(0, 15);
  let ready = 0;
  for (const id of ids) {
    if (cancelled()) break;
    try {
      const cached = readInspectionCache(userId, id);
      if (!force && cached?.data && Date.now() - cached.cachedAt < 300_000) {
        ready += 1;
        continue;
      }
      const response = await api.get(`/inspections/${id}`);
      if (!cancelled() && saveInspectionCache(userId, id, response.data)) ready += 1;
    } catch {
      // A failed download must not prevent preparing the remaining drafts.
    }
  }
  return { ready, attempted: ids.length, withoutDraft: active.filter(unit => !unit.inspection_id).length };
}
