import { legacyOrderAssignmentSql } from '../services/inspection-activities.js';
import { incompleteDocumentsSql } from '../services/workflow.js';
import { readReportSource } from '../services/report-source.js';
import { publishedLhppSql, reviewStatusSql } from '../services/lhpp-status.js';
import fs from 'node:fs';
import { Router } from 'express';
import { query } from '../database/pool.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import { computeInspectorDuration, toJakartaDateKey } from '../services/duration-sla.js';
import { getCalibrationTools, summarizeCalibrationTools } from '../services/calibration-tools.js';
import { resolveAttachmentPath } from '../storage/file-storage.js';
import { escapeCsvCell } from '../utils/csv.js';
import { formatBookingRef } from '../utils/booking-ref.js';
import { AppError } from '../utils/http.js';

// Satu Booking tanpa tanggal dihitung sekali; jadwal tanpa tim dihitung per kunjungan.
const scheduleActionsSql = `
  (SELECT count(DISTINCT oo.order_id)::int
   FROM order_objects oo JOIN orders o ON o.id = oo.order_id
   LEFT JOIN inspection_activities ia ON ia.order_object_id = oo.id AND ia.status <> 'DIBATALKAN'
   WHERE o.status NOT IN ('SELESAI','DIBATALKAN') AND oo.unit_status NOT IN ('SELESAI','DIBATALKAN')
     AND ia.planned_date IS NULL AND ia.status IS DISTINCT FROM 'SELESAI') AS awaiting_schedule,
  (SELECT count(DISTINCT (ia.order_id, ia.planned_date, ia.planned_end_date,
                        to_char(ia.planned_start_time, 'HH24:MI'), coalesce(ia.confirmation_status, 'CONFIRMED')))::int
   FROM inspection_activities ia JOIN orders o ON o.id = ia.order_id
   JOIN order_objects oo ON oo.id = ia.order_object_id
   WHERE o.status NOT IN ('SELESAI','DIBATALKAN') AND oo.unit_status NOT IN ('SELESAI','DIBATALKAN')
     AND ia.planned_date IS NOT NULL AND ia.status NOT IN ('SELESAI','DIBATALKAN')
     AND ia.inspector_id IS NULL AND NOT EXISTS (
       SELECT 1 FROM inspection_activity_inspectors member WHERE member.activity_id = ia.id
     )) AS unassigned_schedules`;

const router = Router();
router.use(authenticate);

async function inspectorCanAccessAttachment(file, inspectorId) {
  if (file.owner_type === 'USER_AVATAR') return true;
  if (file.owner_type === 'USER_SIGNATURE') {
    return file.owner_id === inspectorId || file.uploaded_by === inspectorId;
  }
  const accessQueries = {
    OBJECT: `SELECT EXISTS (
      SELECT 1 FROM order_objects oo
      JOIN assignments a ON a.order_id = oo.order_id
      WHERE oo.object_id = $1 AND a.inspector_id = $2 AND a.status IN ('MENUNGGU', 'DITERIMA')
    ) AS allowed`,
    PO_ATTACHMENT: `SELECT EXISTS (
      SELECT 1 FROM assignments
      WHERE order_id = $1 AND inspector_id = $2 AND status IN ('MENUNGGU', 'DITERIMA')
    ) AS allowed`,
    ORDER_PO: `SELECT EXISTS (
      SELECT 1 FROM assignments
      WHERE order_id = $1 AND inspector_id = $2 AND status IN ('MENUNGGU', 'DITERIMA')
    ) AS allowed`,
    INSPECTION_FINDING: `SELECT EXISTS (
      SELECT 1 FROM inspections i
      LEFT JOIN inspection_findings f ON f.inspection_id = i.id
      WHERE (i.id = $1 OR f.id = $1) AND i.inspector_id = $2
    ) AS allowed`,
    INSPECTION_SIGNATURE: `SELECT EXISTS (
      SELECT 1 FROM inspections i
      WHERE i.id = $1 AND i.inspector_id = $2
    ) AS allowed`,
    BAP_SIGNATURE: `SELECT EXISTS (
      SELECT 1 FROM bap_documents b
      JOIN inspections i ON i.id = b.inspection_id
      WHERE b.id = $1 AND i.inspector_id = $2
    ) AS allowed`,
    BAP_PDF: `SELECT EXISTS (
      SELECT 1 FROM bap_documents b
      JOIN inspections i ON i.id = b.inspection_id
      WHERE b.id = $1 AND i.inspector_id = $2
    ) AS allowed`,
    LHPP_PDF: `SELECT EXISTS (
      SELECT 1 FROM lhpp_documents l
      JOIN inspections i ON i.id = l.inspection_id
      WHERE l.id = $1 AND (i.inspector_id = $2 OR l.specialist_ak3_id = $2)
    ) AS allowed`,
    LHPP_PHOTO: `SELECT EXISTS (
      SELECT 1 FROM lhpp_documents l
      JOIN inspections i ON i.id = l.inspection_id
      WHERE l.id = $1 AND (i.inspector_id = $2 OR l.specialist_ak3_id = $2)
    ) AS allowed`,
    LHPP_SOURCE: `SELECT EXISTS (
      SELECT 1 FROM lhpp_documents l
      JOIN inspections i ON i.id = l.inspection_id
      WHERE l.id = $1 AND (i.inspector_id = $2 OR l.specialist_ak3_id = $2)
    ) AS allowed`,
    LHPP_DOCX: `SELECT EXISTS (
      SELECT 1 FROM lhpp_documents l
      JOIN inspections i ON i.id = l.inspection_id
      WHERE l.id = $1 AND (i.inspector_id = $2 OR l.specialist_ak3_id = $2)
    ) AS allowed`,
    OPERATIONAL_ISSUE: `SELECT EXISTS (
      SELECT 1 FROM operational_issues oi
      LEFT JOIN assignments a ON a.order_id = oi.order_id AND a.inspector_id = $2 AND a.status IN ('MENUNGGU', 'DITERIMA')
      WHERE oi.id = $1 AND (oi.reported_by = $2 OR a.id IS NOT NULL)
    ) AS allowed`
  };
  const sql = accessQueries[file.owner_type];
  if (!sql) return false;
  const { rows } = await query(sql, [file.owner_id, inspectorId]);
  return rows[0].allowed;
}

const MARKETING_ALLOWED_ATTACHMENT_TYPES = new Set([
  'USER_AVATAR',
  'PO_ATTACHMENT',
  'ORDER_PO',
  'OBJECT',
  'LHPP_PDF',
  'BAP_PDF',
  'SUKET',
  'DISTRIBUTION_PROOF'
]);

const OFFICE_AND_EXEC_ALLOWED_ATTACHMENT_TYPES = new Set([
  'USER_AVATAR',
  'PO_ATTACHMENT',
  'ORDER_PO',
  'OBJECT',
  'INSPECTION_FINDING',
  'INSPECTION_SIGNATURE',
  'BAP_SIGNATURE',
  'BAP_PDF',
  'LHPP_PDF',
  'LHPP_DOCX',
  'LHPP_PHOTO',
  'LHPP_SOURCE',
  'SUKET',
  'DISTRIBUTION_PROOF',
  'OPERATIONAL_ISSUE'
]);

async function canRoleAccessAttachment(file, user) {
  const role = user?.role;
  if (role === 'ADMIN_SISTEM') return true;
  if (file.owner_type === 'USER_AVATAR') return true;
  if (file.owner_type === 'USER_SIGNATURE') {
    if (file.owner_id === user.id || file.uploaded_by === user.id) return true;
    if (['ADMIN_KANTOR', 'PIMPINAN', 'MANAGER'].includes(role)) {
      const { rows } = await query(
        `SELECT (
           EXISTS (SELECT 1 FROM bap_documents b WHERE b.inspector_signature_file_id = $1)
           OR EXISTS (SELECT 1 FROM users u
                      JOIN inspections i ON i.inspector_id = u.id
                      WHERE u.signature_file_id = $1
                        AND (EXISTS (SELECT 1 FROM bap_documents b WHERE b.inspection_id = i.id)
                             OR EXISTS (SELECT 1 FROM lhpp_documents l WHERE l.inspection_id = i.id)))
         ) AS allowed`,
        [file.id]
      );
      return Boolean(rows[0]?.allowed);
    }
    return false;
  }
  if (['AHLI_K3', 'INSPECTOR'].includes(role)) {
    return inspectorCanAccessAttachment(file, user.id);
  }
  if (role === 'MARKETING') {
    return MARKETING_ALLOWED_ATTACHMENT_TYPES.has(file.owner_type);
  }
  if (role === 'ADMIN_KANTOR') {
    if (file.owner_type === 'LHPP_TEMPLATE_DOCX') return true;
    return OFFICE_AND_EXEC_ALLOWED_ATTACHMENT_TYPES.has(file.owner_type);
  }
  if (['PIMPINAN', 'MANAGER'].includes(role)) {
    return OFFICE_AND_EXEC_ALLOWED_ATTACHMENT_TYPES.has(file.owner_type);
  }
  return false;
}

function getTrendSql(periodParam) {
  const normalized = String(periodParam || '').toUpperCase();
  if (normalized === '7D') {
    return `
      SELECT to_char(d, 'YYYY-MM-DD') AS month_key,
             to_char(d, 'DD Mon') AS month_label,
             coalesce(count(o.id), 0)::int AS order_count,
             coalesce(sum(case when o.status = 'SELESAI' then 1 else 0 end), 0)::int AS completed_count
      FROM generate_series(
        date_trunc('day', now() - interval '6 days'),
        date_trunc('day', now()),
        interval '1 day'
      ) d
      LEFT JOIN orders o ON date_trunc('day', o.created_at) = d
      GROUP BY d
      ORDER BY d ASC
    `;
  }
  if (normalized === '30D') {
    return `
      SELECT to_char(d, 'YYYY-MM-DD') AS month_key,
             to_char(d, 'DD Mon') AS month_label,
             coalesce(count(o.id), 0)::int AS order_count,
             coalesce(sum(case when o.status = 'SELESAI' then 1 else 0 end), 0)::int AS completed_count
      FROM generate_series(
        date_trunc('week', now() - interval '4 weeks'),
        date_trunc('week', now()),
        interval '1 week'
      ) d
      LEFT JOIN orders o ON date_trunc('week', o.created_at) = d
      GROUP BY d
      ORDER BY d ASC
    `;
  }
  if (normalized === '90D') {
    return `
      SELECT to_char(d, 'YYYY-MM') AS month_key,
             to_char(d, 'Mon') AS month_label,
             coalesce(count(o.id), 0)::int AS order_count,
             coalesce(sum(case when o.status = 'SELESAI' then 1 else 0 end), 0)::int AS completed_count
      FROM generate_series(
        date_trunc('month', now() - interval '2 months'),
        date_trunc('month', now()),
        interval '1 month'
      ) d
      LEFT JOIN orders o ON date_trunc('month', o.created_at) = d
      GROUP BY d
      ORDER BY d ASC
    `;
  }
  if (normalized === '1Y') {
    return `
      SELECT to_char(d, 'YYYY-MM') AS month_key,
             to_char(d, 'Mon YY') AS month_label,
             coalesce(count(o.id), 0)::int AS order_count,
             coalesce(sum(case when o.status = 'SELESAI' then 1 else 0 end), 0)::int AS completed_count
      FROM generate_series(
        date_trunc('month', now() - interval '11 months'),
        date_trunc('month', now()),
        interval '1 month'
      ) d
      LEFT JOIN orders o ON date_trunc('month', o.created_at) = d
      GROUP BY d
      ORDER BY d ASC
    `;
  }
  return `
    SELECT to_char(d, 'YYYY-MM') AS month_key,
           to_char(d, 'Mon') AS month_label,
           coalesce(count(o.id), 0)::int AS order_count,
           coalesce(sum(case when o.status = 'SELESAI' then 1 else 0 end), 0)::int AS completed_count
    FROM generate_series(
      date_trunc('month', now() - interval '5 months'),
      date_trunc('month', now()),
      interval '1 month'
    ) d
    LEFT JOIN orders o ON date_trunc('month', o.created_at) = d
    GROUP BY d
    ORDER BY d ASC
  `;
}

// MP-01: Dasbor berdasarkan peran dan data aktual dari database (tanpa angka fiktif)
router.get('/summary', async (req, res, next) => {
  try {
    const role = req.user.role;

    if (['AHLI_K3', 'INSPECTOR'].includes(role)) {
      const [myAssignments, myInspections, myLhpp, myBap, assignedUnits, pendingAk3Res, recentActivitiesRes] = await Promise.all([
        query(
          `SELECT a.id, a.status AS assignment_status, a.created_at,
                  o.id AS order_id, o.order_no, o.po_number, o.status AS order_status, o.service_type,
                  c.name AS client_name, c.address AS client_address,
                  cl.name AS location_name, cl.city AS location_city,
                  s.start_at, s.end_at
           FROM assignments a
           JOIN orders o ON o.id = a.order_id
           JOIN clients c ON c.id = o.client_id
           LEFT JOIN client_locations cl ON cl.id = o.location_id
           LEFT JOIN schedules s ON s.order_id = o.id
           WHERE a.inspector_id = $1 AND a.status IN ('MENUNGGU', 'DITERIMA')
           ORDER BY COALESCE(s.start_at, o.created_at) ASC`,
          [req.user.id]
        ),
        query(
          `SELECT count(*)::int AS total,
                  count(*) FILTER (WHERE status = 'DRAF')::int AS draft_count,
                  count(*) FILTER (WHERE status = 'TERKIRIM')::int AS submitted_count
           FROM inspections WHERE inspector_id = $1`,
          [req.user.id]
        ),
        query(
          `SELECT count(*) FILTER (WHERE i.inspector_id = $1 AND l.status IN ('DIKEMBALIKAN', 'REVISI_INSPECTOR', 'PERLU_REVISI'))::int AS returned_count,
                  count(*) FILTER (WHERE l.status = 'MENUNGGU_PENGESAHAN_AK3' AND l.specialist_ak3_id = $1)::int AS waiting_ak3_count,
                  count(*) FILTER (WHERE l.status IN (${publishedLhppSql}))::int AS published_count
           FROM lhpp_documents l
           JOIN inspections i ON i.id = l.inspection_id
           WHERE i.inspector_id = $1 OR l.specialist_ak3_id = $1`,
          [req.user.id]
        ),
        query(
          `SELECT count(*) FILTER (WHERE b.status = 'DRAF')::int AS draft_bap_count,
                  count(*) FILTER (WHERE b.status = 'FINAL')::int AS final_bap_count
           FROM bap_documents b
           JOIN inspections i ON i.id = b.inspection_id
           WHERE i.inspector_id = $1`,
          [req.user.id]
        ),
        query(
          `SELECT oo.order_id, oo.object_id, COALESCE(act.status, oo.unit_status) AS unit_status, act.id AS activity_id, act.status AS activity_status, act.inspection_type_code AS activity_type_code, typ.name AS activity_type_name, oo.scope_items, oo.proposed_date, oo.unit_notes,
                  o.order_no, o.po_number, o.po_date, o.service_type, o.notes AS order_notes,
                  c.name AS client_name, c.address AS client_address, c.phone AS client_phone,
                  cl.name AS location_name, cl.address AS location_address, cl.city AS location_city,
                  cc.name AS contact_name, cc.phone AS contact_phone, cc.email AS contact_email,
                  t.name AS object_name, t.brand, t.manufacturer, t.model, t.manufacture_year,
                  COALESCE(NULLIF(NULLIF(btrim(i.general_data->>'serial_number'), ''), '-'), t.serial_number) AS serial_number, t.capacity, t.install_location,
                  (act.inspector_id IS NULL AND (SELECT count(*) FROM inspection_activity_inspectors team WHERE team.activity_id = act.id) > 1) AS team_available,
                  oc.code AS category_code, oc.name AS category_name,
                  act.planned_date::text AS planned_date,
                  act.planned_end_date::text AS planned_end_date,
                  act.confirmation_status,
                  COALESCE(act.planned_start_at, CASE WHEN act.planned_date IS NULL THEN s.start_at END) AS start_at,
                  COALESCE(act.planned_end_at, CASE WHEN act.planned_date IS NULL THEN s.end_at END) AS end_at,
                  s.notes AS schedule_notes,
                  i.id AS inspection_id, i.status AS inspection_status,
                  i.inspected_at, i.general_data AS inspection_general_data,
                  EXISTS (
                    SELECT 1 FROM inspections completed
                    WHERE completed.order_id = oo.order_id AND completed.object_id = oo.object_id
                      AND completed.activity_id IS NOT DISTINCT FROM act.id
                      AND completed.inspector_id <> $1 AND completed.status <> 'DRAF'
                  ) AS inspection_submitted_by_another,
                  b.id AS bap_id, b.bap_no, b.status AS bap_status,
                  l.id AS lhpp_id, l.lhpp_no, l.status AS lhpp_status, l.review_notes,
                  l.submitted_to_admin_at, l.first_submitted_at, l.reviewed_at, l.updated_at AS lhpp_updated_at,
                  asg.id AS assignment_id, asg.status AS assignment_status, asg.reject_reason
           FROM order_objects oo
           JOIN orders o ON o.id = oo.order_id
           JOIN clients c ON c.id = o.client_id
           LEFT JOIN client_locations cl ON cl.id = o.location_id
           LEFT JOIN client_contacts cc ON cc.id = o.contact_id
           JOIN test_objects t ON t.id = oo.object_id
           JOIN object_categories oc ON oc.id = t.category_id
           LEFT JOIN schedules s ON s.order_id = o.id
           LEFT JOIN inspection_activities act ON act.order_object_id = oo.id
           LEFT JOIN inspection_types typ ON typ.code = act.inspection_type_code
           LEFT JOIN inspections i ON i.order_id = oo.order_id AND i.object_id = oo.object_id
             AND i.activity_id IS NOT DISTINCT FROM act.id
             AND i.inspector_id = $1
           LEFT JOIN bap_documents b ON b.inspection_id = i.id
           LEFT JOIN lhpp_documents l ON l.inspection_id = i.id
           LEFT JOIN LATERAL (
             SELECT id, status, reject_reason
             FROM assignments
             WHERE order_id = o.id AND inspector_id = $1 AND status IN ('MENUNGGU', 'DITERIMA')
             ORDER BY created_at DESC
             LIMIT 1
           ) asg ON true
           WHERE (
             act.inspector_id = $1
             OR (act.inspector_id IS NULL AND EXISTS (
               SELECT 1 FROM inspection_activity_inspectors iai
               WHERE iai.activity_id = act.id AND iai.inspector_id = $1
             ))
             OR (act.inspector_id IS NULL AND act.id IS NULL AND (oo.inspector_id = $1 OR (oo.inspector_id IS NULL AND ${legacyOrderAssignmentSql} AND o.id IN (
               SELECT order_id FROM assignments WHERE inspector_id = $1 AND status IN ('MENUNGGU','DITERIMA')
             ))))
             OR (act.inspector_id IS NULL AND act.id IS NOT NULL AND NOT EXISTS (
               SELECT 1 FROM inspection_activity_inspectors iai WHERE iai.activity_id = act.id
             ) AND (oo.inspector_id = $1 OR (oo.inspector_id IS NULL AND ${legacyOrderAssignmentSql} AND o.id IN (
               SELECT order_id FROM assignments WHERE inspector_id = $1 AND status IN ('MENUNGGU','DITERIMA')
             ))))
           )
           AND COALESCE(act.status, oo.unit_status) <> 'DIBATALKAN'
           ORDER BY COALESCE(s.start_at, o.created_at) ASC`,
          [req.user.id]
        ),
        query(
          `SELECT l.id, l.lhpp_no, l.version, l.forwarded_to_ak3_at,
                  o.order_no, o.po_number,
                  c.name AS client_name,
                  t.name AS object_name, t.serial_number,
                  oc.code AS category_code, oc.name AS category_name,
                  u.full_name AS inspector_name
           FROM lhpp_documents l
           JOIN inspections i ON i.id = l.inspection_id
           JOIN orders o ON o.id = i.order_id
           JOIN clients c ON c.id = o.client_id
           JOIN test_objects t ON t.id = i.object_id
           JOIN object_categories oc ON oc.id = t.category_id
           JOIN users u ON u.id = i.inspector_id
           WHERE l.status = 'MENUNGGU_PENGESAHAN_AK3' AND l.specialist_ak3_id = $1
           ORDER BY COALESCE(l.forwarded_to_ak3_at, l.updated_at) ASC
           LIMIT 20`,
          [req.user.id]
        ),
        query(
          `SELECT a.id, a.action, a.entity, a.entity_id, a.summary, a.created_at,
                  u.full_name AS user_name, u.role AS user_role
           FROM audit_logs a
           LEFT JOIN users u ON u.id = a.user_id
           WHERE a.user_id = $1
           ORDER BY a.created_at DESC
           LIMIT 8`,
          [req.user.id]
        )
      ]);

      const inspLhppIds = assignedUnits.rows.map((r) => r.lhpp_id).filter(Boolean);
      const inspRevMap = new Map();
      if (inspLhppIds.length > 0) {
        const { rows: revRows } = await query(
          `SELECT lhpp_id, action, note, created_at
           FROM lhpp_revisions
           WHERE lhpp_id = ANY($1::uuid[])
           ORDER BY created_at ASC`,
          [inspLhppIds]
        );
        for (const rev of revRows) {
          const list = inspRevMap.get(rev.lhpp_id) || [];
          list.push(rev);
          inspRevMap.set(rev.lhpp_id, list);
        }
      }
      const now = new Date();
      const enrichedUnits = assignedUnits.rows.map((row) => {
        const gd = row.inspection_general_data && typeof row.inspection_general_data === 'object' ? row.inspection_general_data : {};
        return {
          ...row,
          inspectorDuration: computeInspectorDuration({
            inspectedAt: gd.inspection_date || row.inspected_at,
            submittedToAdminAt: row.submitted_to_admin_at,
            firstSubmittedAt: row.first_submitted_at,
            status: row.lhpp_status || 'DRAF',
            lastReturnedAt: row.reviewed_at || row.lhpp_updated_at,
            revisions: row.lhpp_id ? (inspRevMap.get(row.lhpp_id) || []) : [],
            now
          })
        };
      });

      return res.json({
        role,
        metrics: {
          activeAssignments: myAssignments.rows.length,
          pendingConfirmation: 0,
          draftInspections: myInspections.rows[0].draft_count,
          submittedInspections: myInspections.rows[0].submitted_count,
          draftBap: myBap.rows[0].draft_bap_count,
          finalBap: myBap.rows[0].final_bap_count,
          bapDraft: myBap.rows[0].draft_bap_count,
          returnedLhpp: myLhpp.rows[0].returned_count,
          lhppReturned: myLhpp.rows[0].returned_count,
          lhppWaitingAk3: myLhpp.rows[0].waiting_ak3_count || 0,
          publishedLhpp: myLhpp.rows[0].published_count
        },
        myAssignments: myAssignments.rows,
        assignedUnits: enrichedUnits,
        pendingAk3Approvals: pendingAk3Res.rows,
        recentActivities: recentActivitiesRes.rows
      });
    }

    if (role === 'MARKETING') {
      const [
        clientRes,
        orderStatsRes,
        expiringStatsRes,
        pendingFollowupsRes,
        renewedClientsRes,
        recentOrdersRes,
        urgentExpiringRes,
        recentActivitiesRes,
        regionalMappingRes,
        monthlyTrendRes,
        mktExtraRes
      ] = await Promise.all([
        query(`SELECT count(*)::int AS count FROM clients WHERE is_active = true`),
        query(`
          SELECT
            count(*)::int AS total,
            count(*) FILTER (WHERE status IN ('ORDER_BARU', 'TERDAFTAR'))::int AS new_orders,
            count(*) FILTER (WHERE status IN ('TERJADWAL', 'DITUGASKAN', 'SEDANG_DIPERIKSA', 'MENUNGGU_LAPORAN', 'MENUNGGU_DOKUMEN'))::int AS active_orders,
            count(*) FILTER (WHERE status = 'SEDANG_DIPERIKSA')::int AS in_progress_orders,
            count(*) FILTER (WHERE status = 'SELESAI')::int AS completed_orders
          FROM orders
        `),
        query(`
          SELECT
            count(*) FILTER (WHERE days_remaining BETWEEN 0 AND 30)::int AS within_30_days,
            count(*) FILTER (WHERE days_remaining BETWEEN 0 AND 7)::int AS h7_count,
            count(*) FILTER (WHERE days_remaining BETWEEN 8 AND 14)::int AS h14_count,
            count(*) FILTER (WHERE days_remaining BETWEEN 15 AND 30)::int AS h30_count
          FROM (
            SELECT (COALESCE(s.valid_until, t.next_inspection_date) - CURRENT_DATE)::int AS days_remaining
            FROM test_objects t
            LEFT JOIN suket_documents s ON s.object_id = t.id AND s.status = 'TERBIT'
            WHERE t.is_active = true AND COALESCE(s.valid_until, t.next_inspection_date) IS NOT NULL
          ) sub
        `),
        query(`
          SELECT count(DISTINCT t.id)::int AS count
          FROM test_objects t
          JOIN clients c ON c.id = t.client_id
          LEFT JOIN LATERAL (
            SELECT s.valid_until FROM suket_documents s
            WHERE s.object_id = t.id AND s.status = 'TERBIT'
            ORDER BY s.valid_until DESC NULLS LAST LIMIT 1
          ) s ON true
          LEFT JOIN LATERAL (
            SELECT rf.status FROM renewal_followups rf
            WHERE rf.object_id = t.id OR rf.suket_id IN (SELECT id FROM suket_documents WHERE object_id = t.id)
            ORDER BY rf.created_at DESC LIMIT 1
          ) rf ON true
          WHERE t.is_active = true AND c.is_active = true
            AND COALESCE(s.valid_until, t.next_inspection_date) IS NOT NULL
            AND (COALESCE(s.valid_until, t.next_inspection_date) - CURRENT_DATE) <= 90
            AND COALESCE(rf.status, 'BELUM_DITINDAKLANJUTI') NOT IN ('SUDAH_JADI_PO_BARU', 'DITUNDA')
        `),
        query(`
          SELECT count(DISTINCT client_id)::int AS count
          FROM orders
          WHERE service_type = 'PERPANJANGAN' OR renewal_of_suket IS NOT NULL
        `),
        query(`
          SELECT o.id, o.order_no, o.po_number, o.service_type, o.status, o.created_at,
                 c.name AS client_name,
                 (SELECT count(*)::int FROM order_objects oo WHERE oo.order_id = o.id) AS unit_count
          FROM orders o
          JOIN clients c ON c.id = o.client_id
          ORDER BY o.created_at DESC
          LIMIT 6
        `),
        query(`
          SELECT t.id, t.name, t.serial_number, t.capacity, oc.code AS category_code,
                 c.name AS client_name, c.id AS client_id,
                 (SELECT cc.name FROM client_contacts cc WHERE cc.client_id = c.id AND cc.is_active = true ORDER BY cc.is_reminder_recipient DESC, cc.is_primary DESC, cc.created_at DESC LIMIT 1) AS contact_name,
                 (SELECT cc.phone FROM client_contacts cc WHERE cc.client_id = c.id AND cc.is_active = true ORDER BY cc.is_reminder_recipient DESC, cc.is_primary DESC, cc.created_at DESC LIMIT 1) AS contact_phone,
                 COALESCE(s.valid_until, t.next_inspection_date) AS valid_until,
                 (COALESCE(s.valid_until, t.next_inspection_date) - CURRENT_DATE)::int AS days_remaining,
                 COALESCE(rf.status, 'BELUM_DITINDAKLANJUTI') AS followup_status
          FROM test_objects t
          JOIN clients c ON c.id = t.client_id
          JOIN object_categories oc ON oc.id = t.category_id
          LEFT JOIN LATERAL (
            SELECT s1.valid_until FROM suket_documents s1
            WHERE s1.object_id = t.id AND s1.status = 'TERBIT'
            ORDER BY s1.valid_until DESC NULLS LAST LIMIT 1
          ) s ON true
          LEFT JOIN LATERAL (
            SELECT rf1.status FROM renewal_followups rf1
            WHERE rf1.object_id = t.id OR rf1.suket_id IN (SELECT id FROM suket_documents WHERE object_id = t.id)
            ORDER BY rf1.created_at DESC LIMIT 1
          ) rf ON true
          WHERE t.is_active = true
            AND COALESCE(s.valid_until, t.next_inspection_date) IS NOT NULL
            AND (COALESCE(s.valid_until, t.next_inspection_date) - CURRENT_DATE) BETWEEN -30 AND 60
          ORDER BY days_remaining ASC
          LIMIT 8
        `),
        query(`
          SELECT a.id, a.action, a.entity, a.entity_id, a.summary, a.created_at,
                 u.full_name AS user_name, u.role AS user_role
          FROM audit_logs a
          LEFT JOIN users u ON u.id = a.user_id
          WHERE u.role = 'MARKETING' OR a.user_id = $1
          ORDER BY a.created_at DESC
          LIMIT 8
        `, [req.user.id]),
        query(`
          SELECT coalesce(nullif(trim(r.name), ''), nullif(trim(cl.city), ''), 'Pusat / Jabodetabek') AS region_name,
                 count(DISTINCT o.id)::int AS order_count,
                 count(oo.id)::int AS unit_count,
                 count(DISTINCT c.id)::int AS client_count
          FROM orders o
          JOIN clients c ON c.id = o.client_id
          LEFT JOIN client_locations cl ON cl.id = o.location_id
          LEFT JOIN indonesia_regencies r ON r.id = cl.regency_id
          LEFT JOIN order_objects oo ON oo.order_id = o.id
          GROUP BY 1
          ORDER BY unit_count DESC, order_count DESC
          LIMIT 8
        `),
        query(getTrendSql(req.query.period)),
        query(`
          SELECT
            ${scheduleActionsSql},
            (SELECT count(*)::int FROM operational_issues
             WHERE status NOT IN ('SELESAI', 'TIDAK_DAPAT_DILANJUTKAN')) AS open_issues,
            (SELECT count(*)::int FROM operational_issues
             WHERE status NOT IN ('SELESAI', 'TIDAK_DAPAT_DILANJUTKAN') AND priority = 'TINGGI') AS high_priority_issues
        `).catch(() => ({ rows: [{ unassigned_schedules: 0, open_issues: 0, high_priority_issues: 0 }] }))
      ]);

      const ordStats = orderStatsRes.rows[0] || {};
      const expStats = expiringStatsRes.rows[0] || {};
      const mktExtra = mktExtraRes?.rows?.[0] || {};

      return res.json({
        role,
        metrics: {
          managedClients: clientRes.rows[0]?.count || 0,
          newOrders: ordStats.new_orders || 0,
          activeOrders: ordStats.active_orders || 0,
          awaitingScheduleOrders: mktExtra.awaiting_schedule || 0,
          inProgressOrders: ordStats.in_progress_orders || 0,
          completedOrders: ordStats.completed_orders || 0,
          totalOrders: ordStats.total || 0,
          expiringUnitsCount: expStats.within_30_days || 0,
          suketExpiring30d: expStats.within_30_days || 0,
          remindersH7: expStats.h7_count || 0,
          remindersH14: expStats.h14_count || 0,
          remindersH30: expStats.h30_count || 0,
          pendingFollowupsCount: pendingFollowupsRes.rows[0]?.count || 0,
          pendingFollowups: pendingFollowupsRes.rows[0]?.count || 0,
          renewedClientsCount: renewedClientsRes.rows[0]?.count || 0,
          unassignedSchedules: mktExtra.unassigned_schedules || 0,
          openIssues: mktExtra.open_issues || 0,
          highPriorityIssues: mktExtra.high_priority_issues || 0
        },
        recentOrders: recentOrdersRes.rows,
        urgentExpiringUnits: urgentExpiringRes.rows,
        recentActivities: recentActivitiesRes.rows,
        analytics: {
          monthlyTrend: monthlyTrendRes.rows,
          regionalMapping: regionalMappingRes.rows
        }
      });
    }

    const trendSql = getTrendSql(req.query.period);

    const canViewGlobalAudit = ['ADMIN_SISTEM', 'PIMPINAN', 'MANAGER'].includes(role);
    const isPimpinanRole = ['PIMPINAN', 'MANAGER'].includes(role);
    const isSuperAdminRole = role === 'ADMIN_SISTEM';
    const [
      orderCounts,
      lhppCounts,
      expiringCounts,
      clientObjCounts,
      workload,
      recentOrders,
      overdueRes,
      categoryDistributionRes,
      regionalMappingRes,
      monthlyTrendRes,
      recentActivitiesRes,
      unitStatusRes,
      operationalIssuesRes,
      documentPipelineRes,
      adminStatsRes,
      fieldOpsRes,
      myPendingAk3Res
    ] = await Promise.all([
      query(`
        SELECT count(*)::int AS total,
               count(*) FILTER (WHERE status = 'DIBATALKAN')::int AS cancelled_orders,
               count(*) FILTER (WHERE status IN ('ORDER_BARU','TERDAFTAR'))::int AS new_orders,
               count(*) FILTER (WHERE status IN ('TERJADWAL','DITUGASKAN'))::int AS scheduled_orders,
               count(*) FILTER (WHERE status = 'SEDANG_DIPERIKSA')::int AS inspecting_orders,
               count(*) FILTER (WHERE status IN ('TERJADWAL','DITUGASKAN','SEDANG_DIPERIKSA','MENUNGGU_LAPORAN','MENUNGGU_DOKUMEN'))::int AS active_orders,
               count(*) FILTER (WHERE status = 'SELESAI')::int AS completed_orders,
               round(avg(EXTRACT(EPOCH FROM (completed_at - created_at)) / 3600)::numeric, 1) AS avg_completion_hours
        FROM orders
      `),
      query(`
        SELECT count(*)::int AS total,
               count(*) FILTER (WHERE (${reviewStatusSql}) IN ('DRAF', 'SIAP_PREVIEW'))::int AS draft_count,
               count(*) FILTER (WHERE (${reviewStatusSql}) IN ('MENUNGGU_REVIEW_ADMIN', 'MENUNGGU_PENGESAHAN_AK3'))::int AS ready_finalize,
               count(*) FILTER (WHERE (${reviewStatusSql}) = 'MENUNGGU_REVIEW_ADMIN')::int AS waiting_admin_review,
               count(*) FILTER (WHERE status = 'MENUNGGU_PENGESAHAN_AK3')::int AS waiting_ak3,
               count(*) FILTER (WHERE status = 'MENUNGGU_DISTRIBUSI_ADMIN')::int AS waiting_distribution,
               count(*) FILTER (WHERE status = 'DISTRIBUSI_PROSES')::int AS dist_in_progress,
               count(*) FILTER (WHERE status IN ('FINAL', 'TERBIT', 'MENUNGGU_DISTRIBUSI_ADMIN', 'DISTRIBUSI_PROSES', 'SELESAI_DISTRIBUSI'))::int AS published,
               count(*) FILTER (WHERE status IN ('DIKEMBALIKAN', 'REVISI_INSPECTOR', 'PERLU_REVISI'))::int AS returned
        FROM lhpp_documents l
      `),
      query(`
        SELECT count(*) FILTER (WHERE (valid_until - CURRENT_DATE) BETWEEN 0 AND 30)::int AS within_30_days,
               count(*) FILTER (WHERE (valid_until - CURRENT_DATE) BETWEEN 0 AND 90)::int AS within_90_days,
               count(*) FILTER (WHERE (valid_until - CURRENT_DATE) < 0)::int AS expired_count
        FROM suket_documents
        WHERE status = 'TERBIT' AND valid_until IS NOT NULL
      `),
      query(`
        SELECT (SELECT count(*)::int FROM clients WHERE is_active = true) AS active_clients,
               (SELECT count(*)::int FROM test_objects WHERE is_active = true) AS active_objects
      `),
      query(`
        SELECT u.id, u.full_name,
               count(DISTINCT a.id) FILTER (WHERE a.status IN ('MENUNGGU','DITERIMA') AND o.status NOT IN ('SELESAI','DIBATALKAN'))::int AS active_assignments,
               count(DISTINCT a.id) FILTER (WHERE a.status = 'MENUNGGU' AND o.status NOT IN ('SELESAI','DIBATALKAN'))::int AS pending_confirmations,
               (SELECT count(*)::int FROM order_objects oo JOIN orders o2 ON o2.id = oo.order_id WHERE oo.inspector_id = u.id AND oo.unit_status NOT IN ('SELESAI', 'DIBATALKAN') AND o2.status NOT IN ('SELESAI', 'DIBATALKAN')) AS assigned_units,
               (SELECT count(*)::int FROM inspections i WHERE i.inspector_id = u.id AND i.status = 'DRAF') AS draft_inspections,
               (SELECT count(*)::int FROM inspections i WHERE i.inspector_id = u.id AND i.status = 'TERKIRIM') AS completed_inspections,
               (SELECT count(*)::int FROM lhpp_documents l JOIN inspections i2 ON i2.id = l.inspection_id WHERE i2.inspector_id = u.id AND l.status IN ('DIKEMBALIKAN', 'REVISI_INSPECTOR', 'PERLU_REVISI')) AS revision_count,
               (SELECT count(*)::int FROM inspector_competencies ic WHERE ic.inspector_id = u.id AND ic.is_active = true AND ic.valid_until >= (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta')::date) AS valid_skp_count
        FROM users u
        LEFT JOIN assignments a ON a.inspector_id = u.id
        LEFT JOIN orders o ON o.id = a.order_id
        WHERE u.role IN ('AHLI_K3', 'INSPECTOR') AND u.is_active = true
        GROUP BY u.id, u.full_name
        ORDER BY active_assignments DESC, assigned_units DESC, u.full_name ASC
      `),
      query(`
        SELECT o.id, o.order_no, o.po_number, o.po_date, o.status, o.service_type, o.created_at,
               c.name AS client_name,
               count(oo.id) FILTER (WHERE oo.unit_status != 'DIBATALKAN')::int AS object_count,
               count(oo.id) FILTER (WHERE oo.unit_status <> 'DIBATALKAN' AND NOT ${incompleteDocumentsSql})::int AS completed_units,
               count(oo.id) FILTER (WHERE oo.unit_status IN ('SEDANG_DIPERIKSA', 'CHECKLIST_BELUM_LENGKAP', 'MENUNGGU_TTD'))::int AS inspecting_units,
               count(oo.id) FILTER (WHERE oo.unit_status IN ('FORM_TERKIRIM', 'PEMERIKSAAN_TERKIRIM', 'LHPP_DRAF', 'LHPP_DIPROSES', 'LHPP_SIAP_PREVIEW', 'LHPP_FINAL', 'BAP_DRAF', 'BAP_DIPROSES', 'BAP_SIAP_PREVIEW', 'MENUNGGU_REVIEW','LHPP_TERBIT','BAP_FINAL','SIAP_DISTRIBUSI','SEBAGIAN_DOKUMEN_DIKIRIM','SELESAI') AND ${incompleteDocumentsSql})::int AS waiting_doc_units,
               count(oo.id) FILTER (WHERE oo.unit_status IN ('PERLU_REVISI', 'REVISI'))::int AS revision_units
        FROM orders o
        JOIN clients c ON c.id = o.client_id
        LEFT JOIN order_objects oo ON oo.order_id = o.id
        GROUP BY o.id, c.name
        ORDER BY o.created_at DESC
        LIMIT 10
      `),
      query(`
        SELECT count(DISTINCT oo.id)::int AS overdue_count
        FROM order_objects oo
        JOIN orders o ON o.id = oo.order_id
        LEFT JOIN inspection_activities act ON act.order_object_id = oo.id AND act.status NOT IN ('SELESAI', 'DIBATALKAN')
        LEFT JOIN schedules s ON s.order_id = o.id
        WHERE o.status <> 'DIBATALKAN'
          AND oo.unit_status NOT IN ('SELESAI', 'DIBATALKAN')
          AND ${incompleteDocumentsSql}
          AND COALESCE(act.planned_end_at, (act.planned_date::timestamptz + interval '1 day'), s.end_at) < now()
      `),
      query(`
        SELECT oc.code, oc.name, count(oo.id)::int AS unit_count
        FROM object_categories oc
        LEFT JOIN test_objects t ON t.category_id = oc.id
        LEFT JOIN order_objects oo ON oo.object_id = t.id
        GROUP BY oc.id, oc.code, oc.name
        ORDER BY unit_count DESC, oc.code ASC
      `),
      query(`
        SELECT coalesce(nullif(trim(r.name), ''), nullif(trim(cl.city), ''), 'Pusat / Jabodetabek') AS region_name,
               count(DISTINCT o.id)::int AS order_count,
               count(oo.id)::int AS unit_count,
               count(DISTINCT c.id)::int AS client_count
        FROM orders o
        JOIN clients c ON c.id = o.client_id
        LEFT JOIN client_locations cl ON cl.id = o.location_id
        LEFT JOIN indonesia_regencies r ON r.id = cl.regency_id
        LEFT JOIN order_objects oo ON oo.order_id = o.id
        GROUP BY 1
        ORDER BY unit_count DESC, order_count DESC
        LIMIT 8
      `),
      query(trendSql),
      canViewGlobalAudit
        ? query(`
            SELECT a.id, a.action, a.entity, a.entity_id, a.summary, a.ip AS ip_address, a.created_at,
                   u.full_name AS user_name, u.role AS user_role
            FROM audit_logs a
            LEFT JOIN users u ON u.id = a.user_id
            ORDER BY a.created_at DESC
            LIMIT 8
          `)
        : Promise.resolve({ rows: [] }),
      query(`
        SELECT
          count(*) FILTER (WHERE oo.unit_status != 'DIBATALKAN')::int AS total_units,
          count(*) FILTER (WHERE oo.unit_status = 'DIBATALKAN')::int AS cancelled_units,
          count(*) FILTER (WHERE oo.unit_status IN ('BELUM_DIJADWALKAN', 'TERDAFTAR', 'MENUNGGU_PERSETUJUAN') AND ${incompleteDocumentsSql})::int AS unscheduled_units,
          count(*) FILTER (WHERE oo.unit_status IN ('TERJADWAL', 'DITUGASKAN') AND ${incompleteDocumentsSql})::int AS scheduled_units,
          count(*) FILTER (WHERE oo.unit_status IN ('BELUM_DIJADWALKAN', 'TERDAFTAR', 'MENUNGGU_PERSETUJUAN', 'TERJADWAL', 'DITUGASKAN') AND ${incompleteDocumentsSql})::int AS waiting_inspection_units,
          count(*) FILTER (WHERE oo.unit_status IN ('SEDANG_DIPERIKSA', 'CHECKLIST_BELUM_LENGKAP', 'MENUNGGU_TTD') AND ${incompleteDocumentsSql})::int AS inspecting_units,
          count(*) FILTER (WHERE oo.unit_status IN ('FORM_TERKIRIM', 'PEMERIKSAAN_TERKIRIM', 'LHPP_DRAF', 'LHPP_DIPROSES', 'LHPP_SIAP_PREVIEW', 'LHPP_MENUNGGU_REVIEW_ADMIN', 'LHPP_MENUNGGU_PENGESAHAN_AK3', 'LHPP_MENUNGGU_DISTRIBUSI', 'LHPP_FINAL', 'BAP_DRAF', 'BAP_DIPROSES', 'BAP_SIAP_PREVIEW', 'MENUNGGU_REVIEW','LHPP_TERBIT','BAP_FINAL','SIAP_DISTRIBUSI','SEBAGIAN_DOKUMEN_DIKIRIM','SELESAI') AND ${incompleteDocumentsSql})::int AS waiting_doc_units,
          count(*) FILTER (WHERE oo.unit_status IN ('PERLU_REVISI', 'REVISI') AND ${incompleteDocumentsSql})::int AS revision_units,
          count(*) FILTER (WHERE oo.unit_status <> 'DIBATALKAN' AND NOT ${incompleteDocumentsSql})::int AS completed_units
        FROM order_objects oo
        JOIN orders o ON o.id = oo.order_id
        WHERE o.status <> 'DIBATALKAN'
      `).catch(() => ({
        rows: [
          {
            total_units: 0,
            cancelled_units: 0,
            unscheduled_units: 0,
            scheduled_units: 0,
            waiting_inspection_units: 0,
            inspecting_units: 0,
            waiting_doc_units: 0,
            revision_units: 0,
            completed_units: 0
          }
        ]
      })),
      query(`
        SELECT
          count(*) FILTER (WHERE status NOT IN ('SELESAI', 'TIDAK_DAPAT_DILANJUTKAN'))::int AS open_issues,
          count(*) FILTER (WHERE status NOT IN ('SELESAI', 'TIDAK_DAPAT_DILANJUTKAN') AND priority = 'TINGGI')::int AS high_priority_issues
        FROM operational_issues
      `).catch(() => ({ rows: [{ open_issues: 0, high_priority_issues: 0 }] })),
      query(`
        SELECT
          (SELECT count(*)::int FROM bap_documents WHERE status = 'DRAF') AS bap_draft,
          (SELECT count(*)::int FROM bap_documents WHERE status = 'FINAL') AS bap_final,
          (SELECT count(*)::int FROM lhpp_documents WHERE status = 'SIAP_PREVIEW') AS lhpp_ready_preview,
          (SELECT count(*)::int FROM lhpp_documents WHERE status IN (${publishedLhppSql})) AS lhpp_published,
          (SELECT count(*)::int FROM suket_documents WHERE status = 'TERBIT') AS suket_published,
          (SELECT count(*)::int FROM suket_documents WHERE status IN ('BERKAS_DISIAPKAN', 'PERLU_PERBAIKAN')) AS suket_draft,
          (SELECT count(*)::int FROM suket_documents WHERE status = 'TERBIT' AND distribution_status = 'BELUM_DIKIRIM' AND COALESCE(payment_status, 'BELUM_BAYAR') = 'BELUM_BAYAR') AS suket_unpaid,
          (SELECT count(*)::int FROM suket_documents WHERE status = 'TERBIT' AND distribution_status = 'BELUM_DIKIRIM' AND payment_status = 'SUDAH_DIBAYAR') AS suket_ready_to_send,
          (SELECT count(*)::int FROM tracked_distributions WHERE status IN ('BELUM_DIKIRIM', 'SIAP_DIKIRIM', 'PERLU_KIRIM_ULANG')) AS dist_pending,
          (SELECT count(*)::int FROM tracked_distributions WHERE status = 'DIKIRIM') AS dist_dispatched,
          (SELECT count(*)::int FROM tracked_distributions WHERE status = 'DITERIMA') AS dist_received,
          ${scheduleActionsSql},
          (SELECT count(*)::int
           FROM tracked_distributions dd
           WHERE dd.document_type = 'LHPP'
             AND dd.target_destination = 'DISNAKER'
             AND dd.status IN ('DIKIRIM', 'DITERIMA')
             AND NOT EXISTS (
               SELECT 1 FROM suket_documents sk
               WHERE sk.lhpp_id = dd.document_id
             )
          ) AS suket_unregistered
      `),
      query(`
        SELECT
          (SELECT count(*)::int FROM users WHERE archived_at IS NULL) AS total_users,
          (SELECT count(*)::int FROM users WHERE is_active = true AND archived_at IS NULL) AS active_users,
          (SELECT count(*)::int FROM users WHERE role IN ('AHLI_K3', 'INSPECTOR') AND is_active = true AND archived_at IS NULL) AS total_inspectors,
          (SELECT count(*)::int FROM inspector_competencies ic JOIN users u ON u.id = ic.inspector_id WHERE u.archived_at IS NULL AND ic.is_active = true AND ic.valid_until >= CURRENT_DATE) AS valid_skp_count,
          (SELECT count(*)::int FROM inspector_competencies ic JOIN users u ON u.id = ic.inspector_id WHERE u.archived_at IS NULL AND ic.is_active = true AND ic.valid_until >= CURRENT_DATE AND (valid_until - CURRENT_DATE) <= 30) AS expiring_skp_count,
          (SELECT count(*)::int FROM inspector_competencies ic JOIN users u ON u.id = ic.inspector_id WHERE u.archived_at IS NULL AND ic.valid_until < CURRENT_DATE) AS expired_skp_count,
          (SELECT count(*)::int FROM audit_logs) AS total_audit_logs,
          (SELECT count(*)::int FROM database_backups) AS total_backups,
          (SELECT count(*)::int FROM inspection_domains WHERE is_active = true) AS total_domains,
          (SELECT count(*)::int FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE') AS total_tables,
          (SELECT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'audit_logs_no_update' AND NOT tgisinternal)) AS audit_trigger_active,
          version() AS pg_version,
          pg_size_pretty(pg_database_size(current_database())) AS db_size
      `).catch(() => ({ rows: [{}] })),
      query(`
        SELECT oo.id AS order_object_id, COALESCE(act.status, oo.unit_status) AS unit_status, act.id AS activity_id,
               o.id AS order_id, o.order_no, o.po_number,
               c.name AS client_name,
               t.id AS object_id, t.name AS object_name, t.serial_number,
               COALESCE(itype.name, act.inspection_type_code, oo.inspection_type_code, '-') AS inspection_type_name,
               COALESCE(act.inspector_id, oo.inspector_id, i.inspector_id) AS inspector_id,
               COALESCE(u.full_name, '-') AS inspector_name,
               act.planned_start_at,
               i.id AS inspection_id, i.inspected_at, i.general_data AS inspection_general_data,
               l.id AS lhpp_id, l.status AS lhpp_status, l.submitted_to_admin_at, l.first_submitted_at, l.reviewed_at, l.updated_at AS lhpp_updated_at
        FROM order_objects oo
        JOIN orders o ON o.id = oo.order_id
        JOIN clients c ON c.id = o.client_id
        JOIN test_objects t ON t.id = oo.object_id
        LEFT JOIN inspection_activities act ON act.order_object_id = oo.id AND act.status <> 'DIBATALKAN'
        LEFT JOIN inspection_types itype ON itype.code = COALESCE(act.inspection_type_code, oo.inspection_type_code)
        LEFT JOIN inspections i ON (i.activity_id = act.id OR (act.id IS NULL AND i.order_id = oo.order_id AND i.object_id = oo.object_id))
        LEFT JOIN lhpp_documents l ON l.inspection_id = i.id
        LEFT JOIN users u ON u.id = COALESCE(act.inspector_id, oo.inspector_id, i.inspector_id)
        WHERE oo.unit_status <> 'DIBATALKAN'
          AND o.status <> 'DIBATALKAN'
        ORDER BY COALESCE(act.planned_start_at, o.created_at) DESC
      `).catch(() => ({ rows: [] })),
      isPimpinanRole
        ? query(
            `SELECT l.id, l.lhpp_no, l.version, l.forwarded_to_ak3_at,
                    o.order_no, o.po_number,
                    c.name AS client_name,
                    t.name AS object_name, t.serial_number,
                    oc.code AS category_code, oc.name AS category_name,
                    u.full_name AS inspector_name
             FROM lhpp_documents l
             JOIN inspections i ON i.id = l.inspection_id
             JOIN orders o ON o.id = i.order_id
             JOIN clients c ON c.id = o.client_id
             JOIN test_objects t ON t.id = i.object_id
             JOIN object_categories oc ON oc.id = t.category_id
             JOIN users u ON u.id = i.inspector_id
             WHERE l.status = 'MENUNGGU_PENGESAHAN_AK3' AND l.specialist_ak3_id = $1
             ORDER BY COALESCE(l.forwarded_to_ak3_at, l.updated_at) ASC
             LIMIT 20`,
            [req.user.id]
          ).catch(() => ({ rows: [] }))
        : Promise.resolve({ rows: [] })
    ]);

    const fieldLhppIds = (fieldOpsRes?.rows || []).map((r) => r.lhpp_id).filter(Boolean);
    const fieldRevMap = new Map();
    if (fieldLhppIds.length > 0) {
      const { rows: fieldRevs } = await query(
        `SELECT lhpp_id, action, note, created_at
         FROM lhpp_revisions
         WHERE lhpp_id = ANY($1::uuid[])
         ORDER BY created_at ASC`,
        [fieldLhppIds]
      ).catch(() => ({ rows: [] }));
      for (const rev of fieldRevs) {
        const list = fieldRevMap.get(rev.lhpp_id) || [];
        list.push(rev);
        fieldRevMap.set(rev.lhpp_id, list);
      }
    }

    const now = new Date();
    const fieldUnits = (fieldOpsRes?.rows || []).map((row) => {
      const gd = row.inspection_general_data && typeof row.inspection_general_data === 'object' ? row.inspection_general_data : {};
      const inspectorDuration = computeInspectorDuration({
        inspectedAt: gd.inspection_date || row.inspected_at,
        submittedToAdminAt: row.submitted_to_admin_at,
        firstSubmittedAt: row.first_submitted_at,
        status: row.lhpp_status || 'DRAF',
        lastReturnedAt: row.reviewed_at || row.lhpp_updated_at,
        revisions: row.lhpp_id ? (fieldRevMap.get(row.lhpp_id) || []) : [],
        now
      });
      return {
        orderObjectId: row.order_object_id,
        activityId: row.activity_id,
        inspectionId: row.inspection_id,
        orderId: row.order_id,
        orderNo: row.order_no,
        poNumber: row.po_number,
        clientName: row.client_name,
        objectId: row.object_id,
        objectName: row.object_name,
        serialNumber: row.serial_number,
        inspectionTypeName: row.inspection_type_name,
        inspectorId: row.inspector_id,
        inspectorName: row.inspector_name,
        unitStatus: row.unit_status,
        plannedStartAt: row.planned_start_at,
        inspectedAt: row.inspected_at,
        submittedToAdminAt: row.submitted_to_admin_at,
        lhppId: row.lhpp_id,
        lhppStatus: row.lhpp_status,
        inspectorDuration
      };
    });

    const fieldSummary = {
      total: fieldUnits.length,
      notStarted: fieldUnits.filter((u) => !u.inspectedAt && ['BELUM_DIJADWALKAN', 'TERDAFTAR', 'MENUNGGU_PERSETUJUAN', 'TERJADWAL', 'DITUGASKAN'].includes(u.unitStatus)).length,
      inProgress: fieldUnits.filter(
        (u) =>
          !u.submittedToAdminAt &&
          !['SELESAI', 'BAP_FINAL', 'LHPP_TERBIT'].includes(u.unitStatus) &&
          (Boolean(u.inspectedAt) || ['SEDANG_DIPERIKSA', 'CHECKLIST_BELUM_LENGKAP', 'MENUNGGU_TTD'].includes(u.unitStatus))
      ).length,
      completed: fieldUnits.filter((u) => Boolean(u.submittedToAdminAt) || ['LHPP_TERBIT', 'BAP_FINAL', 'SIAP_DISTRIBUSI', 'SEBAGIAN_DOKUMEN_DIKIRIM', 'SELESAI'].includes(u.unitStatus)).length,
      delayed: fieldUnits.filter((u) => u.inspectorDuration.color === 'red').length
    };

    const byInspectorMap = new Map();
    for (const u of fieldUnits) {
      if (!u.inspectorId) continue;
      const cur = byInspectorMap.get(u.inspectorId) || {
        inspectorId: u.inspectorId,
        inspectorName: u.inspectorName,
        totalUnits: 0,
        activeUnits: 0,
        completedUnits: 0,
        delayedUnits: 0,
        durationSum: 0,
        durationCount: 0
      };
      cur.totalUnits += 1;
      if (Boolean(u.submittedToAdminAt) || ['LHPP_TERBIT', 'BAP_FINAL', 'SIAP_DISTRIBUSI', 'SEBAGIAN_DOKUMEN_DIKIRIM', 'SELESAI'].includes(u.unitStatus)) {
        cur.completedUnits += 1;
      } else {
        cur.activeUnits += 1;
      }
      if (u.inspectorDuration.color === 'red') cur.delayedUnits += 1;
      if (typeof u.inspectorDuration.days === 'number') {
        cur.durationSum += u.inspectorDuration.days;
        cur.durationCount += 1;
      }
      byInspectorMap.set(u.inspectorId, cur);
    }
    const inspectorFieldDurationSummary = [...byInspectorMap.values()].map((item) => ({
      ...item,
      avgDurationDays: item.durationCount > 0 ? Math.round((item.durationSum / item.durationCount) * 10) / 10 : null
    }));

    const adminStats = adminStatsRes?.rows?.[0] || {};
    const overdueUnits = overdueRes?.rows?.[0]?.overdue_count || 0;
    const calibrationTools = await getCalibrationTools().catch(() => []);
    const calibrationSummary = summarizeCalibrationTools(calibrationTools);
    const enrichedRecentOrders = (recentOrders.rows || []).map((r) => ({
      ...r,
      unitProgress: {
        totalUnits: r.object_count || 0,
        completed: r.completed_units || 0,
        inProgress: r.inspecting_units || 0,
        waitingDocs: r.waiting_doc_units || 0,
        revision: r.revision_units || 0
      }
    }));

    const isSuperAdmin = isSuperAdminRole;
    return res.json({
      role,
      metrics: {
        totalUsers: isSuperAdmin ? (adminStats.total_users ?? 0) : undefined,
        activeUsers: isSuperAdmin ? (adminStats.active_users ?? 0) : undefined,
        totalInspectors: adminStats.total_inspectors ?? 0,
        totalDomains: isSuperAdmin ? (adminStats.total_domains ?? 0) : undefined,
        validSkpCount: adminStats.valid_skp_count ?? 0,
        expiringSkpCount: adminStats.expiring_skp_count ?? 0,
        expiredSkpCount: adminStats.expired_skp_count ?? 0,
        totalAuditLogs: canViewGlobalAudit ? (adminStats.total_audit_logs ?? 0) : undefined,
        totalBackups: isSuperAdmin ? (adminStats.total_backups ?? 0) : undefined,
        myPendingAk3Approvals: isPimpinanRole ? (myPendingAk3Res?.rows?.length || 0) : undefined,
        activeClients: clientObjCounts.rows[0].active_clients,
        activeObjects: clientObjCounts.rows[0].active_objects,
        totalOrders: orderCounts.rows[0].total,
        cancelledOrders: orderCounts.rows[0].cancelled_orders || 0,
        newOrders: orderCounts.rows[0].new_orders,
        scheduledOrders: orderCounts.rows[0].scheduled_orders || 0,
        inspectingOrders: orderCounts.rows[0].inspecting_orders || 0,
        activeOrders: orderCounts.rows[0].active_orders,
        completedOrders: orderCounts.rows[0].completed_orders,
        avgCompletionHours: orderCounts.rows[0].avg_completion_hours
          ? Number(orderCounts.rows[0].avg_completion_hours)
          : null,
        lhppDraft: lhppCounts.rows[0].draft_count || 0,
        lhppWaitingReview: lhppCounts.rows[0].ready_finalize,
        lhppWaitingAdminReview: lhppCounts.rows[0].waiting_admin_review || 0,
        lhppWaitingAk3: lhppCounts.rows[0].waiting_ak3 || 0,
        lhppWaitingDistribution: lhppCounts.rows[0].waiting_distribution || 0,
        lhppDistInProgress: lhppCounts.rows[0].dist_in_progress || 0,
        lhppPublished: lhppCounts.rows[0].published,
        lhppReturned: lhppCounts.rows[0].returned,
        bapDraft: documentPipelineRes?.rows?.[0]?.bap_draft || 0,
        distPending: documentPipelineRes?.rows?.[0]?.dist_pending || 0,
        suketDraft: documentPipelineRes?.rows?.[0]?.suket_draft || 0,
        suketUnregistered: documentPipelineRes?.rows?.[0]?.suket_unregistered || 0,
        suketUnpaid: documentPipelineRes?.rows?.[0]?.suket_unpaid || 0,
        suketReadyToSend: documentPipelineRes?.rows?.[0]?.suket_ready_to_send || 0,
        awaitingScheduleOrders: documentPipelineRes?.rows?.[0]?.awaiting_schedule || 0,
        unassignedSchedules: documentPipelineRes?.rows?.[0]?.unassigned_schedules || 0,
        suketExpiring30d: expiringCounts.rows[0].within_30_days,
        suketExpiring90d: expiringCounts.rows[0].within_90_days,
        suketExpired: expiringCounts.rows[0].expired_count || 0,
        calibrationTotal: calibrationSummary.total,
        calibrationExpired: calibrationSummary.expired,
        calibrationExpiring30d: calibrationSummary.expiring30d,
        calibrationExpiring90d: calibrationSummary.expiring90d,
        calibrationNeedsAttention: calibrationSummary.needsAttention,
        overdueUnits,
        totalUnits: unitStatusRes?.rows?.[0]?.total_units || 0,
        cancelledUnits: unitStatusRes?.rows?.[0]?.cancelled_units || 0,
        unscheduledUnits: unitStatusRes?.rows?.[0]?.unscheduled_units || 0,
        scheduledUnits: unitStatusRes?.rows?.[0]?.scheduled_units || 0,
        waitingInspectionUnits: unitStatusRes?.rows?.[0]?.waiting_inspection_units || 0,
        inspectingUnits: unitStatusRes?.rows?.[0]?.inspecting_units || 0,
        waitingDocUnits: unitStatusRes?.rows?.[0]?.waiting_doc_units || 0,
        revisionUnits: unitStatusRes?.rows?.[0]?.revision_units || 0,
        completedUnits: unitStatusRes?.rows?.[0]?.completed_units || 0,
        openIssues: operationalIssuesRes?.rows?.[0]?.open_issues || 0,
        highPriorityIssues: operationalIssuesRes?.rows?.[0]?.high_priority_issues || 0,
        documentPipeline: documentPipelineRes?.rows?.[0] || {}
      },
      ...(isSuperAdmin
        ? {
            systemInfo: {
              databaseEngine: 'PostgreSQL',
              databaseVersion: adminStats.pg_version?.split(' ')?.slice(0, 2)?.join(' ') || null,
              databaseSize: adminStats.db_size || null,
              totalTables: adminStats.total_tables ?? null,
              totalDomains: adminStats.total_domains ?? null,
              auditTriggerName: 'audit_logs_no_update',
              auditTriggerActive: Boolean(adminStats.audit_trigger_active),
              configuredRolesCount: 5
            }
          }
        : {}),
      ...(isPimpinanRole ? { myPendingAk3Approvals: myPendingAk3Res?.rows || [] } : {}),
      calibrationTools,
      analytics: {
        categoryDistribution: categoryDistributionRes.rows,
        regionalMapping: regionalMappingRes.rows,
        monthlyTrend: monthlyTrendRes.rows
      },
      inspectorWorkload: workload.rows,
      fieldOperations: {
        summary: fieldSummary,
        inspectorDurationSummary: inspectorFieldDurationSummary,
        units: fieldUnits.slice(0, 40)
      },
      recentOrders: enrichedRecentOrders,
      recentActivities: canViewGlobalAudit ? recentActivitiesRes.rows : [],
      ...(canViewGlobalAudit ? { recentAudits: recentActivitiesRes.rows } : {})
    });
  } catch (err) {
    return next(err);
  }
});

// Fitur 12.B: Unified Work Queue (Antrean Pekerjaan & Tindakan Penting)
router.get('/work-queue', async (req, res, next) => {
  try {
    const role = req.user.role;
    const userId = req.user.id;
    const isInspector = ['AHLI_K3', 'INSPECTOR'].includes(role);
    const isPimpinan = ['PIMPINAN', 'MANAGER'].includes(role);
    const isAdminKantor = role === 'ADMIN_KANTOR';
    const isExecutiveOrSuper = ['ADMIN_SISTEM', 'PIMPINAN', 'MANAGER'].includes(role);
    const isOperationalAdmin = ['ADMIN_SISTEM', 'ADMIN_KANTOR', 'PIMPINAN', 'MANAGER'].includes(role);
    const isMarketing = role === 'MARKETING';
    const queue = [];

    // Tiap kategori dibatasi agar widget tetap ringkas. `count(*) OVER()` menghitung
    // seluruh baris yang cocok SEBELUM LIMIT, sehingga jumlah total di UI tidak bohong
    // (sebelumnya `total` hanya menyalin jumlah item yang sudah terpotong).
    let availableTotal = 0;
    const recordTotal = (rows) => {
      availableTotal += Number(rows[0]?.row_total ?? rows.length) || 0;
    };

    // 1. Booking baru yang masih perlu diproses (bukan tugas antrean Admin Kantor).
    if (isExecutiveOrSuper || isMarketing) {
      const { rows: newOrders } = await query(`
        SELECT o.id, o.order_no, o.po_number, o.created_at, c.name AS client_name, o.service_type,
               (count(*) OVER())::int AS row_total
        FROM orders o
        JOIN clients c ON c.id = o.client_id
        WHERE o.status IN ('ORDER_BARU','TERDAFTAR')
        ORDER BY o.created_at ASC
        LIMIT 10
      `);
      recordTotal(newOrders);
      for (const r of newOrders) {
        queue.push({
          id: `po-${r.id}`,
          type: 'ORDER_SCHEDULING',
          urgency: 'TINGGI',
          title: `Booking Baru: ${r.po_number || r.order_no}`,
          description: `Klien: ${r.client_name} - Layanan: ${r.service_type}`,
          createdAt: r.created_at,
          actionLabel: isMarketing ? 'Jadwalkan & Tugaskan' : isPimpinan ? 'Pantau Booking' : 'Lihat Booking',
          link: '/app/orders'
        });
      }
    }

    // 2. Form pengujian lapangan masih draf (bukan tugas antrean Admin Kantor).
    const inspectionSql = isInspector
      ? `SELECT i.id, i.order_id, i.created_at, o.order_no, o.po_number, t.name AS object_name, c.name AS client_name,
                (count(*) OVER())::int AS row_total
         FROM inspections i
         JOIN orders o ON o.id = i.order_id
         JOIN clients c ON c.id = o.client_id
         JOIN test_objects t ON t.id = i.object_id
         WHERE i.inspector_id = $1 AND i.status = 'DRAF'
         ORDER BY i.created_at ASC
         LIMIT 10`
      : isExecutiveOrSuper
        ? `SELECT i.id, i.order_id, i.created_at, o.order_no, o.po_number, t.name AS object_name, c.name AS client_name, u.full_name AS inspector_name,
                (count(*) OVER())::int AS row_total
         FROM inspections i
         JOIN orders o ON o.id = i.order_id
         JOIN clients c ON c.id = o.client_id
         JOIN test_objects t ON t.id = i.object_id
         JOIN users u ON u.id = i.inspector_id
         WHERE i.status = 'DRAF'
         ORDER BY i.created_at ASC
         LIMIT 10`
        : null;

    const { rows: draftInspections } = inspectionSql
      ? await query(inspectionSql, isInspector ? [userId] : [])
      : { rows: [] };
    recordTotal(draftInspections);
    for (const r of draftInspections) {
      queue.push({
        id: `insp-${r.id}`,
        type: 'INSPECTION_DRAFT',
        urgency: 'SEDANG',
        title: `Form Uji Belum Selesai: ${r.object_name}`,
        description: `Klien: ${r.client_name} (${formatBookingRef(r.po_number, r.order_no)})${!isInspector ? ` - Ahli K3: ${r.inspector_name}` : ''}`,
        createdAt: r.created_at,
        actionLabel: isPimpinan ? 'Pantau Inspeksi' : 'Lanjutkan Form',
        link: isPimpinan ? '/app/lhpp?view=monitoring' : '/app/dashboard'
      });
    }

    // 4. LHPP yang sudah dikirim Inspector ke antrean Admin
    const lhppReviewSql = isInspector
      ? `SELECT l.id, l.lhpp_no, l.status, COALESCE(l.submitted_to_admin_at,l.first_submitted_at,l.created_at) AS created_at, t.name AS object_name, c.name AS client_name,
                (count(*) OVER())::int AS row_total
         FROM lhpp_documents l
         JOIN inspections i ON i.id = l.inspection_id
         JOIN orders o ON o.id = i.order_id
         JOIN clients c ON c.id = o.client_id
         JOIN test_objects t ON t.id = i.object_id
         WHERE i.inspector_id = $1 AND (${reviewStatusSql}) = 'MENUNGGU_REVIEW_ADMIN'
         ORDER BY created_at ASC, l.id`
      : isOperationalAdmin
        ? `SELECT l.id, l.lhpp_no, l.status, COALESCE(l.submitted_to_admin_at,l.first_submitted_at,l.created_at) AS created_at, t.name AS object_name, c.name AS client_name, u.full_name AS inspector_name,
                (count(*) OVER())::int AS row_total
         FROM lhpp_documents l
         JOIN inspections i ON i.id = l.inspection_id
         JOIN orders o ON o.id = i.order_id
         JOIN clients c ON c.id = o.client_id
         JOIN test_objects t ON t.id = i.object_id
         JOIN users u ON u.id = i.inspector_id
         WHERE (${reviewStatusSql}) = 'MENUNGGU_REVIEW_ADMIN'
         ORDER BY created_at ASC, l.id
         LIMIT 10`
        : null;

    const { rows: waitingLhpp } = lhppReviewSql
      ? await query(lhppReviewSql, isInspector ? [userId] : [])
      : { rows: [] };
    recordTotal(waitingLhpp);
    for (const r of waitingLhpp) {
      queue.push({
        id: `lhpp-rev-${r.id}`,
        type: 'LHPP_REVIEW',
        urgency: 'TINGGI',
        title: `LHPP Menunggu Review: ${r.object_name}`,
        description: `Klien: ${r.client_name}${!isInspector ? ` - Inspector: ${r.inspector_name}` : ''}`,
        createdAt: r.created_at,
        actionLabel: role === 'ADMIN_KANTOR' || role === 'ADMIN_SISTEM' ? 'Review LHPP' : 'Pantau Status',
        link: `/app/lhpp?lhppId=${r.id}`
      });
    }

    // 4B. LHPP menunggu pengesahan Ahli K3 Spesialis (bukan tugas QC Admin Kantor)
    if (isInspector || isExecutiveOrSuper) {
      const { rows: waitingAk3Lhpp } = await query(
        isInspector
          ? `SELECT l.id, l.lhpp_no, l.status, l.specialist_ak3_id, COALESCE(l.forwarded_to_ak3_at, l.updated_at) AS created_at,
                    t.name AS object_name, c.name AS client_name, u.full_name AS inspector_name,
                    oc.name AS category_name,
                    (count(*) OVER())::int AS row_total
             FROM lhpp_documents l
             JOIN inspections i ON i.id = l.inspection_id
             JOIN orders o ON o.id = i.order_id
             JOIN clients c ON c.id = o.client_id
             JOIN test_objects t ON t.id = i.object_id
             JOIN object_categories oc ON oc.id = t.category_id
             JOIN users u ON u.id = i.inspector_id
             WHERE l.status = 'MENUNGGU_PENGESAHAN_AK3' AND l.specialist_ak3_id = $1
             ORDER BY COALESCE(l.forwarded_to_ak3_at, l.updated_at) ASC
             LIMIT 10`
          : `SELECT l.id, l.lhpp_no, l.status, l.specialist_ak3_id, COALESCE(l.forwarded_to_ak3_at, l.updated_at) AS created_at,
                    t.name AS object_name, c.name AS client_name, u.full_name AS inspector_name,
                    oc.name AS category_name,
                    (count(*) OVER())::int AS row_total
             FROM lhpp_documents l
             JOIN inspections i ON i.id = l.inspection_id
             JOIN orders o ON o.id = i.order_id
             JOIN clients c ON c.id = o.client_id
             JOIN test_objects t ON t.id = i.object_id
             JOIN object_categories oc ON oc.id = t.category_id
             JOIN users u ON u.id = i.inspector_id
             WHERE l.status = 'MENUNGGU_PENGESAHAN_AK3'
             ORDER BY CASE WHEN l.specialist_ak3_id = $1 THEN 0 ELSE 1 END, COALESCE(l.forwarded_to_ak3_at, l.updated_at) ASC
             LIMIT 10`,
        [userId]
      );
      recordTotal(waitingAk3Lhpp);
      for (const r of waitingAk3Lhpp) {
        const assignedToMe = r.specialist_ak3_id === userId;
        queue.push({
          id: `lhpp-ak3-${r.id}`,
          type: 'LHPP_AK3_APPROVAL',
          urgency: 'TINGGI',
          assignedToMe,
          competencyCategory: r.category_name,
          title: `Pengesahan LHPP Ahli K3: ${r.object_name}`,
          description: `Klien: ${r.client_name} · Bidang: ${r.category_name} · Inspector: ${r.inspector_name}`,
          createdAt: r.created_at,
          actionLabel: assignedToMe ? 'Tinjau & Sahkan LHPP' : 'Pantau Pengesahan',
          link: `/app/lhpp?lhppId=${r.id}`
        });
      }
    }

    // 5. LHPP Dikembalikan dengan Catatan Revisi
    const lhppReturnedSql = isInspector
      ? `SELECT l.id, l.lhpp_no, l.created_at, l.review_notes, t.name AS object_name, c.name AS client_name,
                (count(*) OVER())::int AS row_total
         FROM lhpp_documents l
         JOIN inspections i ON i.id = l.inspection_id
         JOIN orders o ON o.id = i.order_id
         JOIN clients c ON c.id = o.client_id
         JOIN test_objects t ON t.id = i.object_id
         WHERE i.inspector_id = $1 AND l.status IN ('REVISI_INSPECTOR', 'DIKEMBALIKAN', 'PERLU_REVISI')
         ORDER BY l.updated_at DESC`
      : isExecutiveOrSuper
        ? `SELECT l.id, l.lhpp_no, l.created_at, l.review_notes, t.name AS object_name, c.name AS client_name, u.full_name AS inspector_name,
                (count(*) OVER())::int AS row_total
         FROM lhpp_documents l
         JOIN inspections i ON i.id = l.inspection_id
         JOIN orders o ON o.id = i.order_id
         JOIN clients c ON c.id = o.client_id
         JOIN test_objects t ON t.id = i.object_id
         JOIN users u ON u.id = i.inspector_id
         WHERE l.status IN ('REVISI_INSPECTOR', 'DIKEMBALIKAN', 'PERLU_REVISI')
         ORDER BY l.updated_at DESC
         LIMIT 10`
        : null;

    const { rows: returnedLhpp } = lhppReturnedSql
      ? await query(lhppReturnedSql, isInspector ? [userId] : [])
      : { rows: [] };
    recordTotal(returnedLhpp);
    for (const r of returnedLhpp) {
      queue.push({
        id: `lhpp-ret-${r.id}`,
        type: 'LHPP_REVISION',
        urgency: 'TINGGI',
        title: `LHPP Perlu Revisi: ${r.object_name}`,
        description: `Catatan: ${r.review_notes || 'Silakan cek catatan perbaikan.'} (Klien: ${r.client_name})`,
        createdAt: r.created_at,
        actionLabel: isPimpinan ? 'Pantau Revisi' : 'Buka & Perbaiki',
        link: `/app/lhpp?lhppId=${r.id}`
      });
    }

    // 6. Suket K3 mendekati kedaluwarsa (<= 30 hari)
    if (!isInspector && (isOperationalAdmin || isMarketing)) {
      const { rows: expiringSuket } = await query(`
        SELECT s.id, s.suket_no, s.valid_until, t.name AS object_name, c.name AS client_name,
               (s.valid_until - CURRENT_DATE)::int AS days_remaining,
               (count(*) OVER())::int AS row_total
        FROM suket_documents s
        JOIN lhpp_documents l ON l.id = s.lhpp_id
        JOIN inspections i ON i.id = l.inspection_id
        JOIN test_objects t ON t.id = i.object_id
        JOIN clients c ON c.id = t.client_id
        WHERE s.status = 'TERBIT'
          AND s.valid_until IS NOT NULL
          AND (s.valid_until - CURRENT_DATE) BETWEEN 0 AND 30
        ORDER BY s.valid_until ASC
        LIMIT 8
      `);
      recordTotal(expiringSuket);
      for (const r of expiringSuket) {
        queue.push({
          id: `suket-${r.id}`,
          type: 'SUKET_EXPIRING',
          urgency: r.days_remaining <= 7 ? 'TINGGI' : 'SEDANG',
          title: `Suket K3 Kedaluwarsa dlm ${r.days_remaining} Hari: ${r.suket_no}`,
          description: `Objek: ${r.object_name} - Klien: ${r.client_name}`,
          createdAt: r.valid_until,
          actionLabel: isMarketing ? 'Hubungi Klien' : 'Tinjau Suket',
          link: isMarketing ? '/app/reminders' : '/app/suket'
        });
      }
    }

    // 7. BAP draf perlu diproses & TTD (tugas Inspector di lapangan; dipantau eksekutif/Super Admin, bukan Admin Kantor)
    if (isExecutiveOrSuper) {
      const { rows: draftBap } = await query(`
        SELECT b.id, b.bap_no, b.created_at,
               t.name AS object_name, c.name AS client_name, o.order_no, o.po_number,
               (count(*) OVER())::int AS row_total
        FROM bap_documents b
        JOIN inspections i ON i.id = b.inspection_id
        JOIN orders o ON o.id = b.order_id
        JOIN clients c ON c.id = o.client_id
        JOIN test_objects t ON t.id = b.object_id
        WHERE b.status = 'DRAF'
        ORDER BY b.created_at ASC
        LIMIT 10
      `).catch(() => ({ rows: [] }));
      recordTotal(draftBap);
      for (const r of draftBap) {
        queue.push({
          id: `bap-${r.id}`,
          type: 'BAP_PROCESSING',
          urgency: 'TINGGI',
          title: `BAP Perlu Diproses & TTD: ${r.object_name}`,
          description: `Klien: ${r.client_name} (Booking: ${r.po_number || r.order_no})`,
          createdAt: r.created_at,
          actionLabel: isPimpinan ? 'Pantau BAP' : 'Buka BAP',
          link: '/app/bap'
        });
      }
    }

    // 8. Suket Disnaker belum dicatat untuk LHPP yang sudah terbit (Admin Kantor & Admin Sistem)
    if (isOperationalAdmin) {
      const { rows: pendingSuket } = await query(`
         SELECT l.id AS lhpp_id, l.lhpp_no, l.created_at,
           l.source_file_id AS lhpp_source_file_id,
           src_fa.mime_type AS lhpp_source_file_mime,
           src_fa.original_name AS lhpp_source_file_name,
           t.id AS object_id, t.name AS object_name, t.serial_number,
           c.name AS client_name, o.order_no, o.po_number,
               (count(*) OVER())::int AS row_total
        FROM lhpp_documents l
        JOIN inspections i ON i.id = l.inspection_id
        JOIN orders o ON o.id = i.order_id
        JOIN clients c ON c.id = o.client_id
        JOIN test_objects t ON t.id = i.object_id
        LEFT JOIN file_attachments src_fa ON src_fa.id = l.source_file_id AND src_fa.deleted_at IS NULL
        LEFT JOIN suket_documents s ON s.lhpp_id = l.id
        WHERE l.status IN (
          'FINAL', 'TERBIT', 'MENUNGGU_DISTRIBUSI_ADMIN', 'DISTRIBUSI_PROSES', 'SELESAI_DISTRIBUSI'
        ) AND (s.id IS NULL OR s.status IN ('BERKAS_DISIAPKAN', 'PERLU_PERBAIKAN'))
        ORDER BY l.created_at ASC
        LIMIT 10
      `).catch(() => ({ rows: [] }));
      recordTotal(pendingSuket);
      for (const r of pendingSuket) {
        queue.push({
          id: `suket-pen-${r.lhpp_id}`,
          type: 'SUKET_RECORDING',
          urgency: 'SEDANG',
          title: `Suket Disnaker Belum Dicatat: ${r.object_name}`,
          description: `LHPP ${r.lhpp_no || '-'} siap diproses dan belum memiliki registrasi Suket (Klien: ${r.client_name})`,
          createdAt: r.created_at,
          objectId: r.object_id,
          objectName: r.object_name,
          serialNumber: r.serial_number,
          clientName: r.client_name,
          orderNo: r.order_no,
          poNumber: r.po_number,
          lhppId: r.lhpp_id,
          lhppNo: r.lhpp_no,
          lhppSourceFileId: r.lhpp_source_file_id,
          lhppSourceFileMime: r.lhpp_source_file_mime,
          lhppSourceFileName: r.lhpp_source_file_name,
          actionLabel: isPimpinan ? 'Pantau Suket' : 'Proses Suket',
          link: isPimpinan
            ? `/app/suket?lhppId=${encodeURIComponent(r.lhpp_id)}`
            : `/app/suket?stage=SIAP_AJUKAN&lhppId=${encodeURIComponent(r.lhpp_id)}&objectId=${encodeURIComponent(r.object_id)}`
        });
      }
    }

    // 8B. Suket terbit menunggu pembayaran atau siap dikirim ke klien (Admin Kantor & eksekutif)
    if (isOperationalAdmin) {
      const { rows: issuedUndeliveredSuket } = await query(`
        SELECT s.id, s.suket_no, s.payment_status, s.issued_date, s.created_at,
               t.name AS object_name, c.name AS client_name,
               (count(*) OVER())::int AS row_total
        FROM suket_documents s
        JOIN test_objects t ON t.id = s.object_id
        JOIN clients c ON c.id = t.client_id
        WHERE s.status = 'TERBIT'
          AND COALESCE(s.distribution_status, 'BELUM_DIKIRIM') NOT IN ('DIKIRIM', 'DITERIMA_KLIEN')
        ORDER BY CASE WHEN s.payment_status = 'SUDAH_DIBAYAR' THEN 0 ELSE 1 END ASC,
                 COALESCE(s.issued_date, s.created_at::date) ASC
        LIMIT 10
      `).catch(() => ({ rows: [] }));
      recordTotal(issuedUndeliveredSuket);
      for (const r of issuedUndeliveredSuket) {
        const isPaid = r.payment_status === 'SUDAH_DIBAYAR';
        queue.push({
          id: `suket-deliv-${r.id}`,
          type: isPaid ? 'SUKET_READY_SEND' : 'SUKET_UNPAID',
          urgency: isPaid ? 'TINGGI' : 'SEDANG',
          title: isPaid
            ? `Suket Siap Kirim Klien: ${r.object_name}`
            : `Suket Menunggu Pembayaran: ${r.object_name}`,
          description: `Suket ${r.suket_no || '-'} · Klien: ${r.client_name}`,
          createdAt: r.issued_date || r.created_at,
          actionLabel: isPimpinan ? 'Pantau Suket' : isPaid ? 'Kirim Suket' : 'Cek Pembayaran',
          link: isPaid ? '/app/suket?stage=SIAP_KIRIM' : '/app/suket?stage=BELUM_BAYAR'
        });
      }
    }

    // 9. Dokumen siap didistribusikan (Admin Kantor: kecualikan BAP lapangan)
    if (isOperationalAdmin) {
      const { rows: pendingDist } = await query(`
        SELECT d.id, d.document_type, d.document_no, d.status AS dist_status,
               d.recipient_name, d.target_destination, d.created_at,
               t.id AS object_id, t.name AS object_name, c.name AS client_name, o.po_number, o.order_no,
               (count(*) OVER())::int AS row_total
        FROM tracked_distributions d
        JOIN orders o ON o.id = d.order_id
        JOIN clients c ON c.id = o.client_id
        JOIN test_objects t ON t.id = d.object_id
        WHERE d.status IN ('BELUM_DIKIRIM', 'SIAP_DIKIRIM', 'PERLU_KIRIM_ULANG')
          ${isAdminKantor ? "AND d.document_type <> 'BAP'" : ''}
        ORDER BY d.created_at ASC
        LIMIT 10
      `).catch(() => ({ rows: [] }));
      recordTotal(pendingDist);
      for (const r of pendingDist) {
        queue.push({
          id: `dist-${r.id}`,
          type: 'DOCUMENT_DISTRIBUTION',
          urgency: 'SEDANG',
          title: `Dokumen Siap Dikirim: ${r.document_type} ${r.document_no}`,
          description: `Tujuan: ${r.target_destination} (${r.recipient_name}) · Klien: ${r.client_name}`,
          createdAt: r.created_at,
          objectId: r.object_id,
          actionLabel: isPimpinan ? 'Pantau Distribusi' : 'Proses Kirim',
          link: `/app/distributions?status=${encodeURIComponent(r.dist_status)}&objectId=${encodeURIComponent(r.object_id)}`
        });
      }
    }

    // 10. Kendala operasional lapangan terbuka (Admin Kantor, Marketing & Admin Sistem)
    if (isOperationalAdmin || isMarketing) {
      const { rows: openIssues } = await query(`
        SELECT oi.id, oi.issue_no, oi.issue_type, oi.priority, oi.title, oi.created_at,
               c.name AS client_name, o.po_number, o.order_no,
               (count(*) OVER())::int AS row_total
        FROM operational_issues oi
        JOIN orders o ON o.id = oi.order_id
        JOIN clients c ON c.id = o.client_id
        WHERE oi.status IN ('DILAPORKAN', 'MENUNGGU_TINDAK_LANJUT', 'SEDANG_DITANGANI', 'MENUNGGU_INFORMASI', 'SIAP_DILANJUTKAN')
        ORDER BY CASE WHEN oi.priority = 'TINGGI' THEN 0 WHEN oi.priority = 'NORMAL' THEN 1 ELSE 2 END ASC, oi.created_at ASC
        LIMIT 10
      `).catch(() => ({ rows: [] }));
      recordTotal(openIssues);
      for (const r of openIssues) {
        queue.push({
          id: `issue-${r.id}`,
          type: 'OPERATIONAL_ISSUE',
          urgency: r.priority === 'TINGGI' ? 'TINGGI' : 'SEDANG',
          title: `Kendala Lapangan: ${r.title}`,
          description: `${r.issue_type} · Klien: ${r.client_name} (Booking: ${r.po_number || r.order_no})`,
          createdAt: r.created_at,
          actionLabel: isPimpinan ? 'Pantau Kendala' : 'Tindak Lanjuti',
          link: '/app/issues'
        });
      }
    }

    // Antrean berlabel "tindakan prioritas": pastikan yang berurgensi TINGGI
    // tampil lebih dulu, lalu yang paling lama menunggu (FIFO) di dalam tiap tingkat.
    const urgencyRank = { TINGGI: 0, SEDANG: 1, RENDAH: 2 };
    queue.sort((a, b) => {
      const byUrgency = (urgencyRank[a.urgency] ?? 9) - (urgencyRank[b.urgency] ?? 9);
      if (byUrgency !== 0) return byUrgency;
      return new Date(a.createdAt || 0) - new Date(b.createdAt || 0);
    });

    return res.json({
      total: availableTotal,
      shown: queue.length,
      truncated: availableTotal > queue.length,
      items: queue
    });
  } catch (err) {
    return next(err);
  }
});

// M4-12: Ekspor data rekap CSV untuk pelaporan internal dan instansi
router.get(
  '/export-recap.csv',
  authorize('ADMIN_SISTEM', 'ADMIN_KANTOR', 'PIMPINAN'),
  async (req, res, next) => {
    try {
      const { status, serviceType, category, search, period } = req.query;
      const conds = [];
      const params = [];

      if (status) {
        params.push(String(status));
        conds.push(`o.status = $${params.length}`);
      }
      if (serviceType) {
        params.push(String(serviceType));
        conds.push(`o.service_type = $${params.length}`);
      }
      if (category) {
        params.push(String(category));
        conds.push(`oc.code = $${params.length}`);
      }
      if (search) {
        params.push(`%${String(search).trim()}%`);
        conds.push(
          `(o.order_no ILIKE $${params.length} OR o.po_number ILIKE $${params.length} OR c.name ILIKE $${params.length} OR t.name ILIKE $${params.length})`
        );
      }
      const p = String(period || '').toUpperCase();
      if (p === '7D') {
        conds.push(`o.created_at >= now() - interval '7 days'`);
      } else if (p === '30D') {
        conds.push(`o.created_at >= now() - interval '30 days'`);
      } else if (p === '90D') {
        conds.push(`o.created_at >= now() - interval '90 days'`);
      } else if (p === '1Y') {
        conds.push(`o.created_at >= now() - interval '1 year'`);
      }

      const whereSql = conds.length ? `WHERE ${conds.join(' AND ')}` : '';

      const { rows } = await query(
        `
        SELECT o.order_no, o.po_number, o.status AS order_status, o.service_type,
               c.name AS client_name,
               oc.code AS category_code,
               t.name AS object_name, t.serial_number,
               COALESCE(act.status, oo.unit_status) AS unit_status,
               u.full_name AS inspector_name,
               i.conclusion,
               b.bap_no, b.status AS bap_status,
               l.lhpp_no, l.status AS lhpp_status,
               s.suket_no, s.valid_until AS suket_valid_until
        FROM orders o
        JOIN clients c ON c.id = o.client_id
        JOIN order_objects oo ON oo.order_id = o.id
        JOIN test_objects t ON t.id = oo.object_id
        JOIN object_categories oc ON oc.id = t.category_id
        LEFT JOIN inspection_activities act ON act.order_object_id = oo.id AND act.status <> 'DIBATALKAN'
        LEFT JOIN LATERAL (
          SELECT ins.*
          FROM inspections ins
          WHERE (act.id IS NOT NULL AND ins.activity_id = act.id)
             OR (act.id IS NULL AND ins.order_id = o.id AND ins.object_id = t.id)
          ORDER BY ins.created_at DESC, ins.id DESC
          LIMIT 1
        ) i ON true
        LEFT JOIN users u ON u.id = COALESCE(i.inspector_id, act.inspector_id, oo.inspector_id)
        LEFT JOIN LATERAL (
          SELECT bd.bap_no, bd.status
          FROM bap_documents bd
          WHERE bd.order_id = o.id AND bd.object_id = t.id
            AND (i.id IS NULL OR bd.inspection_id = i.id OR bd.inspection_id IS NULL)
          ORDER BY CASE WHEN i.id IS NOT NULL AND bd.inspection_id = i.id THEN 0 ELSE 1 END, bd.created_at DESC
          LIMIT 1
        ) b ON true
        LEFT JOIN LATERAL (
          SELECT ld.id, ld.lhpp_no, ld.status
          FROM lhpp_documents ld
          WHERE i.id IS NOT NULL AND ld.inspection_id = i.id
          ORDER BY ld.created_at DESC
          LIMIT 1
        ) l ON true
        LEFT JOIN LATERAL (
          SELECT sd.suket_no, sd.valid_until
          FROM suket_documents sd
          WHERE l.id IS NOT NULL AND sd.lhpp_id = l.id
          ORDER BY sd.created_at DESC
          LIMIT 1
        ) s ON true
        ${whereSql}
        ORDER BY o.created_at DESC, oo.id, act.id NULLS LAST
      `,
        params
      );

      const header = [
        'Nomor Order',
        'Nomor Booking',
        'Status Order',
        'Jenis Layanan',
        'Nama Klien',
        'Kategori',
        'Nama Objek',
        'Nomor Seri',
        'Status Unit',
        'Ahli K3 / Inspektor',
        'Kesimpulan Inspeksi',
        'Nomor BAP',
        'Status BAP',
        'Nomor LHPP',
        'Status LHPP',
        'Nomor Suket K3',
        'Masa Berlaku Suket'
      ].join(',');

      const lines = rows.map((r) =>
        [
          r.order_no,
          r.po_number || '-',
          r.order_status,
          r.service_type,
          r.client_name,
          r.category_code,
          r.object_name,
          r.serial_number,
          r.unit_status || '-',
          r.inspector_name || '-',
          r.conclusion || '-',
          r.bap_no || '-',
          r.bap_status || '-',
          r.lhpp_no || '-',
          r.lhpp_status || '-',
          r.suket_no || '-',
          r.suket_valid_until ? (toJakartaDateKey(r.suket_valid_until) || '-') : '-'
        ]
          .map(escapeCsvCell)
          .join(',')
      );

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="Rekap-Riksa-Uji-PT-Upaya-Riksa-Daya.csv"'
      );
      return res.send([header, ...lines].join('\n'));
    } catch (err) {
      return next(err);
    }
  }
);

// Unduhan berkas lampiran terotorisasi
router.get('/files/:fileId', async (req, res, next) => {
  try {
    const { rows } = await query(
      'SELECT * FROM file_attachments WHERE id = $1 AND deleted_at IS NULL',
      [req.params.fileId]
    );
    const file = rows[0];
    if (!file) throw new AppError(404, 'FILE_NOT_FOUND', 'Berkas tidak ditemukan.');

    if (!(await canRoleAccessAttachment(file, req.user))) {
      throw new AppError(403, 'FORBIDDEN', 'Anda tidak memiliki akses pada berkas ini.');
    }

    const fullPath = resolveAttachmentPath(file.storage_key);
    if (!fs.existsSync(fullPath)) {
      throw new AppError(404, 'FILE_MISSING', 'Berkas fisik tidak ditemukan di penyimpanan.');
    }

    let verifiedSource;
    if (file.owner_type === 'LHPP_SOURCE') {
      const { rows: [report] } = await query(
        'SELECT ak3_approved_at,document_hash FROM lhpp_documents WHERE id=$1 AND source_file_id=$2',
        [file.owner_id,file.id]);
      // Hanya unggahan yang disahkan memakai hash final. Revisi lama tetap mengikuti izin arsip.
      if (report) verifiedSource = await readReportSource(report,file.storage_key);
    }
    const safeFilename = String(file.original_name || 'berkas').replace(/["\r\n]/g, '');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Type', file.mime_type);
    res.setHeader('Content-Disposition', `inline; filename="${safeFilename}"`);
    if (verifiedSource) return res.send(verifiedSource);
    return fs.createReadStream(fullPath).pipe(res);
  } catch (err) {
    return next(err);
  }
});

export default router;
