import { listBastUnits } from '../../services/bast.js';
import { isPublishedLhpp } from '../../services/lhpp-status.js';
import { Router } from 'express';
import Joi from 'joi';
import { query, withTransaction } from '../../database/pool.js';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { recordAudit } from '../../services/audit.js';
import { recordOrderRevision } from '../../services/order-revisions.js';
import { createNotification, notifyRoles } from '../../services/notify.js';
import {
  generateAssignmentLetterPdfBuffer,
  generateBastPdfBuffer
} from '../../services/pdf-generator.js';
import {
  formatDocumentNumber,
  getAllSystemSettings
} from '../../services/system-settings-service.js';
import { computePoUnitProgress, incompleteDocumentsSql, syncOrderUnitStatus } from '../../services/workflow.js';
import {
  assertScheduleWithinPoValidity,
  findInspectorScheduleConflicts,
  recordActivityHistory,
  syncUnitStatusFromActivities
} from '../../services/inspection-activities.js';
import { saveUploadedFile, uploadMiddleware } from '../../storage/file-storage.js';
import { AppError, parsePagination } from '../../utils/http.js';
import { ensureBapsForOrderUnits } from '../bap/routes.js';

const router = Router();
router.use(authenticate);

const ALLOWED_TRANSITIONS = {
  // TERDAFTAR adalah status awal PO saat ini; ORDER_BARU dipertahankan untuk data lama.
  TERDAFTAR: ['TERJADWAL', 'DIBATALKAN'],
  ORDER_BARU: ['TERJADWAL', 'DIBATALKAN'],
  TERJADWAL: ['DITUGASKAN', 'DIBATALKAN'],
  DITUGASKAN: ['SEDANG_DIPERIKSA', 'TERJADWAL', 'DIBATALKAN'],
  SEDANG_DIPERIKSA: ['MENUNGGU_LAPORAN', 'DIBATALKAN'],
  MENUNGGU_LAPORAN: ['SEDANG_DIPERIKSA', 'MENUNGGU_DOKUMEN', 'DIBATALKAN'],
  MENUNGGU_DOKUMEN: ['SELESAI', 'DIBATALKAN'],
  SELESAI: [],
  DIBATALKAN: []
};

const inlineUnitSchema = Joi.object({
  objectId: Joi.string().uuid().allow('', null),
  categoryId: Joi.number().integer().min(1).max(7).allow(null),
  name: Joi.string().min(1).max(160).allow('', null),
  brand: Joi.string().max(120).allow('', null),
  manufacturer: Joi.string().max(160).allow('', null),
  model: Joi.string().max(120).allow('', null),
  serialNumber: Joi.string().max(120).allow('', null),
  manufactureYear: Joi.number().integer().min(1900).max(2100).allow(null),
  capacity: Joi.string().max(100).allow('', null),
  capacityUnit: Joi.string().max(40).allow('', null),
  installLocation: Joi.string().max(200).allow('', null),
  previousPermitNo: Joi.string().max(120).allow('', null),
  inspectionTypeCode: Joi.string().valid('PERTAMA', 'BERKALA', 'KHUSUS', 'ULANG').allow('', null),
  serviceType: Joi.string().allow('', null),
  quantity: Joi.number().integer().min(1).max(50).default(1),
  scopeItems: Joi.array().items(Joi.string().max(160)).default([]),
  proposedDate: Joi.date().iso().allow('', null),
  unitNotes: Joi.string().max(1000).allow('', null),
  attributes: Joi.object().default({})
});

const createOrderSchema = Joi.object({
  bookingDocumentType: Joi.string().valid('PO', 'SPK', 'PO_SP', 'NON_PO'),
  poNumber: Joi.string().max(120).allow('', null),
  inspectionTypeCode: Joi.string().valid('PERTAMA', 'BERKALA', 'KHUSUS', 'ULANG'),
  poDate: Joi.date().iso().allow('', null),
  validFrom: Joi.date().iso().allow('', null),
  validUntil: Joi.date().iso().allow('', null),
  clientId: Joi.string().uuid().allow('', null),
  newClient: Joi.object({
    name: Joi.string().min(2).max(200).allow('', null),
    industry: Joi.string().max(120).allow('', null),
    address: Joi.string().max(500).allow('', null),
    phone: Joi.string().max(60).allow('', null),
    email: Joi.string().max(160).allow('', null),
    npwp: Joi.string().max(60).allow('', null)
  }).allow(null),
  locationId: Joi.string().uuid().allow('', null),
  newLocation: Joi.object({
    name: Joi.string().max(200).allow('', null),
    address: Joi.string().max(500).allow('', null),
    city: Joi.string().max(120).allow('', null),
    provinceId: Joi.string().max(8).allow('', null),
    regencyId: Joi.string().max(8).allow('', null)
  }).allow(null),
  contactId: Joi.string().uuid().allow('', null),
  newContact: Joi.object({
    name: Joi.string().max(160).allow('', null),
    position: Joi.string().max(120).allow('', null),
    phone: Joi.string().max(60).allow('', null),
    email: Joi.string().max(160).allow('', null)
  }).allow(null),
  serviceType: Joi.string()
    .valid('PEMERIKSAAN_PERTAMA', 'PEMERIKSAAN_BERKALA', 'PEMERIKSAAN_KHUSUS', 'PERPANJANGAN', 'PEMERIKSAAN_ULANG')
    .required(),
  source: Joi.string()
    .valid('TELEPON', 'EMAIL', 'WHATSAPP', 'LANGSUNG', 'DOKUMEN_PO', 'LAINNYA'),
  requestedDate: Joi.date().iso().allow('', null),
  notes: Joi.string().max(1000).allow('', null),
  objectIds: Joi.array().items(Joi.string().uuid()).default([]),
  units: Joi.array().items(inlineUnitSchema).default([]),
  renewalOfSuket: Joi.string().uuid().allow('', null)
});

const updateOrderSchema = Joi.object({
  bookingDocumentType: Joi.string().valid('PO', 'SPK', 'PO_SP', 'NON_PO'),
  poNumber: Joi.string().max(120).allow('', null),
  poDate: Joi.date().iso().allow('', null),
  validFrom: Joi.date().iso().allow('', null),
  validUntil: Joi.date().iso().allow('', null),
  inspectionTypeCode: Joi.string().valid('PERTAMA', 'BERKALA', 'KHUSUS', 'ULANG'),
  serviceType: Joi.string()
    .valid('PEMERIKSAAN_PERTAMA', 'PEMERIKSAAN_BERKALA', 'PEMERIKSAAN_KHUSUS', 'PERPANJANGAN', 'PEMERIKSAAN_ULANG'),
  source: Joi.string()
    .valid('TELEPON', 'EMAIL', 'WHATSAPP', 'LANGSUNG', 'DOKUMEN_PO', 'LAINNYA'),
  requestedDate: Joi.date().iso().allow('', null),
  notes: Joi.string().max(1000).allow('', null),
  locationId: Joi.string().uuid().allow('', null),
  contactId: Joi.string().uuid().allow('', null)
});

const addUnitsSchema = Joi.object({
  units: Joi.array().items(inlineUnitSchema).min(1).required()
});

const updateUnitSchema = Joi.object({
  name: Joi.string().min(1).max(160).allow('', null),
  serialNumber: Joi.string().max(120).allow('', null),
  brand: Joi.string().max(120).allow('', null),
  capacity: Joi.string().max(100).allow('', null),
  installLocation: Joi.string().max(200).allow('', null),
  categoryId: Joi.number().integer().min(1).max(7).allow(null),
  inspectionTypeCode: Joi.string().valid('PERTAMA', 'BERKALA', 'KHUSUS', 'ULANG').allow('', null),
  scopeItems: Joi.array().items(Joi.string().max(160)),
  proposedDate: Joi.date().iso().allow('', null),
  unitNotes: Joi.string().max(1000).allow('', null),
  inspectorId: Joi.string().uuid().allow('', null),
  unitStatus: Joi.string().valid(
    'BELUM_DIJADWALKAN',
    'TERJADWAL',
    'DITUGASKAN',
    'SEDANG_DIPERIKSA',
    'FORM_TERKIRIM',
    'BAP_DRAF',
    'BAP_FINAL',
    'LHPP_DRAF',
    'LHPP_SIAP_PREVIEW',
    'PERLU_REVISI',
    'LHPP_TERBIT',
    'SELESAI',
    'DIBATALKAN'
  ),
  cancelReason: Joi.string().max(500).allow('', null)
});

const statusUpdateSchema = Joi.object({
  status: Joi.string()
    .valid(
      'ORDER_BARU',
      'TERJADWAL',
      'DITUGASKAN',
      'SEDANG_DIPERIKSA',
      'MENUNGGU_LAPORAN',
      'MENUNGGU_DOKUMEN',
      'SELESAI',
      'DIBATALKAN'
    )
    .required(),
  note: Joi.string().max(500).allow('', null)
});

const scheduleSchema = Joi.object({
  startAt: Joi.date().iso().required(),
  endAt: Joi.date().iso().greater(Joi.ref('startAt')).required(),
  notes: Joi.string().max(500).allow('', null),
  reason: Joi.string().max(500).allow('', null)
});

const assignSchema = Joi.object({
  inspectorIds: Joi.array().items(Joi.string().uuid()).min(1).required(),
  objectId: Joi.string().uuid().allow('', null),
  startAt: Joi.date().iso().allow('', null),
  endAt: Joi.date().iso().allow('', null),
  notes: Joi.string().max(500).allow('', null)
});

const activityCreateSchema = Joi.object({
  objectId: Joi.string().uuid().required(),
  inspectionTypeCode: Joi.string().max(40).required(),
  plannedDate: Joi.date().iso().allow('', null),
  plannedEndDate: Joi.date().iso().allow('', null),
  plannedStartTime: Joi.string().pattern(/^(?:[01]\d|2[0-3]):[0-5]\d$/).allow('', null),
  plannedStartAt: Joi.date().iso().allow('', null),
  plannedEndAt: Joi.date().iso().allow('', null),
  confirmationStatus: Joi.string().valid('TENTATIF', 'CONFIRMED').default('CONFIRMED'),
  inspectorId: Joi.string().uuid().allow('', null),
  inspectorIds: Joi.array().items(Joi.string().uuid()).default([]),
  notes: Joi.string().max(1000).allow('', null)
}).custom((value, helpers) => {
  if (value.plannedStartTime && !value.plannedDate) {
    return helpers.error('any.invalid');
  }
  if (value.plannedEndDate && !value.plannedDate) {
    return helpers.error('any.invalid');
  }
  if (value.plannedDate && value.plannedEndDate && new Date(value.plannedEndDate) < new Date(value.plannedDate)) {
    return helpers.error('any.invalid');
  }
  if (!value.plannedDate && Boolean(value.plannedStartAt) !== Boolean(value.plannedEndAt)) {
    return helpers.error('any.invalid');
  }
  return value;
}, 'activity schedule');

const activityUpdateSchema = Joi.object({
  notes: Joi.string().max(1000).allow('', null),
  confirmationStatus: Joi.string().valid('TENTATIF', 'CONFIRMED')
});

const activityScheduleSchema = Joi.object({
  plannedDate: Joi.date().iso(),
  plannedEndDate: Joi.date().iso().allow('', null),
  plannedStartTime: Joi.string().pattern(/^(?:[01]\d|2[0-3]):[0-5]\d$/).allow('', null),
  startAt: Joi.date().iso().allow('', null),
  endAt: Joi.date().iso().allow('', null),
  confirmationStatus: Joi.string().valid('TENTATIF', 'CONFIRMED'),
  reason: Joi.string().max(500).allow('', null)
}).or('plannedDate', 'startAt')
  .custom((value, helpers) => {
    if (!value.plannedDate && !value.startAt) return helpers.error('any.invalid');
    if (value.plannedStartTime && !value.plannedDate) return helpers.error('any.invalid');
    if (value.plannedEndDate && !value.plannedDate) return helpers.error('any.invalid');
    if (value.plannedDate && value.plannedEndDate && new Date(value.plannedEndDate) < new Date(value.plannedDate)) {
      return helpers.error('any.invalid');
    }
    if (value.endAt && !value.startAt) return helpers.error('any.invalid');
    if (value.startAt && value.endAt && value.endAt <= value.startAt) return helpers.error('any.invalid');
    return value;
  }, 'activity schedule');

const activityAssignSchema = Joi.object({
  inspectorId: Joi.string().uuid().allow('', null),
  inspectorIds: Joi.array().items(Joi.string().uuid())
}).custom((value, helpers) => {
  if (!value.inspectorId && !Array.isArray(value.inspectorIds)) {
    return helpers.error('any.required');
  }
  return value;
}, 'activity assign');

const batchActivityScheduleSchema = Joi.object({
  objectIds: Joi.array().items(Joi.string().uuid()).min(1).required(),
  inspectionTypeCode: Joi.string().valid('PERTAMA', 'BERKALA', 'KHUSUS', 'ULANG').allow('', null),
  plannedDate: Joi.date().iso().allow('', null),
  plannedEndDate: Joi.date().iso().allow('', null),
  plannedStartTime: Joi.string().pattern(/^(?:[01]\d|2[0-3]):[0-5]\d$/).allow('', null),
  confirmationStatus: Joi.string().valid('TENTATIF', 'CONFIRMED').default('CONFIRMED'),
  inspectorIds: Joi.array().items(Joi.string().uuid()).default([]),
  reason: Joi.string().max(500).allow('', null),
  notes: Joi.string().max(1000).allow('', null)
}).custom((value, helpers) => {
  if (value.plannedStartTime && !value.plannedDate) {
    return helpers.message('Jam mulai hanya dapat diisi jika tanggal pemeriksaan sudah ditentukan.');
  }
  if (value.plannedEndDate && !value.plannedDate) {
    return helpers.message('Tanggal selesai hanya dapat diisi jika tanggal mulai sudah ditentukan.');
  }
  if (value.plannedDate && value.plannedEndDate && new Date(value.plannedEndDate) < new Date(value.plannedDate)) {
    return helpers.message('Tanggal selesai tidak boleh sebelum tanggal mulai.');
  }
  return value;
}, 'batch activity schedule');

const activityCancelSchema = Joi.object({
  reason: Joi.string().trim().min(5).max(500).required()
});

// Draf kosong dibuat otomatis untuk penugasan tunggal. Lindungi pekerjaan aktual dan BAP yang sudah disiapkan petugas.
const fieldWorkStartedSql = `(ia.status = 'SEDANG_DIPERIKSA' OR EXISTS (
  SELECT 1 FROM inspections work LEFT JOIN bap_documents doc ON doc.inspection_id = work.id
  WHERE work.order_id = ia.order_id AND work.object_id = ia.object_id
    AND (work.activity_id = ia.id OR work.activity_id IS NULL)
    AND (work.status <> 'DRAF' OR work.inspected_at IS NOT NULL
      OR coalesce(work.general_data, '{}'::jsonb) <> '{}'::jsonb
      OR EXISTS (SELECT 1 FROM inspection_signatures sig WHERE sig.inspection_id = work.id)
      OR EXISTS (SELECT 1 FROM inspection_results result WHERE result.inspection_id = work.id)
      OR EXISTS (SELECT 1 FROM file_attachments photo WHERE photo.owner_type = 'INSPECTION_FINDING'
                 AND photo.owner_id = work.id AND photo.deleted_at IS NULL)
      OR doc.created_by IS NOT NULL OR doc.client_signed_at IS NOT NULL OR doc.status = 'FINAL'
      OR EXISTS (SELECT 1 FROM bap_revisions rev WHERE rev.bap_id = doc.id))
))`;

const ACTIVITY_SELECT = `SELECT ia.*,
  ia.planned_date::text AS planned_date,
  ia.planned_end_date::text AS planned_end_date,
  ia.confirmation_status,
  ${fieldWorkStartedSql} AS field_work_started,
  o.order_no, o.po_number,
  it.name AS inspection_type_name,
  t.name AS object_name,
  COALESCE(NULLIF(NULLIF(btrim(i.general_data->>'serial_number'), ''), '-'), t.serial_number) AS serial_number,
  t.capacity, t.capacity_unit, t.brand,
  t.install_location, t.category_id,
  oc.code AS category_code, oc.name AS category_name,
  u_insp.full_name AS inspector_name,
  COALESCE(
    (SELECT json_agg(json_build_object(
      'id', u_t.id,
      'inspectorId', u_t.id,
      'fullName', u_t.full_name
    ) ORDER BY u_t.full_name ASC)
    FROM inspection_activity_inspectors iai
    JOIN users u_t ON u_t.id = iai.inspector_id
    WHERE iai.activity_id = ia.id),
    CASE WHEN ia.inspector_id IS NOT NULL THEN json_build_array(json_build_object(
      'id', ia.inspector_id,
      'inspectorId', ia.inspector_id,
      'fullName', u_insp.full_name
    )) ELSE '[]'::json END
  ) AS team_inspectors,
  u_prop.full_name AS proposed_by_name,
  u_app.full_name AS approved_by_name,
  i.id AS inspection_id, i.status AS inspection_status, i.submitted_at AS inspection_submitted_at,
  l.id AS lhpp_id, l.lhpp_no, l.status AS lhpp_status, l.review_notes AS lhpp_review_notes,
  b.id AS bap_id, b.bap_no, b.status AS bap_status, b.finalized_at AS bap_finalized_at
FROM inspection_activities ia
JOIN orders o ON o.id = ia.order_id
JOIN inspection_types it ON it.code = ia.inspection_type_code
JOIN test_objects t ON t.id = ia.object_id
JOIN object_categories oc ON oc.id = t.category_id
LEFT JOIN users u_insp ON u_insp.id = ia.inspector_id
LEFT JOIN users u_prop ON u_prop.id = ia.proposed_by
LEFT JOIN users u_app ON u_app.id = ia.approved_by
LEFT JOIN inspections i ON i.activity_id = ia.id
LEFT JOIN lhpp_documents l ON l.inspection_id = i.id
LEFT JOIN bap_documents b ON b.order_id=ia.order_id AND b.object_id=ia.object_id`;

async function listOrderActivities(db, orderId) {
  const runner = typeof db === 'function' ? db : db.query.bind(db);
  const { rows } = await runner(
    `${ACTIVITY_SELECT}
     WHERE ia.order_id = $1
     ORDER BY t.name ASC, ia.sequence_no ASC, ia.planned_start_at ASC NULLS LAST`,
    [orderId]
  );
  return rows;
}

async function loadActivityContext(db, orderId, activityId) {
  const { rows } = await db.query(
    `${ACTIVITY_SELECT}
     WHERE ia.order_id = $1 AND ia.id = $2`,
    [orderId, activityId]
  );
  if (!rows[0]) {
    throw new AppError(404, 'ACTIVITY_NOT_FOUND', 'Aktivitas pemeriksaan tidak ditemukan pada Booking ini.');
  }
  return rows[0];
}

function resolvePoValidity({ validFrom, validUntil }) {
  const toDate = (v) => (v ? new Date(v).toISOString().slice(0, 10) : null);
  const resolvedFrom = toDate(validFrom);
  const resolvedUntil = toDate(validUntil);
  if (resolvedFrom && resolvedUntil && resolvedUntil < resolvedFrom) {
    throw new AppError(400, 'INVALID_PO_VALIDITY', 'Masa berlaku Booking berakhir sebelum tanggal mulainya.');
  }
  const maxUntil = resolvedFrom ? new Date(`${resolvedFrom}T00:00:00.000Z`) : null;
  if (maxUntil) {
    maxUntil.setUTCFullYear(maxUntil.getUTCFullYear() + 1);
    maxUntil.setUTCDate(maxUntil.getUTCDate() - 1);
  }
  if (maxUntil && resolvedUntil && resolvedUntil > maxUntil.toISOString().slice(0, 10)) {
    throw new AppError(400, 'PO_VALIDITY_TOO_LONG', 'Masa berlaku Booking maksimal satu tahun.');
  }
  return { validFrom: resolvedFrom, validUntil: resolvedUntil };
}

async function resolveActivityInspector(db, inspectorId) {
  const { rows: userRows } = await db.query(
    "SELECT id, full_name, signer_title, signature_file_id FROM users WHERE id = $1 AND role IN ('AHLI_K3', 'INSPECTOR') AND is_active = true",
    [inspectorId]
  );
  if (!userRows[0]) {
    throw new AppError(400, 'INVALID_INSPECTOR', 'Ahli K3 tidak ditemukan atau tidak aktif.');
  }
  // Penugasan lapangan tidak wajib memiliki SKP AK3 Spesialis;
  // validasi sertifikat AK3 sesuai bidang diterapkan pada tahap pengesahan LHPP.
  return userRows[0];
}

function toIsoDateOnly(value) {
  if (!value) return null;
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) {
    return value.slice(0, 10);
  }
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}

async function replaceActivityTeamInspectors(db, { activityId, inspectorIds = [], actorId = null }) {
  const uniqueIds = [...new Set(inspectorIds.filter(Boolean))];
  await db.query('DELETE FROM inspection_activity_inspectors WHERE activity_id = $1', [activityId]);
  for (const inspId of uniqueIds) {
    await db.query(
      `INSERT INTO inspection_activity_inspectors (activity_id, inspector_id, assigned_by)
       VALUES ($1, $2, $3)
       ON CONFLICT (activity_id, inspector_id) DO NOTHING`,
      [activityId, inspId, actorId]
    );
  }
  return uniqueIds;
}

async function reconcileOrderAssignments(db, { orderId, actorId = null, orderLabel = '' }) {
  const { rows: activeRows } = await db.query(
    `SELECT DISTINCT uid AS inspector_id FROM (
       SELECT ia.inspector_id AS uid
       FROM inspection_activities ia
       WHERE ia.order_id = $1 AND ia.status <> 'DIBATALKAN' AND ia.inspector_id IS NOT NULL
       UNION ALL
       SELECT iai.inspector_id AS uid
       FROM inspection_activity_inspectors iai
       JOIN inspection_activities ia ON ia.id = iai.activity_id
       WHERE ia.order_id = $1 AND ia.status <> 'DIBATALKAN'
       UNION ALL
       SELECT oo.inspector_id AS uid
       FROM order_objects oo
       WHERE oo.order_id = $1 AND oo.inspector_id IS NOT NULL AND oo.unit_status <> 'DIBATALKAN'
     ) src
     WHERE uid IS NOT NULL`,
    [orderId]
  );
  const activeSet = new Set(activeRows.map((r) => r.inspector_id));

  for (const inspId of activeSet) {
    await db.query(
      `INSERT INTO assignments (order_id, inspector_id, status, responded_at, reject_reason, assigned_by)
       VALUES ($1, $2, 'DITERIMA', now(), NULL, $3)
       ON CONFLICT (order_id, inspector_id) WHERE status IN ('MENUNGGU', 'DITERIMA')
       DO UPDATE SET status = 'DITERIMA', responded_at = COALESCE(assignments.responded_at, now()), reject_reason = NULL, assigned_by = EXCLUDED.assigned_by`,
      [orderId, inspId, actorId]
    );
  }

  const { rows: existingAsgs } = await db.query(
    "SELECT inspector_id FROM assignments WHERE order_id = $1 AND status IN ('MENUNGGU', 'DITERIMA')",
    [orderId]
  );
  for (const row of existingAsgs) {
    if (activeSet.has(row.inspector_id)) continue;
    const { rows: submitted } = await db.query(
      `SELECT 1 FROM inspections WHERE order_id = $1 AND inspector_id = $2 AND status <> 'DRAF' LIMIT 1`,
      [orderId, row.inspector_id]
    );
    if (submitted[0]) continue;
    await db.query(
      `UPDATE assignments
       SET status = 'DIBATALKAN', responded_at = now(), reject_reason = 'Diganti oleh pemberi tugas'
       WHERE order_id = $1 AND inspector_id = $2 AND status IN ('MENUNGGU', 'DITERIMA')`,
      [orderId, row.inspector_id]
    );
    await createNotification(
      {
        userId: row.inspector_id,
        type: 'ASSIGNMENT_REASSIGNED',
        title: `Perubahan Penugasan: ${orderLabel}`,
        body: `Penugasan Anda pada Booking ${orderLabel} telah dialihkan kepada tim lain oleh pemberi tugas.`,
        link: '/app/orders'
      },
      db
    );
  }
}

function normalizeInspectionTypeCode(val, fallback = 'BERKALA') {
  if (!val) return fallback;
  const s = String(val).trim().toUpperCase();
  if (s === 'PERTAMA' || s === 'PEMERIKSAAN_PERTAMA') return 'PERTAMA';
  if (s === 'BERKALA' || s === 'PEMERIKSAAN_BERKALA' || s === 'PERPANJANGAN') return 'BERKALA';
  if (s === 'KHUSUS' || s === 'PEMERIKSAAN_KHUSUS') return 'KHUSUS';
  if (s === 'ULANG' || s === 'PEMERIKSAAN_ULANG') return 'ULANG';
  return fallback;
}

async function resolveAndInsertOrderUnits(db, { orderId, clientId, locationId, objectIds = [], units = [], defaultServiceType, userId }) {
  const { rows: cats } = await db.query('SELECT id, code, default_bap_scopes FROM object_categories');
  const catMap = new Map(cats.map((c) => [Number(c.id), c]));
  const defaultTypeCode = normalizeInspectionTypeCode(defaultServiceType, 'BERKALA');

  const normalizedUnits = [...units];
  for (const objId of objectIds) {
    if (!normalizedUnits.some((u) => u.objectId === objId)) {
      normalizedUnits.push({ objectId: objId, quantity: 1 });
    }
  }

  if (normalizedUnits.length === 0) {
    throw new AppError(400, 'NO_UNITS', 'Minimal 1 unit alat K3 wajib didaftarkan ke dalam Booking.');
  }

  const insertedObjectIds = [];

  for (const unit of normalizedUnits) {
    const unitTypeCode = normalizeInspectionTypeCode(unit.inspectionTypeCode || unit.serviceType, defaultTypeCode);

    if (unit.objectId) {
      const { rows: existingObj } = await db.query(
        'SELECT * FROM test_objects WHERE id = $1 AND client_id = $2',
        [unit.objectId, clientId]
      );
      if (!existingObj[0]) {
        throw new AppError(
          400,
          'INVALID_ORDER_OBJECTS',
          'Seluruh unit objek uji harus berasal dari klien yang dipilih.'
        );
      }
      const cat = catMap.get(Number(existingObj[0].category_id));
      const defaultScopes = Array.isArray(cat?.default_bap_scopes) ? cat.default_bap_scopes : [];
      const scopeItems = unit.scopeItems?.length ? unit.scopeItems : defaultScopes;

      await db.query(
        `INSERT INTO order_objects
           (order_id, object_id, unit_status, scope_items, proposed_date, unit_notes, inspection_type_code)
         VALUES ($1, $2, 'BELUM_DIJADWALKAN', $3::jsonb, $4, $5, $6)
         ON CONFLICT (order_id, object_id) DO UPDATE SET
           scope_items = EXCLUDED.scope_items,
           proposed_date = COALESCE(EXCLUDED.proposed_date, order_objects.proposed_date),
           unit_notes = COALESCE(EXCLUDED.unit_notes, order_objects.unit_notes),
           inspection_type_code = COALESCE(EXCLUDED.inspection_type_code, order_objects.inspection_type_code),
           updated_at = now()`,
        [
          orderId,
          existingObj[0].id,
          JSON.stringify(scopeItems),
          unit.proposedDate || null,
          unit.unitNotes || null,
          unitTypeCode
        ]
      );
      insertedObjectIds.push(existingObj[0].id);
      continue;
    }

    // Inline new unit registration (supports quantity splitting into individual tracked units)
    if (!unit.categoryId || !unit.name || !unit.name.trim()) {
      throw new AppError(
        400,
        'INCOMPLETE_UNIT_DATA',
        'Unit baru pada Booking wajib memiliki kategori dan nama jenis alat.'
      );
    }

    const rawSerial = unit.serialNumber && unit.serialNumber.trim() ? unit.serialNumber.trim() : '';
    const hasRealSerial = Boolean(rawSerial && rawSerial !== '-');
    const qty = Math.max(1, Number(unit.quantity || 1));
    const cat = catMap.get(Number(unit.categoryId));
    const defaultScopes = Array.isArray(cat?.default_bap_scopes) ? cat.default_bap_scopes : [];
    const scopeItems = unit.scopeItems?.length ? unit.scopeItems : defaultScopes;

    for (let idx = 1; idx <= qty; idx += 1) {
      const serialNo = hasRealSerial
        ? qty > 1
          ? `${rawSerial}-${String(idx).padStart(2, '0')}`
          : rawSerial
        : '-';
      const unitName = qty > 1 ? `${unit.name.trim()} (Unit #${idx})` : unit.name.trim();

      // Cek apakah nomor seri asli sudah terdaftar pada klien ini; unit tanpa SN ('-') selalu dibuat terpisah.
      let objRecord = null;
      if (hasRealSerial) {
        const { rows: dup } = await db.query(
          `SELECT * FROM test_objects
           WHERE client_id = $1 AND lower(btrim(serial_number)) = lower(btrim($2))`,
          [clientId, serialNo]
        );
        objRecord = dup[0] || null;
      }
      if (!objRecord) {
        const { rows: createdObj } = await db.query(
          `INSERT INTO test_objects
             (client_id, location_id, category_id, name, brand, manufacturer, model, serial_number,
              manufacture_year, capacity, capacity_unit, install_location, previous_permit_no, inspection_type_code, attributes, is_active, created_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,true,$16)
           RETURNING *`,
          [
            clientId,
            locationId || null,
            unit.categoryId,
            unitName,
            unit.brand || unit.manufacturer || null,
            unit.manufacturer || unit.brand || null,
            unit.model || null,
            serialNo,
            unit.manufactureYear || null,
            unit.capacity || null,
            unit.capacityUnit || null,
            unit.installLocation || null,
            unit.previousPermitNo || null,
            unitTypeCode,
            unit.attributes || {},
            userId
          ]
        );
        objRecord = createdObj[0];
      }

      await db.query(
        `INSERT INTO order_objects
           (order_id, object_id, unit_status, scope_items, proposed_date, unit_notes, inspection_type_code)
         VALUES ($1, $2, 'BELUM_DIJADWALKAN', $3::jsonb, $4, $5, $6)
         ON CONFLICT (order_id, object_id) DO UPDATE SET
           scope_items = EXCLUDED.scope_items,
           proposed_date = COALESCE(EXCLUDED.proposed_date, order_objects.proposed_date),
           unit_notes = COALESCE(EXCLUDED.unit_notes, order_objects.unit_notes),
           inspection_type_code = COALESCE(EXCLUDED.inspection_type_code, order_objects.inspection_type_code),
           updated_at = now()`,
        [
          orderId,
          objRecord.id,
          JSON.stringify(scopeItems),
          unit.proposedDate || null,
          unit.unitNotes || null,
          unitTypeCode
        ]
      );
      insertedObjectIds.push(objRecord.id);
    }
  }

  // Otomatis pastikan setiap unit alat pada Booking ini memiliki dokumen BAP (1 Unit = 1 BAP)
  try {
    await ensureBapsForOrderUnits(db, { orderId, userId });
  } catch (err) {
    console.warn('[persistOrderUnits] Gagal auto-provision BAP:', err?.message);
  }

  return insertedObjectIds;
}

router.get('/', async (req, res, next) => {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const status = (req.query.status || '').trim();
    const search = (req.query.q || '').trim();
    const clientId = (req.query.clientId || '').trim();

    const conds = [];
    const params = [];

    if (['AHLI_K3', 'INSPECTOR'].includes(req.user.role)) {
      params.push(req.user.id);
      conds.push(`(
        o.id IN (SELECT order_id FROM assignments WHERE inspector_id = $${params.length} AND status IN ('MENUNGGU', 'DITERIMA'))
        OR o.id IN (SELECT order_id FROM inspection_activities WHERE inspector_id = $${params.length} AND status <> 'DIBATALKAN')
        OR o.id IN (
          SELECT ia.order_id FROM inspection_activity_inspectors iai
          JOIN inspection_activities ia ON ia.id = iai.activity_id
          WHERE iai.inspector_id = $${params.length} AND ia.status <> 'DIBATALKAN'
        )
      )`);
    }
    if (status) {
      if (status === 'ORDER_BARU' || status === 'TERDAFTAR') {
        conds.push(`o.status IN ('ORDER_BARU', 'TERDAFTAR')`);
      } else if (status === 'MENUNGGU_LAPORAN' || status === 'MENUNGGU_DOKUMEN') {
        conds.push(`o.status IN ('MENUNGGU_LAPORAN', 'MENUNGGU_DOKUMEN')`);
      } else {
        params.push(status);
        conds.push(`o.status = $${params.length}`);
      }
    }
    if (clientId) {
      params.push(clientId);
      conds.push(`o.client_id = $${params.length}`);
    }
    if (search) {
      params.push(`%${search.toLowerCase()}%`);
      conds.push(
        `(lower(o.order_no) LIKE $${params.length} OR lower(coalesce(o.po_number,'')) LIKE $${params.length} OR lower(c.name) LIKE $${params.length})`
      );
    }

    const whereSql = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const countRes = await query(
      `SELECT count(*)::int AS total FROM orders o JOIN clients c ON c.id = o.client_id ${whereSql}`,
      params
    );

    params.push(limit, offset);
    const { rows } = await query(
      `SELECT o.*, c.name AS client_name,
              COALESCE(s.start_at, act_sched.earliest_start_at) AS start_at,
              COALESCE(s.end_at, act_sched.latest_end_at) AS end_at,
              act_sched.earliest_planned_date::text AS planned_date,
              act_sched.latest_planned_end_date::text AS planned_end_date,
              act_sched.earliest_planned_start_time::text AS planned_start_time,
              COALESCE(act_sched.active_activity_count, 0)::int AS activity_count,
              (SELECT count(*)::int FROM order_objects oo WHERE oo.order_id = o.id) AS object_count,
              coalesce(
                (SELECT json_agg(json_build_object(
                  'object_id', oo.object_id,
                  'unit_status', oo.unit_status, 'incomplete_documents', ${incompleteDocumentsSql}
                ))
                FROM order_objects oo WHERE oo.order_id = o.id),
                '[]'::json
              ) AS unit_rows,
              coalesce(
                (SELECT json_agg(json_build_object(
                  'id', d.id,
                  'inspectorId', d.inspector_id,
                  'fullName', u.full_name,
                  'status', d.status
                ) ORDER BY u.full_name ASC)
                FROM (
                  SELECT DISTINCT ON (src.inspector_id) src.id, src.inspector_id, src.status
                  FROM (
                    SELECT a.id, a.inspector_id, a.status::text AS status, 1 AS prio
                    FROM assignments a
                    WHERE a.order_id = o.id AND a.status IN ('MENUNGGU','DITERIMA')
                    UNION ALL
                    SELECT ia.id, ia.inspector_id, 'DITERIMA'::text AS status, 2 AS prio
                    FROM inspection_activities ia
                    WHERE ia.order_id = o.id AND ia.inspector_id IS NOT NULL AND ia.status <> 'DIBATALKAN'
                    UNION ALL
                    SELECT ia.id, iai.inspector_id, 'DITERIMA'::text AS status, 3 AS prio
                    FROM inspection_activity_inspectors iai
                    JOIN inspection_activities ia ON ia.id = iai.activity_id
                    WHERE ia.order_id = o.id AND ia.status <> 'DIBATALKAN'
                  ) src
                  ORDER BY src.inspector_id, src.prio ASC
                ) d
                JOIN users u ON u.id = d.inspector_id),
                '[]'::json
              ) AS assignments
       FROM orders o
       JOIN clients c ON c.id = o.client_id
       LEFT JOIN schedules s ON s.order_id = o.id
       LEFT JOIN LATERAL (
         SELECT
           count(*) FILTER (WHERE ia.planned_date IS NOT NULL OR ia.planned_start_at IS NOT NULL)::int AS active_activity_count,
           min(ia.planned_start_at) AS earliest_start_at,
           max(ia.planned_end_at) AS latest_end_at,
           min(ia.planned_date) AS earliest_planned_date,
           max(COALESCE(ia.planned_end_date, ia.planned_date)) AS latest_planned_end_date,
           (
             SELECT ia2.planned_start_time
             FROM inspection_activities ia2
             WHERE ia2.order_id = o.id
               AND ia2.status <> 'DIBATALKAN'
               AND ia2.planned_date IS NOT NULL
             ORDER BY ia2.planned_date ASC, ia2.planned_start_time ASC NULLS LAST
             LIMIT 1
           ) AS earliest_planned_start_time
         FROM inspection_activities ia
         WHERE ia.order_id = o.id AND ia.status <> 'DIBATALKAN'
       ) act_sched ON true
       ${whereSql}
       ORDER BY o.created_at DESC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );

    const enriched = rows.map((r) => {
      const unitProgress = computePoUnitProgress(r.unit_rows || []);
      return {
        ...r,
        unitProgress
      };
    });

    return res.json({ items: enriched, page, limit, total: countRes.rows[0].total });
  } catch (err) {
    return next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (['AHLI_K3', 'INSPECTOR'].includes(req.user.role)) {
      const { rows: own } = await query(
        `SELECT 1 FROM assignments WHERE order_id = $1 AND inspector_id = $2 AND status IN ('MENUNGGU', 'DITERIMA')
         UNION SELECT 1 FROM inspection_activities WHERE order_id = $1 AND inspector_id = $2 AND status <> 'DIBATALKAN'
         UNION SELECT 1 FROM inspection_activity_inspectors iai
               JOIN inspection_activities ia ON ia.id = iai.activity_id
               WHERE ia.order_id = $1 AND iai.inspector_id = $2 AND ia.status <> 'DIBATALKAN'
         LIMIT 1`,
        [id, req.user.id]
      );
      if (!own[0]) {
        throw new AppError(403, 'FORBIDDEN', 'Order ini tidak ditugaskan kepada Anda.');
      }
    }

    const { rows } = await query(
      `SELECT o.*, c.name AS client_name, c.address AS client_address, c.phone AS client_phone,
              cl.name AS location_name, cl.address AS location_address,
              COALESCE(r.name, cl.city) AS location_city,
              CASE p.id WHEN '31' THEN 'DKI Jakarta'
                        WHEN '32' THEN 'Jawa Barat'
                        WHEN '36' THEN 'Banten'
                        ELSE p.name END AS location_province,
              cc.name AS contact_name, cc.phone AS contact_phone, cc.email AS contact_email,
              fa.original_name AS po_attachment_name
       FROM orders o
       JOIN clients c ON c.id = o.client_id
       LEFT JOIN client_locations cl ON cl.id = o.location_id
       LEFT JOIN indonesia_provinces p ON p.id = cl.province_id
       LEFT JOIN indonesia_regencies r ON r.id = cl.regency_id
       LEFT JOIN client_contacts cc ON cc.id = o.contact_id
       LEFT JOIN file_attachments fa ON fa.id = o.po_attachment_id
       WHERE o.id = $1`,
      [id]
    );
    if (!rows[0]) throw new AppError(404, 'ORDER_NOT_FOUND', 'Order tidak ditemukan.');

    const [objects, schedule, assignments, history, inspections, revisions, activities] = await Promise.all([
      query(
        `SELECT t.*,
                COALESCE(NULLIF(NULLIF(btrim(i.general_data->>'serial_number'), ''), '-'), t.serial_number) AS serial_number,
                oc.code AS category_code, oc.name AS category_name, oc.default_bap_scopes,
                oo.id AS order_object_id, oo.unit_status, ${incompleteDocumentsSql} AS incomplete_documents, oo.scope_items, oo.proposed_date,
                oo.unit_notes, oo.cancel_reason AS unit_cancel_reason, oo.inspector_id AS unit_inspector_id,
                COALESCE(oo.inspection_type_code, t.inspection_type_code, 'BERKALA') AS inspection_type_code,
                it.name AS inspection_type_name,
                u_insp.full_name AS unit_inspector_name,
                i.id AS inspection_id, i.status AS inspection_status, i.conclusion, i.submitted_at,
                b.id AS bap_id, b.bap_no, b.status AS bap_status, b.finalized_at AS bap_finalized_at,
                l.id AS lhpp_id, l.lhpp_no, l.status AS lhpp_status, l.published_at AS lhpp_published_at,
                l.ak3_approved_at AS lhpp_ak3_approved_at
         FROM order_objects oo
         JOIN test_objects t ON t.id = oo.object_id
         JOIN object_categories oc ON oc.id = t.category_id
         LEFT JOIN inspection_types it ON it.code = COALESCE(oo.inspection_type_code, t.inspection_type_code, 'BERKALA')
         LEFT JOIN users u_insp ON u_insp.id = oo.inspector_id
         LEFT JOIN LATERAL (
           SELECT * FROM inspections x WHERE x.order_id=oo.order_id AND x.object_id=oo.object_id
           ORDER BY x.created_at DESC,x.id DESC LIMIT 1
         ) i ON true
         LEFT JOIN bap_documents b ON b.order_id=oo.order_id AND b.object_id=oo.object_id
         LEFT JOIN lhpp_documents l ON l.inspection_id = i.id
         WHERE oo.order_id = $1
         ORDER BY t.category_id ASC, t.serial_number ASC`,
        [id]
      ),
      query('SELECT * FROM schedules WHERE order_id = $1', [id]),
      query(
        `SELECT a.*, u.full_name, u.email, u.phone
         FROM assignments a
         JOIN users u ON u.id = a.inspector_id
         WHERE a.order_id = $1
         ORDER BY a.created_at DESC`,
        [id]
      ),
      query(
        `SELECT h.*, u.full_name AS actor_name
         FROM order_status_history h
         LEFT JOIN users u ON u.id = h.changed_by
         WHERE h.order_id = $1
         ORDER BY h.created_at ASC`,
        [id]
      ),
      query(
        `SELECT i.id, i.activity_id, i.object_id, i.status, i.conclusion, i.submitted_at,
                b.id AS bap_id, b.bap_no, b.status AS bap_status,
                l.id AS lhpp_id, l.lhpp_no, l.status AS lhpp_status
         FROM inspections i
         LEFT JOIN bap_documents b ON b.order_id=i.order_id AND b.object_id=i.object_id
         LEFT JOIN lhpp_documents l ON l.inspection_id = i.id
         WHERE i.order_id = $1`,
        [id]
      ),
      query(
        `SELECT r.id, r.version, r.reason, r.snapshot, r.created_at, u.full_name AS actor_name
         FROM order_revisions r LEFT JOIN users u ON u.id = r.actor_id
         WHERE r.order_id = $1 ORDER BY r.version DESC`,
        [id]
      ),
      listOrderActivities(query, id)
    ]);

    let scheduleChanges = [];
    if (schedule.rows[0]) {
      const ch = await query(
        `SELECT sc.*, u.full_name AS actor_name
         FROM schedule_changes sc
         LEFT JOIN users u ON u.id = sc.changed_by
         WHERE sc.schedule_id = $1
         ORDER BY sc.created_at DESC`,
        [schedule.rows[0].id]
      );
      scheduleChanges = ch.rows;
    }

    const unitProgress = computePoUnitProgress([...new Map(objects.rows.map(row => [row.order_object_id, row])).values()]);

    return res.json({
      order: {
        ...rows[0],
        unitProgress
      },
      unitProgress,
      objects: objects.rows,
      activities,
      schedule: schedule.rows[0] || null,
      scheduleChanges,
      assignments: assignments.rows,
      history: history.rows,
      inspections: inspections.rows,
      revisions: revisions.rows
    });
  } catch (err) {
    return next(err);
  }
});

router.post(
  '/',
  authorize('ADMIN_SISTEM', 'MARKETING'),
  validate(createOrderSchema),
  async (req, res, next) => {
    try {
      const b = req.body;
      const documentType = b.bookingDocumentType || 'PO';
      const bookingSource = b.source || (documentType === 'NON_PO' ? 'LAINNYA' : 'DOKUMEN_PO');
      if (req.user.role === 'MARKETING' &&
          (!b.bookingDocumentType ||
           (documentType !== 'NON_PO' && !b.poNumber?.trim()) ||
           !b.inspectionTypeCode)) {
        throw new AppError(400, 'BOOKING_DOCUMENT_REQUIRED', 'Pilih sumber Booking, isi nomor PO/SPK jika menggunakan dokumen, dan pilih jenis pemeriksaan.');
      }
      if (b.newLocation && (b.newLocation.provinceId || b.newLocation.regencyId) &&
          (!b.newLocation.provinceId || !b.newLocation.regencyId)) {
        throw new AppError(400, 'REGION_REQUIRED', 'Provinsi dan Kota/Kabupaten harus dipilih berpasangan.');
      }

      if (b.poNumber && b.poNumber.trim()) {
        const { rows: dupPo } = await query(
          'SELECT id, order_no FROM orders WHERE lower(btrim(po_number)) = lower(btrim($1))',
          [b.poNumber]
        );
        if (dupPo[0]) {
          throw new AppError(
            409,
            'DUPLICATE_BOOKING_DOCUMENT',
            `Nomor dokumen ${documentType} "${b.poNumber.trim()}" sudah terdaftar pada Booking ${dupPo[0].order_no}.`
          );
        }
      }

      const created = await withTransaction(async (db) => {
        let resolvedClientId = b.clientId || null;
        let resolvedLocationId = b.locationId || null;
        let resolvedContactId = b.contactId || null;

        // 1. Jika Admin menginput Klien baru langsung dari form Booking
        if (!resolvedClientId && b.newClient?.name && b.newClient.name.trim()) {
          const cleanName = b.newClient.name.trim();
          const { rows: existingCli } = await db.query(
            'SELECT * FROM clients WHERE lower(btrim(name)) = lower(btrim($1)) LIMIT 1',
            [cleanName]
          );
          if (existingCli[0]) {
            resolvedClientId = existingCli[0].id;
            // Perbarui alamat/kontak klien bila sebelumnya kosong
            await db.query(
              `UPDATE clients
               SET address = COALESCE(NULLIF($1, ''), address),
                   industry = COALESCE(NULLIF($2, ''), industry),
                   phone = COALESCE(NULLIF($3, ''), phone),
                   email = COALESCE(NULLIF($4, ''), email),
                   updated_at = now()
               WHERE id = $5`,
              [
                b.newClient.address?.trim() || b.newLocation?.address?.trim() || '',
                b.newClient.industry?.trim() || '',
                b.newClient.phone?.trim() || b.newContact?.phone?.trim() || '',
                b.newClient.email?.trim() || b.newContact?.email?.trim() || '',
                resolvedClientId
              ]
            );
          } else {
            const { rows: newCliRows } = await db.query(
              `INSERT INTO clients (name, npwp, address, industry, email, phone, is_active, created_by)
               VALUES ($1, $2, $3, $4, $5, $6, true, $7)
               RETURNING *`,
              [
                cleanName,
                b.newClient.npwp?.trim() || null,
                b.newClient.address?.trim() || b.newLocation?.address?.trim() || null,
                b.newClient.industry?.trim() || null,
                b.newClient.email?.trim() || b.newContact?.email?.trim() || null,
                b.newClient.phone?.trim() || b.newContact?.phone?.trim() || null,
                req.user.id
              ]
            );
            resolvedClientId = newCliRows[0].id;
          }
        }

        if (!resolvedClientId) {
          throw new AppError(
            400,
            'CLIENT_REQUIRED',
            'Pilih perusahaan klien atau isi Nama Perusahaan Klien baru pada form Booking.'
          );
        }

        // 2. Jika Marketing menginput lokasi baru di dalam formulir Booking
        if (!resolvedLocationId && (b.newLocation?.name?.trim() || b.newLocation?.address?.trim() || b.newLocation?.provinceId || b.newLocation?.regencyId)) {
          if (req.user.role === 'MARKETING' && (!b.newLocation.provinceId || !b.newLocation.regencyId)) {
            throw new AppError(400, 'REGION_REQUIRED', 'Pilih Provinsi dan Kota/Kabupaten untuk lokasi pemeriksaan.');
          }
          let resolvedCity = b.newLocation.city?.trim() || null;
          if (b.newLocation.provinceId && b.newLocation.regencyId) {
            const { rows: regRows } = await db.query(
              'SELECT name FROM indonesia_regencies WHERE province_id = $1 AND id = $2',
              [b.newLocation.provinceId, b.newLocation.regencyId]
            );
            if (!regRows[0]) {
              throw new AppError(400, 'INVALID_REGION', 'Kombinasi Provinsi dan Kota/Kabupaten tidak valid.');
            }
            if (!resolvedCity) resolvedCity = regRows[0].name;
          }
          const locName = (b.newLocation.name?.trim() || resolvedCity || '-').slice(0, 120);
          const locAddr = b.newLocation.address?.trim() || '-';
          const { rows: locRows } = await db.query(
            `INSERT INTO client_locations (client_id, name, address, city, province_id, regency_id)
             VALUES ($1, $2, $3, $4, $5, $6)
             RETURNING *`,
            [
              resolvedClientId,
              locName,
              locAddr,
              resolvedCity,
              b.newLocation.provinceId || null,
              b.newLocation.regencyId || null
            ]
          );
          resolvedLocationId = locRows[0].id;
        }

        if (resolvedLocationId) {
          const { rows: locationRows } = await db.query(
            'SELECT id FROM client_locations WHERE id = $1 AND client_id = $2',
            [resolvedLocationId, resolvedClientId]
          );
          if (!locationRows[0]) {
            throw new AppError(400, 'INVALID_BOOKING_LOCATION', 'Lokasi tidak terdaftar pada klien yang dipilih.');
          }
        }

        if (resolvedContactId) {
          const { rows: contactRows } = await db.query(
            'SELECT id FROM client_contacts WHERE id = $1 AND client_id = $2',
            [resolvedContactId, resolvedClientId]
          );
          if (!contactRows[0]) {
            throw new AppError(400, 'INVALID_BOOKING_CONTACT', 'Kontak tidak terdaftar pada klien yang dipilih.');
          }
        }

        // 3. Jika Admin menginput Kontak PIC (Nama / No. WA / Email) di dalam form PO
        if (!resolvedContactId && (b.newContact?.name?.trim() || b.newContact?.phone?.trim() || b.newContact?.email?.trim())) {
          const picName = b.newContact.name?.trim() || '-';
          const picPhone = b.newContact.phone?.trim() || null;
          const picEmail = b.newContact.email?.trim() || null;
          const { rows: contactRows } = await db.query(
            `INSERT INTO client_contacts (client_id, name, position, phone, email)
             VALUES ($1, $2, $3, $4, $5)
             RETURNING *`,
            [
              resolvedClientId,
              picName,
              b.newContact.position?.trim() || null,
              picPhone,
              picEmail
            ]
          );
          resolvedContactId = contactRows[0].id;

          // Sinkronkan juga ke kolom phone & email pada clients agar pengingat WA/Email selalu memiliki nomor tujuan
          await db.query(
            `UPDATE clients
             SET phone = COALESCE(NULLIF($1, ''), phone),
                 email = COALESCE(NULLIF($2, ''), email),
                 updated_at = now()
             WHERE id = $3`,
            [picPhone || '', picEmail || '', resolvedClientId]
          );
        }

        const seqRes = await db.query("SELECT nextval('order_no_seq') AS seq");
        const now = new Date();
        const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
        const orderNo = `ORD/${ym}/${String(seqRes.rows[0].seq).padStart(4, '0')}`;
        const poNo = b.poNumber && b.poNumber.trim()
          ? b.poNumber.trim()
          : documentType === 'NON_PO'
            ? null
            : `${documentType}-${orderNo.replace(/\//g, '-')}`;

        const poDate = b.poDate || b.requestedDate || now.toISOString().slice(0, 10);
        const poValidity = resolvePoValidity({
          validFrom: b.validFrom,
          validUntil: b.validUntil
        });

        const { rows } = await db.query(
          `INSERT INTO orders
             (order_no, po_number, po_date, valid_from, valid_until, booking_document_type, inspection_type_code,
              client_id, location_id, contact_id, service_type, source, requested_date, notes, renewal_of_suket, created_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
           RETURNING *`,
          [
            orderNo,
            poNo,
            poDate,
            poValidity.validFrom,
            poValidity.validUntil,
            documentType,
            b.inspectionTypeCode || normalizeInspectionTypeCode(b.serviceType),
            resolvedClientId,
            resolvedLocationId,
            resolvedContactId,
            b.serviceType,
            bookingSource,
            b.requestedDate || null,
            b.notes || null,
            b.renewalOfSuket || null,
            req.user.id
          ]
        );
        const order = rows[0];

        // Jika unit belum memiliki installLocation namun Admin mengisi newLocation, gunakan nama/alamat lokasi tersebut
        const enrichedUnits = (b.units || []).map((u) => ({
          ...u,
          installLocation:
            u.installLocation?.trim() ||
            b.newLocation?.name?.trim() ||
            b.newLocation?.address?.trim() ||
            ''
        }));

        const insertedIds = await resolveAndInsertOrderUnits(db, {
          orderId: order.id,
          clientId: resolvedClientId,
          locationId: resolvedLocationId,
          objectIds: b.objectIds || [],
          units: enrichedUnits,
          defaultServiceType: b.inspectionTypeCode || b.serviceType,
          userId: req.user.id
        });

        await db.query(
          `INSERT INTO order_status_history (order_id, from_status, to_status, note, changed_by)
           VALUES ($1, NULL, $2, $3, $4)`,
          [
            order.id,
            order.status,
            `Booking ${poNo || order.order_no} dicatat dengan ${insertedIds.length} unit alat`,
            req.user.id
          ]
        );

        await recordOrderRevision(db, {
          orderId: order.id,
          actorId: req.user.id,
          version: order.po_revision_no,
          reason: 'Booking dicatat pertama kali'
        });

        // Notifikasi internal agar Admin Kantor dan Admin Sistem mengetahui Booking baru.
        await notifyRoles(
          {
            roles: ['ADMIN_KANTOR', 'ADMIN_SISTEM'],
            type: 'ORDER_NEW',
            title: `Booking Baru Didaftarkan: ${order.po_number || order.order_no}`,
            body: `Booking ${order.po_number || order.order_no} berhasil didaftarkan (${insertedIds.length} unit alat). Marketing dapat melengkapi jadwal dan penugasan Ahli K3 per aktivitas.`,
            link: '/app/orders'
          },
          db
        );

        await recordAudit(
          {
            userId: req.user.id,
            action: 'ORDER_CREATE',
            entity: 'orders',
            entityId: order.id,
            summary: { orderNo: order.order_no, poNumber: poNo, objectCount: insertedIds.length },
            ip: req.ip
          },
          db
        );
        const { rows: finalOrderRows } = await db.query(
          `SELECT o.*, c.name AS client_name
           FROM orders o
           JOIN clients c ON c.id = o.client_id
           WHERE o.id = $1`,
          [order.id]
        );
        const { rows: unitRows } = await db.query(
          'SELECT object_id, unit_status FROM order_objects WHERE order_id = $1',
          [order.id]
        );
        const { rows: assignmentRows } = await db.query(
          `SELECT a.id, a.inspector_id AS "inspectorId", u.full_name AS "fullName", a.status
           FROM assignments a
           JOIN users u ON u.id = a.inspector_id
           WHERE a.order_id = $1 AND a.status IN ('MENUNGGU', 'DITERIMA')`,
          [order.id]
        );
        const unitProgress = computePoUnitProgress(unitRows);

        return {
          order: {
            ...finalOrderRows[0],
            object_count: unitRows.length,
            unit_rows: unitRows,
            assignments: assignmentRows,
            unitProgress
          },
          unitProgress
        };
      });

      return res.status(201).json(created);
    } catch (err) {
      return next(err);
    }
  }
);

// Perbarui rincian Purchase Order (PO Number, PO Date, Jenis Layanan, Sumber Order, Jadwal Permintaan, Catatan, Lokasi, Kontak PIC)
router.patch(
  '/:id',
  authorize('ADMIN_SISTEM', 'MARKETING', 'ADMIN_KANTOR'),
  validate(updateOrderSchema),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const b = req.body;

      const result = await withTransaction(async (db) => {
        const { rows: ordRows } = await db.query('SELECT * FROM orders WHERE id = $1', [id]);
        const order = ordRows[0];
        if (!order) throw new AppError(404, 'ORDER_NOT_FOUND', 'Booking tidak ditemukan.');
        if (order.status === 'SELESAI' || order.status === 'DIBATALKAN') {
          throw new AppError(400, 'ORDER_CLOSED', 'Booking yang sudah selesai atau dibatalkan tidak dapat diubah.');
        }

        if (b.poNumber !== undefined && b.poNumber !== null && b.poNumber.trim()) {
          const { rows: dupPo } = await db.query(
            'SELECT id, order_no FROM orders WHERE lower(btrim(po_number)) = lower(btrim($1)) AND id <> $2',
            [b.poNumber.trim(), id]
          );
          if (dupPo[0]) {
            throw new AppError(
              409,
              'DUPLICATE_PO_NUMBER',
              `Nomor dokumen "${b.poNumber.trim()}" sudah terdaftar pada Booking ${dupPo[0].order_no}.`
            );
          }
        }

        if (b.locationId) {
          const { rows: lRows } = await db.query(
            'SELECT id FROM client_locations WHERE id = $1 AND client_id = $2',
            [b.locationId, order.client_id]
          );
          if (!lRows[0]) {
            throw new AppError(400, 'INVALID_LOCATION', 'Lokasi site harus berasal dari klien yang sama.');
          }
        }

        if (b.contactId) {
          const { rows: cRows } = await db.query(
            'SELECT id FROM client_contacts WHERE id = $1 AND client_id = $2',
            [b.contactId, order.client_id]
          );
          if (!cRows[0]) {
            throw new AppError(400, 'INVALID_CONTACT', 'Kontak PIC harus berasal dari klien yang sama.');
          }
        }

        const effectiveDocType = b.bookingDocumentType || order.booking_document_type || 'PO';
        if (effectiveDocType !== 'NON_PO' && b.poNumber !== undefined && !String(b.poNumber || '').trim()) {
          throw new AppError(
            400,
            'BOOKING_DOCUMENT_REQUIRED',
            'Nomor PO/SPK wajib diisi untuk Booking berbasis dokumen.'
          );
        }

        const updates = [];
        const params = [];

        if (b.bookingDocumentType !== undefined) {
          params.push(b.bookingDocumentType);
          updates.push(`booking_document_type = $${params.length}`);
        }
        if (b.poNumber !== undefined) {
          params.push(b.poNumber ? b.poNumber.trim() : null);
          updates.push(`po_number = $${params.length}`);
        }
        if (b.poDate !== undefined) {
          params.push(b.poDate || null);
          updates.push(`po_date = $${params.length}`);
        }
        if (b.validFrom !== undefined || b.validUntil !== undefined) {
          const validity = resolvePoValidity({
            validFrom: b.validFrom !== undefined ? b.validFrom : order.valid_from,
            validUntil: b.validUntil !== undefined ? b.validUntil : order.valid_until
          });
          params.push(validity.validFrom);
          updates.push(`valid_from = $${params.length}`);
          params.push(validity.validUntil);
          updates.push(`valid_until = $${params.length}`);
        }
        if (b.inspectionTypeCode !== undefined) {
          params.push(normalizeInspectionTypeCode(b.inspectionTypeCode));
          updates.push(`inspection_type_code = $${params.length}`);
        } else if (b.serviceType !== undefined) {
          params.push(normalizeInspectionTypeCode(b.serviceType));
          updates.push(`inspection_type_code = $${params.length}`);
        }
        if (b.serviceType !== undefined) {
          params.push(b.serviceType);
          updates.push(`service_type = $${params.length}`);
        }
        if (b.source !== undefined) {
          params.push(b.source);
          updates.push(`source = $${params.length}`);
        }
        if (b.requestedDate !== undefined) {
          params.push(b.requestedDate || null);
          updates.push(`requested_date = $${params.length}`);
        }
        if (b.notes !== undefined) {
          params.push(b.notes || null);
          updates.push(`notes = $${params.length}`);
        }
        if (b.locationId !== undefined) {
          params.push(b.locationId || null);
          updates.push(`location_id = $${params.length}`);
        }
        if (b.contactId !== undefined) {
          params.push(b.contactId || null);
          updates.push(`contact_id = $${params.length}`);
        }

        if (updates.length === 0) {
          const { rows: unitRows } = await db.query(
            `SELECT oo.unit_status, ${incompleteDocumentsSql} AS incomplete_documents FROM order_objects oo WHERE oo.order_id = $1`,
            [id]
          );
          return { order: { ...order, unitProgress: computePoUnitProgress(unitRows) } };
        }

        updates.push('po_revision_no = po_revision_no + 1');
        updates.push('updated_at = now()');
        params.push(id);

        const { rows: updatedRows } = await db.query(
          `UPDATE orders SET ${updates.join(', ')} WHERE id = $${params.length} RETURNING *`,
          params
        );
        const updatedOrder = updatedRows[0];

        await recordOrderRevision(db, {
          orderId: id,
          actorId: req.user.id,
          version: updatedOrder.po_revision_no,
          reason: 'Pembaruan data rincian Purchase Order'
        });

        await recordAudit(
          {
            userId: req.user.id,
            action: 'ORDER_UPDATE',
            entity: 'orders',
            entityId: id,
            summary: { orderNo: updatedOrder.order_no, poNumber: updatedOrder.po_number },
            ip: req.ip
          },
          db
        );

        const { rows: unitRows } = await db.query(
          `SELECT oo.unit_status, ${incompleteDocumentsSql} AS incomplete_documents FROM order_objects oo WHERE oo.order_id = $1`,
          [id]
        );
        const unitProgress = computePoUnitProgress(unitRows);

        return { order: { ...updatedOrder, unitProgress }, unitProgress };
      });

      return res.json(result);
    } catch (err) {
      return next(err);
    }
  }
);

// Tambah unit ke Booking yang sudah berjalan
router.post(
  '/:id/units',
  authorize('ADMIN_SISTEM', 'MARKETING', 'ADMIN_KANTOR'),
  validate(addUnitsSchema),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { units } = req.body;

      const result = await withTransaction(async (db) => {
        const { rows: ordRows } = await db.query('SELECT * FROM orders WHERE id = $1', [id]);
        const order = ordRows[0];
        if (!order) throw new AppError(404, 'ORDER_NOT_FOUND', 'Booking tidak ditemukan.');
        if (order.status === 'SELESAI' || order.status === 'DIBATALKAN') {
          throw new AppError(400, 'ORDER_CLOSED', 'Booking yang sudah selesai atau dibatalkan tidak dapat ditambah unit baru.');
        }

        const insertedIds = await resolveAndInsertOrderUnits(db, {
          orderId: id,
          clientId: order.client_id,
          locationId: order.location_id,
          units,
          defaultServiceType: order.service_type,
          userId: req.user.id
        });

        const { rows: versionRows } = await db.query(
          'UPDATE orders SET po_revision_no = po_revision_no + 1, updated_at = now() WHERE id = $1 RETURNING po_revision_no',
          [id]
        );
        await recordOrderRevision(db, {
          orderId: id,
          actorId: req.user.id,
          version: versionRows[0].po_revision_no,
          reason: `Penambahan ${insertedIds.length} unit pada Booking`
        });

        await recordAudit(
          {
            userId: req.user.id,
            action: 'ORDER_ADD_UNITS',
            entity: 'orders',
            entityId: id,
            summary: { addedCount: insertedIds.length },
            ip: req.ip
          },
          db
        );

        return insertedIds;
      });

      return res.status(201).json({ addedObjectIds: result });
    } catch (err) {
      return next(err);
    }
  }
);

// Perbarui detail unit di dalam Booking (identitas alat, jenis riksa uji, scope BAP, jadwal, catatan unit, status unit)
router.patch(
  '/:id/units/:objectId',
  authorize('ADMIN_SISTEM', 'MARKETING', 'ADMIN_KANTOR'),
  validate(updateUnitSchema),
  async (req, res, next) => {
    try {
      const { id, objectId } = req.params;
      const b = req.body;

      const updated = await withTransaction(async (db) => {
        const { rows: ordRows } = await db.query('SELECT * FROM orders WHERE id = $1', [id]);
        const order = ordRows[0];
        if (!order) throw new AppError(404, 'ORDER_NOT_FOUND', 'Booking tidak ditemukan.');
        if (order.status === 'SELESAI' || order.status === 'DIBATALKAN') {
          throw new AppError(400, 'ORDER_CLOSED', 'Booking yang sudah selesai atau dibatalkan tidak dapat diubah unitnya.');
        }

        if (req.user.role === 'MARKETING' && (b.unitStatus !== undefined || b.inspectorId !== undefined)) {
          throw new AppError(
            403,
            'FORBIDDEN',
            'Marketing tidak diizinkan mengubah status pemeriksaan/dokumen unit secara langsung. Gunakan alur penjadwalan aktivitas.'
          );
        }

        const { rows: cur } = await db.query(
          'SELECT * FROM order_objects WHERE order_id = $1 AND object_id = $2',
          [id, objectId]
        );
        if (!cur[0]) {
          throw new AppError(404, 'UNIT_NOT_FOUND', 'Unit alat tidak ditemukan di dalam Booking ini.');
        }

        if (b.unitStatus !== undefined && b.unitStatus !== cur[0].unit_status) {
          const manualStatuses = ['SELESAI', 'DIBATALKAN'];
          if (!manualStatuses.includes(b.unitStatus)) {
            throw new AppError(
              400,
              'UNIT_STATUS_DERIVED',
              'Status unit tersebut ditentukan otomatis oleh alur aktivitas, BAP, dan LHPP. Hanya pembatalan atau penyelesaian unit yang dapat dilakukan langsung.'
            );
          }
          if (cur[0].unit_status === 'SELESAI' && b.unitStatus === 'DIBATALKAN') {
            throw new AppError(
              409,
              'UNIT_ALREADY_COMPLETED',
              'Unit yang sudah selesai tidak dapat dibatalkan.'
            );
          }
        }

        if (b.inspectorId) {
          const { rows: inspectorRows } = await db.query(
            "SELECT id FROM users WHERE id = $1 AND role IN ('AHLI_K3', 'INSPECTOR') AND is_active = true",
            [b.inspectorId]
          );
          if (!inspectorRows[0]) {
            throw new AppError(
              400,
              'INVALID_INSPECTOR',
              'Petugas yang dipilih tidak ditemukan, tidak aktif, atau bukan Inspector/Ahli K3.'
            );
          }
        }

        if (b.unitStatus === 'SELESAI') {
          const { rows: [unit] } = await db.query(
            `SELECT ${incompleteDocumentsSql} AS incomplete FROM order_objects oo WHERE oo.id=$1 FOR UPDATE`,
            [cur[0].id]);
          if (unit.incomplete) throw new AppError(409, 'UNIT_DOCUMENTS_PENDING',
            'Setiap aktivitas aktif memerlukan LHPP sah dan unit memerlukan BAP final.');
        }

        const normalizedUnitSerial =
          b.serialNumber !== undefined
            ? (b.serialNumber && b.serialNumber.trim() ? b.serialNumber.trim() : '-')
            : null;
        if (normalizedUnitSerial && normalizedUnitSerial !== '-') {
          const { rows: dupSn } = await db.query(
            `SELECT id FROM test_objects
             WHERE client_id = $1 AND lower(btrim(serial_number)) = lower(btrim($2)) AND id <> $3`,
            [order.client_id, normalizedUnitSerial, objectId]
          );
          if (dupSn[0]) {
            throw new AppError(
              409,
              'DUPLICATE_SERIAL_NUMBER',
              `Objek dengan nomor seri "${normalizedUnitSerial}" sudah terdaftar untuk klien ini.`
            );
          }
        }

        // Perbarui data test_objects jika identitas fisik / spesifikasi diubah
        if (
          b.name !== undefined ||
          b.serialNumber !== undefined ||
          b.brand !== undefined ||
          b.capacity !== undefined ||
          b.installLocation !== undefined ||
          b.categoryId !== undefined ||
          b.inspectionTypeCode !== undefined
        ) {
          await db.query(
            `UPDATE test_objects
             SET name = COALESCE($1, name),
                 serial_number = COALESCE($2, serial_number),
                 brand = COALESCE($3, brand),
                 capacity = COALESCE($4, capacity),
                 install_location = COALESCE($5, install_location),
                 category_id = COALESCE($6, category_id),
                 inspection_type_code = COALESCE($7, inspection_type_code),
                 updated_at = now()
             WHERE id = $8`,
            [
              b.name ? b.name.trim() : null,
              normalizedUnitSerial,
              b.brand ? b.brand.trim() : null,
              b.capacity ? b.capacity.trim() : null,
              b.installLocation ? b.installLocation.trim() : null,
              b.categoryId || null,
              b.inspectionTypeCode ? normalizeInspectionTypeCode(b.inspectionTypeCode) : null,
              objectId
            ]
          );
        }

        const normalizedType = b.inspectionTypeCode ? normalizeInspectionTypeCode(b.inspectionTypeCode) : null;

        const { rows } = await db.query(
          `UPDATE order_objects
           SET inspection_type_code = COALESCE($1, inspection_type_code),
               scope_items = COALESCE($2::jsonb, scope_items),
               proposed_date = COALESCE($3, proposed_date),
               unit_notes = COALESCE($4, unit_notes),
               inspector_id = COALESCE($5, inspector_id),
               unit_status = COALESCE($6, unit_status),
               cancel_reason = COALESCE($7, cancel_reason),
               updated_at = now()
           WHERE order_id = $8 AND object_id = $9
           RETURNING *`,
          [
            normalizedType,
            b.scopeItems ? JSON.stringify(b.scopeItems) : null,
            b.proposedDate !== undefined ? b.proposedDate || null : null,
            b.unitNotes !== undefined ? b.unitNotes : null,
            b.inspectorId !== undefined ? b.inspectorId || null : null,
            b.unitStatus || null,
            b.cancelReason !== undefined ? b.cancelReason : null,
            id,
            objectId
          ]
        );

        if (normalizedType) {
          await db.query(
            `UPDATE inspection_activities
             SET inspection_type_code = $1, updated_at = now()
             WHERE order_id = $2 AND object_id = $3
               AND status IN ('BELUM_DIJADWALKAN', 'MENUNGGU_PERSETUJUAN', 'DISETUJUI')`,
            [normalizedType, id, objectId]
          );
        }

        if (b.unitStatus) {
          await syncOrderUnitStatus(db, {
            orderId: id,
            objectId,
            unitStatus: b.unitStatus,
            inspectorId: b.inspectorId,
            actorId: req.user.id
          });
        }

        // Catat revisi PO jika ada perubahan unit
        const { rows: versionRows } = await db.query(
          'UPDATE orders SET po_revision_no = po_revision_no + 1, updated_at = now() WHERE id = $1 RETURNING po_revision_no',
          [id]
        );
        await recordOrderRevision(db, {
          orderId: id,
          actorId: req.user.id,
          version: versionRows[0].po_revision_no,
          reason: 'Pembaruan data rincian unit alat pada Booking'
        });

        await recordAudit(
          {
            userId: req.user.id,
            action: 'ORDER_UNIT_UPDATE',
            entity: 'order_objects',
            entityId: `${id}:${objectId}`,
            summary: { orderId: id, objectId, fields: Object.keys(b) },
            ip: req.ip
          },
          db
        );

        return rows[0];
      });

      return res.json({ unit: updated });
    } catch (err) {
      return next(err);
    }
  }
);

// Hapus unit alat dari Booking (hanya jika riksa uji belum dilaksanakan / selesai)
router.delete(
  '/:id/units/:objectId',
  authorize('ADMIN_SISTEM', 'MARKETING', 'ADMIN_KANTOR'),
  async (req, res, next) => {
    try {
      const { id, objectId } = req.params;

      const result = await withTransaction(async (db) => {
        const { rows: ordRows } = await db.query('SELECT * FROM orders WHERE id = $1', [id]);
        const order = ordRows[0];
        if (!order) throw new AppError(404, 'ORDER_NOT_FOUND', 'Booking tidak ditemukan.');
        if (order.status === 'SELESAI' || order.status === 'DIBATALKAN') {
          throw new AppError(400, 'ORDER_CLOSED', 'Booking yang sudah selesai atau dibatalkan tidak dapat diubah unitnya.');
        }

        const { rows: unitRows } = await db.query(
          'SELECT * FROM order_objects WHERE order_id = $1 AND object_id = $2',
          [id, objectId]
        );
        if (!unitRows[0]) {
          throw new AppError(404, 'UNIT_NOT_FOUND', 'Unit alat tidak ditemukan pada Booking ini.');
        }
        const unit = unitRows[0];

        // Pastikan inspeksi belum berjalan / selesai
        const allowedStatuses = ['BELUM_DIJADWALKAN', 'TERJADWAL', 'DITUGASKAN', 'DIBATALKAN'];
        if (!allowedStatuses.includes(unit.unit_status)) {
          throw new AppError(
            400,
            'UNIT_INSPECTION_STARTED',
            'Unit yang sedang diperiksa atau sudah memiliki draf BAP/LHPP tidak dapat dihapus dari Booking.'
          );
        }

        const { rows: countRows } = await db.query(
          'SELECT count(*)::int AS total FROM order_objects WHERE order_id = $1',
          [id]
        );
        if (countRows[0].total <= 1) {
          throw new AppError(
            400,
            'MIN_ONE_UNIT_REQUIRED',
            'Booking harus memiliki minimal 1 unit alat. Batalkan Booking jika seluruh unit tidak jadi diperiksa.'
          );
        }

        // Hapus draf BAP orphan untuk unit yang belum memiliki inspeksi terkirim
        await db.query(
          `DELETE FROM bap_documents
           WHERE order_id = $1 AND object_id = $2
             AND status = 'DRAF'
             AND (inspection_id IS NULL OR NOT EXISTS (
               SELECT 1 FROM inspections i WHERE i.id = bap_documents.inspection_id AND i.status <> 'DRAF'
             ))`,
          [id, objectId]
        );

        // Hapus aktivitas pemeriksaan yang belum terlaksana untuk unit ini
        await db.query(
          `DELETE FROM inspection_activities
           WHERE order_id = $1 AND object_id = $2
             AND status IN ('BELUM_DIJADWALKAN', 'MENUNGGU_PERSETUJUAN', 'DISETUJUI', 'DIBATALKAN')`,
          [id, objectId]
        );

        // Hapus unit dari Booking
        await db.query(
          'DELETE FROM order_objects WHERE order_id = $1 AND object_id = $2',
          [id, objectId]
        );

        await syncOrderUnitStatus(db, { orderId: id, actorId: req.user.id });

        // Catat riwayat revisi dan audit
        const { rows: versionRows } = await db.query(
          'UPDATE orders SET po_revision_no = po_revision_no + 1, updated_at = now() WHERE id = $1 RETURNING po_revision_no',
          [id]
        );
        await recordOrderRevision(db, {
          orderId: id,
          actorId: req.user.id,
          version: versionRows[0].po_revision_no,
          reason: 'Penghapusan unit alat dari Booking'
        });

        await recordAudit(
          {
            userId: req.user.id,
            action: 'ORDER_DELETE_UNIT',
            entity: 'order_objects',
            entityId: `${id}:${objectId}`,
            summary: { orderId: id, objectId },
            ip: req.ip
          },
          db
        );

        const { rows: remainingUnits } = await db.query(
          `SELECT oo.unit_status, ${incompleteDocumentsSql} AS incomplete_documents FROM order_objects oo WHERE oo.order_id = $1`,
          [id]
        );
        const unitProgress = computePoUnitProgress(remainingUnits);

        return { orderId: id, objectId, unitProgress };
      });

      return res.json({ message: 'Unit berhasil dihapus dari Booking.', ...result });
    } catch (err) {
      return next(err);
    }
  }
);

// Unggah dokumen lampiran Booking
router.post(
  '/:id/po-attachment',
  authorize('ADMIN_SISTEM', 'MARKETING', 'ADMIN_KANTOR'),
  uploadMiddleware.single('file'),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      if (!req.file) throw new AppError(400, 'NO_FILE', 'Berkas lampiran Booking wajib dipilih.');

      const saved = await withTransaction(async (db) => {
        const file = await saveUploadedFile(
          {
            buffer: req.file.buffer,
            originalName: req.file.originalname,
            mimeType: req.file.mimetype,
            ownerType: 'PO_ATTACHMENT',
            ownerId: id,
            caption: req.body.caption || 'Dokumen Booking',
            uploadedBy: req.user.id
          },
          db
        );

        await db.query('UPDATE orders SET po_attachment_id = $1, updated_at = now() WHERE id = $2', [
          file.id,
          id
        ]);
        return file;
      });

      return res.status(201).json({ attachment: saved });
    } catch (err) {
      return next(err);
    }
  }
);

// Impor unit alat sekaligus dari CSV ke Booking yang sedang dibuat / ditinjau
router.post(
  '/:id/import-units-csv',
  authorize('ADMIN_SISTEM', 'MARKETING', 'ADMIN_KANTOR'),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { csvText } = req.body;
      if (!csvText || typeof csvText !== 'string') {
        throw new AppError(400, 'CSV_REQUIRED', 'Teks data CSV wajib disertakan.');
      }

      const { rows: ordRows } = await query('SELECT * FROM orders WHERE id = $1', [id]);
      const order = ordRows[0];
      if (!order) throw new AppError(404, 'ORDER_NOT_FOUND', 'Booking tidak ditemukan.');
      if (order.status === 'SELESAI' || order.status === 'DIBATALKAN') {
        throw new AppError(400, 'ORDER_CLOSED', 'Booking sudah selesai atau dibatalkan.');
      }

      const { rows: cats } = await query('SELECT id, code, default_bap_scopes FROM object_categories');
      const catByCode = Object.fromEntries(cats.map((c) => [c.code.toUpperCase(), c]));

      const lines = csvText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      if (lines.length < 2) {
        throw new AppError(400, 'EMPTY_CSV', 'Data CSV harus memiliki header dan minimal 1 baris.');
      }

      const parsedUnits = [];
      const errors = [];
      for (let i = 1; i < lines.length; i += 1) {
        const cols = lines[i].split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
        const [catCode, name, brand, model, serialNo, year, cap, loc, notes] = cols;
        const cat = catByCode[(catCode || '').toUpperCase()];
        if (!cat) {
          errors.push({ row: i + 1, message: `Kode kategori "${catCode}" tidak valid.` });
          continue;
        }
        if (!name) {
          errors.push({ row: i + 1, message: 'Nama unit wajib diisi.' });
          continue;
        }
        parsedUnits.push({
          categoryId: cat.id,
          name,
          brand: brand || null,
          model: model || null,
          serialNumber: serialNo || '-',
          manufactureYear: year ? Number(year) : null,
          capacity: cap || null,
          installLocation: loc || null,
          unitNotes: notes || null,
          scopeItems: cat.default_bap_scopes || []
        });
      }

      if (errors.length > 0) {
        return res.status(400).json({
          error: {
            code: 'CSV_VALIDATION_ERROR',
            message: `Terdapat ${errors.length} baris tidak valid dalam berkas CSV.`,
            details: errors
          }
        });
      }

      const insertedIds = await withTransaction(async (db) => {
        const createdIds = await resolveAndInsertOrderUnits(db, {
          orderId: id,
          clientId: order.client_id,
          locationId: order.location_id,
          units: parsedUnits,
          userId: req.user.id
        });
        const { rows: versionRows } = await db.query(
          'UPDATE orders SET po_revision_no = po_revision_no + 1, updated_at = now() WHERE id = $1 RETURNING po_revision_no',
          [id]
        );
        await recordOrderRevision(db, {
          orderId: id,
          actorId: req.user.id,
          version: versionRows[0].po_revision_no,
          reason: `Impor CSV menambahkan ${createdIds.length} unit pada Booking`
        });
        await recordAudit({
          userId: req.user.id, action: 'ORDER_IMPORT_UNITS', entity: 'orders', entityId: id,
          summary: { importedCount: createdIds.length, revision: versionRows[0].po_revision_no }, ip: req.ip
        }, db);
        return createdIds;
      });

      return res.status(201).json({
        count: insertedIds.length,
        importedCount: insertedIds.length,
        unitIds: insertedIds
      });
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/:id/schedule',
  authorize('ADMIN_SISTEM'),
  validate(scheduleSchema),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { startAt, endAt, notes, reason } = req.body;

      const result = await withTransaction(async (db) => {
        const { rows: ordRows } = await db.query('SELECT * FROM orders WHERE id = $1', [id]);
        const order = ordRows[0];
        if (!order) throw new AppError(404, 'ORDER_NOT_FOUND', 'Order tidak ditemukan.');
        if (order.status === 'DIBATALKAN' || order.status === 'SELESAI') {
          throw new AppError(
            400,
            'ORDER_CLOSED',
            'Order yang telah selesai atau dibatalkan tidak dapat dijadwalkan.'
          );
        }
        assertScheduleWithinPoValidity(order, startAt, endAt);

        const { rows: existing } = await db.query('SELECT * FROM schedules WHERE order_id = $1', [id]);

        const { rows: activeAssignments } = await db.query(
          `SELECT DISTINCT inspector_id FROM assignments
           WHERE order_id = $1 AND status IN ('MENUNGGU', 'DITERIMA')`,
          [id]
        );
        for (const row of activeAssignments) {
          const conflicts = await findInspectorScheduleConflicts(db, {
            inspectorId: row.inspector_id,
            startAt,
            endAt,
            excludeOrderId: id
          });
          if (conflicts.length) {
            throw new AppError(
              409,
              'INSPECTOR_SCHEDULE_CONFLICT',
              'Inspector yang ditugaskan sudah memiliki jadwal yang bertabrakan pada waktu tersebut.',
              { conflicts }
            );
          }
        }
        let sched;

        if (existing[0]) {
          const resolvedReason =
            reason && reason.trim().length >= 3
              ? reason.trim()
              : 'Penyesuaian jadwal pemeriksaan operasional';
          await db.query(
            `INSERT INTO schedule_changes (schedule_id, old_start, old_end, new_start, new_end, reason, changed_by)
             VALUES ($1, $2, $3, $4, $5, $6, $7)`,
            [existing[0].id, existing[0].start_at, existing[0].end_at, startAt, endAt, resolvedReason, req.user.id]
          );
          const { rows: upd } = await db.query(
            `UPDATE schedules SET start_at = $1, end_at = $2, notes = $3, updated_at = now()
             WHERE id = $4 RETURNING *`,
            [startAt, endAt, notes || null, existing[0].id]
          );
          sched = upd[0];
        } else {
          const { rows: ins } = await db.query(
            `INSERT INTO schedules (order_id, start_at, end_at, notes, created_by)
             VALUES ($1, $2, $3, $4, $5) RETURNING *`,
            [id, startAt, endAt, notes || null, req.user.id]
          );
          sched = ins[0];
        }

        await db.query(
          `UPDATE order_objects
           SET unit_status = 'TERJADWAL',
               proposed_date = COALESCE(proposed_date, $2::date),
               updated_at = now()
           WHERE order_id = $1 AND unit_status = 'BELUM_DIJADWALKAN'`,
          [id, new Date(startAt).toISOString().slice(0, 10)]
        );

        if (order.status === 'ORDER_BARU' || order.status === 'TERDAFTAR') {
          await db.query("UPDATE orders SET status = 'TERJADWAL', updated_at = now() WHERE id = $1", [id]);
          await db.query(
            `INSERT INTO order_status_history (order_id, from_status, to_status, note, changed_by)
             VALUES ($1, $2, 'TERJADWAL', 'Jadwal pemeriksaan ditetapkan', $3)`,
            [id, order.status, req.user.id]
          );
        }

        if (existing[0]) {
          const resolvedBodyReason =
            reason && reason.trim().length >= 3
              ? reason.trim()
              : 'Penyesuaian jadwal pemeriksaan operasional';
          const { rows: recipients } = await db.query(
            "SELECT inspector_id FROM assignments WHERE order_id = $1 AND status IN ('MENUNGGU','DITERIMA')",
            [id]
          );
          for (const recipient of recipients) {
            await createNotification({
              userId: recipient.inspector_id,
              type: 'SCHEDULE_CHANGED',
              title: `Perubahan jadwal ${order.po_number || order.order_no}`,
              body: `${resolvedBodyReason} Jadwal baru: ${new Date(startAt).toLocaleString('id-ID')}.`,
              link: `/app/orders?orderNo=${encodeURIComponent(order.order_no)}`
            }, db);
          }
        }

        await recordAudit(
          {
            userId: req.user.id,
            action: existing[0] ? 'ORDER_RESCHEDULE' : 'ORDER_SCHEDULE',
            entity: 'schedules',
            entityId: sched.id,
            summary: { orderId: id, startAt, endAt, reason: reason || null },
            ip: req.ip
          },
          db
        );
        return sched;
      });

      return res.json({ schedule: result });
    } catch (err) {
      return next(err);
    }
  }
);

// M2-02, M2-03, M2-04: Penugasan Ahli K3 dengan pemeriksaan kompetensi & konflik jadwal
router.post(
  '/:id/assignments',
  authorize('ADMIN_SISTEM'),
  validate(assignSchema),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { inspectorIds, objectId, startAt, endAt, notes } = req.body;

      const assigned = await withTransaction(async (db) => {
        const { rows: ordRows } = await db.query('SELECT * FROM orders WHERE id = $1 FOR UPDATE', [id]);
        const team = await db.query(
          `SELECT 1 FROM inspection_activities ia
           WHERE ia.order_id = $1 AND ($2::uuid IS NULL OR ia.object_id = $2)
             AND ia.status <> 'DIBATALKAN' AND (${fieldWorkStartedSql} OR
               (SELECT count(*) FROM inspection_activity_inspectors m WHERE m.activity_id = ia.id) > 1)
           LIMIT 1`, [id, objectId || null]
        );
        if (team.rowCount) {
          throw new AppError(409, 'ACTIVITY_ASSIGNMENT_REQUIRED', 'Unit sudah memiliki tim atau pemeriksaan berjalan. Kelola penugasan dari Jadwal Pemeriksaan.');
        }
        const order = ordRows[0];
        if (!order) throw new AppError(404, 'ORDER_NOT_FOUND', 'Order tidak ditemukan.');

        const { rows: schedRows } = await db.query('SELECT * FROM schedules WHERE order_id = $1', [id]);
        let schedule = schedRows[0];
        if (startAt && endAt) {
          if (new Date(endAt) <= new Date(startAt)) {
            throw new AppError(
              400,
              'INVALID_SCHEDULE_RANGE',
              'Waktu selesai jadwal harus lebih besar dari waktu mulai.'
            );
          }
          if (schedule) {
            await db.query(
              `INSERT INTO schedule_changes (schedule_id, old_start, old_end, new_start, new_end, reason, changed_by)
               VALUES ($1, $2, $3, $4, $5, $6, $7)`,
              [
                schedule.id,
                schedule.start_at,
                schedule.end_at,
                startAt,
                endAt,
                'Penjadwalan & penugasan Ahli K3',
                req.user.id
              ]
            );
          }
          const { rows: upsertedSched } = await db.query(
            `INSERT INTO schedules (order_id, start_at, end_at, notes, created_by)
             VALUES ($1, $2, $3, $4, $5)
             ON CONFLICT (order_id) DO UPDATE SET
               start_at = EXCLUDED.start_at,
               end_at = EXCLUDED.end_at,
               notes = COALESCE(EXCLUDED.notes, schedules.notes),
               updated_at = now()
             RETURNING *`,
            [id, startAt, endAt, notes || order.notes || null, req.user.id]
          );
          schedule = upsertedSched[0];
        } else if (!schedule) {
          const baseDate = order.requested_date || order.po_date || new Date().toISOString().slice(0, 10);
          const baseDateStr = new Date(baseDate).toISOString().slice(0, 10);
          const startIso = new Date(`${baseDateStr}T08:00:00.000Z`).toISOString();
          const endIso = new Date(`${baseDateStr}T16:00:00.000Z`).toISOString();
          const { rows: newSched } = await db.query(
            `INSERT INTO schedules (order_id, start_at, end_at, notes, created_by)
             VALUES ($1, $2, $3, $4, $5)
             ON CONFLICT (order_id) DO UPDATE SET updated_at = now()
             RETURNING *`,
            [id, startIso, endIso, order.notes || 'Jadwal pemeriksaan operasional', req.user.id]
          );
          schedule = newSched[0];
        }

        const uniqueInspectorIds = [...new Set(inspectorIds)];
        const createdAssignments = [];
        let removedInspectorIds = [];

        for (const inspectorId of uniqueInspectorIds) {
          const { rows: uRows } = await db.query(
            "SELECT id, full_name FROM users WHERE id = $1 AND role IN ('AHLI_K3', 'INSPECTOR') AND is_active = true",
            [inspectorId]
          );
          if (!uRows[0]) {
            throw new AppError(400, 'INVALID_INSPECTOR', 'Ahli K3 tidak ditemukan atau tidak aktif.');
          }

          // Penugasan lapangan tidak wajib SKP AK3 Spesialis (1 PO/jadwal dapat dikerjakan beberapa Inspector).
          // Sertifikat AK3 aktif sesuai bidang tetap diwajibkan pada tahap pengesahan LHPP.

          // Cek konflik jadwal dengan order lain
          const { rows: conflicts } = await db.query(
            `SELECT o.order_no, s.start_at, s.end_at
             FROM assignments a
             JOIN orders o ON o.id = a.order_id
             JOIN schedules s ON s.order_id = o.id
             WHERE a.inspector_id = $1
               AND a.order_id <> $2
               AND a.status IN ('MENUNGGU', 'DITERIMA')
               AND o.status NOT IN ('SELESAI', 'DIBATALKAN')
               AND tstzrange(s.start_at, s.end_at) && tstzrange($3::timestamptz, $4::timestamptz)`,
            [inspectorId, id, schedule.start_at, schedule.end_at]
          );

          if (conflicts[0]) {
            throw new AppError(
              409,
              'SCHEDULE_CONFLICT',
              `Jadwal bentrok: ${uRows[0].full_name} sudah terjadwal pada order ${conflicts[0].order_no}.`
            );
          }
        }

        const primaryInspectorId = uniqueInspectorIds[0];

        if (!objectId) {
          const { rows: activeRows } = await db.query(
            "SELECT inspector_id FROM assignments WHERE order_id = $1 AND status IN ('MENUNGGU', 'DITERIMA')",
            [id]
          );
          removedInspectorIds = activeRows
            .map((r) => r.inspector_id)
            .filter((uid) => !uniqueInspectorIds.includes(uid));

          if (removedInspectorIds.length > 0) {
            const { rows: submittedRows } = await db.query(
              `SELECT id FROM inspections
               WHERE order_id = $1 AND inspector_id = ANY($2::uuid[]) AND status <> 'DRAF'
               LIMIT 1`,
              [id, removedInspectorIds]
            );
            if (submittedRows[0]) {
              throw new AppError(
                409,
                'INSPECTOR_HAS_SUBMITTED_INSPECTION',
                'Inspector yang akan diganti sudah mengirim hasil pemeriksaan pada Booking ini. Gunakan penggantian pada unit atau aktivitas lain yang belum selesai.'
              );
            }

            await db.query(
              `UPDATE assignments
               SET status = 'DIBATALKAN', responded_at = now(), reject_reason = 'Diganti oleh pemberi tugas'
               WHERE order_id = $1 AND inspector_id = ANY($2::uuid[]) AND status IN ('MENUNGGU', 'DITERIMA')`,
              [id, removedInspectorIds]
            );

            for (const removedId of removedInspectorIds) {
              await createNotification(
                {
                  userId: removedId,
                  type: 'ASSIGNMENT_REASSIGNED',
                  title: `Perubahan Penugasan: ${order.order_no}`,
                  body: `Penugasan Anda pada Booking ${order.po_number || order.order_no} telah dialihkan kepada petugas lain oleh pemberi tugas.`,
                  link: '/app/orders'
                },
                db
              );
            }
          }
        } else {
          const { rows: prevUnitRows } = await db.query(
            'SELECT inspector_id FROM order_objects WHERE order_id = $1 AND object_id = $2',
            [id, objectId]
          );
          const prevInspectorId = prevUnitRows[0]?.inspector_id || null;
          if (prevInspectorId && prevInspectorId !== primaryInspectorId) {
            const { rows: submittedRows } = await db.query(
              `SELECT id FROM inspections
               WHERE order_id = $1 AND object_id = $2 AND inspector_id = $3 AND status <> 'DRAF'
               LIMIT 1`,
              [id, objectId, prevInspectorId]
            );
            if (submittedRows[0]) {
              throw new AppError(
                409,
                'INSPECTOR_HAS_SUBMITTED_INSPECTION',
                'Inspector pada unit ini sudah mengirim hasil pemeriksaan sehingga tidak dapat diganti.'
              );
            }
            removedInspectorIds = [prevInspectorId];
          }
        }

        for (const inspectorId of uniqueInspectorIds) {
          const { rows: ins } = await db.query(
            `INSERT INTO assignments (order_id, inspector_id, status, responded_at, reject_reason, assigned_by)
             VALUES ($1, $2, 'DITERIMA', now(), NULL, $3)
             ON CONFLICT (order_id, inspector_id) WHERE status IN ('MENUNGGU', 'DITERIMA')
             DO UPDATE SET status = 'DITERIMA', responded_at = COALESCE(assignments.responded_at, now()), reject_reason = NULL, assigned_by = EXCLUDED.assigned_by
             RETURNING *`,
            [id, inspectorId, req.user.id]
          );
          createdAssignments.push(ins[0]);

          await createNotification(
            {
              userId: inspectorId,
              type: 'ASSIGNMENT_NEW',
              title: `Penugasan Baru: ${order.order_no}`,
              body: 'Penugasan pemeriksaan K3 Anda langsung aktif dan siap dilaksanakan.',
              link: `/app/orders?orderNo=${encodeURIComponent(order.order_no)}`
            },
            db
          );
        }

        // Update status unit di dalam PO
        if (objectId) {
          await db.query(
            `UPDATE order_objects
             SET inspector_id = $1,
                 unit_status = CASE WHEN unit_status IN ('BELUM_DIJADWALKAN', 'TERJADWAL') THEN 'DITUGASKAN' ELSE unit_status END,
                 updated_at = now()
             WHERE order_id = $2 AND object_id = $3`,
            [primaryInspectorId, id, objectId]
          );
          await db.query(
            `UPDATE inspections
             SET inspector_id = $1, updated_at = now()
             WHERE order_id = $2 AND object_id = $3 AND status = 'DRAF'`,
            [primaryInspectorId, id, objectId]
          );
          const { rows: inspUserRows } = await db.query(
            `SELECT full_name, signer_title, signature_file_id FROM users WHERE id = $1`,
            [primaryInspectorId]
          );
          const inspUser = inspUserRows[0];
          if (inspUser) {
            await db.query(
              `UPDATE bap_documents
               SET inspector_signer_name = $1,
                   inspector_signer_title = $2,
                   inspector_signature_file_id = $3,
                   inspector_signed_at = CASE WHEN $3::uuid IS NOT NULL THEN COALESCE(inspector_signed_at, now()) ELSE NULL END,
                   updated_at = now()
               WHERE order_id = $4 AND object_id = $5 AND status = 'DRAF'`,
              [inspUser.full_name, inspUser.signer_title || 'Ahli K3 Spesialis', inspUser.signature_file_id || null, id, objectId]
            );
          }
          await ensureBapsForOrderUnits(db, { orderId: id, objectId });
          await db.query(
            `UPDATE inspection_activities
             SET inspector_id = $1,
                 planned_start_at = COALESCE($2::timestamptz, planned_start_at),
                 planned_end_at = COALESCE($3::timestamptz, planned_end_at),
                 status = CASE WHEN status IN ('BELUM_DIJADWALKAN', 'TERJADWAL') THEN 'DITUGASKAN' ELSE status END,
                 updated_at = now()
             WHERE order_id = $4 AND object_id = $5 AND status NOT IN ('SELESAI', 'DIBATALKAN')`,
            [primaryInspectorId, schedule?.start_at || null, schedule?.end_at || null, id, objectId]
          );

          if (removedInspectorIds[0]) {
            const prevId = removedInspectorIds[0];
            const { rows: stillUsed } = await db.query(
              `SELECT 1 FROM order_objects WHERE order_id = $1 AND object_id <> $2 AND inspector_id = $3
               UNION
               SELECT 1 FROM inspection_activities WHERE order_id = $1 AND object_id <> $2 AND inspector_id = $3 AND status <> 'DIBATALKAN'
               LIMIT 1`,
              [id, objectId, prevId]
            );
            if (!stillUsed[0]) {
              await db.query(
                `UPDATE assignments
                 SET status = 'DIBATALKAN', responded_at = now(), reject_reason = 'Diganti oleh pemberi tugas'
                 WHERE order_id = $1 AND inspector_id = $2 AND status IN ('MENUNGGU', 'DITERIMA')`,
                [id, prevId]
              );
              await createNotification(
                {
                  userId: prevId,
                  type: 'ASSIGNMENT_REASSIGNED',
                  title: `Perubahan Penugasan: ${order.order_no}`,
                  body: `Penugasan Anda pada Booking ${order.po_number || order.order_no} telah dialihkan kepada petugas lain oleh pemberi tugas.`,
                  link: '/app/orders'
                },
                db
              );
            }
          }
        } else {
          await db.query(
            `UPDATE order_objects
             SET inspector_id = CASE
                   WHEN inspector_id IS NULL OR inspector_id = ANY($3::uuid[]) THEN $1
                   ELSE inspector_id
                 END,
                 unit_status = CASE WHEN unit_status IN ('BELUM_DIJADWALKAN', 'TERJADWAL') THEN 'DITUGASKAN' ELSE unit_status END,
                 updated_at = now()
             WHERE order_id = $2`,
            [primaryInspectorId, id, removedInspectorIds]
          );
          await db.query(
            `UPDATE inspections
             SET inspector_id = $1, updated_at = now()
             WHERE order_id = $2 AND status = 'DRAF'
               AND (inspector_id IS NULL OR inspector_id = ANY($3::uuid[]))`,
            [primaryInspectorId, id, removedInspectorIds]
          );
          const { rows: inspUserRows } = await db.query(
            `SELECT full_name, signer_title, signature_file_id FROM users WHERE id = $1`,
            [primaryInspectorId]
          );
          const inspUser = inspUserRows[0];
          if (inspUser) {
            await db.query(
              `UPDATE bap_documents
               SET inspector_signer_name = $1,
                   inspector_signer_title = $2,
                   inspector_signature_file_id = $3,
                   inspector_signed_at = CASE WHEN $3::uuid IS NOT NULL THEN COALESCE(inspector_signed_at, now()) ELSE NULL END,
                   updated_at = now()
               WHERE order_id = $4 AND status = 'DRAF'
                 AND inspection_id IN (
                   SELECT id FROM inspections WHERE order_id = $4 AND inspector_id = $5
                 )`,
              [
                inspUser.full_name,
                inspUser.signer_title || 'Ahli K3 Spesialis',
                inspUser.signature_file_id || null,
                id,
                primaryInspectorId
              ]
            );
          }
          await db.query(
            `UPDATE inspection_activities
             SET inspector_id = CASE
                   WHEN inspector_id IS NULL OR inspector_id = ANY($5::uuid[]) THEN $1
                   ELSE inspector_id
                 END,
                 planned_start_at = COALESCE($2::timestamptz, planned_start_at),
                 planned_end_at = COALESCE($3::timestamptz, planned_end_at),
                 status = CASE WHEN status IN ('BELUM_DIJADWALKAN', 'TERJADWAL') THEN 'DITUGASKAN' ELSE status END,
                 updated_at = now()
             WHERE order_id = $4 AND status NOT IN ('SELESAI', 'DIBATALKAN')`,
            [primaryInspectorId, schedule?.start_at || null, schedule?.end_at || null, id, removedInspectorIds]
          );
        }

        if (order.status === 'TERJADWAL' || order.status === 'ORDER_BARU' || order.status === 'TERDAFTAR') {
          await db.query("UPDATE orders SET status = 'DITUGASKAN', updated_at = now() WHERE id = $1", [id]);
          await db.query(
            `INSERT INTO order_status_history (order_id, from_status, to_status, note, changed_by)
             VALUES ($1, $2, 'DITUGASKAN', 'Ahli K3 ditugaskan', $3)`,
            [id, order.status, req.user.id]
          );
        }

        await recordAudit(
          {
            userId: req.user.id,
            action: 'ORDER_ASSIGN_INSPECTORS',
            entity: 'orders',
            entityId: id,
            summary: { inspectorIds: uniqueInspectorIds, removedInspectorIds, objectId: objectId || null },
            ip: req.ip
          },
          db
        );

        return createdAssignments;
      });

      return res.status(201).json({ assignments: assigned });
    } catch (err) {
      return next(err);
    }
  }
);

// M2-05: Penugasan otomatis diterima Inspector tanpa konfirmasi; perubahan petugas hanya oleh pemberi tugas
router.post(
  '/:id/assignments/:assignmentId/respond',
  authorize('AHLI_K3', 'INSPECTOR'),
  async (_req, _res, next) =>
    next(
      new AppError(
        403,
        'ASSIGNMENT_CONFIRMATION_DISABLED',
        'Penugasan kepada Inspector bersifat otomatis diterima tanpa konfirmasi dan tidak dapat ditolak. Perubahan petugas hanya dapat dilakukan oleh pemberi tugas (Admin Kantor).'
      )
    )
);

router.patch(
  '/:id/status',
  authorize('ADMIN_SISTEM', 'ADMIN_KANTOR', 'MARKETING'),
  validate(statusUpdateSchema),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { status, note } = req.body;
      const trimmedNote = String(note || '').trim();

      if (req.user.role === 'MARKETING' && status !== 'DIBATALKAN') {
        throw new AppError(
          403,
          'FORBIDDEN',
          'Peran Marketing hanya dapat mengubah status Booking menjadi Dibatalkan.'
        );
      }

      if (status === 'DIBATALKAN' && trimmedNote.length < 5) {
        throw new AppError(
          400,
          'CANCEL_REASON_REQUIRED',
          'Alasan pembatalan Booking wajib diisi minimal 5 karakter.'
        );
      }

      const updated = await withTransaction(async (db) => {
        const { rows: curRows } = await db.query('SELECT * FROM orders WHERE id = $1 FOR UPDATE', [id]);
        const order = curRows[0];
        if (!order) throw new AppError(404, 'ORDER_NOT_FOUND', 'Order tidak ditemukan.');

        if (status === 'SELESAI') {
          const { rows: unitRows } = await db.query(
            `SELECT oo.unit_status, ${incompleteDocumentsSql} AS incomplete_documents
             FROM order_objects oo WHERE oo.order_id=$1`,
            [id]
          );
          const progress = computePoUnitProgress(unitRows);
          if (!progress.canCompletePo) {
            throw new AppError(
              400,
              'PO_UNITS_INCOMPLETE',
              'Booking belum dapat ditandai SELESAI karena masih ada unit alat yang belum menyelesaikan tahapan BAP dan penerbitan LHPP.'
            );
          }
        }

        const allowed = ALLOWED_TRANSITIONS[order.status] || [];
        if (!allowed.includes(status)) {
          throw new AppError(
            400,
            'INVALID_STATUS_TRANSITION',
            `Perubahan status dari ${order.status} ke ${status} tidak diizinkan oleh aturan alur kerja.`
          );
        }

        let affectedInspectorIds = [];
        if (status === 'DIBATALKAN') {
          const { rows: finalBap } = await db.query(
            `SELECT id FROM bap_documents WHERE order_id = $1 AND status = 'FINAL' LIMIT 1`,
            [id]
          );
          const { rows: finalLhpp } = await db.query(
            `SELECT l.id FROM lhpp_documents l
             JOIN inspections i ON i.id = l.inspection_id
             WHERE i.order_id = $1
               AND (l.ak3_approved_at IS NOT NULL OR l.status IN ('FINAL', 'TERBIT', 'DISAHKAN_AK3', 'MENUNGGU_DISTRIBUSI_ADMIN', 'DISTRIBUSI_PROSES', 'SELESAI_DISTRIBUSI', 'DIKIRIM_KLIEN'))
             LIMIT 1`,
            [id]
          );
          if (finalBap[0] || finalLhpp[0]) {
            throw new AppError(
              409,
              'ORDER_HAS_FINAL_DOCUMENTS',
              'Booking tidak dapat dibatalkan karena sudah memiliki BAP Final atau LHPP yang telah disahkan/terbit.'
            );
          }

          const { rows: inspRows } = await db.query(
            `SELECT DISTINCT inspector_id FROM (
               SELECT inspector_id FROM inspection_activities
               WHERE order_id = $1 AND inspector_id IS NOT NULL AND status <> 'DIBATALKAN'
               UNION
               SELECT iai.inspector_id FROM inspection_activity_inspectors iai
               JOIN inspection_activities ia ON ia.id = iai.activity_id
               WHERE ia.order_id = $1 AND ia.status <> 'DIBATALKAN'
               UNION
               SELECT inspector_id FROM assignments
               WHERE order_id = $1 AND inspector_id IS NOT NULL AND status IN ('MENUNGGU', 'DITERIMA')
               UNION
               SELECT inspector_id FROM order_objects
               WHERE order_id = $1 AND inspector_id IS NOT NULL AND unit_status <> 'DIBATALKAN'
             ) t`,
            [id]
          );
          affectedInspectorIds = inspRows.map((r) => r.inspector_id).filter(Boolean);
        }

        const effectiveNote = status === 'DIBATALKAN' ? trimmedNote : (note || null);

        const { rows } = await db.query(
          `UPDATE orders
           SET status = $1,
               cancel_reason = CASE WHEN $1 = 'DIBATALKAN' THEN $2 ELSE cancel_reason END,
               completed_at = CASE WHEN $1 = 'SELESAI' THEN now() ELSE completed_at END,
               updated_at = now()
           WHERE id = $3
           RETURNING *`,
          [status, effectiveNote, id]
        );

        if (status === 'DIBATALKAN') {
          await db.query(
            `UPDATE order_objects
             SET unit_status = 'DIBATALKAN', cancel_reason = COALESCE($2, cancel_reason), updated_at = now()
             WHERE order_id = $1 AND unit_status <> 'DIBATALKAN'`,
            [id, trimmedNote]
          );

          const { rows: activeActs } = await db.query(
            `SELECT id, status FROM inspection_activities
             WHERE order_id = $1 AND status NOT IN ('SELESAI', 'DIBATALKAN')`,
            [id]
          );
          if (activeActs.length > 0) {
            await db.query(
              `UPDATE inspection_activities
               SET status = 'DIBATALKAN', cancel_reason = $2, updated_at = now()
               WHERE order_id = $1 AND status NOT IN ('SELESAI', 'DIBATALKAN')`,
              [id, trimmedNote]
            );
            for (const act of activeActs) {
              await recordActivityHistory(db, {
                activityId: act.id,
                action: 'CANCELLED',
                fromStatus: act.status,
                toStatus: 'DIBATALKAN',
                note: trimmedNote,
                actorId: req.user.id
              });
            }
          }

          await db.query(
            `UPDATE assignments
             SET status = 'DIBATALKAN', reject_reason = $2, responded_at = now()
             WHERE order_id = $1 AND status IN ('MENUNGGU', 'DITERIMA')`,
            [id, trimmedNote]
          );
        }

        await db.query(
          `INSERT INTO order_status_history (order_id, from_status, to_status, note, changed_by)
           VALUES ($1, $2, $3, $4, $5)`,
          [id, order.status, status, effectiveNote, req.user.id]
        );

        await recordAudit(
          {
            userId: req.user.id,
            action: 'ORDER_STATUS_CHANGE',
            entity: 'orders',
            entityId: id,
            summary: { from: order.status, to: status, note: effectiveNote },
            ip: req.ip
          },
          db
        );

        if (status === 'DIBATALKAN') {
          const { rows: clientRows } = await db.query('SELECT name FROM clients WHERE id = $1', [order.client_id]);
          const clientName = clientRows[0]?.name || 'Klien';
          const bookingRef = order.po_number || order.order_no;
          const notifTitle = `Booking Dibatalkan: ${bookingRef}`;
          const notifBody = `Booking ${bookingRef} (${clientName}) dibatalkan. Alasan: ${trimmedNote}. Jadwal pemeriksaan terkait telah dibatalkan.`;
          const notifLink = `/app/orders?orderId=${id}`;
          const notifiedIds = new Set([req.user.id]);

          for (const inspectorId of affectedInspectorIds) {
            if (notifiedIds.has(inspectorId)) continue;
            notifiedIds.add(inspectorId);
            await createNotification(
              {
                userId: inspectorId,
                type: 'ORDER_CANCELLED',
                title: notifTitle,
                body: notifBody,
                link: notifLink
              },
              db
            );
          }

          const targetRoles = ['ADMIN_KANTOR', 'PIMPINAN', 'MANAGER'];
          if (req.user.role !== 'MARKETING') {
            targetRoles.push('MARKETING');
          }
          const { rows: roleUsers } = await db.query(
            `SELECT id FROM users WHERE role = ANY($1::text[]) AND is_active = true`,
            [targetRoles]
          );
          for (const u of roleUsers) {
            if (notifiedIds.has(u.id)) continue;
            notifiedIds.add(u.id);
            await createNotification(
              {
                userId: u.id,
                type: 'ORDER_CANCELLED',
                title: notifTitle,
                body: notifBody,
                link: notifLink
              },
              db
            );
          }
        }

        return rows[0];
      });

      return res.json({ order: updated });
    } catch (err) {
      return next(err);
    }
  }
);

// M2-08: Surat tugas digital PDF
router.get('/:id/assignment-letter.pdf', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (['AHLI_K3', 'INSPECTOR'].includes(req.user.role)) {
      const { rows: own } = await query(
        `SELECT 1 FROM assignments WHERE order_id = $1 AND inspector_id = $2 AND status IN ('MENUNGGU', 'DITERIMA')
         UNION SELECT 1 FROM inspection_activities WHERE order_id = $1 AND inspector_id = $2 AND status <> 'DIBATALKAN'
         UNION SELECT 1 FROM inspection_activity_inspectors iai
               JOIN inspection_activities ia ON ia.id = iai.activity_id
               WHERE ia.order_id = $1 AND iai.inspector_id = $2 AND ia.status <> 'DIBATALKAN'
         UNION SELECT 1 FROM order_objects WHERE order_id = $1 AND inspector_id = $2
         LIMIT 1`,
        [id, req.user.id]
      );
      if (!own[0]) throw new AppError(403, 'FORBIDDEN', 'Akses ditolak.');
    }

    const { rows } = await query(
      `SELECT o.*, c.name AS client_name, c.address AS client_address,
              cl.name AS location_name, cl.address AS location_address,
              COALESCE(r.name, cl.city) AS location_city,
              CASE p.id WHEN '31' THEN 'DKI Jakarta'
                        WHEN '32' THEN 'Jawa Barat'
                        WHEN '36' THEN 'Banten'
                        ELSE p.name END AS location_province,
              cc.name AS contact_name, cc.phone AS contact_phone, cc.position AS contact_position,
              s.start_at, s.end_at, s.notes AS schedule_notes
       FROM orders o
       JOIN clients c ON c.id = o.client_id
       LEFT JOIN client_locations cl ON cl.id = o.location_id
       LEFT JOIN indonesia_provinces p ON p.id = cl.province_id
       LEFT JOIN indonesia_regencies r ON r.id = cl.regency_id
       LEFT JOIN client_contacts cc ON cc.id = o.contact_id
       LEFT JOIN schedules s ON s.order_id = o.id
       WHERE o.id = $1`,
      [id]
    );
    if (!rows[0]) throw new AppError(404, 'ORDER_NOT_FOUND', 'Order tidak ditemukan.');
    const order = rows[0];

    const [assignmentsRes, objectsRes, schedWindowRes, managerRes, settings] = await Promise.all([
      query(
        `WITH order_inspectors AS (
           SELECT a.inspector_id, a.status::text AS assign_status, a.created_at
           FROM assignments a
           WHERE a.order_id = $1 AND a.status IN ('MENUNGGU', 'DITERIMA')
           UNION ALL
           SELECT act.inspector_id, 'DITUGASKAN'::text AS assign_status, act.created_at
           FROM inspection_activities act
           WHERE act.order_id = $1 AND act.inspector_id IS NOT NULL AND act.status <> 'DIBATALKAN'
           UNION ALL
           SELECT iai.inspector_id, 'DITUGASKAN'::text AS assign_status, iai.created_at
           FROM inspection_activity_inspectors iai
           JOIN inspection_activities act ON act.id = iai.activity_id
           WHERE act.order_id = $1 AND act.status <> 'DIBATALKAN'
           UNION ALL
           SELECT oo.inspector_id, 'DITUGASKAN'::text AS assign_status, oo.updated_at AS created_at
           FROM order_objects oo
           WHERE oo.order_id = $1 AND oo.inspector_id IS NOT NULL
         ),
         dedup AS (
           SELECT DISTINCT ON (inspector_id) inspector_id, assign_status
           FROM order_inspectors
           ORDER BY inspector_id,
                    CASE assign_status WHEN 'DITERIMA' THEN 1 WHEN 'MENUNGGU' THEN 2 ELSE 3 END,
                    created_at ASC
         )
         SELECT d.inspector_id, d.assign_status AS status,
                u.full_name, u.email, u.phone, u.signer_title
         FROM dedup d
         JOIN users u ON u.id = d.inspector_id
         ORDER BY u.full_name ASC`,
        [id]
      ),
      query(
        `SELECT DISTINCT ON (oo.id)
                oo.id AS order_object_id, oo.unit_status, oo.proposed_date, oo.unit_notes,
                t.name,
                COALESCE(NULLIF(NULLIF(btrim(i_sn.general_data->>'serial_number'), ''), '-'), t.serial_number) AS serial_number,
                t.brand, t.model, t.manufacturer,
                t.manufacture_year, t.capacity, t.capacity_unit, t.install_location,
                oc.code AS category_code, oc.name AS category_name,
                eq.name AS equipment_type_name, sub.name AS equipment_subtype_name,
                COALESCE(itype.name, act.inspection_type_code, oo.inspection_type_code) AS inspection_type_name,
                act.planned_start_at, act.planned_end_at,
                u_unit.full_name AS unit_inspector_name
         FROM order_objects oo
         JOIN test_objects t ON t.id = oo.object_id
         JOIN object_categories oc ON oc.id = t.category_id
         LEFT JOIN equipment_types eq ON eq.id = COALESCE(t.equipment_name_id, t.equipment_type_id)
         LEFT JOIN equipment_types sub ON sub.id = t.equipment_subtype_id
         LEFT JOIN inspection_activities act ON act.order_object_id = oo.id AND act.status <> 'DIBATALKAN'
         LEFT JOIN LATERAL (
           SELECT general_data FROM inspections i
           WHERE i.order_id = oo.order_id AND i.object_id = oo.object_id
           ORDER BY i.updated_at DESC, i.created_at DESC
           LIMIT 1
         ) i_sn ON true
         LEFT JOIN inspection_types itype ON itype.code = COALESCE(act.inspection_type_code, oo.inspection_type_code)
         LEFT JOIN users u_unit ON u_unit.id = COALESCE(act.inspector_id, oo.inspector_id)
         WHERE oo.order_id = $1 AND oo.unit_status <> 'DIBATALKAN'
         ORDER BY oo.id, act.sequence_no ASC NULLS LAST`,
        [id]
      ),
      query(
        `SELECT MIN(COALESCE(planned_start_at, (planned_date + COALESCE(planned_start_time, TIME '08:00')) AT TIME ZONE 'Asia/Jakarta')) AS min_start,
                MAX(COALESCE(planned_end_at, (COALESCE(planned_end_date, planned_date) + TIME '17:00') AT TIME ZONE 'Asia/Jakarta')) AS max_end
         FROM inspection_activities
         WHERE order_id = $1 AND status <> 'DIBATALKAN'
           AND (planned_start_at IS NOT NULL OR planned_date IS NOT NULL)`,
        [id]
      ),
      query(
        `SELECT id, full_name
         FROM users
         WHERE role IN ('MANAGER', 'PIMPINAN') AND is_active = true
         ORDER BY created_at ASC, id ASC
         LIMIT 1`
      ),
      getAllSystemSettings().catch(() => ({}))
    ]);

    const activeManager = managerRes.rows[0];
    if (!activeManager || !String(activeManager.full_name || '').trim()) {
      throw new AppError(
        422,
        'ACTIVE_MANAGER_REQUIRED',
        'Tidak ditemukan akun Manager aktif sebagai penandatangan Surat Tugas. Aktifkan minimal satu akun Manager terlebih dahulu.'
      );
    }

    const effectiveStart = order.start_at || schedWindowRes.rows[0]?.min_start || order.requested_date;
    const effectiveEnd = order.end_at || schedWindowRes.rows[0]?.max_end || null;
    const counterMatch = String(order.order_no || '').match(/(\d+)\s*$/);
    const seqCounter = counterMatch ? Number(counterMatch[1]) : 1;
    const refDate = effectiveStart || order.po_date || order.created_at || new Date();
    const assignmentLetterNo = await formatDocumentNumber('assignment', {
      counter: seqCounter,
      date: refDate
    }).catch(() => `ST-${order.order_no}`);

    const pdfBuffer = await generateAssignmentLetterPdfBuffer({
      ...order,
      start_at: effectiveStart,
      end_at: effectiveEnd,
      assignment_letter_no: assignmentLetterNo,
      signatory_title: 'GENERAL MANAGER',
      signatory_name: activeManager.full_name.trim(),
      template_config: settings?.document_templates?.surat_tugas || null,
      assignments: assignmentsRes.rows,
      objects: objectsRes.rows
    });

    const assignmentFilename = `Surat-Tugas-${String(order.order_no || order.id)
      .replace(/[^a-zA-Z0-9._-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 120)}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${assignmentFilename}"`
    );
    return res.send(pdfBuffer);
  } catch (err) {
    return next(err);
  }
});

router.get('/:id/bast.pdf', authorize('ADMIN_SISTEM','ADMIN_KANTOR','PIMPINAN','MANAGER','MARKETING'), async (req, res, next) => {
  try {
    const { id } = req.params;
    const orderRes = await query(
      `SELECT o.*, c.name AS client_name, c.address AS client_address,
              coalesce(ct.name, '') AS contact_name,
              coalesce(ct.phone, '') AS contact_phone
       FROM orders o
       JOIN clients c ON c.id = o.client_id
       LEFT JOIN LATERAL (
         SELECT name, phone
         FROM client_contacts
         WHERE client_id = c.id
         ORDER BY is_primary DESC NULLS LAST, created_at ASC
         LIMIT 1
       ) ct ON true
       WHERE o.id = $1`,
      [id]
    );

    if (!orderRes.rows.length) {
      throw new AppError(404, 'ORDER_NOT_FOUND', 'Booking tidak ditemukan.');
    }
    const order = orderRes.rows[0];

    const unitRows = await listBastUnits(id);
    const counterMatch = String(order.order_no || '').match(/(\d+)\s*$/);
    const seqCounter = counterMatch ? Number(counterMatch[1]) : 1;
    const bastNo = await formatDocumentNumber('bast', {
      counter: seqCounter,
      date: order.po_date || order.created_at || new Date()
    }).catch(() => undefined);

    const bastBuffer = await generateBastPdfBuffer({
      id: order.id,
      bast_no: bastNo,
      order_no: order.order_no,
      po_number: order.po_number,
      client_name: order.client_name,
      client_address: order.client_address,
      recipient_name: order.contact_name || order.client_name,
      contact_name: order.contact_name,
      dispatched_by_name: req.user?.fullName || 'Admin Operasional PT Upaya Riksa Daya',
      items: unitRows
    });

    const filename = `BAST-${String(order.po_number || order.order_no || order.id)
      .replace(/[^a-zA-Z0-9._-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 120)}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
    return res.send(bastBuffer);
  } catch (err) {
    return next(err);
  }
});

// ============================================================================
// AKTIVITAS PEMERIKSAAN MANDIRI
// Satu PO dapat memiliki banyak unit, banyak jenis pemeriksaan, dan banyak
// jadwal. Setiap aktivitas berjalan dengan status dan persetujuan sendiri.
// ============================================================================

router.get('/:id/activities', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (['AHLI_K3', 'INSPECTOR'].includes(req.user.role)) {
      const { rows: own } = await query(
        `SELECT 1 FROM inspection_activities WHERE order_id = $1 AND inspector_id = $2 AND status <> 'DIBATALKAN'
         UNION SELECT 1 FROM inspection_activity_inspectors iai
               JOIN inspection_activities ia ON ia.id = iai.activity_id
               WHERE ia.order_id = $1 AND iai.inspector_id = $2 AND ia.status <> 'DIBATALKAN'
         UNION SELECT 1 FROM assignments WHERE order_id = $1 AND inspector_id = $2 AND status IN ('MENUNGGU', 'DITERIMA')
         LIMIT 1`,
        [id, req.user.id]
      );
      if (!own[0]) throw new AppError(403, 'FORBIDDEN', 'Booking ini tidak ditugaskan kepada Anda.');
    }
    const activities = await listOrderActivities(query, id);
    return res.json({ activities });
  } catch (err) {
    return next(err);
  }
});

router.get(
  '/:id/activity-history',
  authorize('ADMIN_SISTEM', 'ADMIN_KANTOR', 'MARKETING', 'AHLI_K3', 'INSPECTOR', 'PIMPINAN'),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      if (['AHLI_K3', 'INSPECTOR'].includes(req.user.role)) {
        const { rows: own } = await query(
          `SELECT 1 FROM inspection_activities
           WHERE order_id = $1 AND inspector_id = $2 AND status <> 'DIBATALKAN'
           LIMIT 1`,
          [id, req.user.id]
        );
        if (!own[0]) {
          throw new AppError(403, 'FORBIDDEN', 'Riwayat ini bukan bagian dari penugasan Anda.');
        }
      }

      const { rows: orderRows } = await query('SELECT id FROM orders WHERE id = $1', [id]);
      if (!orderRows[0]) throw new AppError(404, 'ORDER_NOT_FOUND', 'Booking tidak ditemukan.');

      const params = [id];
      let inspectorFilter = '';
      if (['AHLI_K3', 'INSPECTOR'].includes(req.user.role)) {
        params.push(req.user.id);
        inspectorFilter = `AND ia.inspector_id = $${params.length}`;
      }
      const { rows } = await query(
        `SELECT h.id, h.activity_id, h.action, h.from_status, h.to_status,
                h.schedule_status, h.note, h.snapshot, h.created_at,
                actor.full_name AS actor_name,
                object.name AS object_name,
                COALESCE(NULLIF(NULLIF(btrim(i_sn.general_data->>'serial_number'), ''), '-'), object.serial_number) AS serial_number,
                it.name AS inspection_type_name
         FROM inspection_activity_history h
         JOIN inspection_activities ia ON ia.id = h.activity_id
         JOIN test_objects object ON object.id = ia.object_id
         JOIN inspection_types it ON it.code = ia.inspection_type_code
         LEFT JOIN LATERAL (
           SELECT general_data FROM inspections i
           WHERE i.order_id = ia.order_id AND i.object_id = ia.object_id
           ORDER BY i.updated_at DESC, i.created_at DESC
           LIMIT 1
         ) i_sn ON true
         LEFT JOIN users actor ON actor.id = h.actor_id
         WHERE ia.order_id = $1 ${inspectorFilter}
         ORDER BY h.created_at DESC, h.id DESC`,
        params
      );
      return res.json({ items: rows });
    } catch (err) {
      return next(err);
    }
  }
);

// Penjadwalan & penugasan tim massal untuk banyak unit dalam satu Booking.
router.post(
  '/:id/activities/batch',
  authorize('ADMIN_SISTEM', 'MARKETING'),
  validate(batchActivityScheduleSchema),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const b = req.body;
      const uniqueObjectIds = [...new Set(b.objectIds)];
      const uniqueInspectorIds = [...new Set((b.inspectorIds || []).filter(Boolean))];
      const plannedDate = toIsoDateOnly(b.plannedDate);
      const plannedEndDate = plannedDate ? (toIsoDateOnly(b.plannedEndDate) || null) : null;
      const plannedStartTime = plannedDate && b.plannedStartTime ? String(b.plannedStartTime).slice(0, 5) : null;
      const confirmationStatus = b.confirmationStatus || 'CONFIRMED';

      if (uniqueInspectorIds.length > 0 && !plannedDate) {
        throw new AppError(
          409,
          'SCHEDULE_REQUIRED',
          'Tanggal pemeriksaan wajib ditetapkan sebelum penugasan Inspector.'
        );
      }
      if (plannedDate && plannedEndDate && plannedEndDate < plannedDate) {
        throw new AppError(400, 'INVALID_DATE_RANGE', 'Tanggal selesai tidak boleh sebelum tanggal mulai.');
      }

      const result = await withTransaction(async (db) => {
        const { rows: ordRows } = await db.query('SELECT * FROM orders WHERE id = $1 FOR UPDATE', [id]);
        const order = ordRows[0];
        if (!order) throw new AppError(404, 'ORDER_NOT_FOUND', 'Booking tidak ditemukan.');
        if (['SELESAI', 'DIBATALKAN'].includes(order.status)) {
          throw new AppError(
            400,
            'ORDER_CLOSED',
            'Booking yang sudah selesai atau dibatalkan tidak dapat dijadwalkan.'
          );
        }

        if (plannedDate) {
          assertScheduleWithinPoValidity(order, plannedDate, plannedEndDate || plannedDate);
        }

        const { rows: unitRows } = await db.query(
          `SELECT oo.id AS order_object_id, oo.object_id, oo.unit_status, oo.inspection_type_code AS unit_type_code,
                  t.name AS object_name, t.category_id, t.inspection_type_code AS object_type_code
           FROM order_objects oo
           JOIN test_objects t ON t.id = oo.object_id
           WHERE oo.order_id = $1 AND oo.object_id = ANY($2::uuid[])`,
          [id, uniqueObjectIds]
        );
        if (unitRows.length !== uniqueObjectIds.length) {
          throw new AppError(
            400,
            'INVALID_ORDER_OBJECTS',
            'Sebagian unit yang dipilih tidak terdaftar pada Booking ini.'
          );
        }

        const resolvedInspectors = [];
        for (const inspId of uniqueInspectorIds) {
          const insp = await resolveActivityInspector(db, inspId);
          resolvedInspectors.push(insp);
          if (plannedDate && plannedStartTime) {
            const conflicts = await findInspectorScheduleConflicts(db, {
              inspectorId: inspId,
              plannedDate,
              plannedEndDate: plannedEndDate || plannedDate,
              plannedStartTime,
              excludeOrderId: id
            });
            if (conflicts[0]) {
              throw new AppError(
                409,
                'SCHEDULE_CONFLICT',
                `Jadwal bentrok: ${insp.full_name} sudah memiliki jadwal pada ${conflicts[0].order_no} di waktu yang sama.`,
                { conflicts }
              );
            }
          }
        }

        const defaultTypeCode = normalizeInspectionTypeCode(
          b.inspectionTypeCode || order.inspection_type_code || order.service_type,
          'BERKALA'
        );
        if (b.inspectionTypeCode) {
          const { rows: typeRows } = await db.query(
            'SELECT code FROM inspection_types WHERE code = $1 AND is_active = true',
            [defaultTypeCode]
          );
          if (!typeRows[0]) {
            throw new AppError(400, 'INVALID_INSPECTION_TYPE', 'Jenis pemeriksaan tidak valid atau tidak aktif.');
          }
        }

        const primaryInspector = resolvedInspectors.length === 1 ? resolvedInspectors[0] : null;
        const plannedStartAt =
          plannedDate && plannedStartTime ? new Date(`${plannedDate}T${plannedStartTime}:00+07:00`) : null;
        const nextScheduleStatus = plannedDate ? 'DISETUJUI' : 'BELUM_DIUSULKAN';
        const nextStatus = !plannedDate
          ? 'BELUM_DIJADWALKAN'
          : resolvedInspectors.length > 0
            ? 'DITUGASKAN'
            : 'TERJADWAL';

        const skipped = [];
        let updatedCount = 0;

        for (const unit of unitRows) {
          if (['SELESAI', 'DIBATALKAN'].includes(unit.unit_status)) {
            skipped.push({
              objectId: unit.object_id,
              name: unit.object_name,
              reason: unit.unit_status === 'SELESAI' ? 'Unit sudah selesai' : 'Unit dibatalkan'
            });
            continue;
          }

          const { rows: activeActs } = await db.query(
            `SELECT ia.*,
                    ${fieldWorkStartedSql} AS field_work_started
             FROM inspection_activities ia
             WHERE ia.order_object_id = $1
               AND ia.status NOT IN ('SELESAI', 'DIBATALKAN')
               AND ($2::text IS NULL OR ia.inspection_type_code = $2::text)
             ORDER BY ia.sequence_no DESC, ia.created_at DESC
             LIMIT 1 FOR UPDATE OF ia`,
            [unit.order_object_id, b.inspectionTypeCode ? defaultTypeCode : null]
          );
          const existingAct = activeActs[0] || null;

          if (existingAct?.field_work_started) {
            skipped.push({
              objectId: unit.object_id,
              name: unit.object_name,
              reason: 'Pemeriksaan sudah berjalan atau terkirim'
            });
            continue;
          }

          const { rows: unitNonDraft } = await db.query(
            `SELECT 1 FROM inspections
             WHERE order_id = $1 AND object_id = $2 AND status <> 'DRAF'
               AND ($3::uuid IS NULL OR activity_id = $3::uuid OR activity_id IS NULL)
             LIMIT 1`,
            [id, unit.object_id, existingAct?.id || null]
          );
          if (unitNonDraft[0]) {
            skipped.push({
              objectId: unit.object_id,
              name: unit.object_name,
              reason: 'Pemeriksaan sudah terkirim'
            });
            continue;
          }

          let activity;
          if (existingAct) {
            const { rows: upd } = await db.query(
              `UPDATE inspection_activities
               SET planned_date = $1::date,
                   planned_end_date = $2::date,
                   planned_start_time = $3::time,
                   planned_start_at = $4::timestamptz,
                   planned_end_at = NULL,
                   schedule_status = $5,
                   confirmation_status = $6,
                   inspector_id = $7,
                   status = $8,
                   notes = COALESCE($9, notes),
                   proposed_by = CASE WHEN $1::date IS NOT NULL THEN $10 ELSE proposed_by END,
                   proposed_at = CASE WHEN $1::date IS NOT NULL THEN now() ELSE proposed_at END,
                   approved_by = CASE WHEN $1::date IS NOT NULL THEN $10 ELSE approved_by END,
                   approved_at = CASE WHEN $1::date IS NOT NULL THEN now() ELSE approved_at END,
                   updated_at = now()
               WHERE id = $11
               RETURNING *, planned_date::text AS planned_date, planned_end_date::text AS planned_end_date`,
              [
                plannedDate,
                plannedEndDate,
                plannedStartTime,
                plannedStartAt,
                nextScheduleStatus,
                confirmationStatus,
                primaryInspector?.id || null,
                nextStatus,
                b.notes !== undefined ? (b.notes || null) : null,
                req.user.id,
                existingAct.id
              ]
            );
            activity = upd[0];
          } else {
            const { rows: seqRows } = await db.query(
              'SELECT COALESCE(MAX(sequence_no), 0) + 1 AS next FROM inspection_activities WHERE order_object_id = $1',
              [unit.order_object_id]
            );
            const unitTypeCode = normalizeInspectionTypeCode(
              b.inspectionTypeCode || unit.unit_type_code || unit.object_type_code || defaultTypeCode,
              defaultTypeCode
            );
            const { rows: ins } = await db.query(
              `INSERT INTO inspection_activities
                 (order_id, order_object_id, object_id, inspection_type_code, sequence_no,
                  planned_start_at, planned_end_at, planned_date, planned_end_date, planned_start_time,
                  schedule_status, confirmation_status, proposed_by, proposed_at,
                  approved_by, approved_at, inspector_id, status, notes, created_by)
               VALUES ($1,$2,$3,$4,$5,$6,NULL,$7::date,$8::date,$9::time,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)
               RETURNING *, planned_date::text AS planned_date, planned_end_date::text AS planned_end_date`,
              [
                id,
                unit.order_object_id,
                unit.object_id,
                unitTypeCode,
                seqRows[0].next,
                plannedStartAt,
                plannedDate,
                plannedEndDate,
                plannedStartTime,
                nextScheduleStatus,
                confirmationStatus,
                plannedDate ? req.user.id : null,
                plannedDate ? new Date() : null,
                plannedDate ? req.user.id : null,
                plannedDate ? new Date() : null,
                primaryInspector?.id || null,
                nextStatus,
                b.notes || null,
                req.user.id
              ]
            );
            activity = ins[0];
          }

          await replaceActivityTeamInspectors(db, {
            activityId: activity.id,
            inspectorIds: uniqueInspectorIds,
            actorId: req.user.id
          });

          await db.query(
            `UPDATE order_objects SET inspector_id = $1, updated_at = now()
             WHERE order_id = $2 AND object_id = $3`,
            [primaryInspector?.id || null, id, unit.object_id]
          );

          if (primaryInspector) {
            await db.query(
              `UPDATE inspections
               SET inspector_id = $1, updated_at = now()
               WHERE (activity_id = $2 OR (order_id = $3 AND object_id = $4 AND activity_id IS NULL))
                 AND status = 'DRAF'`,
              [primaryInspector.id, activity.id, id, unit.object_id]
            );
            await db.query(
              `UPDATE bap_documents
               SET inspector_signer_name = $1,
                   inspector_signer_title = $2,
                   inspector_signature_file_id = $3,
                   inspector_signed_at = CASE WHEN $3::uuid IS NOT NULL THEN COALESCE(inspector_signed_at, now()) ELSE NULL END,
                   updated_at = now()
               WHERE order_id = $4 AND object_id = $5 AND status = 'DRAF'`,
              [
                primaryInspector.full_name,
                primaryInspector.signer_title || 'Ahli K3 Spesialis',
                primaryInspector.signature_file_id || null,
                id,
                unit.object_id
              ]
            );
            await ensureBapsForOrderUnits(db, { orderId: id, objectId: unit.object_id });
          }

          await recordActivityHistory(db, {
            activityId: activity.id,
            action: 'BATCH_SCHEDULED',
            fromStatus: existingAct?.status || null,
            toStatus: activity.status,
            scheduleStatus: activity.schedule_status,
            note: b.reason?.trim() || `Penjadwalan massal (${uniqueObjectIds.length} unit)`,
            snapshot: {
              plannedDate,
              plannedEndDate,
              plannedStartTime,
              confirmationStatus,
              inspectorIds: uniqueInspectorIds
            },
            actorId: req.user.id
          });

          await syncUnitStatusFromActivities(db, {
            orderId: id,
            objectId: unit.object_id,
            actorId: req.user.id
          });
          updatedCount += 1;
        }

        if (updatedCount === 0 && skipped.length > 0) {
          throw new AppError(
            409,
            'NO_ELIGIBLE_UNITS',
            'Tidak ada unit yang dapat dijadwalkan ulang karena sudah berjalan, selesai, atau dibatalkan.',
            { skipped }
          );
        }

        const orderLabel = order.po_number || order.order_no;
        await reconcileOrderAssignments(db, {
          orderId: id,
          actorId: req.user.id,
          orderLabel
        });

        const dateLabel = plannedDate
          ? plannedEndDate && plannedEndDate !== plannedDate
            ? `${plannedDate} s/d ${plannedEndDate}`
            : plannedDate
          : 'belum ditentukan';
        for (const insp of resolvedInspectors) {
          await createNotification(
            {
              userId: insp.id,
              type: 'ASSIGNMENT_NEW',
              title: `Penugasan Baru: ${orderLabel} (${updatedCount} unit)`,
              body: `Anda ditugaskan pada ${updatedCount} unit pemeriksaan untuk ${orderLabel} (${dateLabel}${plannedStartTime ? ` pukul ${plannedStartTime}` : ''}).`,
              link: '/app/schedule'
            },
            db
          );
        }

        await recordAudit(
          {
            userId: req.user.id,
            action: 'ORDER_ACTIVITY_BATCH_SCHEDULE',
            entity: 'orders',
            entityId: id,
            summary: {
              updatedCount,
              skippedCount: skipped.length,
              plannedDate,
              plannedEndDate,
              plannedStartTime,
              confirmationStatus,
              inspectorIds: uniqueInspectorIds
            },
            ip: req.ip
          },
          db
        );

        const activities = await listOrderActivities(db, id);
        return { activities, updatedCount, skippedCount: skipped.length, skipped };
      });

      return res.json(result);
    } catch (err) {
      return next(err);
    }
  }
);

// Tambah aktivitas pemeriksaan (jenis pemeriksaan + jadwal) pada unit dalam Booking.
router.post(
  '/:id/activities',
  authorize('ADMIN_SISTEM', 'MARKETING'),
  validate(activityCreateSchema),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const b = req.body;

      const created = await withTransaction(async (db) => {
        const { rows: ordRows } = await db.query('SELECT * FROM orders WHERE id = $1 FOR UPDATE', [id]);
        const order = ordRows[0];
        if (!order) throw new AppError(404, 'ORDER_NOT_FOUND', 'Booking tidak ditemukan.');
        if (['SELESAI', 'DIBATALKAN'].includes(order.status)) {
          throw new AppError(400, 'ORDER_CLOSED', 'Booking yang sudah selesai atau dibatalkan tidak dapat ditambah aktivitas.');
        }

        const { rows: unitRows } = await db.query(
          `SELECT oo.*, t.category_id
           FROM order_objects oo JOIN test_objects t ON t.id = oo.object_id
           WHERE oo.order_id = $1 AND oo.object_id = $2`,
          [id, b.objectId]
        );
        const unit = unitRows[0];
        if (!unit) throw new AppError(404, 'UNIT_NOT_FOUND', 'Unit alat tidak terdaftar pada Booking ini.');
        if (unit.unit_status === 'DIBATALKAN') {
          throw new AppError(400, 'UNIT_CANCELLED', 'Unit yang dibatalkan tidak dapat dijadwalkan ulang.');
        }

        const { rows: typeRows } = await db.query(
          'SELECT code, name FROM inspection_types WHERE code = $1 AND is_active = true',
          [b.inspectionTypeCode]
        );
        if (!typeRows[0]) {
          throw new AppError(400, 'INVALID_INSPECTION_TYPE', 'Jenis pemeriksaan tidak valid atau tidak aktif.');
        }

        const { rows: dupRows } = await db.query(
          `SELECT id, status FROM inspection_activities
           WHERE order_object_id = $1 AND inspection_type_code = $2
             AND status NOT IN ('SELESAI', 'DIBATALKAN')`,
          [unit.id, b.inspectionTypeCode]
        );
        if (dupRows[0]) {
          throw new AppError(
            409,
            'DUPLICATE_ACTIVITY',
            `Unit ini masih memiliki aktivitas ${typeRows[0].name} yang belum selesai. Tambahkan jadwal baru pada aktivitas tersebut atau selesaikan aktivitas berjalan.`
          );
        }

        const hasSchedule = Boolean(b.plannedDate || b.plannedStartAt || b.plannedEndAt);
        const plannedDate = toIsoDateOnly(b.plannedDate);
        const plannedEndDate = plannedDate ? (toIsoDateOnly(b.plannedEndDate) || null) : null;
        const confirmationStatus = b.confirmationStatus || 'CONFIRMED';
        const requestedInspectorIds = [...new Set([
          ...(Array.isArray(b.inspectorIds) ? b.inspectorIds : []),
          ...(b.inspectorId ? [b.inspectorId] : [])
        ].filter(Boolean))];
        const singleInspectorId = requestedInspectorIds.length === 1 ? requestedInspectorIds[0] : null;
        const plannedStartAt = b.plannedStartAt ||
          (plannedDate && b.plannedStartTime
            ? new Date(`${plannedDate}T${b.plannedStartTime}:00+07:00`)
            : null);
        const plannedEndAt = b.plannedEndAt || null;
        if (hasSchedule) {
          assertScheduleWithinPoValidity(order, plannedDate || plannedStartAt, plannedEndDate || plannedDate || plannedEndAt);
        }

        if (requestedInspectorIds.length > 0 && !['ADMIN_SISTEM', 'MARKETING'].includes(req.user.role)) {
          throw new AppError(403, 'FORBIDDEN', 'Penugasan Inspector dilakukan oleh Marketing atau Admin Sistem.');
        }
        if (requestedInspectorIds.length > 0 && !hasSchedule) {
          throw new AppError(409, 'SCHEDULE_REQUIRED', 'Tanggal aktivitas wajib ditetapkan sebelum penugasan Inspector.');
        }
        for (const inspId of requestedInspectorIds) {
          await resolveActivityInspector(db, inspId, {
            categoryId: unit.category_id,
            scheduleDate: hasSchedule ? plannedDate || plannedStartAt : null
          });
          if (hasSchedule) {
            const conflicts = await findInspectorScheduleConflicts(db, {
              inspectorId: inspId,
              startAt: plannedStartAt,
              endAt: plannedEndAt,
              plannedDate,
              plannedEndDate: plannedEndDate || plannedDate,
              plannedStartTime: b.plannedStartTime || null
            });
            if (conflicts.length) {
              throw new AppError(409, 'INSPECTOR_SCHEDULE_CONFLICT', 'Inspector sudah memiliki jadwal yang bertabrakan pada waktu tersebut.', { conflicts });
            }
          }
        }

        const { rows: seqRows } = await db.query(
          'SELECT COALESCE(MAX(sequence_no), 0) + 1 AS next FROM inspection_activities WHERE order_object_id = $1',
          [unit.id]
        );

        const activityStatus = hasSchedule ? 'TERJADWAL' : 'BELUM_DIJADWALKAN';
        const scheduleStatus = hasSchedule ? 'DISETUJUI' : 'BELUM_DIUSULKAN';

        const { rows } = await db.query(
          `INSERT INTO inspection_activities
             (order_id, order_object_id, object_id, inspection_type_code, sequence_no,
              planned_start_at, planned_end_at, planned_date, planned_end_date, planned_start_time,
              schedule_status, confirmation_status, proposed_by, proposed_at,
              approved_by, approved_at, inspector_id, status, notes, created_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7,
                   COALESCE($8::date, ($6::timestamptz AT TIME ZONE 'Asia/Jakarta')::date),
                   $9::date,
                   COALESCE($10::time, ($6::timestamptz AT TIME ZONE 'Asia/Jakarta')::time),
                   $11,$12,$13,$14,$15,$16,$17,$18,$19,$20)
           RETURNING *`,
          [
            id,
            unit.id,
            b.objectId,
            b.inspectionTypeCode,
            seqRows[0].next,
            plannedStartAt,
            plannedEndAt,
            plannedDate,
            plannedEndDate,
            b.plannedStartTime || null,
            scheduleStatus,
            confirmationStatus,
            hasSchedule ? req.user.id : null,
            hasSchedule ? new Date() : null,
            hasSchedule ? req.user.id : null,
            hasSchedule ? new Date() : null,
            singleInspectorId,
            requestedInspectorIds.length > 0 ? 'DITUGASKAN' : activityStatus,
            b.notes || null,
            req.user.id
          ]
        );
        const activity = rows[0];

        if (requestedInspectorIds.length > 0) {
          await replaceActivityTeamInspectors(db, {
            activityId: activity.id,
            inspectorIds: requestedInspectorIds,
            actorId: req.user.id
          });
        }

        await recordActivityHistory(db, {
          activityId: activity.id,
          action: 'CREATED',
          toStatus: activity.status,
          scheduleStatus: activity.schedule_status,
          note: `Aktivitas ${typeRows[0].name} ditambahkan ke Booking`,
          snapshot: { inspectionTypeCode: b.inspectionTypeCode, objectId: b.objectId },
          actorId: req.user.id
        });

        if (hasSchedule) {
          await recordActivityHistory(db, {
            activityId: activity.id,
            action: 'SCHEDULE_ASSIGNED',
            toStatus: activity.status,
            scheduleStatus: 'DISETUJUI',
            note: 'Jadwal ditetapkan oleh Marketing/Admin',
            snapshot: { date: activity.planned_date, endDate: activity.planned_end_date, startTime: activity.planned_start_time },
            actorId: req.user.id
          });
        }

        if (requestedInspectorIds.length > 0) {
          if (singleInspectorId) {
            await db.query(
              `UPDATE order_objects SET inspector_id = $1, updated_at = now()
               WHERE order_id = $2 AND object_id = $3`,
              [singleInspectorId, id, b.objectId]
            );
            await db.query(
              `UPDATE inspections
               SET inspector_id = $1, updated_at = now()
               WHERE order_id = $2 AND object_id = $3 AND status = 'DRAF' AND activity_id IS NULL`,
              [singleInspectorId, id, b.objectId]
            );
            const { rows: inspUserRows } = await db.query(
              `SELECT full_name, signer_title, signature_file_id FROM users WHERE id = $1`,
              [singleInspectorId]
            );
            const inspUser = inspUserRows[0];
            if (inspUser) {
              await db.query(
                `UPDATE bap_documents
                 SET inspector_signer_name = $1,
                     inspector_signer_title = $2,
                     inspector_signature_file_id = $3,
                     inspector_signed_at = CASE WHEN $3::uuid IS NOT NULL THEN COALESCE(inspector_signed_at, now()) ELSE NULL END,
                     updated_at = now()
                 WHERE order_id = $4 AND object_id = $5 AND status = 'DRAF'
                   AND inspection_id IN (SELECT id FROM inspections WHERE activity_id IS NULL)`,
                [inspUser.full_name, inspUser.signer_title || 'Ahli K3 Spesialis', inspUser.signature_file_id || null, id, b.objectId]
              );
            }
            await ensureBapsForOrderUnits(db, { orderId: id, objectId: b.objectId });
          }
          for (const inspId of requestedInspectorIds) {
            await db.query(
              `INSERT INTO assignments (order_id, inspector_id, status, responded_at, reject_reason, assigned_by)
               VALUES ($1, $2, 'DITERIMA', now(), NULL, $3)
               ON CONFLICT (order_id, inspector_id) WHERE status IN ('MENUNGGU', 'DITERIMA')
               DO UPDATE SET status = 'DITERIMA', responded_at = COALESCE(assignments.responded_at, now()), reject_reason = NULL, assigned_by = EXCLUDED.assigned_by`,
              [id, inspId, req.user.id]
            );
            await createNotification(
              {
                userId: inspId,
                type: 'ASSIGNMENT_NEW',
                title: `Penugasan Baru: ${order.po_number || order.order_no}`,
                body: `Anda ditugaskan untuk ${typeRows[0].name} pada Booking ${order.po_number || order.order_no}. Penugasan langsung aktif dan siap dilaksanakan.`,
                link: '/app/schedule'
              },
              db
            );
          }
        }

        await syncUnitStatusFromActivities(db, {
          orderId: id,
          objectId: b.objectId,
          actorId: req.user.id
        });

        await recordAudit(
          {
            userId: req.user.id,
            action: 'ORDER_ACTIVITY_CREATE',
            entity: 'inspection_activities',
            entityId: activity.id,
            summary: { orderId: id, objectId: b.objectId, inspectionTypeCode: b.inspectionTypeCode },
            ip: req.ip
          },
          db
        );

        return loadActivityContext(db, id, activity.id);
      });

      return res.status(201).json({ activity: created });
    } catch (err) {
      return next(err);
    }
  }
);

router.patch(
  '/:id/activities/:activityId',
  authorize('ADMIN_SISTEM', 'MARKETING'),
  validate(activityUpdateSchema),
  async (req, res, next) => {
    try {
      const { id, activityId } = req.params;
      const updated = await withTransaction(async (db) => {
        const cur = await loadActivityContext(db, id, activityId);
        if (cur.status === 'SELESAI') {
          throw new AppError(409, 'ACTIVITY_COMPLETED', 'Aktivitas yang sudah selesai tidak dapat diubah.');
        }
        await db.query(
          `UPDATE inspection_activities
           SET notes = COALESCE($1, notes),
               confirmation_status = COALESCE($2, confirmation_status),
               updated_at = now()
           WHERE id = $3`,
          [
            req.body.notes !== undefined ? (req.body.notes ?? null) : null,
            req.body.confirmationStatus || null,
            activityId
          ]
        );
        await recordActivityHistory(db, {
          activityId,
          action: 'UPDATED',
          note: 'Catatan aktivitas diperbarui',
          actorId: req.user.id
        });
        return loadActivityContext(db, id, activityId);
      });
      return res.json({ activity: updated });
    } catch (err) {
      return next(err);
    }
  }
);

// Ajukan / ubah jadwal aktivitas. Riwayat jadwal lama tetap tersimpan.
router.patch(
  '/:id/activities/:activityId/schedule',
  authorize('ADMIN_SISTEM', 'MARKETING'),
  validate(activityScheduleSchema),
  async (req, res, next) => {
    try {
      const { id, activityId } = req.params;
      const { plannedDate, plannedEndDate, plannedStartTime, startAt, endAt, confirmationStatus, reason } = req.body;
      const dateOnly = toIsoDateOnly(plannedDate);
      const endDateOnly = dateOnly ? (toIsoDateOnly(plannedEndDate) || null) : null;
      const scheduleStartAt = dateOnly && plannedStartTime
        ? new Date(`${dateOnly}T${plannedStartTime}:00+07:00`)
        : startAt || null;
      const scheduleDate = dateOnly || startAt || null;

      const updated = await withTransaction(async (db) => {
        await db.query('SELECT id FROM orders WHERE id = $1 FOR UPDATE', [id]);
        const cur = await loadActivityContext(db, id, activityId);
        const { rows: ordRows } = await db.query(
          'SELECT id, order_no, po_number, valid_from, valid_until FROM orders WHERE id = $1',
          [id]
        );
        const order = ordRows[0];
        if (['SELESAI', 'DIBATALKAN'].includes(cur.status)) {
          throw new AppError(400, 'ACTIVITY_CLOSED', 'Aktivitas yang selesai/dibatalkan tidak dapat dijadwalkan.');
        }
        if (cur.field_work_started) {
          throw new AppError(
            409,
            'INSPECTION_ALREADY_RUNNING',
            'Pemeriksaan lapangan sudah berjalan; perubahan jadwal tidak lagi mengubah jadwal aktivitas ini.'
          );
        }
        if ((cur.planned_date || cur.planned_start_at) && (!reason || reason.trim().length < 3)) {
          throw new AppError(400, 'RESCHEDULE_REASON_REQUIRED', 'Alasan perubahan jadwal wajib diisi.');
        }
        assertScheduleWithinPoValidity(order, scheduleDate, endDateOnly || endAt || scheduleDate);
        if (cur.inspector_id) {
          await resolveActivityInspector(db, cur.inspector_id, {
            categoryId: cur.category_id,
            scheduleDate
          });
          const conflicts = await findInspectorScheduleConflicts(db, {
            inspectorId: cur.inspector_id,
            startAt: scheduleStartAt,
            endAt: endAt || null,
            plannedDate: dateOnly,
            plannedEndDate: endDateOnly || dateOnly,
            plannedStartTime: plannedStartTime || null,
            excludeActivityId: activityId
          });
          if (conflicts.length) {
            throw new AppError(409, 'INSPECTOR_SCHEDULE_CONFLICT', 'Inspector sudah memiliki jadwal yang bertabrakan pada waktu tersebut.', { conflicts });
          }
        }

        const { rows } = await db.query(
          `UPDATE inspection_activities
           SET planned_start_at = $1,
               planned_end_at = $2,
               planned_date = COALESCE($3::date, ($1::timestamptz AT TIME ZONE 'Asia/Jakarta')::date),
               planned_end_date = $7::date,
               planned_start_time = COALESCE($4::time, ($1::timestamptz AT TIME ZONE 'Asia/Jakarta')::time),
               schedule_status = 'DISETUJUI',
               confirmation_status = COALESCE($8, confirmation_status),
               rejection_reason = NULL,
               proposed_by = $6,
               proposed_at = now(),
               approved_by = $6,
               approved_at = now(),
               status = CASE WHEN inspector_id IS NOT NULL THEN 'DITUGASKAN' ELSE 'TERJADWAL' END,
               updated_at = now()
           WHERE id = $5
           RETURNING *, planned_date::text AS planned_date, planned_end_date::text AS planned_end_date`,
          [scheduleStartAt, endAt || null, dateOnly, plannedStartTime || null, activityId, req.user.id, endDateOnly, confirmationStatus || null]
        );

        await recordActivityHistory(db, {
          activityId,
          action: cur.planned_date || cur.planned_start_at ? 'SCHEDULE_CHANGED' : 'SCHEDULE_ASSIGNED',
          fromStatus: cur.status,
          toStatus: rows[0].status,
          scheduleStatus: 'DISETUJUI',
          note: reason?.trim() || 'Jadwal pemeriksaan ditetapkan oleh Marketing/Admin',
          snapshot: {
            previous: { date: cur.planned_date, startAt: cur.planned_start_at, endAt: cur.planned_end_at },
            proposed: { date: rows[0].planned_date, startTime: rows[0].planned_start_time }
          },
          actorId: req.user.id
        });

        if (cur.inspector_id) {
          await createNotification(
            {
              userId: cur.inspector_id,
              type: 'SCHEDULE_UPDATED',
              title: `Jadwal Pemeriksaan: ${cur.object_name}`,
              body: `Jadwal ${cur.inspection_type_name} telah ditetapkan pada ${rows[0].planned_date}${rows[0].planned_start_time ? ` pukul ${String(rows[0].planned_start_time).slice(0, 5)}` : ''}.`,
              link: '/app/schedule'
            },
            db
          );
        }

        await syncUnitStatusFromActivities(db, {
          orderId: id,
          objectId: cur.object_id,
          actorId: req.user.id
        });

        await recordAudit(
          {
            userId: req.user.id,
            action: 'ORDER_ACTIVITY_SCHEDULE_PROPOSE',
            entity: 'inspection_activities',
            entityId: activityId,
            summary: { orderId: id, plannedDate: rows[0].planned_date, plannedStartTime: rows[0].planned_start_time, reason: reason || null },
            ip: req.ip
          },
          db
        );

        return { activity: rows[0], context: cur };
      });

      return res.json({ activity: updated.activity });
    } catch (err) {
      return next(err);
    }
  }
);

// Penugasan 1 atau tim Inspector untuk satu aktivitas (langsung aktif tanpa tahap persetujuan jadwal).
router.post(
  '/:id/activities/:activityId/assign',
  authorize('ADMIN_SISTEM', 'MARKETING'),
  validate(activityAssignSchema),
  async (req, res, next) => {
    try {
      const { id, activityId } = req.params;
      const requestedIds = [...new Set(
        (Array.isArray(req.body.inspectorIds)
          ? req.body.inspectorIds
          : [req.body.inspectorId]
        ).filter(Boolean)
      )];
      const singleInspectorId = requestedIds.length === 1 ? requestedIds[0] : null;

      const updated = await withTransaction(async (db) => {
        await db.query('SELECT id FROM orders WHERE id = $1 FOR UPDATE', [id]);
        const cur = await loadActivityContext(db, id, activityId);
        if (cur.field_work_started) {
          throw new AppError(409, 'INSPECTION_ALREADY_RUNNING', 'Pemeriksaan atau BAP sudah dimulai. Inspector tidak dapat diganti.');
        }
        if (!cur.planned_date && !cur.planned_start_at) {
          throw new AppError(409, 'SCHEDULE_REQUIRED', 'Tanggal aktivitas wajib ditetapkan sebelum penugasan Inspector.');
        }
        if (['SELESAI', 'DIBATALKAN'].includes(cur.status)) {
          throw new AppError(400, 'ACTIVITY_CLOSED', 'Aktivitas yang selesai/dibatalkan tidak dapat ditugaskan.');
        }

        const prevInspectorId = cur.inspector_id || null;
        if (prevInspectorId && !requestedIds.includes(prevInspectorId)) {
          const { rows: submittedRows } = await db.query(
            `SELECT id FROM inspections
             WHERE (activity_id = $1 OR (order_id = $2 AND object_id = $3 AND activity_id IS NULL))
               AND inspector_id = $4
               AND status <> 'DRAF'
             LIMIT 1`,
            [activityId, id, cur.object_id, prevInspectorId]
          );
          if (submittedRows[0]) {
            throw new AppError(
              409,
              'INSPECTOR_HAS_SUBMITTED_INSPECTION',
              'Inspector pada aktivitas ini sudah mengirim hasil pemeriksaan sehingga tidak dapat diganti.'
            );
          }
        }

        const resolvedInspectors = [];
        for (const inspId of requestedIds) {
          const inspector = await resolveActivityInspector(db, inspId, {
            categoryId: cur.category_id,
            scheduleDate: cur.planned_date || cur.planned_start_at
          });
          const conflicts = await findInspectorScheduleConflicts(db, {
            inspectorId: inspId,
            startAt: cur.planned_start_at,
            endAt: cur.planned_end_at,
            plannedDate: cur.planned_date,
            plannedEndDate: cur.planned_end_date || cur.planned_date,
            plannedStartTime: cur.planned_start_time,
            excludeActivityId: activityId
          });
          if (conflicts[0]) {
            throw new AppError(
              409,
              'SCHEDULE_CONFLICT',
              `Jadwal bentrok: ${inspector.full_name} sudah memiliki agenda pada ${conflicts[0].order_no} (${new Date(conflicts[0].start_at).toLocaleString('id-ID')}).`
            );
          }
          resolvedInspectors.push(inspector);
        }

        const nextStatus = requestedIds.length > 0 ? 'DITUGASKAN' : 'TERJADWAL';
        const { rows } = await db.query(
          `UPDATE inspection_activities
           SET inspector_id = $1,
               status = CASE WHEN status IN ('BELUM_DIJADWALKAN', 'MENUNGGU_PERSETUJUAN', 'TERJADWAL', 'DITUGASKAN') THEN $3 ELSE status END,
               updated_at = now()
           WHERE id = $2
           RETURNING *`,
          [singleInspectorId, activityId, nextStatus]
        );

        await replaceActivityTeamInspectors(db, {
          activityId,
          inspectorIds: requestedIds,
          actorId: req.user.id
        });

        await db.query(
          `UPDATE order_objects
           SET inspector_id = $1, updated_at = now()
           WHERE order_id = $2 AND object_id = $3`,
          [singleInspectorId, id, cur.object_id]
        );

        if (singleInspectorId) {
          const singleInspector = resolvedInspectors[0];
          await db.query(
            `UPDATE inspections
             SET inspector_id = $1, updated_at = now()
             WHERE (activity_id = $2 OR (order_id = $3 AND object_id = $4 AND activity_id IS NULL))
               AND status = 'DRAF'`,
            [singleInspectorId, activityId, id, cur.object_id]
          );
          await db.query(
            `UPDATE bap_documents
             SET inspector_signer_name = $1,
                 inspector_signer_title = $2,
                 inspector_signature_file_id = $3,
                 inspector_signed_at = CASE WHEN $3::uuid IS NOT NULL THEN COALESCE(inspector_signed_at, now()) ELSE NULL END,
                 updated_at = now()
             WHERE order_id = $4 AND object_id = $5 AND status = 'DRAF'`,
            [singleInspector.full_name, singleInspector.signer_title || 'Ahli K3 Spesialis', singleInspector.signature_file_id || null, id, cur.object_id]
          );
          await ensureBapsForOrderUnits(db, { orderId: id, objectId: cur.object_id });
        }

        await reconcileOrderAssignments(db, {
          orderId: id,
          actorId: req.user.id,
          orderLabel: cur.po_number || cur.order_no
        });

        const isReassigned = Boolean(prevInspectorId && !requestedIds.includes(prevInspectorId));
        const assignedNames = resolvedInspectors.map((i) => i.full_name).join(', ') || 'Belum ditentukan';
        await recordActivityHistory(db, {
          activityId,
          action: isReassigned ? 'INSPECTOR_REASSIGNED' : 'INSPECTOR_ASSIGNED',
          fromStatus: cur.status,
          toStatus: rows[0].status,
          note: requestedIds.length === 0
            ? 'Penugasan tim dikosongkan (?)'
            : isReassigned
              ? `Petugas diganti menjadi ${assignedNames}`
              : `Ditugaskan kepada ${assignedNames}`,
          snapshot: { inspectorIds: requestedIds, previousInspectorId: prevInspectorId },
          actorId: req.user.id
        });

        for (const insp of resolvedInspectors) {
          await createNotification(
            {
              userId: insp.id,
              type: 'ASSIGNMENT_NEW',
              title: `Penugasan Baru: ${cur.object_name}`,
              body: `Anda ditugaskan untuk ${cur.inspection_type_name} pada Booking ${cur.po_number || cur.order_no}. Penugasan langsung aktif dan siap dilaksanakan.`,
              link: '/app/schedule'
            },
            db
          );
        }

        await syncUnitStatusFromActivities(db, {
          orderId: id,
          objectId: cur.object_id,
          actorId: req.user.id
        });

        await recordAudit(
          {
            userId: req.user.id,
            action: 'ORDER_ACTIVITY_ASSIGN',
            entity: 'inspection_activities',
            entityId: activityId,
            summary: { orderId: id, inspectorIds: requestedIds },
            ip: req.ip
          },
          db
        );

        return loadActivityContext(db, id, activityId);
      });

      return res.json({ activity: updated });
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/:id/activities/:activityId/cancel',
  authorize('ADMIN_SISTEM', 'MARKETING'),
  validate(activityCancelSchema),
  async (req, res, next) => {
    try {
      const { id, activityId } = req.params;
      const reason = req.body.reason.trim();

      const updated = await withTransaction(async (db) => {
        const cur = await loadActivityContext(db, id, activityId);
        if (cur.status === 'SELESAI') {
          throw new AppError(409, 'ACTIVITY_COMPLETED', 'Aktivitas yang sudah selesai tidak dapat dibatalkan.');
        }
        if (isPublishedLhpp(cur.lhpp_status) || cur.bap_status === 'FINAL') {
          throw new AppError(409, 'DOCUMENT_FINALIZED', 'Aktivitas yang dokumennya sudah final tidak dapat dibatalkan.');
        }

        const { rows } = await db.query(
          `UPDATE inspection_activities
           SET status = 'DIBATALKAN', cancel_reason = $1, updated_at = now()
           WHERE id = $2 RETURNING *, planned_date::text AS planned_date`,
          [reason, activityId]
        );

        if (cur.inspector_id) {
          const { rows: stillActiveOnOrder } = await db.query(
            `SELECT 1 FROM inspection_activities
             WHERE order_id = $1 AND id <> $2 AND inspector_id = $3 AND status <> 'DIBATALKAN'
             LIMIT 1`,
            [id, activityId, cur.inspector_id]
          );
          if (!stillActiveOnOrder[0]) {
            await db.query(
              `UPDATE assignments
               SET status = 'DIBATALKAN', responded_at = now(), reject_reason = 'Aktivitas dibatalkan'
               WHERE order_id = $1 AND inspector_id = $2 AND status IN ('MENUNGGU', 'DITERIMA')`,
              [id, cur.inspector_id]
            );
          }
        }

        const { rows: stillActiveOnUnit } = await db.query(
          `SELECT 1 FROM inspection_activities
           WHERE order_id = $1 AND object_id = $2 AND id <> $3 AND status <> 'DIBATALKAN'
           LIMIT 1`,
          [id, cur.object_id, activityId]
        );
        if (!stillActiveOnUnit[0]) {
          await db.query(
            `UPDATE order_objects SET inspector_id = NULL, updated_at = now()
             WHERE order_id = $1 AND object_id = $2`,
            [id, cur.object_id]
          );
        }

        await recordActivityHistory(db, {
          activityId,
          action: 'CANCELLED',
          fromStatus: cur.status,
          toStatus: 'DIBATALKAN',
          note: reason,
          actorId: req.user.id
        });

        await syncUnitStatusFromActivities(db, {
          orderId: id,
          objectId: cur.object_id,
          actorId: req.user.id
        });

        await recordAudit(
          {
            userId: req.user.id,
            action: 'ORDER_ACTIVITY_CANCEL',
            entity: 'inspection_activities',
            entityId: activityId,
            summary: { orderId: id, objectId: cur.object_id, reason },
            ip: req.ip
          },
          db
        );

        if (cur.inspector_id) {
          await createNotification(
            {
              userId: cur.inspector_id,
              type: 'ACTIVITY_CANCELLED',
              title: `Aktivitas Dibatalkan: ${cur.object_name}`,
              body: `Aktivitas ${cur.inspection_type_name} dibatalkan. Alasan: ${reason}`,
              link: `/app/orders?orderId=${id}`
            },
            db
          );
        }

        return rows[0];
      });

      return res.json({ activity: updated });
    } catch (err) {
      return next(err);
    }
  }
);

export default router;
