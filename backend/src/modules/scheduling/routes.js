import { Router } from 'express';
import Joi from 'joi';
import { query } from '../../database/pool.js';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { assignDisambiguatedInitials, findInspectorScheduleConflicts } from '../../services/inspection-activities.js';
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

// Agenda aktivitas pemeriksaan (per rentang tanggal).
router.get('/activities', authorize('ADMIN_SISTEM', 'ADMIN_KANTOR', 'MARKETING', 'PIMPINAN', 'AHLI_K3', 'INSPECTOR'), async (req, res, next) => {
  try {
    const from = req.query.from ? String(req.query.from).slice(0, 10) : null;
    const to = req.query.to ? String(req.query.to).slice(0, 10) : null;
    const params = [];
    const conds = ["ia.schedule_status = 'DISETUJUI'", "ia.status <> 'DIBATALKAN'"];

    if (['AHLI_K3', 'INSPECTOR'].includes(req.user.role)) {
      params.push(req.user.id);
      conds.push(`(
        ia.inspector_id = $${params.length}
        OR (ia.inspector_id IS NULL AND EXISTS (
          SELECT 1 FROM inspection_activity_inspectors iai
          WHERE iai.activity_id = ia.id AND iai.inspector_id = $${params.length}
        ))
      )`);
    }
    if (from) {
      params.push(from);
      conds.push(`COALESCE(ia.planned_end_date, ia.planned_date, (ia.planned_start_at AT TIME ZONE 'Asia/Jakarta')::date) >= $${params.length}::date`);
    }
    if (to) {
      params.push(to);
      conds.push(`COALESCE(ia.planned_date, (ia.planned_start_at AT TIME ZONE 'Asia/Jakarta')::date) <= $${params.length}::date`);
    }

    const { rows } = await query(
      `SELECT ia.id, ia.order_id, ia.object_id, ia.inspection_type_code, ia.inspector_id,
              it.name AS inspection_type_name,
              ia.planned_start_at, ia.planned_end_at,
              ia.planned_date::text AS planned_date,
              ia.planned_end_date::text AS planned_end_date,
              ia.planned_start_time, ia.confirmation_status, ia.status, ia.notes,
              o.order_no, o.po_number, o.status AS order_status, o.service_type,
              c.name AS client_name,
              cl.name AS location_name,
              concat_ws(', ', NULLIF(COALESCE(r.name, cl.city), ''),
                NULLIF(CASE p.id WHEN '31' THEN 'DKI Jakarta'
                                 WHEN '32' THEN 'Jawa Barat'
                                 WHEN '36' THEN 'Banten'
                                 ELSE p.name END, '')) AS location_city,
              cc.name AS contact_name, cc.phone AS contact_phone,
              t.name AS object_name,
              COALESCE(NULLIF(NULLIF(btrim(i_sn.general_data->>'serial_number'), ''), '-'), t.serial_number) AS serial_number,
              t.install_location,
              oc.code AS category_code, oc.name AS category_name,
              u.full_name AS inspector_name,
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
                  'fullName', u.full_name
                )) ELSE '[]'::json END
              ) AS team_inspectors
       FROM inspection_activities ia
       JOIN orders o ON o.id = ia.order_id
       JOIN clients c ON c.id = o.client_id
       JOIN test_objects t ON t.id = ia.object_id
       JOIN object_categories oc ON oc.id = t.category_id
       JOIN inspection_types it ON it.code = ia.inspection_type_code
       LEFT JOIN LATERAL (
         SELECT general_data FROM inspections i
         WHERE i.order_id = ia.order_id AND i.object_id = ia.object_id
         ORDER BY i.updated_at DESC, i.created_at DESC
         LIMIT 1
       ) i_sn ON true
       LEFT JOIN client_locations cl ON cl.id = o.location_id
       LEFT JOIN client_contacts cc ON cc.id = o.contact_id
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

// Papan Agenda Riksa Uji terkelompok per kunjungan / PO (mirip papan agenda operasional Marketing).
router.get(
  '/board',
  authorize('ADMIN_SISTEM', 'ADMIN_KANTOR', 'MARKETING', 'PIMPINAN', 'MANAGER'),
  async (req, res, next) => {
    try {
      const from = req.query.from ? String(req.query.from).slice(0, 10) : null;
      const to = req.query.to ? String(req.query.to).slice(0, 10) : null;

      const { rows } = await query(
        `SELECT o.id AS order_id, o.order_no, o.po_number, o.booking_document_type,
                o.status AS order_status, o.service_type, o.notes AS order_notes,
                c.id AS client_id, c.name AS client_name,
                cl.name AS location_name,
                concat_ws(', ', NULLIF(COALESCE(r.name, cl.city), ''),
                  NULLIF(CASE p.id WHEN '31' THEN 'DKI Jakarta'
                                   WHEN '32' THEN 'Jawa Barat'
                                   WHEN '36' THEN 'Banten'
                                   ELSE p.name END, '')) AS location_city,
                cc.name AS contact_name, cc.phone AS contact_phone,
                oo.object_id, oo.unit_status,
                t.name AS object_name,
                COALESCE(NULLIF(NULLIF(btrim(i_sn.general_data->>'serial_number'), ''), '-'), t.serial_number) AS serial_number,
                oc.code AS category_code, oc.name AS category_name,
                ia.id AS activity_id, ia.status AS activity_status,
                ia.planned_date::text AS planned_date,
                ia.planned_end_date::text AS planned_end_date,
                ia.planned_start_time::text AS planned_start_time,
                ia.confirmation_status, ia.notes AS activity_notes,
                ia.inspector_id AS primary_inspector_id,
                u_prim.full_name AS primary_inspector_name,
                COALESCE(
                  (SELECT json_agg(json_build_object(
                    'id', u_t.id,
                    'fullName', u_t.full_name
                  ) ORDER BY u_t.full_name ASC)
                  FROM inspection_activity_inspectors iai
                  JOIN users u_t ON u_t.id = iai.inspector_id
                  WHERE iai.activity_id = ia.id),
                  CASE WHEN ia.inspector_id IS NOT NULL THEN json_build_array(json_build_object(
                    'id', ia.inspector_id,
                    'fullName', u_prim.full_name
                  )) ELSE '[]'::json END
                ) AS team_inspectors
         FROM order_objects oo
         JOIN orders o ON o.id = oo.order_id
         JOIN clients c ON c.id = o.client_id
         JOIN test_objects t ON t.id = oo.object_id
         JOIN object_categories oc ON oc.id = t.category_id
         LEFT JOIN client_locations cl ON cl.id = o.location_id
         LEFT JOIN client_contacts cc ON cc.id = o.contact_id
         LEFT JOIN indonesia_provinces p ON p.id = cl.province_id
         LEFT JOIN indonesia_regencies r ON r.id = cl.regency_id
         LEFT JOIN inspection_activities ia
           ON ia.order_object_id = oo.id AND ia.status <> 'DIBATALKAN'
         LEFT JOIN LATERAL (
           SELECT general_data FROM inspections i
           WHERE i.order_id = oo.order_id AND i.object_id = oo.object_id
           ORDER BY i.updated_at DESC, i.created_at DESC
           LIMIT 1
         ) i_sn ON true
         LEFT JOIN users u_prim ON u_prim.id = ia.inspector_id
         WHERE o.status <> 'DIBATALKAN'
           AND oo.unit_status <> 'DIBATALKAN'
         ORDER BY ia.planned_date ASC NULLS LAST, o.created_at DESC, t.name ASC`
      );

      // Disambiguate inspector initials globally across all board rows for consistency
      const allInspectorMap = new Map();
      for (const row of rows) {
        const team = Array.isArray(row.team_inspectors) ? row.team_inspectors : [];
        for (const member of team) {
          if (member?.id && !allInspectorMap.has(member.id)) {
            allInspectorMap.set(member.id, { id: member.id, fullName: member.fullName });
          }
        }
      }
      const inspectorInitialMap = new Map(
        assignDisambiguatedInitials([...allInspectorMap.values()]).map((item) => [item.id, item])
      );

      const groups = new Map();
      for (const row of rows) {
        const isScheduled = Boolean(row.planned_date);
        if (!isScheduled) {
          if (row.order_status === 'SELESAI' || row.unit_status === 'SELESAI') {
            continue;
          }
        } else {
          const endDate = row.planned_end_date || row.planned_date;
          if (from && endDate < from) continue;
          if (to && row.planned_date > to) continue;
        }

        const team = isScheduled && Array.isArray(row.team_inspectors) ? row.team_inspectors : [];
        const sortedTeamIds = [...new Set(team.map((m) => m.id).filter(Boolean))].sort();
        const startTime = row.planned_start_time ? String(row.planned_start_time).slice(0, 5) : null;
        const confStatus = isScheduled ? (row.confirmation_status || 'CONFIRMED') : 'UNSCHEDULED';

        const groupKey = isScheduled
          ? `${row.order_id}|${row.planned_date}|${row.planned_end_date || ''}|${startTime || ''}|${confStatus}|${sortedTeamIds.join(',')}`
          : `${row.order_id}|UNSCHEDULED`;

        if (!groups.has(groupKey)) {
          groups.set(groupKey, {
            groupKey,
            orderId: row.order_id,
            orderNo: row.order_no,
            poNumber: row.po_number,
            bookingDocumentType: row.booking_document_type,
            orderStatus: row.order_status,
            serviceType: row.service_type,
            clientId: row.client_id,
            clientName: row.client_name,
            locationName: row.location_name,
            locationCity: row.location_city,
            contactName: row.contact_name,
            contactPhone: row.contact_phone,
            plannedDate: row.planned_date || null,
            plannedEndDate: row.planned_end_date || null,
            plannedStartTime: startTime,
            rawConfirmationStatus: confStatus,
            notes: row.activity_notes || row.order_notes || null,
            inspectors: sortedTeamIds
              .map((id) => inspectorInitialMap.get(id))
              .filter(Boolean),
            objectIdsSet: new Set(),
            activityIdsSet: new Set(),
            completedUnits: 0,
            unitSummaryMap: new Map(),
            unitStates: []
          });
        }

        const group = groups.get(groupKey);
        if (!group.objectIdsSet.has(row.object_id)) {
          group.objectIdsSet.add(row.object_id);
          const isDone = row.unit_status === 'SELESAI' || row.activity_status === 'SELESAI';
          if (isDone) group.completedUnits += 1;
          group.unitStates.push(isDone);
          const normalizedName = String(row.object_name || '').replace(/\s*\(Unit\s*#\d+\)\s*$/i, '').trim() || row.object_name;
          const unitKey = `${row.category_code}|${normalizedName.toLowerCase()}`;
          if (!group.unitSummaryMap.has(unitKey)) {
            group.unitSummaryMap.set(unitKey, {
              name: normalizedName,
              categoryCode: row.category_code,
              count: 0,
              objectIds: []
            });
          }
          const summaryEntry = group.unitSummaryMap.get(unitKey);
          summaryEntry.count += 1;
          summaryEntry.objectIds.push(row.object_id);
        }
        if (row.activity_id) {
          group.activityIdsSet.add(row.activity_id);
        }
      }

      const items = [...groups.values()].map((g) => {
        const totalUnits = g.objectIdsSet.size;
        const allDone = totalUnits > 0 && g.unitStates.every(Boolean);
        const confirmationStatus = allDone ? 'DONE' : g.rawConfirmationStatus;
        return {
          groupKey: g.groupKey,
          orderId: g.orderId,
          orderNo: g.orderNo,
          poNumber: g.poNumber,
          bookingDocumentType: g.bookingDocumentType,
          orderStatus: g.orderStatus,
          serviceType: g.serviceType,
          clientId: g.clientId,
          clientName: g.clientName,
          locationName: g.locationName,
          locationCity: g.locationCity,
          contactName: g.contactName,
          contactPhone: g.contactPhone,
          plannedDate: g.plannedDate,
          plannedEndDate: g.plannedEndDate,
          plannedStartTime: g.plannedStartTime,
          confirmationStatus,
          notes: g.notes,
          inspectors: g.inspectors,
          unitSummaries: [...g.unitSummaryMap.values()],
          totalUnits,
          completedUnits: g.completedUnits,
          objectIds: [...g.objectIdsSet],
          activityIds: [...g.activityIdsSet]
        };
      });

      items.sort((a, b) => {
        const rank = (x) => (x.confirmationStatus === 'DONE' ? 2 : x.plannedDate ? 0 : 1);
        const diff = rank(a) - rank(b);
        if (diff !== 0) return diff;
        if (a.plannedDate && b.plannedDate && a.plannedDate !== b.plannedDate) {
          return a.plannedDate.localeCompare(b.plannedDate);
        }
        if ((a.plannedStartTime || '') !== (b.plannedStartTime || '')) {
          return (a.plannedStartTime || '99:99').localeCompare(b.plannedStartTime || '99:99');
        }
        return (a.clientName || '').localeCompare(b.clientName || '');
      });

      const summary = {
        totalVisits: items.length,
        unscheduledCount: items.filter((it) => it.confirmationStatus === 'UNSCHEDULED').length,
        unassignedCount: items.filter((it) => it.plannedDate && it.confirmationStatus !== 'DONE' && it.inspectors.length === 0).length,
        tentativeCount: items.filter((it) => it.confirmationStatus === 'TENTATIF').length,
        confirmedCount: items.filter((it) => it.confirmationStatus === 'CONFIRMED').length,
        doneCount: items.filter((it) => it.confirmationStatus === 'DONE').length
      };

      return res.json({ items, summary });
    } catch (err) {
      return next(err);
    }
  }
);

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
