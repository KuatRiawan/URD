const SHORT_MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'
];

const HONORIFIC_PREFIXES = new Set([
  'ir', 'dr', 'drs', 'dra', 'prof', 'h', 'hj', 'kh', 'st', 'mt', 'se', 'sh', 'skm', 'amk', 'amd'
]);

const DEGREE_SUFFIXES = new Set([
  'st', 'mt', 'se', 'sh', 'si', 'skm', 'skom', 'ssi', 'spd', 'mm', 'mh', 'msi', 'mkes',
  'msc', 'meng', 'mba', 'phd', 'amk', 'amd', 'amdt', 'str', 'strk', 'strt', 'ipp'
]);

export function getInspectorInitials(fullName) {
  const cleaned = String(fullName || '')
    .split(',')[0]
    .replace(/\./g, ' ')
    .trim();
  if (!cleaned) return '?';
  const tokens = cleaned
    .split(/\s+/)
    .map((t) => t.replace(/[^A-Za-z]/g, ''))
    .filter(Boolean);
  let startIdx = 0;
  while (startIdx < tokens.length - 1 && HONORIFIC_PREFIXES.has(tokens[startIdx].toLowerCase())) {
    startIdx += 1;
  }
  const core = tokens.slice(startIdx).filter((t, i, arr) => {
    if (i === 0 || arr.length <= 1) return true;
    return !DEGREE_SUFFIXES.has(t.toLowerCase());
  });
  const usable = core.length ? core : tokens;
  if (usable.length === 1) {
    return usable[0].slice(0, 2).toUpperCase();
  }
  return `${usable[0][0]}${usable[1][0]}`.toUpperCase();
}

export function parseDateOnly(val) {
  if (!val) return null;
  const match = String(val).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    return {
      y: Number(match[1]),
      m: Number(match[2]),
      d: Number(match[3]),
      key: `${match[1]}-${match[2]}-${match[3]}`
    };
  }
  const parsed = new Date(val);
  if (Number.isNaN(parsed.getTime())) return null;
  const y = parsed.getFullYear();
  const m = parsed.getMonth() + 1;
  const d = parsed.getDate();
  return {
    y,
    m,
    d,
    key: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
  };
}

export function formatDateRange(startDate, endDate) {
  const start = parseDateOnly(startDate);
  if (!start) return 'Belum ditentukan';
  const end = parseDateOnly(endDate);
  if (!end || end.key <= start.key) {
    return `${start.d} ${SHORT_MONTHS[start.m - 1]} ${start.y}`;
  }
  if (start.y === end.y && start.m === end.m) {
    return `${start.d}–${end.d} ${SHORT_MONTHS[start.m - 1]} ${start.y}`;
  }
  if (start.y === end.y) {
    return `${start.d} ${SHORT_MONTHS[start.m - 1]} – ${end.d} ${SHORT_MONTHS[end.m - 1]} ${start.y}`;
  }
  return `${start.d} ${SHORT_MONTHS[start.m - 1]} ${start.y} – ${end.d} ${SHORT_MONTHS[end.m - 1]} ${end.y}`;
}

export function expandDateRangeKeys(startDate, endDate, maxDays = 31) {
  const start = parseDateOnly(startDate);
  if (!start) return [];
  const end = parseDateOnly(endDate) || start;
  const cursor = new Date(start.y, start.m - 1, start.d);
  const limit = new Date(end.y, end.m - 1, end.d);
  if (limit < cursor) return [start.key];

  const keys = [];
  let guard = 0;
  while (cursor <= limit && guard < maxDays) {
    const y = cursor.getFullYear();
    const m = String(cursor.getMonth() + 1).padStart(2, '0');
    const d = String(cursor.getDate()).padStart(2, '0');
    keys.push(`${y}-${m}-${d}`);
    cursor.setDate(cursor.getDate() + 1);
    guard += 1;
  }
  return keys;
}

export function dateRangesOverlap(startA, endA, startB, endB) {
  const a1 = parseDateOnly(startA)?.key;
  const a2 = parseDateOnly(endA)?.key || a1;
  const b1 = parseDateOnly(startB)?.key;
  const b2 = parseDateOnly(endB)?.key || b1;
  if (!a1 || !b1) return false;
  return a1 <= b2 && b1 <= a2;
}

export function normalizeUnitBaseName(name) {
  const raw = String(name || '').trim();
  if (!raw) return 'Unit';
  return raw.replace(/\s*\(Unit\s*#\d+\)\s*$/i, '').trim() || raw;
}

function getScheduleInspectorIdsKey(sch) {
  const activeAsgs = Array.isArray(sch?.assignments)
    ? sch.assignments.filter((a) => !['DIBATALKAN', 'DITOLAK'].includes(a.status))
    : [];
  if (activeAsgs.length > 0) {
    return activeAsgs
      .map((a) => String(a.inspectorId || a.id || a.fullName || a.full_name || ''))
      .filter(Boolean)
      .sort()
      .join(',');
  }
  const team = Array.isArray(sch?.team_inspectors) ? sch.team_inspectors : [];
  if (team.length > 0) {
    return team
      .map((m) => String(m.inspectorId || m.id || m.fullName || m.full_name || ''))
      .filter(Boolean)
      .sort()
      .join(',');
  }
  return String(sch?.inspector_id || sch?.inspector_name || '');
}

export function groupSchedulesByVisit(schedules = []) {
  const groups = new Map();

  for (const sch of schedules) {
    const startKey = parseDateOnly(sch?.planned_date || sch?.planned_start_at || sch?.start_at)?.key || '';
    const endKey = parseDateOnly(sch?.planned_end_date || sch?.end_at)?.key || startKey;
    const startTime = sch?.planned_start_time ? String(sch.planned_start_time).slice(0, 5) : '';
    const confStatus = sch?.confirmation_status || '';
    const inspectorKey = getScheduleInspectorIdsKey(sch);
    const orderKey = sch?.order_id || sch?.order_no || sch?.id;
    const visitKey = `${orderKey}|${startKey}|${endKey}|${startTime}|${confStatus}|${inspectorKey}`;

    if (!groups.has(visitKey)) {
      groups.set(visitKey, { visitKey, items: [] });
    }
    groups.get(visitKey).items.push(sch);
  }

  const result = [];
  for (const { visitKey, items } of groups.values()) {
    if (items.length === 1) {
      result.push(items[0]);
      continue;
    }

    const first = items[0];
    const summaryMap = new Map();
    const objectIdsSet = new Set();
    const activityIdsSet = new Set();
    let allDone = true;
    let anyInProgress = false;

    for (const item of items) {
      const objId = item.object_id || item.activityId || item.id;
      const actId = item.activityId || item.id;
      if (objId) objectIdsSet.add(objId);
      if (actId) activityIdsSet.add(actId);

      const st = item.activity_status || item.status || '';
      if (st !== 'SELESAI') allDone = false;
      if (st === 'SEDANG_BERLANGSUNG') anyInProgress = true;

      const baseName = normalizeUnitBaseName(item.object_name);
      const inspType = item.inspection_type_name || item.service_type || '';
      const catCode = item.category_code || '';
      const uKey = `${catCode}|${baseName.toLowerCase()}|${inspType.toLowerCase()}`;

      if (!summaryMap.has(uKey)) {
        summaryMap.set(uKey, {
          name: baseName,
          categoryCode: catCode,
          categoryName: item.category_name || '',
          inspectionTypeName: inspType,
          count: 0,
          objectIds: [],
          activityIds: []
        });
      }
      const entry = summaryMap.get(uKey);
      if (!objId || !entry.objectIds.includes(objId)) {
        entry.count += 1;
        if (objId) entry.objectIds.push(objId);
      }
      if (actId && !entry.activityIds.includes(actId)) {
        entry.activityIds.push(actId);
      }
    }

    const unitSummaries = [...summaryMap.values()];
    const totalUnits = unitSummaries.reduce((acc, u) => acc + u.count, 0) || items.length;
    const unitSummaryText = unitSummaries.map((u) => `${u.name} ×${u.count}`).join(', ');
    const aggregatedStatus = allDone
      ? 'SELESAI'
      : anyInProgress
        ? 'SEDANG_BERLANGSUNG'
        : first.activity_status || first.status;

    result.push({
      ...first,
      id: `visit:${visitKey}`,
      isGroupedVisit: true,
      activity_status: aggregatedStatus,
      unitSummaries,
      totalUnits,
      objectIds: [...objectIdsSet],
      activityIds: [...activityIdsSet],
      unitSummaryText
    });
  }

  return result;
}
