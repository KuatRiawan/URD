import { Router } from 'express';
import Joi from 'joi';
import { query } from '../../database/pool.js';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { findInspectorScheduleConflicts } from '../../services/inspection-activities.js';
import { AppError } from '../../utils/http.js';

const router = Router();
router.use(authenticate);

// Cek potensi konflik jadwal untuk Ahli K3 sebelum penugasan/penjadwalan disubmit
router.get('/conflicts', authorize('ADMIN_SISTEM', 'ADMIN_KANTOR', 'MARKETING', 'AHLI_K3', 'PIMPINAN'), async (req, res, next) => {
  try {
    const schema = Joi.object({
      inspectorId: Joi.string().uuid().required(),
      startAt: Joi.date().iso().allow('', null),
      endAt: Joi.date().iso().allow('', null),
      plannedDate: Joi.date().iso().allow('', null),
      plannedStartTime: Joi.string().pattern(/^(?:[01]\d|2[0-3]):[0-5]\d$/).allow('', null),
      excludeOrderId: Joi.string().uuid().allow('', null),
      excludeActivityId: Joi.string().uuid().allow('', null)
    }).custom((val, helpers) => {
      const hasRange = Boolean(val.startAt && val.endAt);
      const hasDate = Boolean(val.plannedDate);
      if (!hasRange && !hasDate) {
        return helpers.error('any.required');
      }
      if (hasRange && new Date(val.endAt) <= new Date(val.startAt)) {
        return helpers.error('date.greater');
      }
      return val;
    });
    const { error, value } = schema.validate(req.query);
    if (error) {
      throw new AppError(400, 'VALIDATION_ERROR', error.details[0].message);
    }

    if (['AHLI_K3', 'INSPECTOR'].includes(req.user.role) && value.inspectorId !== req.user.id) {
      throw new AppError(403, 'FORBIDDEN', 'Anda hanya dapat memeriksa konflik jadwal milik sendiri.');
    }

    const conflicts = await findInspectorScheduleConflicts(
      { query },
      {
        inspectorId: value.inspectorId,
        startAt: value.startAt || null,
        endAt: value.endAt || null,
        plannedDate: value.plannedDate || null,
        plannedStartTime: value.plannedStartTime || null,
        excludeOrderId: value.excludeOrderId || null,
        excludeActivityId: value.excludeActivityId || null
      }
    );

    const inspectorIds = [...new Set(conflicts.length ? [value.inspectorId] : [])];
    let inspectorName = null;
    if (inspectorIds.length) {
      const { rows: uRows } = await query('SELECT full_name FROM users WHERE id = $1', [value.inspectorId]);
      inspectorName = uRows[0]?.full_name || null;
    }

    return res.json({
      hasConflict: conflicts.length > 0,
      conflicts: conflicts.map((c) => ({ ...c, inspector_name: inspectorName }))
    });
  } catch (err) {
    return next(err);
  }
});

// Antrean persetujuan jadwal aktivitas untuk Manager/Pimpinan.
router.get('/approvals', authorize('PIMPINAN', 'ADMIN_KANTOR', 'ADMIN_SISTEM'), async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT ia.id, ia.order_id, ia.object_id, ia.order_object_id,
              ia.inspection_type_code, it.name AS inspection_type_name,
              ia.planned_start_at, ia.planned_end_at, ia.planned_date, ia.planned_start_time, ia.schedule_status,
              ia.status, ia.rejection_reason, ia.proposed_at, ia.notes,
              o.order_no, o.po_number, o.valid_from, o.valid_until,
              c.name AS client_name,
              t.name AS object_name, t.serial_number, t.install_location,
              oc.code AS category_code, oc.name AS category_name,
              u.full_name AS proposed_by_name,
              insp.full_name AS inspector_name
       FROM inspection_activities ia
       JOIN orders o ON o.id = ia.order_id
       JOIN clients c ON c.id = o.client_id
       JOIN test_objects t ON t.id = ia.object_id
       JOIN object_categories oc ON oc.id = t.category_id
       JOIN inspection_types it ON it.code = ia.inspection_type_code
       LEFT JOIN users u ON u.id = ia.proposed_by
       LEFT JOIN users insp ON insp.id = ia.inspector_id
       WHERE ia.schedule_status = 'DIUSULKAN'
         AND ia.status NOT IN ('SELESAI', 'DIBATALKAN')
       ORDER BY ia.planned_start_at ASC NULLS LAST, ia.proposed_at ASC`
    );
    return res.json({ items: rows });
  } catch (err) {
    return next(err);
  }
});

// Agenda aktivitas pemeriksaan yang sudah disetujui (per rentang tanggal).
router.get('/activities', authorize('ADMIN_SISTEM', 'ADMIN_KANTOR', 'MARKETING', 'PIMPINAN', 'AHLI_K3', 'INSPECTOR'), async (req, res, next) => {
  try {
    const from = req.query.from ? String(req.query.from).slice(0, 10) : null;
    const to = req.query.to ? String(req.query.to).slice(0, 10) : null;
    const params = [];
    const conds = ["ia.schedule_status = 'DISETUJUI'", "ia.status <> 'DIBATALKAN'"];

    if (['AHLI_K3', 'INSPECTOR'].includes(req.user.role)) {
      params.push(req.user.id);
      conds.push(`ia.inspector_id = $${params.length}`);
    }
    if (from) {
      params.push(from);
      conds.push(`COALESCE(ia.planned_date, (ia.planned_start_at AT TIME ZONE 'Asia/Jakarta')::date) >= $${params.length}::date`);
    }
    if (to) {
      params.push(to);
      conds.push(`COALESCE(ia.planned_date, (ia.planned_start_at AT TIME ZONE 'Asia/Jakarta')::date) <= $${params.length}::date`);
    }

    const { rows } = await query(
      `SELECT ia.id, ia.order_id, ia.object_id, ia.inspection_type_code, ia.inspector_id,
              it.name AS inspection_type_name,
              ia.planned_start_at, ia.planned_end_at, ia.planned_date::text AS planned_date, ia.planned_start_time, ia.status,
              o.order_no, o.po_number, o.status AS order_status, o.service_type,
              c.name AS client_name,
              cl.name AS location_name,
              concat_ws(', ', NULLIF(COALESCE(r.name, cl.city), ''),
                NULLIF(CASE p.id WHEN '31' THEN 'DKI Jakarta'
                                 WHEN '32' THEN 'Jawa Barat'
                                 WHEN '36' THEN 'Banten'
                                 ELSE p.name END, '')) AS location_city,
              t.name AS object_name, t.serial_number, t.install_location,
              oc.name AS category_name, u.full_name AS inspector_name
       FROM inspection_activities ia
       JOIN orders o ON o.id = ia.order_id
       JOIN clients c ON c.id = o.client_id
       JOIN test_objects t ON t.id = ia.object_id
       JOIN object_categories oc ON oc.id = t.category_id
       JOIN inspection_types it ON it.code = ia.inspection_type_code
       LEFT JOIN client_locations cl ON cl.id = o.location_id
       LEFT JOIN indonesia_provinces p ON p.id = cl.province_id
       LEFT JOIN indonesia_regencies r ON r.id = cl.regency_id
       LEFT JOIN users u ON u.id = ia.inspector_id
       WHERE ${conds.join(' AND ')}
       ORDER BY ia.planned_date ASC NULLS LAST, ia.planned_start_time ASC NULLS LAST, ia.planned_start_at ASC NULLS LAST`,
      params
    );
    return res.json({ items: rows });
  } catch (err) {
    return next(err);
  }
});

router.get('/', async (req, res, next) => {
  try {
    const from = req.query.from ? new Date(req.query.from).toISOString() : null;
    const to = req.query.to ? new Date(req.query.to).toISOString() : null;

    const conds = [`o.status <> 'DIBATALKAN'`];
    const params = [];

    if (['AHLI_K3', 'INSPECTOR'].includes(req.user.role)) {
      params.push(req.user.id);
      conds.push(`o.id IN (SELECT order_id FROM assignments WHERE inspector_id = $${params.length} AND status IN ('MENUNGGU', 'DITERIMA'))`);
    }
    if (from) {
      params.push(from);
      conds.push(`s.end_at >= $${params.length}::timestamptz`);
    }
    if (to) {
      params.push(to);
      conds.push(`s.start_at <= $${params.length}::timestamptz`);
    }

    const whereSql = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const { rows } = await query(
      `SELECT s.*, o.order_no, o.status AS order_status, o.service_type,
              c.name AS client_name,
              cl.name AS location_name,
              concat_ws(', ', NULLIF(COALESCE(r.name, cl.city), ''),
                NULLIF(CASE p.id WHEN '31' THEN 'DKI Jakarta'
                                 WHEN '32' THEN 'Jawa Barat'
                                 WHEN '36' THEN 'Banten'
                                 ELSE p.name END, '')) AS location_city,
              coalesce(
                (SELECT json_agg(json_build_object(
                  'id', a.id,
                  'inspectorId', a.inspector_id,
                  'fullName', u.full_name,
                  'status', a.status
                ))
                FROM assignments a JOIN users u ON u.id = a.inspector_id
                WHERE a.order_id = o.id AND a.status IN ('MENUNGGU','DITERIMA')),
                '[]'::json
              ) AS assignments
       FROM schedules s
       JOIN orders o ON o.id = s.order_id
       JOIN clients c ON c.id = o.client_id
       LEFT JOIN client_locations cl ON cl.id = o.location_id
       LEFT JOIN indonesia_provinces p ON p.id = cl.province_id
       LEFT JOIN indonesia_regencies r ON r.id = cl.regency_id
       ${whereSql}
       ORDER BY s.start_at ASC`,
      params
    );

    return res.json({ items: rows });
  } catch (err) {
    return next(err);
  }
});

export default router;
