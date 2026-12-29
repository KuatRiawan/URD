// Logika bersama untuk aktivitas pemeriksaan mandiri di dalam satu PO.
// Satu unit dapat memiliki beberapa aktivitas (jenis pemeriksaan berbeda) dengan
// jadwal, penugasan, dan persetujuan Manager yang terpisah.

import { AppError } from '../utils/http.js';

export const ACTIVITY_STATUSES = [
  'BELUM_DIJADWALKAN',
  'MENUNGGU_PERSETUJUAN',
  'TERJADWAL',
  'DITUGASKAN',
  'SEDANG_DIPERIKSA',
  'SELESAI',
  'DIBATALKAN'
];

export const SCHEDULE_STATUSES = ['BELUM_DIUSULKAN', 'DIUSULKAN', 'DISETUJUI', 'DITOLAK'];

// Status unit yang masih boleh disimpulkan dari aktivitas. Setelah dokumen mulai
// diproses (LHPP/BAP), status unit dikendalikan alur dokumen agar tidak mundur.
const EARLY_UNIT_STATUSES = new Set([
  'BELUM_DIJADWALKAN',
  'MENUNGGU_PERSETUJUAN',
  'TERJADWAL',
  'DITUGASKAN',
  'SEDANG_DIPERIKSA',
  'DIBATALKAN'
]);

export const DEFAULT_BAP_SCOPES = [
  'Pemeriksaan Data & Gambar',
  'Pemeriksaan Visual',
  'Uji Fungsi'
];

const HONORIFIC_PREFIXES = new Set([
  'ir', 'dr', 'drs', 'dra', 'prof', 'h', 'hj', 'kh', 'st', 'mt', 'se', 'sh', 'skm', 'amk', 'amd'
]);

const DEGREE_SUFFIXES = new Set([
  'st', 'mt', 'se', 'sh', 'si', 'skm', 'skom', 'ssi', 'spd', 'mm', 'mh', 'msi', 'mkes',
  'msc', 'meng', 'mba', 'phd', 'amk', 'amd', 'amdt', 'str', 'strk', 'strt', 'ipp'
]);

export function computeInspectorInitials(fullName) {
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

export function assignDisambiguatedInitials(inspectors = []) {
  const baseCounts = new Map();
  const mapped = inspectors.map((insp) => {
    const base = computeInspectorInitials(insp.fullName || insp.full_name || '');
    baseCounts.set(base, (baseCounts.get(base) || 0) + 1);
    return { ...insp, base };
  });
  return mapped.map(({ base, ...insp }) => {
    if ((baseCounts.get(base) || 0) <= 1) {
      return { ...insp, initials: base };
    }
    const tokens = String(insp.fullName || insp.full_name || '')
      .split(',')[0]
      .replace(/\./g, ' ')
      .trim()
      .split(/\s+/)
      .map((t) => t.replace(/[^A-Za-z]/g, ''))
      .filter(Boolean);
    const stripped = tokens.filter((t, idx) => idx === tokens.length - 1 || !HONORIFIC_PREFIXES.has(t.toLowerCase()));
    const initials = stripped.length >= 3
      ? `${stripped[0][0]}${stripped[1][0]}${stripped[2][0]}`.toUpperCase()
      : stripped.length === 2
        ? `${stripped[0][0]}${stripped[1].slice(0, 2)}`.toUpperCase()
        : (stripped[0] || base).slice(0, 3).toUpperCase();
    return { ...insp, initials };
  });
}

export async function recordActivityHistory(
  db,
  { activityId, action, fromStatus = null, toStatus = null, scheduleStatus = null, note = null, snapshot = {}, actorId = null }
) {
  await db.query(
    `INSERT INTO inspection_activity_history
       (activity_id, action, from_status, to_status, schedule_status, note, snapshot, actor_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8)`,
    [
      activityId,
      action,
      fromStatus,
      toStatus,
      scheduleStatus,
      note,
      JSON.stringify(snapshot || {}),
      actorId
    ]
  );
}

export function deriveUnitStatusFromActivities(activities = []) {
  if (!activities.length) return null;
  const statuses = activities.filter((a) => a.status !== 'DIBATALKAN').map((a) => a.status);
  if (!statuses.length) return 'DIBATALKAN';
  if (statuses.every((s) => s === 'SELESAI')) return 'SELESAI';
  if (statuses.some((s) => s === 'SEDANG_DIPERIKSA')) return 'SEDANG_DIPERIKSA';
  if (statuses.some((s) => s === 'DITUGASKAN')) return 'DITUGASKAN';
  if (statuses.some((s) => s === 'TERJADWAL')) return 'TERJADWAL';
  if (statuses.some((s) => s === 'MENUNGGU_PERSETUJUAN')) return 'MENUNGGU_PERSETUJUAN';
  return 'BELUM_DIJADWALKAN';
}

// Sinkronkan ringkasan status unit dari aktivitasnya, tanpa menimpa status
// dokumen yang lebih lanjut (LHPP/BAP menangani statusnya sendiri).
export async function syncUnitStatusFromActivities(db, { orderId, objectId, actorId = null }) {
  const { rows: activityRows } = await db.query(
    'SELECT status FROM inspection_activities WHERE order_id = $1 AND object_id = $2',
    [orderId, objectId]
  );
  const derived = deriveUnitStatusFromActivities(activityRows);
  if (!derived) return;

  const { rows: unitRows } = await db.query(
    'SELECT unit_status FROM order_objects WHERE order_id = $1 AND object_id = $2',
    [orderId, objectId]
  );
  const current = unitRows[0]?.unit_status;
  if (!current || !EARLY_UNIT_STATUSES.has(current)) return;
  if (current === derived) return;

  const { syncOrderUnitStatus } = await import('./workflow.js');
  await syncOrderUnitStatus(db, {
    orderId,
    objectId,
    unitStatus: derived,
    actorId
  });
}

export function assertScheduleWithinPoValidity(order, startAt, endAt = null) {
  if (!startAt || (!order?.valid_from && !order?.valid_until)) return;
  const dateOnly = (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10));
  const start = dateOnly(startAt);
  const end = dateOnly(endAt || startAt);
  const validFrom = order.valid_from ? dateOnly(order.valid_from) : null;
  const validUntil = order.valid_until ? dateOnly(order.valid_until) : null;
  if (validFrom && start < validFrom) {
    throw new AppError(
      400,
      'SCHEDULE_OUTSIDE_PO_VALIDITY',
      `Jadwal aktivitas (${start}) berada sebelum masa berlaku PO (${validFrom}).`
    );
  }
  if (validUntil && end > validUntil) {
    throw new AppError(
      400,
      'SCHEDULE_OUTSIDE_PO_VALIDITY',
      `Jadwal aktivitas (${end}) melewati masa berlaku PO (${validUntil}).`
    );
  }
}

export async function findInspectorScheduleConflicts(
  db,
  {
    inspectorId,
    startAt,
    endAt,
    plannedDate = null,
    plannedEndDate = null,
    plannedStartTime = null,
    excludeActivityId = null,
    excludeOrderId = null
  }
) {
  const params = [
    inspectorId,
    startAt || null,
    endAt || null,
    excludeActivityId || null,
    excludeOrderId || null,
    plannedDate || null,
    plannedStartTime || null,
    plannedEndDate || plannedDate || null
  ];
  const { rows } = await db.query(
    `SELECT 'AKTIVITAS' AS source, ia.id AS activity_id, ia.order_id,
            o.order_no, o.po_number, c.name AS client_name,
            COALESCE(
              ia.planned_start_at,
              (ia.planned_date + COALESCE(ia.planned_start_time, TIME '00:00')) AT TIME ZONE 'Asia/Jakarta'
            ) AS start_at,
            ia.planned_end_at AS end_at, ia.planned_date, ia.planned_end_date, ia.planned_start_time
     FROM inspection_activities ia
     JOIN orders o ON o.id = ia.order_id
     JOIN clients c ON c.id = o.client_id
     WHERE (
         ia.inspector_id = $1
         OR EXISTS (
           SELECT 1 FROM inspection_activity_inspectors iai
           WHERE iai.activity_id = ia.id AND iai.inspector_id = $1
         )
       )
       AND ia.status NOT IN ('DIBATALKAN', 'SELESAI')
       AND ($4::uuid IS NULL OR ia.id <> $4::uuid)
       AND ($5::uuid IS NULL OR ia.order_id <> $5::uuid)
       AND (
         ($2::timestamptz IS NOT NULL AND $3::timestamptz IS NOT NULL
          AND ia.planned_start_at IS NOT NULL AND ia.planned_end_at IS NOT NULL
          AND tstzrange(ia.planned_start_at, ia.planned_end_at) && tstzrange($2::timestamptz, $3::timestamptz))
         OR ($2::timestamptz IS NOT NULL AND ia.planned_start_at = $2::timestamptz)
         OR ($6::date IS NOT NULL AND $7::time IS NOT NULL
             AND ia.planned_date IS NOT NULL
             AND ia.planned_start_time = $7::time
             AND daterange(ia.planned_date, COALESCE(ia.planned_end_date, ia.planned_date), '[]')
                 && daterange($6::date, COALESCE($8::date, $6::date), '[]'))
       )
     UNION ALL
     SELECT 'ORDER' AS source, NULL AS activity_id, a.order_id,
            o.order_no, o.po_number, c.name AS client_name,
            s.start_at, s.end_at, NULL::date AS planned_date,
            NULL::date AS planned_end_date,
            NULL::time AS planned_start_time
     FROM assignments a
     JOIN orders o ON o.id = a.order_id
     JOIN clients c ON c.id = o.client_id
     JOIN schedules s ON s.order_id = o.id
     WHERE a.inspector_id = $1
       AND a.status IN ('MENUNGGU', 'DITERIMA')
       AND o.status NOT IN ('SELESAI', 'DIBATALKAN')
       AND ($5::uuid IS NULL OR a.order_id <> $5::uuid)
       AND (
         ($2::timestamptz IS NOT NULL AND $3::timestamptz IS NOT NULL
          AND tstzrange(s.start_at, s.end_at) && tstzrange($2::timestamptz, $3::timestamptz))
         OR ($2::timestamptz IS NOT NULL AND s.start_at = $2::timestamptz)
         OR ($6::date IS NOT NULL AND $7::time IS NOT NULL
             AND (s.start_at AT TIME ZONE 'Asia/Jakarta')::date
                 BETWEEN $6::date AND COALESCE($8::date, $6::date)
             AND (s.start_at AT TIME ZONE 'Asia/Jakarta')::time = $7::time)
       )`,
    params
  );
  return rows;
}

// Penugasan lama di tingkat Booking hanya berlaku sebelum ada tim per aktivitas.
export const legacyOrderAssignmentSql = `NOT EXISTS (
  SELECT 1 FROM inspection_activities scoped
  JOIN inspection_activity_inspectors team ON team.activity_id = scoped.id
  WHERE scoped.order_id = oo.order_id AND scoped.status <> 'DIBATALKAN'
)`;

export async function hasActivityTeams(db, orderId) {
  const result = await db.query(
    `SELECT 1 FROM inspection_activities ia JOIN inspection_activity_inspectors member
       ON member.activity_id = ia.id WHERE ia.order_id = $1 AND ia.status <> 'DIBATALKAN' LIMIT 1`,
    [orderId]
  );
  return result.rowCount > 0;
}
