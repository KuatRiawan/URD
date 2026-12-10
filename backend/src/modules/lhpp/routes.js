import crypto from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { Router } from 'express';
import Joi from 'joi';
import { query, withTransaction } from '../../database/pool.js';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { recordAudit } from '../../services/audit.js';
import { notifyRoles, createNotification } from '../../services/notify.js';
import { generateLhppPdfBuffer } from '../../services/pdf-generator.js';
import { generateLhppDocxBuffer } from '../../services/docx-generator.js';
import { formatDocumentNumber, getCompanyProfile } from '../../services/system-settings-service.js';
import {
  buildLhppTimeline,
  computeDistributionDuration,
  computeDistributionPhase,
  computeInspectorDuration
} from '../../services/duration-sla.js';
import {
  resolveLhppTemplate,
  validateLhppDocumentData,
  buildLhppDataSnapshot
} from '../../services/lhpp-template-service.js';
import { syncOrderUnitStatus } from '../../services/workflow.js';
import { resolveAttachmentPath, saveUploadedFile, uploadMiddleware } from '../../storage/file-storage.js';
import { AppError, parsePagination } from '../../utils/http.js';

const router = Router();
router.use(authenticate);

const updateDraftSchema = Joi.object({
  methodSummary: Joi.string().min(5).max(3000).required(),
  technicalNotes: Joi.string().max(4000).allow('', null),
  recommendations: Joi.string().max(4000).allow('', null),
  technicalData: Joi.object().default({}),
  recommendedValidUntil: Joi.date().iso().allow('', null)
});

const finalizeLhppSchema = Joi.object({
  note: Joi.string().max(1500).allow('', null)
}).default({});

// Alasan pengembalian wajib dan harus spesifik agar Ahli K3 tahu apa yang harus diperbaiki.
const returnLhppSchema = Joi.object({
  note: Joi.string().trim().min(10).max(1500).required()
});

const submitToAdminSchema = Joi.object({
  note: Joi.string().max(1500).allow('', null)
}).default({});

const adminReviewSchema = Joi.object({
  decision: Joi.string().valid('APPROVE', 'RETURN').required(),
  specialistAk3Id: Joi.string().uuid().when('decision', {
    is: 'APPROVE',
    then: Joi.required(),
    otherwise: Joi.allow('', null)
  }),
  note: Joi.string().trim().when('decision', {
    is: 'RETURN',
    then: Joi.string().trim().min(5).max(1500).required(),
    otherwise: Joi.string().max(1500).allow('', null)
  })
});

const ak3ApproveSchema = Joi.object({
  note: Joi.string().max(1500).allow('', null)
}).default({});

const ak3ReturnSchema = Joi.object({
  note: Joi.string().trim().min(5).max(1500).required()
});

const distributionUpdateSchema = Joi.object({
  destination: Joi.string().valid('KLIEN', 'DINAS').required(),
  status: Joi.string().valid('BELUM_DIKIRIM', 'DALAM_PROSES', 'DIKIRIM', 'DITERIMA').required(),
  sentAt: Joi.date().iso().allow('', null),
  referenceNo: Joi.string().max(160).allow('', null),
  notes: Joi.string().max(1500).allow('', null),
  reason: Joi.string().max(500).allow('', null),
  proofFileId: Joi.string().uuid().allow('', null),
  requiresClient: Joi.boolean(),
  requiresDinas: Joi.boolean()
});

const deliverySchema = Joi.object({
  deliveredAt: Joi.date().iso().required(),
  channel: Joi.string()
    .valid('EMAIL', 'WHATSAPP', 'KURIR', 'SERAH_TERIMA_LANGSUNG', 'LAINNYA')
    .required(),
  recipientName: Joi.string().min(2).max(160).required(),
  recipientEmail: Joi.string().email().allow('', null),
  notes: Joi.string().max(1000).allow('', null)
});

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function fetchFullLhppContext(db, id) {
  if (!id || typeof id !== 'string' || !UUID_REGEX.test(id)) {
    return null;
  }
  const runner = typeof db === 'function' ? db : (db?.query ? db.query.bind(db) : query);
  const { rows } = await runner(
    `SELECT l.*,
            i.status AS inspection_status, i.order_id, i.object_id, i.inspector_id, i.conclusion, i.conclusion_notes,
            i.inspected_at, i.submitted_at, i.template_version_id, i.general_data AS inspection_general_data,
            o.order_no, o.po_number, o.po_date, o.service_type,
            b.id AS bap_id, b.bap_no, b.status AS bap_status, b.finalized_at AS bap_finalized_at,
            c.name AS client_name, c.address AS client_address,
            cl.name AS location_name, cl.address AS location_address,
            cc.name AS contact_name,
            act.inspection_type_code AS activity_inspection_type_code, itype.name AS inspection_type_name,
            t.name AS object_name, t.brand, t.manufacturer, t.model, t.serial_number,
            t.manufacture_year, t.capacity, t.capacity_unit, t.install_location, t.previous_permit_no,
            t.attributes AS object_attributes,
            COALESCE(eq.domain_code, oc.code) AS domain_code,
            t.equipment_type_id, t.equipment_subtype_id, COALESCE(act.inspection_type_code, t.inspection_type_code) AS inspection_type_code,
            eq.name AS equipment_type_name, eq.code AS equipment_type_code,
            sub.name AS equipment_subtype_name, sub.code AS equipment_subtype_code,
            dm.name AS domain_name,
            ltv.title AS template_version_title, ltv.regulation_reference AS template_regulation_reference,
            ltv.sections AS template_sections, ltv.field_mappings AS template_field_mappings,
            ltv.docx_template_file_id AS template_docx_file_id,
            tpl_fa.storage_key AS template_docx_storage_key,
            tpl_fa.original_name AS template_docx_file_name,
            lt.code AS template_code, lt.name AS template_name,
            oc.id AS category_id, oc.code AS category_code, oc.name AS category_name, oc.lhpp_schema,
            u_insp.full_name AS inspector_name,
            u_insp.signature_file_id AS inspector_saved_sig_file_id,
            u_insp.signature_url AS inspector_saved_sig_url,
            u_insp.signer_title AS inspector_saved_signer_title,
            u_insp_fa.storage_key AS inspector_saved_sig_storage_key,
            u_rev.full_name AS reviewer_name,
            u_app.full_name AS approver_name,
            u_adm_rev.full_name AS admin_reviewer_name,
            u_spec_ak3.full_name AS specialist_ak3_name,
            u_ak3_app.full_name AS ak3_approver_name,
            u_c_sent.full_name AS client_sender_name,
            u_d_sent.full_name AS dinas_sender_name,
            src_fa.original_name AS source_file_name,
            src_fa.mime_type AS source_file_mime,
            src_fa.created_at AS source_file_uploaded_at
     FROM lhpp_documents l
     JOIN inspections i ON i.id = l.inspection_id
     JOIN orders o ON o.id = i.order_id
     LEFT JOIN bap_documents b ON b.inspection_id = i.id
     JOIN clients c ON c.id = o.client_id
     LEFT JOIN client_locations cl ON cl.id = o.location_id
     LEFT JOIN client_contacts cc ON cc.id = o.contact_id
     LEFT JOIN inspection_activities act ON act.id = i.activity_id
     JOIN test_objects t ON t.id = i.object_id
     LEFT JOIN inspection_types itype ON itype.code = COALESCE(act.inspection_type_code, t.inspection_type_code)
     JOIN object_categories oc ON oc.id = t.category_id
     LEFT JOIN equipment_types eq ON eq.id = COALESCE(t.equipment_name_id, t.equipment_type_id)
     LEFT JOIN equipment_types sub ON sub.id = t.equipment_subtype_id
     LEFT JOIN inspection_domains dm ON dm.code = COALESCE(eq.domain_code, oc.code)
     LEFT JOIN lhpp_template_versions ltv ON ltv.id = l.template_version_id
     LEFT JOIN file_attachments tpl_fa ON tpl_fa.id = ltv.docx_template_file_id AND tpl_fa.deleted_at IS NULL
     LEFT JOIN lhpp_templates lt ON lt.id = ltv.template_id
     JOIN users u_insp ON u_insp.id = i.inspector_id
     LEFT JOIN file_attachments u_insp_fa ON u_insp_fa.id = u_insp.signature_file_id AND u_insp_fa.deleted_at IS NULL
     LEFT JOIN users u_rev ON u_rev.id = l.reviewed_by
     LEFT JOIN users u_app ON u_app.id = l.approved_by
     LEFT JOIN users u_adm_rev ON u_adm_rev.id = l.admin_reviewed_by
     LEFT JOIN users u_spec_ak3 ON u_spec_ak3.id = l.specialist_ak3_id
     LEFT JOIN users u_ak3_app ON u_ak3_app.id = l.ak3_approved_by
     LEFT JOIN users u_c_sent ON u_c_sent.id = l.client_sent_by
     LEFT JOIN users u_d_sent ON u_d_sent.id = l.dinas_sent_by
     LEFT JOIN file_attachments src_fa ON src_fa.id = l.source_file_id AND src_fa.deleted_at IS NULL
     WHERE l.id = $1`,
    [id]
  );
  if (!rows[0]) return null;
  const base = rows[0];

  const results = await runner(
    `SELECT r.*, it.seq, it.section, it.label, it.input_type, it.unit
     FROM inspection_template_items it
     LEFT JOIN inspection_results r
       ON r.item_id = it.id
      AND r.inspection_id = $1
     WHERE it.version_id = (
       SELECT i.template_version_id FROM inspections i WHERE i.id = $1
     )
     ORDER BY it.seq ASC`,
    [base.inspection_id]
  );
  const findings = await runner(
    'SELECT * FROM inspection_findings WHERE inspection_id = $1 ORDER BY created_at ASC',
    [base.inspection_id]
  );
  const revisions = await runner(
    `SELECT r.*, u.full_name AS actor_name
     FROM lhpp_revisions r
     LEFT JOIN users u ON u.id = r.actor_id
     WHERE r.lhpp_id = $1
     ORDER BY r.created_at DESC`,
    [id]
  );
  const deliveries = await runner(
    `SELECT d.*, u.full_name AS recorded_by_name
     FROM delivery_logs d
     LEFT JOIN users u ON u.id = d.recorded_by
     WHERE d.lhpp_id = $1
     ORDER BY d.delivered_at DESC`,
    [id]
  );
  const distHistoryRes = await runner(
    `SELECT h.*, u.full_name AS actor_name
     FROM lhpp_distribution_history h
     LEFT JOIN users u ON u.id = h.actor_id
     WHERE h.lhpp_id = $1
     ORDER BY h.created_at DESC`,
    [id]
  );
  const docCategories = await runner(
    `SELECT id, inspection_id AS "inspectionId", order_id AS "orderId", object_id AS "objectId",
            activity_id AS "activityId", title, display_order AS "displayOrder",
            created_by AS "createdBy", created_at AS "createdAt"
     FROM inspection_doc_categories
     WHERE inspection_id = $1 AND deleted_at IS NULL
     ORDER BY display_order ASC, created_at ASC`,
    [base.inspection_id]
  );
  const photos = await runner(
    `SELECT id, original_name AS "originalName", caption, doc_category, doc_category AS "docCategory",
            doc_category_id, doc_category_id AS "docCategoryId",
            order_id AS "orderId", object_id AS "objectId", activity_id AS "activityId",
            display_order, display_order AS "displayOrder", mime_type AS "mimeType",
            size_bytes AS "sizeBytes", storage_key, storage_key AS "storageKey", created_at AS "createdAt"
     FROM file_attachments
     WHERE deleted_at IS NULL
       AND (
         (owner_type = 'LHPP_PHOTO' AND owner_id = $1)
         OR (owner_type = 'INSPECTION_FINDING' AND (owner_id = $2 OR owner_id IN (SELECT id FROM inspection_findings WHERE inspection_id = $2)))
       )
     ORDER BY COALESCE(display_order, 0) ASC, created_at ASC`,
    [id, base.inspection_id]
  );

  const signaturesRes = await runner(
    `SELECT s.*, fa.storage_key AS sig_storage_key
     FROM inspection_signatures s
     LEFT JOIN file_attachments fa ON fa.id = s.file_id
     WHERE s.inspection_id = $1`,
    [base.inspection_id]
  );
  const inspSigRow = signaturesRes.rows.find((s) => ['INSPECTOR', 'AHLI_K3'].includes(s.signer_role));
  const clientSigRow = signaturesRes.rows.find((s) => ['PERWAKILAN_KLIEN', 'PIC_KLIEN'].includes(s.signer_role));

  const effectiveInspSigFileId = inspSigRow?.file_id || base.inspector_saved_sig_file_id || null;
  const effectiveInspSigStorageKey = inspSigRow?.sig_storage_key || (!inspSigRow?.file_id ? base.inspector_saved_sig_storage_key : null) || null;
  const effectiveInspSignerName = inspSigRow?.signer_name || base.inspector_name;
  const effectiveInspSignerTitle = inspSigRow?.signer_title || base.inspector_saved_signer_title || 'Ahli K3 Spesialis';

  const compRes = await runner(
    `SELECT certificate_no
     FROM inspector_competencies
     WHERE inspector_id = $1
     ORDER BY (CASE WHEN category_id = (SELECT category_id FROM test_objects WHERE id = $2) THEN 0 ELSE 1 END), valid_until DESC
     LIMIT 1`,
    [base.inspector_id, base.object_id]
  );

  const gd =
    base.inspection_general_data && typeof base.inspection_general_data === 'object'
      ? base.inspection_general_data
      : {};

  let effectiveTemplateDocxKey = base.template_docx_storage_key || null;
  let effectiveTemplateDocxName = base.template_docx_file_name || null;
  if (!effectiveTemplateDocxKey) {
    try {
      const resolvedTpl = await resolveLhppTemplate(runner, {
        domainCode: base.domain_code || base.category_code,
        equipmentTypeId: base.equipment_type_id,
        equipmentNameId: base.equipment_name_id,
        equipmentSubtypeId: base.equipment_subtype_id,
        inspectionTypeCode: base.inspection_type_code
      });
      if (resolvedTpl?.template_docx_storage_key) {
        effectiveTemplateDocxKey = resolvedTpl.template_docx_storage_key;
        effectiveTemplateDocxName = resolvedTpl.template_docx_file_name || null;
      }
    } catch {
      // Gunakan fallback generator bawaan jika template aktif belum dikonfigurasi
    }
  }

  const enrichedBase = {
    ...base,
    inspectorDuration: computeInspectorDuration({
      inspectedAt: base.inspected_at,
      submittedToAdminAt: base.submitted_to_admin_at,
      firstSubmittedAt: base.first_submitted_at,
      status: base.status,
      revisions: revisions.rows
    }),
    clientDistributionDuration: computeDistributionDuration({
      sentAt: base.client_sent_at,
      status: base.client_distribution_status
    }),
    dinasDistributionDuration: computeDistributionDuration({
      sentAt: base.dinas_sent_at,
      status: base.dinas_distribution_status
    }),
    distributionPhase: computeDistributionPhase(base),
    timeline: buildLhppTimeline(base, revisions.rows, distHistoryRes.rows)
  };

  return {
    ...enrichedBase,
    template_docx_storage_key: effectiveTemplateDocxKey,
    template_docx_file_name: effectiveTemplateDocxName,
    client_name: gd.owner_name !== undefined ? gd.owner_name : base.client_name,
    client_address: gd.owner_address !== undefined ? gd.owner_address : base.client_address,
    user_name: gd.user_name !== undefined ? gd.user_name : (base.location_name || base.client_name),
    user_address: gd.user_address !== undefined ? gd.user_address : (base.location_address || base.client_address),
    pic_name: gd.pic_name !== undefined ? gd.pic_name : (base.contact_name || null),
    install_location: gd.install_location !== undefined ? gd.install_location : base.install_location,
    equipment_type_override: gd.equipment_type !== undefined ? gd.equipment_type : null,
    serial_number: gd.serial_number !== undefined ? gd.serial_number : base.serial_number,
    brand: gd.brand !== undefined ? gd.brand : base.brand,
    model: gd.model !== undefined ? gd.model : base.model,
    brand_model: gd.brand_model !== undefined ? gd.brand_model : null,
    manufacture_year: gd.manufacture_year !== undefined ? gd.manufacture_year : base.manufacture_year,
    capacity: gd.capacity !== undefined ? gd.capacity : base.capacity,
    capacity_unit: gd.capacity_unit !== undefined ? gd.capacity_unit : base.capacity_unit,
    previous_permit_no: gd.previous_permit_no !== undefined ? gd.previous_permit_no : base.previous_permit_no,
    standard_used: gd.standard_used !== undefined ? gd.standard_used : null,
    usage_purpose: gd.usage_purpose !== undefined ? gd.usage_purpose : null,
    inspection_date: gd.inspection_date !== undefined ? gd.inspection_date : (base.inspected_at || null),
    inspection_type_override: gd.inspection_type !== undefined ? gd.inspection_type : null,
    inspected_by: gd.inspected_by !== undefined ? gd.inspected_by : 'PT UPAYA RIKSA DAYA',
    general_data: gd,
    inspector_skp_no: compRes.rows[0]?.certificate_no || null,
    inspector_signer_name: effectiveInspSignerName,
    inspector_signer_title: effectiveInspSignerTitle,
    inspector_signature_file_id: effectiveInspSigFileId,
    inspector_sig_file_id: effectiveInspSigFileId,
    inspector_signature_path: effectiveInspSigStorageKey ? resolveAttachmentPath(effectiveInspSigStorageKey) : null,
    inspector_has_saved_sig: Boolean(base.inspector_saved_sig_file_id),
    inspector_saved_sig_url: base.inspector_saved_sig_url || null,
    inspector_signed_at: inspSigRow?.signed_at || null,
    client_signer_name: clientSigRow?.signer_name || null,
    client_signature_file_id: clientSigRow?.file_id || null,
    client_signature_path: clientSigRow?.sig_storage_key ? resolveAttachmentPath(clientSigRow.sig_storage_key) : null,
    client_signed_at: clientSigRow?.signed_at || null,
    technical_data: {
      ...(typeof base.object_attributes === 'object' && base.object_attributes !== null ? base.object_attributes : {}),
      ...gd,
      ...(typeof base.technical_data === 'object' && base.technical_data !== null ? base.technical_data : {})
    },
    results: results.rows,
    findings: findings.rows,
    revisions: revisions.rows,
    deliveries: deliveries.rows,
    distributionHistory: distHistoryRes.rows,
    docCategories: docCategories.rows,
    photos: photos.rows
  };
}

export async function canAccessLhpp(db, lhpp, user) {
  if (!user) return false;
  if (['ADMIN_SISTEM', 'MARKETING', 'ADMIN_KANTOR', 'PIMPINAN', 'MANAGER'].includes(user.role)) return true;
  if (!['AHLI_K3', 'INSPECTOR'].includes(user.role)) return false;
  if (lhpp.inspector_id === user.id) return true;
  if (lhpp.specialist_ak3_id && lhpp.specialist_ak3_id === user.id) return true;
  const runner = typeof db === 'function' ? db : (db?.query ? db.query.bind(db) : query);
  const { rows } = await runner(
    `SELECT 1 FROM assignments
     WHERE order_id = $1 AND inspector_id = $2 AND status IN ('MENUNGGU','DITERIMA')
     LIMIT 1`,
    [lhpp.order_id, user.id]
  );
  return Boolean(rows[0]);
}

router.get('/', async (req, res, next) => {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const status = (req.query.status || '').trim();
    const orderId = (req.query.orderId || '').trim();
    const categoryCode = (req.query.categoryCode || '').trim();
    const q = (req.query.q || '').trim();
    const conds = [];
    const params = [];

    if (['AHLI_K3', 'INSPECTOR'].includes(req.user.role)) {
      params.push(req.user.id);
      conds.push(`(i.inspector_id = $${params.length} OR l.specialist_ak3_id = $${params.length})`);
    }
    if (status) {
      params.push(status);
      conds.push(`l.status = $${params.length}`);
    }
    if (orderId) {
      params.push(orderId);
      conds.push(`i.order_id = $${params.length}`);
    }
    if (categoryCode) {
      params.push(categoryCode);
      conds.push(`oc.code = $${params.length}`);
    }
    if (q) {
      params.push(`%${q}%`);
      conds.push(
        `(coalesce(l.lhpp_no, '') ILIKE $${params.length} OR o.order_no ILIKE $${params.length} OR coalesce(o.po_number, '') ILIKE $${params.length} OR c.name ILIKE $${params.length} OR t.name ILIKE $${params.length} OR coalesce(t.serial_number, '') ILIKE $${params.length} OR u.full_name ILIKE $${params.length})`
      );
    }

    const whereSql = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const countRes = await query(
      `SELECT count(*)::int AS total
       FROM lhpp_documents l
       JOIN inspections i ON i.id = l.inspection_id
       JOIN orders o ON o.id = i.order_id
       JOIN clients c ON c.id = o.client_id
       JOIN test_objects t ON t.id = i.object_id
       JOIN object_categories oc ON oc.id = t.category_id
       JOIN users u ON u.id = i.inspector_id
       ${whereSql}`,
      params
    );

    params.push(limit, offset);
    const { rows } = await query(
      `SELECT l.*, i.object_id AS object_id, o.order_no, o.po_number, c.name AS client_name,
              t.name AS object_name, t.serial_number,
              oc.id AS category_id, oc.code AS category_code, oc.name AS category_name,
              COALESCE(itype.name, act.inspection_type_code, t.inspection_type_code) AS inspection_type_name,
              b.id AS bap_id_ref, b.bap_no, b.status AS bap_status,
              u.full_name AS inspector_name,
              u_spec.full_name AS specialist_ak3_name,
              u_adm.full_name AS admin_reviewer_name,
              u_ak3.full_name AS ak3_approver_name,
              i.inspected_at,
              i.general_data AS inspection_general_data,
              i.conclusion,
              src_fa.original_name AS source_file_name,
              src_fa.mime_type AS source_file_mime
       FROM lhpp_documents l
       JOIN inspections i ON i.id = l.inspection_id
       JOIN orders o ON o.id = i.order_id
       JOIN clients c ON c.id = o.client_id
       JOIN test_objects t ON t.id = i.object_id
       JOIN object_categories oc ON oc.id = t.category_id
       LEFT JOIN inspection_activities act ON act.id = i.activity_id
       LEFT JOIN inspection_types itype ON itype.code = COALESCE(act.inspection_type_code, t.inspection_type_code)
       LEFT JOIN bap_documents b ON b.inspection_id = i.id
       LEFT JOIN file_attachments src_fa ON src_fa.id = l.source_file_id AND src_fa.deleted_at IS NULL
       JOIN users u ON u.id = i.inspector_id
       LEFT JOIN users u_spec ON u_spec.id = l.specialist_ak3_id
       LEFT JOIN users u_adm ON u_adm.id = l.admin_reviewed_by
       LEFT JOIN users u_ak3 ON u_ak3.id = l.ak3_approved_by
       ${whereSql}
       ORDER BY l.updated_at DESC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );

    const enrichedItems = rows.map((row) => {
      const gd = row.inspection_general_data && typeof row.inspection_general_data === 'object' ? row.inspection_general_data : {};
      return {
        ...row,
        inspectorDuration: computeInspectorDuration({
          inspectedAt: gd.inspection_date || row.inspected_at,
          submittedToAdminAt: row.submitted_to_admin_at,
          firstSubmittedAt: row.first_submitted_at,
          status: row.status
        }),
        clientDistributionDuration: computeDistributionDuration({
          sentAt: row.client_sent_at,
          status: row.client_distribution_status
        }),
        dinasDistributionDuration: computeDistributionDuration({
          sentAt: row.dinas_sent_at,
          status: row.dinas_distribution_status
        }),
        distributionPhase: computeDistributionPhase(row)
      };
    });

    return res.json({ items: enrichedItems, page, limit, total: countRes.rows[0].total });
  } catch (err) {
    return next(err);
  }
});

// Daftar Ahli K3 Spesialis aktif yang kompetensinya masih berlaku untuk kategori alat LHPP tertentu
router.get(
  '/eligible-ak3',
  authorize('ADMIN_KANTOR', 'ADMIN_SISTEM', 'PIMPINAN', 'MANAGER', 'AHLI_K3', 'INSPECTOR'),
  async (req, res, next) => {
    try {
      let categoryId = req.query.categoryId ? Number(req.query.categoryId) : null;
      const lhppId = (req.query.lhppId || '').trim();

      if (!categoryId && lhppId) {
        if (!UUID_REGEX.test(lhppId)) throw new AppError(400, 'INVALID_ID', 'Format lhppId tidak valid.');
        const { rows } = await query(
          `SELECT t.category_id
           FROM lhpp_documents l
           JOIN inspections i ON i.id = l.inspection_id
           JOIN test_objects t ON t.id = i.object_id
           WHERE l.id = $1`,
          [lhppId]
        );
        categoryId = rows[0]?.category_id ? Number(rows[0].category_id) : null;
      }

      if (!categoryId || !Number.isInteger(categoryId)) {
        throw new AppError(400, 'CATEGORY_REQUIRED', 'Parameter categoryId atau lhppId wajib disediakan.');
      }

      const { rows } = await query(
        `SELECT DISTINCT ON (u.id)
                u.id, u.full_name, u.email, u.role, u.signer_title,
                ic.certificate_no, ic.valid_until,
                oc.code AS category_code, oc.name AS category_name
         FROM users u
         JOIN inspector_competencies ic ON ic.inspector_id = u.id
         JOIN object_categories oc ON oc.id = ic.category_id
         WHERE u.is_active = true
           AND u.role IN ('AHLI_K3', 'INSPECTOR')
           AND ic.category_id = $1
           AND ic.valid_until >= (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta')::date
         ORDER BY u.id, ic.valid_until DESC`,
        [categoryId]
      );

      return res.json({ items: rows, categoryId });
    } catch (err) {
      return next(err);
    }
  }
);

// Dashboard Monitoring LHPP end-to-end dengan SLA durasi Inspector & distribusi Admin
router.get(
  '/monitoring',
  authorize('ADMIN_SISTEM', 'ADMIN_KANTOR', 'AHLI_K3', 'INSPECTOR', 'PIMPINAN', 'MANAGER', 'MARKETING'),
  async (req, res, next) => {
    try {
      const { page, limit, offset } = parsePagination(req.query);
      const {
        dateFrom,
        dateTo,
        clientId,
        inspectorId,
        specialistAk3Id,
        categoryId,
        inspectionTypeCode,
        status,
        reviewStatus,
        ak3Status,
        distributionStatus,
        delayCategory,
        q
      } = req.query;

      const conds = [];
      const params = [];

      if (['AHLI_K3', 'INSPECTOR'].includes(req.user.role)) {
        params.push(req.user.id);
        conds.push(`(i.inspector_id = $${params.length} OR l.specialist_ak3_id = $${params.length})`);
      }
      if (dateFrom) {
        params.push(dateFrom);
        conds.push(`COALESCE((i.inspected_at AT TIME ZONE 'Asia/Jakarta')::date, (l.created_at AT TIME ZONE 'Asia/Jakarta')::date) >= $${params.length}::date`);
      }
      if (dateTo) {
        params.push(dateTo);
        conds.push(`COALESCE((i.inspected_at AT TIME ZONE 'Asia/Jakarta')::date, (l.created_at AT TIME ZONE 'Asia/Jakarta')::date) <= $${params.length}::date`);
      }
      if (clientId && UUID_REGEX.test(clientId)) {
        params.push(clientId);
        conds.push(`o.client_id = $${params.length}`);
      }
      if (inspectorId && UUID_REGEX.test(inspectorId)) {
        params.push(inspectorId);
        conds.push(`i.inspector_id = $${params.length}`);
      }
      if (specialistAk3Id && UUID_REGEX.test(specialistAk3Id)) {
        params.push(specialistAk3Id);
        conds.push(`l.specialist_ak3_id = $${params.length}`);
      }
      if (categoryId && Number.isInteger(Number(categoryId))) {
        params.push(Number(categoryId));
        conds.push(`t.category_id = $${params.length}`);
      }
      if (inspectionTypeCode) {
        params.push(String(inspectionTypeCode).trim());
        conds.push(`COALESCE(act.inspection_type_code, l.inspection_type_code, t.inspection_type_code) = $${params.length}`);
      }
      if (status) {
        params.push(String(status).trim());
        conds.push(`l.status = $${params.length}`);
      }
      if (reviewStatus) {
        params.push(String(reviewStatus).trim());
        conds.push(`COALESCE(l.admin_review_status, 'BELUM_DIREVIEW') = $${params.length}`);
      }
      if (ak3Status) {
        params.push(String(ak3Status).trim());
        conds.push(`COALESCE(l.ak3_approval_status, 'BELUM_DISAHKAN') = $${params.length}`);
      }
      if (q && String(q).trim()) {
        params.push(`%${String(q).trim()}%`);
        conds.push(
          `(coalesce(l.lhpp_no, '') ILIKE $${params.length} OR o.order_no ILIKE $${params.length} OR coalesce(o.po_number, '') ILIKE $${params.length} OR c.name ILIKE $${params.length} OR t.name ILIKE $${params.length} OR coalesce(t.serial_number, '') ILIKE $${params.length} OR u_insp.full_name ILIKE $${params.length})`
        );
      }

      const whereSql = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
      const { rows } = await query(
        `SELECT l.*,
                o.id AS order_id, o.order_no, o.po_number,
                c.id AS client_id, c.name AS client_name,
                t.id AS object_id, t.name AS object_name, t.serial_number,
                oc.id AS category_id, oc.code AS category_code, oc.name AS category_name,
                COALESCE(act.inspection_type_code, l.inspection_type_code, t.inspection_type_code) AS inspection_type_code,
                COALESCE(itype.name, act.inspection_type_code, l.inspection_type_code, t.inspection_type_code, '-') AS inspection_type_name,
                i.inspector_id, i.inspected_at, i.general_data AS inspection_general_data, i.status AS inspection_status,
                u_insp.full_name AS inspector_name,
                u_adm.full_name AS admin_reviewer_name,
                u_spec.full_name AS specialist_ak3_name,
                u_ak3.full_name AS ak3_approver_name
         FROM lhpp_documents l
         JOIN inspections i ON i.id = l.inspection_id
         JOIN orders o ON o.id = i.order_id
         JOIN clients c ON c.id = o.client_id
         JOIN test_objects t ON t.id = i.object_id
         JOIN object_categories oc ON oc.id = t.category_id
         LEFT JOIN inspection_activities act ON act.id = i.activity_id
         LEFT JOIN inspection_types itype ON itype.code = COALESCE(act.inspection_type_code, l.inspection_type_code, t.inspection_type_code)
         JOIN users u_insp ON u_insp.id = i.inspector_id
         LEFT JOIN users u_adm ON u_adm.id = l.admin_reviewed_by
         LEFT JOIN users u_spec ON u_spec.id = l.specialist_ak3_id
         LEFT JOIN users u_ak3 ON u_ak3.id = l.ak3_approved_by
         ${whereSql}
         ORDER BY l.updated_at DESC`,
        params
      );

      const lhppIds = rows.map((r) => r.id);
      const revMap = new Map();
      const distMap = new Map();

      if (lhppIds.length > 0) {
        const [revsRes, distsRes] = await Promise.all([
          query(
            `SELECT r.*, u.full_name AS actor_name
             FROM lhpp_revisions r
             LEFT JOIN users u ON u.id = r.actor_id
             WHERE r.lhpp_id = ANY($1::uuid[])
             ORDER BY r.created_at DESC`,
            [lhppIds]
          ),
          query(
            `SELECT h.*, u.full_name AS actor_name
             FROM lhpp_distribution_history h
             LEFT JOIN users u ON u.id = h.actor_id
             WHERE h.lhpp_id = ANY($1::uuid[])
             ORDER BY h.created_at DESC`,
            [lhppIds]
          )
        ]);
        for (const rev of revsRes.rows) {
          const list = revMap.get(rev.lhpp_id) || [];
          list.push(rev);
          revMap.set(rev.lhpp_id, list);
        }
        for (const dist of distsRes.rows) {
          const list = distMap.get(dist.lhpp_id) || [];
          list.push(dist);
          distMap.set(dist.lhpp_id, list);
        }
      }

      const now = new Date();
      let enriched = rows.map((row) => {
        const revisions = revMap.get(row.id) || [];
        const distHistory = distMap.get(row.id) || [];
        const inspectorDuration = computeInspectorDuration({
          inspectedAt: row.inspected_at,
          submittedToAdminAt: row.submitted_to_admin_at,
          firstSubmittedAt: row.first_submitted_at,
          status: row.status,
          revisions,
          now
        });
        const clientDistributionDuration = computeDistributionDuration({
          sentAt: row.client_sent_at,
          status: row.client_distribution_status,
          now
        });
        const dinasDistributionDuration = computeDistributionDuration({
          sentAt: row.dinas_sent_at,
          status: row.dinas_distribution_status,
          now
        });
        const distributionPhase = computeDistributionPhase(row);
        const timeline = buildLhppTimeline(row, revisions, distHistory);
        const isDelayed =
          inspectorDuration.color === 'red' ||
          clientDistributionDuration.color === 'red' ||
          dinasDistributionDuration.color === 'red';

        return {
          ...row,
          inspectorDuration,
          clientDistributionDuration,
          dinasDistributionDuration,
          distributionPhase,
          timeline,
          distributionHistory: distHistory,
          isDelayed
        };
      });

      if (distributionStatus) {
        const ds = String(distributionStatus).trim();
        enriched = enriched.filter((r) => r.distributionPhase.code === ds);
      }
      if (delayCategory) {
        const dc = String(delayCategory).trim().toUpperCase();
        enriched = enriched.filter(
          (r) =>
            r.inspectorDuration.status === dc ||
            r.clientDistributionDuration.status === dc ||
            r.dinasDistributionDuration.status === dc
        );
      }

      const summary = {
        total: enriched.length,
        waitingInspector: enriched.filter((r) => r.status === 'DRAF').length,
        waitingAdminReview: enriched.filter((r) => ['MENUNGGU_REVIEW_ADMIN', 'SIAP_PREVIEW'].includes(r.status)).length,
        inspectorRevision: enriched.filter((r) => ['REVISI_INSPECTOR', 'DIKEMBALIKAN', 'PERLU_REVISI'].includes(r.status)).length,
        waitingAk3Approval: enriched.filter((r) => r.status === 'MENUNGGU_PENGESAHAN_AK3').length,
        waitingAdminDistribution: enriched.filter((r) =>
          ['MENUNGGU_DISTRIBUSI_ADMIN', 'FINAL', 'TERBIT'].includes(r.status) && r.distributionPhase.code === 'BELUM_DIKIRIM'
        ).length,
        sentClient: enriched.filter((r) => ['DIKIRIM', 'DITERIMA'].includes(r.client_distribution_status)).length,
        sentDinas: enriched.filter((r) => ['DIKIRIM', 'DITERIMA'].includes(r.dinas_distribution_status)).length,
        distributionCompleted: enriched.filter((r) => r.distributionPhase.isComplete).length,
        delayed: enriched.filter((r) => r.isDelayed).length
      };

      const paged = enriched.slice(offset, offset + limit);
      return res.json({ items: paged, summary, page, limit, total: enriched.length });
    } catch (err) {
      return next(err);
    }
  }
);

router.get('/:id', async (req, res, next) => {
  try {
    const data = await fetchFullLhppContext({ query }, req.params.id);
    if (!data) throw new AppError(404, 'LHPP_NOT_FOUND', 'Dokumen LHPP tidak ditemukan.');
    const hasAccess = await canAccessLhpp({ query }, data, req.user);
    if (!hasAccess) {
      throw new AppError(403, 'FORBIDDEN', 'Anda hanya dapat melihat LHPP milik sendiri.');
    }

    let resolvedTemplate = null;
    let validation = null;
    try {
      resolvedTemplate = await resolveLhppTemplate(query, {
        domainCode: data.domain_code || data.category_code,
        equipmentTypeId: data.equipment_type_id,
        equipmentSubtypeId: data.equipment_subtype_id,
        inspectionTypeCode: data.inspection_type_code
      });
      validation = validateLhppDocumentData(data, resolvedTemplate);
    } catch {
      // Template belum dikonfigurasi / fallback
    }

    return res.json({
      lhpp: {
        ...data,
        resolved_template: resolvedTemplate,
        validation: validation
      }
    });
  } catch (err) {
    return next(err);
  }
});

// Validasi data LHPP terhadap template resmi sebelum finalisasi
router.post(
  '/:id/validate',
  authorize('ADMIN_KANTOR', 'ADMIN_SISTEM'),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const cur = await fetchFullLhppContext({ query }, id);
      if (!cur) throw new AppError(404, 'LHPP_NOT_FOUND', 'LHPP tidak ditemukan.');

      const resolvedTpl = await resolveLhppTemplate(query, {
        domainCode: cur.domain_code || cur.category_code,
        equipmentTypeId: cur.equipment_type_id,
        equipmentSubtypeId: cur.equipment_subtype_id,
        inspectionTypeCode: cur.inspection_type_code
      });

      const validation = validateLhppDocumentData(cur, resolvedTpl);
      return res.json({
        template: {
          id: resolvedTpl.id,
          code: resolvedTpl.code,
          name: resolvedTpl.name,
          version_code: resolvedTpl.version_code,
          version_number: resolvedTpl.version_number,
          version_title: resolvedTpl.version_title,
          output_format: resolvedTpl.output_format
        },
        ...validation
      });
    } catch (err) {
      next(err);
    }
  }
);

// Ahli K3 menyusun / memperbarui draf LHPP
router.put(
  '/:id/draft',
  authorize('AHLI_K3', 'INSPECTOR', 'ADMIN_SISTEM'),
  validate(updateDraftSchema),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { methodSummary, technicalNotes, recommendations, technicalData, recommendedValidUntil } = req.body;

      const updated = await withTransaction(async (db) => {
        const cur = await fetchFullLhppContext(db, id);
        if (!cur) throw new AppError(404, 'LHPP_NOT_FOUND', 'LHPP tidak ditemukan.');
        const hasAccess = await canAccessLhpp(db, cur, req.user);
        if (!hasAccess) {
          throw new AppError(403, 'FORBIDDEN', 'Hanya Ahli K3 / Inspector penyusun yang dapat mengubah draf ini.');
        }
        if (!['DRAF', 'SIAP_PREVIEW', 'DIKEMBALIKAN'].includes(cur.status)) {
          throw new AppError(
            409,
            'LHPP_LOCKED',
            `LHPP berstatus ${cur.status} tidak dapat diubah langsung.`
          );
        }

        const { rows } = await db.query(
          `UPDATE lhpp_documents
           SET method_summary = $1,
               technical_notes = $2,
               recommendations = $3,
               technical_data = COALESCE($4::jsonb, technical_data),
               recommended_valid_until = $5,
               updated_at = now()
           WHERE id = $6
           RETURNING *`,
          [
            methodSummary.trim(),
            technicalNotes || null,
            recommendations || null,
            technicalData ? JSON.stringify(technicalData) : null,
            recommendedValidUntil || cur.recommended_valid_until || null,
            id
          ]
        );

        if (recommendedValidUntil) {
          await db.query(
            `UPDATE test_objects
             SET next_inspection_date = $1, updated_at = now()
             WHERE id = $2`,
            [recommendedValidUntil, cur.object_id]
          );
        }

        await syncOrderUnitStatus(db, {
          orderId: cur.order_id,
          objectId: cur.object_id,
          unitStatus: 'LHPP_DRAF',
          actorId: req.user.id
        });

        return rows[0];
      });

      return res.json({ lhpp: updated });
    } catch (err) {
      return next(err);
    }
  }
);

// Unggah foto dokumentasi hasil riksa uji untuk lampiran LHPP
router.post(
  '/:id/photos',
  authorize('AHLI_K3', 'INSPECTOR', 'ADMIN_SISTEM'),
  uploadMiddleware.single('photo'),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      if (!req.file) throw new AppError(400, 'NO_FILE', 'Foto dokumentasi hasil riksa uji wajib dipilih.');
      const cur = await fetchFullLhppContext(query, id);
      if (!cur) throw new AppError(404, 'LHPP_NOT_FOUND', 'LHPP tidak ditemukan.');
      const hasAccess = await canAccessLhpp(query, cur, req.user);
      if (!hasAccess) {
        throw new AppError(403, 'FORBIDDEN', 'Anda hanya dapat mengelola foto LHPP milik sendiri.');
      }
      if (cur.status === 'TERBIT') {
        throw new AppError(409, 'LHPP_LOCKED', 'LHPP yang telah terbit terkunci dan tidak dapat ditambah foto.');
      }
      const saved = await saveUploadedFile({
        buffer: req.file.buffer,
        originalName: req.file.originalname,
        mimeType: req.file.mimetype,
        ownerType: 'LHPP_PHOTO',
        ownerId: id,
        caption: req.body?.caption || 'Dokumentasi Foto Riksa Uji K3',
        uploadedBy: req.user.id
      });
      return res.status(201).json({ photo: saved });
    } catch (err) {
      return next(err);
    }
  }
);

// Hapus foto dokumentasi dari LHPP
router.delete(
  '/:id/photos/:photoId',
  authorize('AHLI_K3', 'INSPECTOR', 'ADMIN_SISTEM'),
  async (req, res, next) => {
    try {
      const { id, photoId } = req.params;
      const cur = await fetchFullLhppContext(query, id);
      if (!cur) throw new AppError(404, 'LHPP_NOT_FOUND', 'LHPP tidak ditemukan.');
      const hasAccess = await canAccessLhpp(query, cur, req.user);
      if (!hasAccess) {
        throw new AppError(403, 'FORBIDDEN', 'Anda hanya dapat mengelola foto LHPP milik sendiri.');
      }
      if (cur.status === 'TERBIT') {
        throw new AppError(409, 'LHPP_LOCKED', 'LHPP yang telah terbit terkunci.');
      }
      await query(
        `UPDATE file_attachments
         SET deleted_at = now()
         WHERE id = $1
           AND deleted_at IS NULL
           AND ((owner_type = 'LHPP_PHOTO' AND owner_id = $2)
             OR (owner_type = 'INSPECTION_FINDING' AND (
               owner_id = $3
               OR owner_id IN (SELECT id FROM inspection_findings WHERE inspection_id = $3)
             )))`,
        [photoId, id, cur.inspection_id]
      );
      return res.json({ success: true, message: 'Foto dokumentasi berhasil dihapus.' });
    } catch (err) {
      return next(err);
    }
  }
);

// Perbarui keterangan / pemetaan bab foto dokumentasi dari ruang kerja LHPP
router.patch(
  '/:id/photos/:photoId',
  authorize('AHLI_K3', 'INSPECTOR', 'ADMIN_KANTOR', 'ADMIN_SISTEM'),
  async (req, res, next) => {
    try {
      const { id, photoId } = req.params;
      const caption = String(req.body?.caption || '').trim();
      if (caption.length < 2 || caption.length > 300) {
        throw new AppError(400, 'INVALID_CAPTION', 'Keterangan foto harus antara 2 sampai 300 karakter.');
      }
      const cur = await fetchFullLhppContext(query, id);
      if (!cur) throw new AppError(404, 'LHPP_NOT_FOUND', 'LHPP tidak ditemukan.');
      const hasAccess = await canAccessLhpp(query, cur, req.user);
      if (!hasAccess) {
        throw new AppError(403, 'FORBIDDEN', 'Anda hanya dapat mengelola foto LHPP milik sendiri.');
      }
      if (['FINAL', 'TERBIT'].includes(cur.status)) {
        throw new AppError(409, 'LHPP_LOCKED', 'LHPP yang sudah final/terbit terkunci dan keterangannya tidak dapat diubah.');
      }
      const { rows: updated } = await query(
        `UPDATE file_attachments
         SET caption = $1
         WHERE id = $2
           AND deleted_at IS NULL
           AND ((owner_type = 'LHPP_PHOTO' AND owner_id = $3)
             OR (owner_type = 'INSPECTION_FINDING' AND (
               owner_id = $4
               OR owner_id IN (SELECT id FROM inspection_findings WHERE inspection_id = $4)
             )))
         RETURNING id, original_name AS "originalName", caption, mime_type AS "mimeType",
                   size_bytes AS "sizeBytes", storage_key AS "storageKey", created_at AS "createdAt"`,
        [caption, photoId, id, cur.inspection_id]
      );
      if (!updated[0]) {
        throw new AppError(404, 'PHOTO_NOT_FOUND', 'Foto tidak ditemukan.');
      }
      return res.json({ photo: updated[0] });
    } catch (err) {
      return next(err);
    }
  }
);

// Inspector mengirim draf LHPP kepada Admin Kantor untuk pratinjau dan finalisasi.
// Unggah dokumen LHPP yang telah diedit (Word/PDF) selama dokumen belum final.
// Berlaku untuk penyusunan awal maupun setelah Admin Kantor meminta revisi.
router.post(
  '/:id/document',
  authorize('AHLI_K3', 'INSPECTOR'),
  uploadMiddleware.single('file'),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      if (!req.file) throw new AppError(400, 'NO_FILE', 'Berkas dokumen LHPP wajib dipilih.');

      const saved = await withTransaction(async (db) => {
        const cur = await fetchFullLhppContext(db, id);
        if (!cur) throw new AppError(404, 'LHPP_NOT_FOUND', 'LHPP tidak ditemukan.');
        const hasAccess = await canAccessLhpp(db, cur, req.user);
        if (!hasAccess) {
          throw new AppError(403, 'FORBIDDEN', 'Anda hanya dapat mengunggah dokumen LHPP milik sendiri.');
        }
        if (
          ![
            'DRAF',
            'REVISI_INSPECTOR',
            'DIKEMBALIKAN',
            'PERLU_REVISI',
            'SIAP_PREVIEW'
          ].includes(cur.status)
        ) {
          throw new AppError(409, 'LHPP_IMMUTABLE', 'Dokumen LHPP yang sedang direview, disahkan, atau final tidak dapat diubah tanpa proses revisi yang sah.');
        }

        const file = await saveUploadedFile(
          {
            buffer: req.file.buffer,
            originalName: req.file.originalname,
            mimeType: req.file.mimetype,
            ownerType: 'LHPP_SOURCE',
            ownerId: id,
            caption: req.body.caption || 'Dokumen LHPP hasil penyuntingan Inspector',
            uploadedBy: req.user.id
          },
          db
        );

        await db.query(
          'UPDATE lhpp_documents SET source_file_id = $1, updated_at = now() WHERE id = $2',
          [file.id, id]
        );

        await db.query(
          `INSERT INTO lhpp_revisions (lhpp_id, version, action, note, snapshot, actor_id)
           VALUES ($1, $2, 'DOCUMENT_UPLOADED', $3, $4::jsonb, $5)`,
          [
            id,
            cur.version,
            req.body.caption || 'Inspector mengunggah dokumen LHPP yang telah diperbarui',
            JSON.stringify({ file_id: file.id, original_name: req.file.originalname, status: cur.status }),
            req.user.id
          ]
        );

        await recordAudit(
          {
            userId: req.user.id,
            action: 'LHPP_DOCUMENT_UPLOAD',
            entity: 'lhpp_documents',
            entityId: id,
            summary: { fileId: file.id, originalName: req.file.originalname, status: cur.status },
            ip: req.ip
          },
          db
        );

        return file;
      });

      return res.status(201).json({ file: saved });
    } catch (err) {
      return next(err);
    }
  }
);

router.post('/:id/submit-finalization', authorize('AHLI_K3', 'INSPECTOR', 'ADMIN_SISTEM'), async (req, res, next) => {
  try {
    const { id } = req.params;
    const submitted = await withTransaction(async (db) => {
      const cur = await fetchFullLhppContext(db, id);
      if (!cur) throw new AppError(404, 'LHPP_NOT_FOUND', 'LHPP tidak ditemukan.');
      const hasAccess = await canAccessLhpp(db, cur, req.user);
      if (!hasAccess) {
        throw new AppError(403, 'FORBIDDEN', 'Hanya Ahli K3 / Inspector penyusun yang dapat mengajukan LHPP ini.');
      }
      if (!['DRAF', 'SIAP_PREVIEW', 'DIKEMBALIKAN'].includes(cur.status)) {
        throw new AppError(400, 'INVALID_STATE', 'LHPP tidak berada pada status yang dapat dikirim untuk finalisasi.');
      }

      const nextVer = cur.status === 'DIKEMBALIKAN' ? cur.version + 1 : cur.version;
      const { rows } = await db.query(
        `UPDATE lhpp_documents
         SET status = 'SIAP_PREVIEW', version = $1, updated_at = now()
         WHERE id = $2
         RETURNING *`,
        [nextVer, id]
      );

      await db.query(
        `INSERT INTO lhpp_revisions (lhpp_id, version, action, note, snapshot, actor_id)
         VALUES ($1, $2, 'SUBMIT_FINALIZATION', 'Diajukan ke Admin Kantor untuk pratinjau dan finalisasi', $3, $4)`,
        [
          id,
          nextVer,
          {
            method_summary: cur.method_summary,
            technical_notes: cur.technical_notes,
            recommendations: cur.recommendations,
            technical_data: cur.technical_data
          },
          req.user.id
        ]
      );

      await syncOrderUnitStatus(db, {
        orderId: cur.order_id,
        objectId: cur.object_id,
        unitStatus: 'LHPP_SIAP_PREVIEW',
        actorId: req.user.id
      });

      await db.query(
        "UPDATE orders SET status = 'MENUNGGU_DOKUMEN', updated_at = now() WHERE id = $1 AND status <> 'SELESAI'",
        [cur.order_id]
      );

      await notifyRoles(
        {
          roles: ['ADMIN_KANTOR', 'ADMIN_SISTEM'],
          type: 'LHPP_READY_TO_FINALIZE',
          title: `LHPP Siap Difinalisasi: ${cur.object_name}`,
          body: `Order ${cur.order_no} (${cur.client_name}) siap dipratinjau dan difinalisasi.`,
          link: `/app/lhpp`
        },
        db
      );

      await recordAudit(
        {
          userId: req.user.id,
          action: 'LHPP_SUBMIT_REVIEW',
          entity: 'lhpp_documents',
          entityId: id,
          summary: { version: nextVer, orderNo: cur.order_no },
          ip: req.ip
        },
        db
      );

      return rows[0];
    });

    return res.json({ lhpp: submitted });
  } catch (err) {
    return next(err);
  }
});

// Admin Kantor memproses dan memfinalisasi LHPP setelah Inspector mengirim hasil pemeriksaan.
router.post(
  '/:id/finalize',
  authorize('ADMIN_KANTOR', 'ADMIN_SISTEM'),
  validate(finalizeLhppSchema),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { note } = req.body || {};

      const result = await withTransaction(async (db) => {
        await db.query('SELECT id, status FROM lhpp_documents WHERE id = $1 FOR UPDATE', [id]);
        const cur = await fetchFullLhppContext(db, id);
        if (!cur) throw new AppError(404, 'LHPP_NOT_FOUND', 'LHPP tidak ditemukan.');
        if (cur.status === 'TERBIT' || cur.status === 'FINAL') {
          return { lhpp: cur, bap: null, message: 'LHPP sudah dalam status final.' };
        }
        if (cur.status !== 'SIAP_PREVIEW') {
          throw new AppError(409, 'LHPP_NOT_READY', 'LHPP harus berada pada status Siap Pratinjau sebelum finalisasi.');
        }
        if (cur.inspection_status !== 'TERKIRIM') {
          throw new AppError(
            409,
            'INSPECTION_NOT_SUBMITTED',
            'Data inspeksi terkait masih berstatus draf/revisi dan belum dikunci oleh Inspector.'
          );
        }
        if (!cur.conclusion) {
          throw new AppError(
            400,
            'INSPECTION_CONCLUSION_REQUIRED',
            'Kesimpulan kelayakan teknis belum ditetapkan pada hasil inspeksi.'
          );
        }

        // Resolusi Template Dokumen LHPP Dinamis
        const resolvedTpl = await resolveLhppTemplate(db, {
          domainCode: cur.domain_code || cur.category_code,
          equipmentTypeId: cur.equipment_type_id,
          equipmentSubtypeId: cur.equipment_subtype_id,
          inspectionTypeCode: cur.inspection_type_code
        });

        // Validasi kelengkapan data dokumen sebelum finalisasi resmi
        const validation = validateLhppDocumentData(cur, resolvedTpl);
        if (!validation.isValid) {
          throw new AppError(
            400,
            'LHPP_VALIDATION_FAILED',
            `Dokumen LHPP belum dapat difinalisasi karena masih ada data wajib yang belum lengkap: ${validation.missingFields.map((f) => f.label).join(', ')}.`,
            { missingFields: validation.missingFields }
          );
        }

        // Simpan snapshot tanda tangan tersimpan Inspector ke inspection_signatures jika belum ada
        if (cur.effectiveInspSigFileId && !cur.inspector_signature_file_id && cur.inspection_id) {
          await db.query(
            `INSERT INTO inspection_signatures (inspection_id, signer_role, signer_name, signer_title, signature_file_id)
             VALUES ($1, 'AHLI_K3', $2, $3, $4)
             ON CONFLICT (inspection_id, signer_role) DO NOTHING`,
            [
              cur.inspection_id,
              cur.effectiveInspSignerName || cur.inspector_name,
              cur.effectiveInspSignerTitle || 'Ahli K3 Pemeriksa',
              cur.effectiveInspSigFileId
            ]
          );
        }

        const seqRes = await db.query("SELECT nextval('lhpp_no_seq') AS seq");
        const now = new Date();
        const lhppNo = await formatDocumentNumber('lhpp', {
          counter: seqRes.rows[0].seq,
          categoryCode: cur.category_code,
          date: now
        });
        const verificationCode = `URD-${crypto
          .randomBytes(5)
          .toString('hex')
          .toUpperCase()}`;

        const fullForPdf = {
          ...cur,
          lhpp_no: lhppNo,
          status: 'TERBIT',
          verification_code: verificationCode,
          reviewer_name: cur.reviewer_name || req.user.fullName,
          approver_name: req.user.fullName,
          published_at: now.toISOString(),
          template_version_id: resolvedTpl.version_id,
          template_title: resolvedTpl.version_title,
          template_version_title: resolvedTpl.version_title,
          template_regulation_reference: resolvedTpl.regulation_reference,
          template_sections: resolvedTpl.sections,
          template_field_mappings: resolvedTpl.field_mappings
        };

        const companyProfile = await getCompanyProfile().catch(() => null);
        const dataSnapshot = buildLhppDataSnapshot(fullForPdf, resolvedTpl, companyProfile);

        const pdfBuffer = await generateLhppPdfBuffer(fullForPdf);
        const docHash = crypto.createHash('sha256').update(pdfBuffer).digest('hex');
        const savedPdf = await saveUploadedFile(
          {
            buffer: pdfBuffer,
            originalName: `${lhppNo.replace(/\//g, '-')}.pdf`,
            mimeType: 'application/pdf',
            ownerType: 'LHPP_PDF',
            ownerId: id,
            caption: `Dokumen Resmi ${lhppNo}`,
            uploadedBy: req.user.id
          },
          db
        );

        let savedDocxId = null;
        try {
          const docxBuffer = await generateLhppDocxBuffer(fullForPdf);
          const savedDocx = await saveUploadedFile(
            {
              buffer: docxBuffer,
              originalName: `${lhppNo.replace(/\//g, '-')}.docx`,
              mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
              ownerType: 'LHPP_DOCX',
              ownerId: id,
              caption: `Dokumen Resmi Editable ${lhppNo}`,
              uploadedBy: req.user.id
            },
            db
          );
          savedDocxId = savedDocx.id;
        } catch {
          // docx non-blocking
        }

        const { rows: lhppRows } = await db.query(
          `UPDATE lhpp_documents
           SET lhpp_no = $1,
               status = 'FINAL',
               verification_code = $2,
               document_hash = $3,
               finalized_by = $4,
               finalized_at = now(),
               published_at = now(),
               pdf_file_id = $5,
               docx_file_id = $6,
               template_version_id = $7,
               equipment_type_id = $8,
               equipment_subtype_id = $9,
               inspection_type_code = $10,
               data_snapshot = $11,
               updated_at = now()
           WHERE id = $12
           RETURNING *`,
          [
            lhppNo,
            verificationCode,
            docHash,
            req.user.id,
            savedPdf.id,
            savedDocxId,
            resolvedTpl.version_id,
            cur.equipment_type_id || null,
            cur.equipment_subtype_id || null,
            cur.inspection_type_code || null,
            JSON.stringify(dataSnapshot),
            id
          ]
        );

        await db.query(
          `INSERT INTO lhpp_revisions (lhpp_id, version, action, note, snapshot, actor_id)
           VALUES ($1, $2, 'FINALIZED', $3, $4, $5)`,
          [
            id,
            cur.version,
            note || 'LHPP difinalisasi dan siap diterbitkan',
            JSON.stringify(dataSnapshot),
            req.user.id
          ]
        );

        if (cur.recommended_valid_until) {
          await db.query(
            `UPDATE test_objects
             SET next_inspection_date = COALESCE(next_inspection_date, $1), updated_at = now()
             WHERE id = $2`,
            [cur.recommended_valid_until, cur.object_id]
          );
        }

        // TERBITKAN BAP SECARA OTOMATIS SETELAH LHPP SELESAI
        const seqBapRes = await db.query("SELECT nextval('bap_no_seq') AS seq");
        const generatedBapNo = await formatDocumentNumber('bap', {
          counter: seqBapRes.rows[0].seq,
          categoryCode: cur.category_code,
          date: now
        });

        const { rows: sigRows } = await db.query(
          'SELECT * FROM inspection_signatures WHERE inspection_id = $1',
          [cur.inspection_id]
        );
        const inspSig = sigRows.find((s) => ['INSPECTOR', 'AHLI_K3'].includes(s.signer_role));
        const clientSig = sigRows.find((s) => ['PERWAKILAN_KLIEN', 'PIC_KLIEN'].includes(s.signer_role));

        const { rows: scopeRows } = await db.query(
          `SELECT oo.scope_items, oc.default_bap_scopes
           FROM order_objects oo
           JOIN test_objects t ON t.id = oo.object_id
           JOIN object_categories oc ON oc.id = t.category_id
           WHERE oo.order_id = $1 AND oo.object_id = $2`,
          [cur.order_id, cur.object_id]
        );
        const bapScopes = Array.isArray(scopeRows[0]?.scope_items) && scopeRows[0].scope_items.length
          ? scopeRows[0].scope_items
          : Array.isArray(scopeRows[0]?.default_bap_scopes)
          ? scopeRows[0].default_bap_scopes
          : ['Pemeriksaan Data & Gambar', 'Pemeriksaan Visual', 'Uji Fungsi'];

        const { rows: bapRows } = await db.query(
          `INSERT INTO bap_documents
             (bap_no, inspection_id, lhpp_id, order_id, object_id, status, inspection_date, scope_items,
              conclusion, notes,
              inspector_signer_name, inspector_signer_title, inspector_signature_file_id, inspector_signed_at,
              client_signer_name, client_signer_title, client_signature_file_id, client_signed_at,
              created_by)
           VALUES ($1, $2, $3, $4, $5, 'DRAF', CURRENT_DATE, $6::jsonb, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
           ON CONFLICT (inspection_id) DO UPDATE SET
             lhpp_id = EXCLUDED.lhpp_id,
             scope_items = EXCLUDED.scope_items,
             conclusion = EXCLUDED.conclusion,
             notes = COALESCE(bap_documents.notes, EXCLUDED.notes),
             inspector_signer_name = COALESCE(EXCLUDED.inspector_signer_name, bap_documents.inspector_signer_name),
             inspector_signature_file_id = COALESCE(EXCLUDED.inspector_signature_file_id, bap_documents.inspector_signature_file_id),
             inspector_signed_at = COALESCE(EXCLUDED.inspector_signed_at, bap_documents.inspector_signed_at),
             client_signer_name = COALESCE(EXCLUDED.client_signer_name, bap_documents.client_signer_name),
             client_signature_file_id = COALESCE(EXCLUDED.client_signature_file_id, bap_documents.client_signature_file_id),
             client_signed_at = COALESCE(EXCLUDED.client_signed_at, bap_documents.client_signed_at),
             updated_at = now()
           RETURNING *`,
          [
            generatedBapNo,
            cur.inspection_id,
            id,
            cur.order_id,
            cur.object_id,
            JSON.stringify(bapScopes),
            cur.conclusion || 'MEMENUHI_SYARAT',
            cur.technical_notes || 'Pemeriksaan riksa uji selesai dan LHPP telah difinalisasi.',
            inspSig?.signer_name || cur.inspector_name || req.user.fullName,
            inspSig?.signer_title || 'Inspector K3',
            inspSig?.file_id || null,
            inspSig?.signed_at || now,
            clientSig?.signer_name || null,
            clientSig?.signer_title || 'PIC / Pemilik Unit',
            clientSig?.file_id || null,
            clientSig?.signed_at || null,
            req.user.id
          ]
        );

        await syncOrderUnitStatus(db, {
          orderId: cur.order_id,
          objectId: cur.object_id,
          unitStatus: 'BAP_DIPROSES',
          actorId: req.user.id
        });

        await recordAudit(
          {
            userId: req.user.id,
            action: 'LHPP_FINALIZE',
            entity: 'lhpp_documents',
            entityId: id,
            summary: { lhppNo, bapId: bapRows[0].id, bapNo: bapRows[0].bap_no },
            ip: req.ip
          },
          db
        );

        return { lhpp: lhppRows[0], bap: bapRows[0] };
      });

      return res.json(result);
    } catch (err) {
      return next(err);
    }
  }
);

// Admin Kantor mengembalikan LHPP yang belum layak terbit agar diperbaiki Inspector.
// Alur ini sempat hilang saat review lama diganti pratinjau/finalisasi, padahal status
// DIKEMBALIKAN, review_notes, dan antrean "LHPP Perlu Revisi" masih dipakai di seluruh sistem.
router.post(
  '/:id/return',
  authorize('ADMIN_KANTOR', 'ADMIN_SISTEM'),
  validate(returnLhppSchema),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const note = req.body.note.trim();

      const updated = await withTransaction(async (db) => {
        const cur = await fetchFullLhppContext(db, id);
        if (!cur) throw new AppError(404, 'LHPP_NOT_FOUND', 'LHPP tidak ditemukan.');
        if (['TERBIT', 'FINAL'].includes(cur.status)) {
          throw new AppError(
            409,
            'LHPP_IMMUTABLE',
            'LHPP yang sudah final/terbit terkunci dan tidak dapat dikembalikan untuk revisi.'
          );
        }
        if (cur.status !== 'SIAP_PREVIEW') {
          throw new AppError(
            409,
            'LHPP_NOT_READY',
            'Hanya LHPP berstatus Siap Pratinjau yang dapat dikembalikan untuk revisi.'
          );
        }

        const { rows } = await db.query(
          `UPDATE lhpp_documents
           SET status = 'DIKEMBALIKAN',
               review_notes = $1,
               reviewed_by = $2,
               reviewed_at = now(),
               updated_at = now()
           WHERE id = $3
           RETURNING *`,
          [note, req.user.id, id]
        );

        await db.query(
          `INSERT INTO lhpp_revisions (lhpp_id, version, action, note, snapshot, actor_id)
           VALUES ($1, $2, 'RETURNED', $3, $4, $5)`,
          [id, cur.version, note, { status: 'DIKEMBALIKAN' }, req.user.id]
        );

        // Unit kembali ke tahap revisi; status PO dihitung ulang otomatis (tercatat di riwayat).
        await syncOrderUnitStatus(db, {
          orderId: cur.order_id,
          objectId: cur.object_id,
          unitStatus: 'PERLU_REVISI',
          actorId: req.user.id
        });

        await createNotification(
          {
            userId: cur.inspector_id,
            type: 'LHPP_RETURNED',
            title: `LHPP Dikembalikan: ${cur.object_name}`,
            body: `Catatan Admin Kantor: ${note}`,
            link: '/app/lhpp'
          },
          db
        );

        await recordAudit(
          {
            userId: req.user.id,
            action: 'LHPP_RETURN',
            entity: 'lhpp_documents',
            entityId: id,
            summary: { note },
            ip: req.ip
          },
          db
        );

        return { lhpp: rows[0] };
      });

      return res.json(updated);
    } catch (err) {
      return next(err);
    }
  }
);

// =========================================================================
// WORKFLOW BARU 5 TAHAP LHPP: Inspector -> Admin Review -> Ahli K3 Spesialis -> Distribusi Admin (Klien & Dinas)
// =========================================================================

async function hasValidAk3Competency(db, userId, categoryId) {
  const { rows } = await db.query(
    `SELECT ic.id, ic.certificate_no, ic.valid_until
     FROM inspector_competencies ic
     JOIN users u ON u.id = ic.inspector_id
     WHERE ic.inspector_id = $1
       AND ic.category_id = $2
       AND u.is_active = true
       AND u.role IN ('AHLI_K3', 'INSPECTOR')
       AND ic.valid_until >= (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta')::date
     ORDER BY ic.valid_until DESC
     LIMIT 1`,
    [userId, categoryId]
  );
  return rows[0] || null;
}

// Tahap 1: Inspector mengirim LHPP yang telah diunggah ke Admin Kantor untuk review
router.post(
  '/:id/submit-to-admin',
  authorize('AHLI_K3', 'INSPECTOR', 'ADMIN_SISTEM'),
  validate(submitToAdminSchema),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { note } = req.body || {};

      const updated = await withTransaction(async (db) => {
        await db.query('SELECT id FROM lhpp_documents WHERE id = $1 FOR UPDATE', [id]);
        const cur = await fetchFullLhppContext(db, id);
        if (!cur) throw new AppError(404, 'LHPP_NOT_FOUND', 'LHPP tidak ditemukan.');

        if (req.user.role !== 'ADMIN_SISTEM' && cur.inspector_id !== req.user.id) {
          throw new AppError(403, 'FORBIDDEN', 'Hanya Inspector penyusun yang dapat mengirim LHPP ke Admin Kantor.');
        }
        if (!['DRAF', 'REVISI_INSPECTOR', 'DIKEMBALIKAN', 'PERLU_REVISI', 'SIAP_PREVIEW'].includes(cur.status)) {
          throw new AppError(409, 'INVALID_LHPP_STATE', 'LHPP tidak berada pada tahap draf atau revisi Inspector.');
        }
        if (!cur.inspected_at) {
          throw new AppError(400, 'INSPECTION_DATE_REQUIRED', 'Tanggal pemeriksaan aktual wajib diisi sebelum mengirim LHPP.');
        }
        if (!cur.source_file_id) {
          throw new AppError(400, 'LHPP_FILE_REQUIRED', 'Unggah dokumen LHPP (.docx / .pdf) terlebih dahulu sebelum mengirim ke review Admin.');
        }

        const isResubmission = ['REVISI_INSPECTOR', 'DIKEMBALIKAN', 'PERLU_REVISI'].includes(cur.status);
        const nextVersion = isResubmission ? Number(cur.version || 1) + 1 : Number(cur.version || 1);

        const { rows } = await db.query(
          `UPDATE lhpp_documents
           SET status = 'MENUNGGU_REVIEW_ADMIN',
               version = $1,
               first_submitted_at = COALESCE(first_submitted_at, now()),
               submitted_to_admin_at = now(),
               submitted_by = $2,
               admin_received_at = now(),
               admin_review_status = 'BELUM_DIREVIEW',
               updated_at = now()
           WHERE id = $3
           RETURNING *`,
          [nextVersion, req.user.id, id]
        );

        await db.query(
          `INSERT INTO lhpp_revisions (lhpp_id, version, action, note, snapshot, actor_id)
           VALUES ($1, $2, $3, $4, $5::jsonb, $6)`,
          [
            id,
            nextVersion,
            isResubmission ? 'RESUBMITTED_TO_ADMIN' : 'SUBMITTED_TO_ADMIN',
            note || (isResubmission ? 'Inspector mengirim ulang LHPP hasil revisi ke Admin Kantor' : 'Inspector mengirim LHPP ke Admin Kantor untuk direview'),
            JSON.stringify({
              status: 'MENUNGGU_REVIEW_ADMIN',
              source_file_id: cur.source_file_id,
              inspected_at: cur.inspected_at
            }),
            req.user.id
          ]
        );

        await syncOrderUnitStatus(db, {
          orderId: cur.order_id,
          objectId: cur.object_id,
          unitStatus: 'LHPP_MENUNGGU_REVIEW_ADMIN',
          actorId: req.user.id
        });

        await db.query(
          "UPDATE orders SET status = 'MENUNGGU_DOKUMEN', updated_at = now() WHERE id = $1 AND status <> 'SELESAI'",
          [cur.order_id]
        );

        await notifyRoles(
          {
            roles: ['ADMIN_KANTOR', 'ADMIN_SISTEM'],
            type: 'LHPP_SUBMITTED_TO_ADMIN',
            title: `LHPP Dikirim Inspector: ${cur.object_name}`,
            body: `PO ${cur.po_number || cur.order_no} (${cur.client_name}) menunggu review Admin Kantor.`,
            link: '/app/lhpp'
          },
          db
        );

        await recordAudit(
          {
            userId: req.user.id,
            action: 'LHPP_SUBMIT_TO_ADMIN',
            entity: 'lhpp_documents',
            entityId: id,
            summary: { version: nextVersion, orderNo: cur.order_no, isResubmission },
            ip: req.ip
          },
          db
        );

        return rows[0];
      });

      const full = await fetchFullLhppContext({ query }, updated.id);
      return res.json({ lhpp: full });
    } catch (err) {
      return next(err);
    }
  }
);

// Tahap 2: Admin Kantor memeriksa dokumen LHPP -> Setujui (teruskan ke Ahli K3 Spesialis) atau Kembalikan untuk revisi
router.post(
  '/:id/admin-review',
  authorize('ADMIN_KANTOR', 'ADMIN_SISTEM'),
  validate(adminReviewSchema),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { decision, specialistAk3Id, note } = req.body;

      const updated = await withTransaction(async (db) => {
        await db.query('SELECT id FROM lhpp_documents WHERE id = $1 FOR UPDATE', [id]);
        const cur = await fetchFullLhppContext(db, id);
        if (!cur) throw new AppError(404, 'LHPP_NOT_FOUND', 'LHPP tidak ditemukan.');

        if (cur.status !== 'MENUNGGU_REVIEW_ADMIN') {
          throw new AppError(
            409,
            'LHPP_NOT_SUBMITTED_TO_ADMIN',
            'Admin Kantor hanya dapat mereview LHPP yang sudah dikirim Inspector (status Menunggu Review Admin).'
          );
        }

        if (decision === 'RETURN') {
          const cleanNote = String(note || '').trim();
          const { rows } = await db.query(
            `UPDATE lhpp_documents
             SET status = 'REVISI_INSPECTOR',
                 admin_review_status = 'REVISI',
                 admin_reviewed_by = $1,
                 admin_reviewed_at = now(),
                 admin_review_notes = $2,
                 review_notes = $2,
                 reviewed_by = $1,
                 reviewed_at = now(),
                 updated_at = now()
             WHERE id = $3
             RETURNING *`,
            [req.user.id, cleanNote, id]
          );

          await db.query(
            `INSERT INTO lhpp_revisions (lhpp_id, version, action, note, snapshot, actor_id)
             VALUES ($1, $2, 'ADMIN_RETURNED_FOR_REVISION', $3, $4::jsonb, $5)`,
            [id, cur.version, cleanNote, JSON.stringify({ status: 'REVISI_INSPECTOR', source_file_id: cur.source_file_id }), req.user.id]
          );

          await syncOrderUnitStatus(db, {
            orderId: cur.order_id,
            objectId: cur.object_id,
            unitStatus: 'PERLU_REVISI',
            actorId: req.user.id
          });

          await createNotification(
            {
              userId: cur.inspector_id,
              type: 'LHPP_RETURNED',
              title: `Revisi LHPP dari Admin: ${cur.object_name}`,
              body: `Catatan review Admin Kantor: ${cleanNote}`,
              link: '/app/lhpp'
            },
            db
          );

          await recordAudit(
            {
              userId: req.user.id,
              action: 'LHPP_ADMIN_RETURN',
              entity: 'lhpp_documents',
              entityId: id,
              summary: { note: cleanNote, version: cur.version },
              ip: req.ip
            },
            db
          );

          return rows[0];
        }

        // Decision === 'APPROVE': wajib memilih Ahli K3 Spesialis yang kompetensinya aktif & sesuai kategori unit
        const comp = await hasValidAk3Competency(db, specialistAk3Id, cur.category_id);
        if (!comp) {
          throw new AppError(
            400,
            'AK3_COMPETENCY_INVALID',
            'Ahli K3 Spesialis yang dipilih tidak aktif, belum memiliki kompetensi bidang unit ini, atau sertifikat SKP-nya sudah kedaluwarsa.'
          );
        }

        const { rows } = await db.query(
          `UPDATE lhpp_documents
           SET status = 'MENUNGGU_PENGESAHAN_AK3',
               admin_review_status = 'DISETUJUI',
               admin_reviewed_by = $1,
               admin_reviewed_at = now(),
               admin_review_notes = $2,
               reviewed_by = $1,
               reviewed_at = now(),
               specialist_ak3_id = $3,
               forwarded_to_ak3_at = now(),
               ak3_approval_status = 'BELUM_DISAHKAN',
               updated_at = now()
           WHERE id = $4
           RETURNING *`,
          [req.user.id, note || null, specialistAk3Id, id]
        );

        await db.query(
          `INSERT INTO lhpp_revisions (lhpp_id, version, action, note, snapshot, actor_id)
           VALUES ($1, $2, 'ADMIN_APPROVED_TO_AK3', $3, $4::jsonb, $5)`,
          [
            id,
            cur.version,
            note || 'Admin Kantor menyetujui review dan meneruskan ke Ahli K3 Spesialis',
            JSON.stringify({ status: 'MENUNGGU_PENGESAHAN_AK3', specialist_ak3_id: specialistAk3Id, certificate_no: comp.certificate_no }),
            req.user.id
          ]
        );

        await syncOrderUnitStatus(db, {
          orderId: cur.order_id,
          objectId: cur.object_id,
          unitStatus: 'LHPP_MENUNGGU_PENGESAHAN_AK3',
          actorId: req.user.id
        });

        await createNotification(
          {
            userId: specialistAk3Id,
            type: 'LHPP_AK3_TASK_ASSIGNED',
            title: `Tugas Pengesahan LHPP: ${cur.object_name}`,
            body: `Admin Kantor meneruskan LHPP PO ${cur.po_number || cur.order_no} (${cur.client_name}) untuk pengesahan Ahli K3 Spesialis.`,
            link: '/app/lhpp'
          },
          db
        );

        await notifyRoles(
          {
            roles: ['ADMIN_KANTOR'],
            type: 'LHPP_FORWARDED_TO_AK3',
            title: `LHPP Diteruskan ke AK3 Spesialis: ${cur.object_name}`,
            body: `Dokumen menunggu pengesahan Ahli K3 Spesialis berwenang.`,
            link: '/app/lhpp'
          },
          db
        );

        await recordAudit(
          {
            userId: req.user.id,
            action: 'LHPP_ADMIN_APPROVE',
            entity: 'lhpp_documents',
            entityId: id,
            summary: { specialistAk3Id, certificateNo: comp.certificate_no, version: cur.version },
            ip: req.ip
          },
          db
        );

        return rows[0];
      });

      const full = await fetchFullLhppContext({ query }, updated.id);
      return res.json({ lhpp: full });
    } catch (err) {
      return next(err);
    }
  }
);

// Tahap 3A: Pengesahan resmi oleh Ahli K3 Spesialis sesuai kompetensi/kualifikasi bidang unit
router.post(
  '/:id/ak3-approve',
  authorize('AHLI_K3', 'INSPECTOR'),
  validate(ak3ApproveSchema),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { note } = req.body || {};

      const updated = await withTransaction(async (db) => {
        await db.query('SELECT id FROM lhpp_documents WHERE id = $1 FOR UPDATE', [id]);
        const cur = await fetchFullLhppContext(db, id);
        if (!cur) throw new AppError(404, 'LHPP_NOT_FOUND', 'LHPP tidak ditemukan.');

        if (cur.status !== 'MENUNGGU_PENGESAHAN_AK3') {
          throw new AppError(
            409,
            'ADMIN_REVIEW_REQUIRED',
            'Ahli K3 Spesialis hanya dapat mengesahkan LHPP yang telah lolos review Admin Kantor.'
          );
        }
        if (cur.specialist_ak3_id && cur.specialist_ak3_id !== req.user.id) {
          throw new AppError(
            403,
            'AK3_NOT_ASSIGNED',
            'LHPP ini ditugaskan ke Ahli K3 Spesialis lain yang ditunjuk.'
          );
        }
        const comp = await hasValidAk3Competency(db, req.user.id, cur.category_id);
        if (!comp) {
          throw new AppError(
            403,
            'AK3_COMPETENCY_FORBIDDEN',
            'Anda tidak memiliki kompetensi Ahli K3 Spesialis yang aktif untuk kategori peralatan pada LHPP ini.'
          );
        }

        let lhppNo = cur.lhpp_no;
        if (!lhppNo) {
          const seqRes = await db.query("SELECT nextval('lhpp_no_seq') AS seq");
          lhppNo = await formatDocumentNumber('lhpp', {
            counter: seqRes.rows[0].seq,
            categoryCode: cur.category_code,
            date: new Date()
          });
        }
        const verificationCode =
          cur.verification_code || `URD-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;

        const { rows } = await db.query(
          `UPDATE lhpp_documents
           SET status = 'MENUNGGU_DISTRIBUSI_ADMIN',
               lhpp_no = $1,
               verification_code = $2,
               ak3_approval_status = 'DISETUJUI',
               ak3_approved_by = $3,
               ak3_approved_at = now(),
               ak3_notes = $4,
               approved_by = $3,
               approved_at = now(),
               finalized_by = $3,
               finalized_at = now(),
               published_at = COALESCE(published_at, now()),
               admin_final_received_at = now(),
               updated_at = now()
           WHERE id = $5
           RETURNING *`,
          [lhppNo, verificationCode, req.user.id, note || null, id]
        );

        await db.query(
          `INSERT INTO lhpp_revisions (lhpp_id, version, action, note, snapshot, actor_id)
           VALUES ($1, $2, 'AK3_APPROVED', $3, $4::jsonb, $5)`,
          [
            id,
            cur.version,
            note || `Disahkan oleh Ahli K3 Spesialis (${comp.certificate_no})`,
            JSON.stringify({ status: 'MENUNGGU_DISTRIBUSI_ADMIN', lhpp_no: lhppNo, certificate_no: comp.certificate_no }),
            req.user.id
          ]
        );

        await syncOrderUnitStatus(db, {
          orderId: cur.order_id,
          objectId: cur.object_id,
          unitStatus: 'SIAP_DISTRIBUSI',
          actorId: req.user.id
        });

        await notifyRoles(
          {
            roles: ['ADMIN_KANTOR', 'ADMIN_SISTEM'],
            type: 'LHPP_AK3_APPROVED',
            title: `LHPP Disahkan AK3 Spesialis: ${lhppNo}`,
            body: `${cur.object_name} (${cur.client_name}) telah disahkan dan siap didistribusikan ke klien dan dinas.`,
            link: '/app/lhpp'
          },
          db
        );

        if (cur.inspector_id && cur.inspector_id !== req.user.id) {
          await createNotification(
            {
              userId: cur.inspector_id,
              type: 'LHPP_AK3_APPROVED',
              title: `LHPP Disahkan AK3: ${lhppNo}`,
              body: `LHPP ${cur.object_name} telah disahkan dan diteruskan ke Admin Kantor untuk distribusi.`,
              link: '/app/lhpp'
            },
            db
          );
        }

        await recordAudit(
          {
            userId: req.user.id,
            action: 'LHPP_AK3_APPROVE',
            entity: 'lhpp_documents',
            entityId: id,
            summary: { lhppNo, certificateNo: comp.certificate_no },
            ip: req.ip
          },
          db
        );

        return rows[0];
      });

      const full = await fetchFullLhppContext({ query }, updated.id);
      return res.json({ lhpp: full });
    } catch (err) {
      return next(err);
    }
  }
);

// Tahap 3B: Ahli K3 Spesialis mengembalikan dokumen untuk perbaikan disertai catatan
router.post(
  '/:id/ak3-return',
  authorize('AHLI_K3', 'INSPECTOR'),
  validate(ak3ReturnSchema),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const cleanNote = req.body.note.trim();

      const updated = await withTransaction(async (db) => {
        await db.query('SELECT id FROM lhpp_documents WHERE id = $1 FOR UPDATE', [id]);
        const cur = await fetchFullLhppContext(db, id);
        if (!cur) throw new AppError(404, 'LHPP_NOT_FOUND', 'LHPP tidak ditemukan.');

        if (cur.status !== 'MENUNGGU_PENGESAHAN_AK3') {
          throw new AppError(409, 'ADMIN_REVIEW_REQUIRED', 'LHPP belum berada pada tahap pengesahan Ahli K3 Spesialis.');
        }
        if (cur.specialist_ak3_id && cur.specialist_ak3_id !== req.user.id) {
          throw new AppError(403, 'AK3_NOT_ASSIGNED', 'LHPP ini ditugaskan ke Ahli K3 Spesialis lain.');
        }
        const comp = await hasValidAk3Competency(db, req.user.id, cur.category_id);
        if (!comp) {
          throw new AppError(403, 'AK3_COMPETENCY_FORBIDDEN', 'Anda tidak memiliki kompetensi Ahli K3 Spesialis aktif untuk unit ini.');
        }

        const { rows } = await db.query(
          `UPDATE lhpp_documents
           SET status = 'REVISI_INSPECTOR',
               ak3_approval_status = 'DIKEMBALIKAN',
               ak3_notes = $1,
               review_notes = $1,
               updated_at = now()
           WHERE id = $2
           RETURNING *`,
          [cleanNote, id]
        );

        await db.query(
          `INSERT INTO lhpp_revisions (lhpp_id, version, action, note, snapshot, actor_id)
           VALUES ($1, $2, 'AK3_RETURNED', $3, $4::jsonb, $5)`,
          [
            id,
            cur.version,
            cleanNote,
            JSON.stringify({ status: 'REVISI_INSPECTOR', returned_by_role: 'AHLI_K3_SPESIALIS', source_file_id: cur.source_file_id }),
            req.user.id
          ]
        );

        await syncOrderUnitStatus(db, {
          orderId: cur.order_id,
          objectId: cur.object_id,
          unitStatus: 'PERLU_REVISI',
          actorId: req.user.id
        });

        await createNotification(
          {
            userId: cur.inspector_id,
            type: 'LHPP_AK3_RETURNED',
            title: `LHPP Dikembalikan Ahli K3: ${cur.object_name}`,
            body: `Catatan Ahli K3 Spesialis: ${cleanNote}`,
            link: '/app/lhpp'
          },
          db
        );

        await notifyRoles(
          {
            roles: ['ADMIN_KANTOR'],
            type: 'LHPP_AK3_RETURNED',
            title: `LHPP Dikembalikan Ahli K3: ${cur.object_name}`,
            body: `Ahli K3 Spesialis mengembalikan LHPP untuk perbaikan: ${cleanNote}`,
            link: '/app/lhpp'
          },
          db
        );

        await recordAudit(
          {
            userId: req.user.id,
            action: 'LHPP_AK3_RETURN',
            entity: 'lhpp_documents',
            entityId: id,
            summary: { note: cleanNote, version: cur.version },
            ip: req.ip
          },
          db
        );

        return rows[0];
      });

      const full = await fetchFullLhppContext({ query }, updated.id);
      return res.json({ lhpp: full });
    } catch (err) {
      return next(err);
    }
  }
);

// Tahap 4 & 5: Admin Kantor mencatat pengiriman terpisah kepada Klien dan Dinas, lengkap dengan histori tanggal & alasan perubahan
router.patch(
  '/:id/distribution',
  authorize('ADMIN_KANTOR', 'ADMIN_SISTEM'),
  validate(distributionUpdateSchema),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { destination, status, sentAt, referenceNo, notes, reason, proofFileId, requiresClient, requiresDinas } = req.body;

      const updated = await withTransaction(async (db) => {
        await db.query('SELECT id FROM lhpp_documents WHERE id = $1 FOR UPDATE', [id]);
        const cur = await fetchFullLhppContext(db, id);
        if (!cur) throw new AppError(404, 'LHPP_NOT_FOUND', 'LHPP tidak ditemukan.');

        if (!['MENUNGGU_DISTRIBUSI_ADMIN', 'DISTRIBUSI_PROSES', 'SELESAI_DISTRIBUSI', 'FINAL', 'TERBIT'].includes(cur.status)) {
          throw new AppError(
            409,
            'LHPP_NOT_APPROVED',
            'Distribusi hanya dapat dicatat setelah LHPP disahkan oleh Ahli K3 Spesialis.'
          );
        }

        const isClient = destination === 'KLIEN';
        const prevSentAt = isClient ? cur.client_sent_at : cur.dinas_sent_at;
        const prevStatus = isClient ? cur.client_distribution_status : cur.dinas_distribution_status;
        const newSentAtStr = sentAt ? new Date(sentAt).toISOString().slice(0, 10) : null;
        const prevSentAtStr = prevSentAt ? new Date(prevSentAt).toISOString().slice(0, 10) : null;

        if (['DIKIRIM', 'DITERIMA'].includes(status) && !newSentAtStr) {
          throw new AppError(
            400,
            'SENT_DATE_REQUIRED',
            `Tanggal pengiriman aktual ke ${isClient ? 'Klien' : 'Dinas'} wajib diinput secara manual.`
          );
        }

        if (prevSentAtStr && newSentAtStr !== prevSentAtStr && !String(reason || '').trim()) {
          throw new AppError(
            400,
            'DATE_CHANGE_REASON_REQUIRED',
            'Alasan perubahan wajib diisi ketika mengubah tanggal pengiriman yang sudah tercatat.'
          );
        }

        const nextReqClient = requiresClient !== undefined ? Boolean(requiresClient) : cur.requires_client_distribution !== false;
        const nextReqDinas = requiresDinas !== undefined ? Boolean(requiresDinas) : cur.requires_dinas_distribution !== false;

        if (isClient) {
          await db.query(
            `UPDATE lhpp_documents
             SET requires_client_distribution = $1,
                 requires_dinas_distribution = $2,
                 client_distribution_status = $3,
                 client_sent_at = $4::date,
                 client_sent_by = COALESCE($5, client_sent_by),
                 client_reference_no = COALESCE($6, client_reference_no),
                 client_distribution_notes = COALESCE($7, client_distribution_notes),
                 client_proof_file_id = COALESCE($8, client_proof_file_id),
                 updated_at = now()
             WHERE id = $9`,
            [
              nextReqClient,
              nextReqDinas,
              status,
              newSentAtStr,
              newSentAtStr ? req.user.id : null,
              referenceNo !== undefined ? referenceNo : null,
              notes !== undefined ? notes : null,
              proofFileId || null,
              id
            ]
          );
        } else {
          await db.query(
            `UPDATE lhpp_documents
             SET requires_client_distribution = $1,
                 requires_dinas_distribution = $2,
                 dinas_distribution_status = $3,
                 dinas_sent_at = $4::date,
                 dinas_sent_by = COALESCE($5, dinas_sent_by),
                 dinas_reference_no = COALESCE($6, dinas_reference_no),
                 dinas_distribution_notes = COALESCE($7, dinas_distribution_notes),
                 dinas_proof_file_id = COALESCE($8, dinas_proof_file_id),
                 updated_at = now()
             WHERE id = $9`,
            [
              nextReqClient,
              nextReqDinas,
              status,
              newSentAtStr,
              newSentAtStr ? req.user.id : null,
              referenceNo !== undefined ? referenceNo : null,
              notes !== undefined ? notes : null,
              proofFileId || null,
              id
            ]
          );
        }

        await db.query(
          `INSERT INTO lhpp_distribution_history
             (lhpp_id, destination, action, previous_sent_at, new_sent_at, previous_status, new_status, reference_no, reason, notes, proof_file_id, actor_id)
           VALUES ($1, $2, $3, $4::date, $5::date, $6, $7, $8, $9, $10, $11, $12)`,
          [
            id,
            destination,
            prevSentAtStr && newSentAtStr !== prevSentAtStr ? 'DATE_OR_STATUS_UPDATED' : 'DISPATCH_RECORDED',
            prevSentAtStr,
            newSentAtStr,
            prevStatus,
            status,
            referenceNo || null,
            reason ? String(reason).trim() : null,
            notes || null,
            proofFileId || null,
            req.user.id
          ]
        );

        const { rows: afterRows } = await db.query('SELECT * FROM lhpp_documents WHERE id = $1', [id]);
        const phase = computeDistributionPhase(afterRows[0]);
        let nextLhppStatus = 'MENUNGGU_DISTRIBUSI_ADMIN';
        if (phase.isComplete) {
          nextLhppStatus = 'SELESAI_DISTRIBUSI';
        } else if (
          phase.code !== 'BELUM_DIKIRIM' ||
          afterRows[0].client_distribution_status !== 'BELUM_DIKIRIM' ||
          afterRows[0].dinas_distribution_status !== 'BELUM_DIKIRIM'
        ) {
          nextLhppStatus = 'DISTRIBUSI_PROSES';
        }

        await db.query(
          `UPDATE lhpp_documents
           SET status = $1,
               distribution_completed_at = CASE WHEN $1 = 'SELESAI_DISTRIBUSI' THEN COALESCE(distribution_completed_at, now()) ELSE NULL END,
               updated_at = now()
           WHERE id = $2`,
          [nextLhppStatus, id]
        );

        await syncOrderUnitStatus(db, {
          orderId: cur.order_id,
          objectId: cur.object_id,
          unitStatus: nextLhppStatus === 'SELESAI_DISTRIBUSI' ? 'SELESAI' : 'SEBAGIAN_DOKUMEN_DIKIRIM',
          actorId: req.user.id
        });

        await notifyRoles(
          {
            roles: ['ADMIN_KANTOR', 'PIMPINAN'],
            type: isClient ? 'LHPP_SENT_TO_CLIENT' : 'LHPP_SENT_TO_DINAS',
            title: `Distribusi LHPP (${isClient ? 'Klien' : 'Dinas'}): ${cur.lhpp_no || cur.object_name}`,
            body: `Status tujuan ${isClient ? 'Klien' : 'Dinas'}: ${status} · Progres keseluruhan: ${phase.label}.`,
            link: '/app/lhpp?tab=monitoring'
          },
          db
        );

        await recordAudit(
          {
            userId: req.user.id,
            action: isClient ? 'LHPP_DIST_CLIENT_UPDATE' : 'LHPP_DIST_DINAS_UPDATE',
            entity: 'lhpp_documents',
            entityId: id,
            summary: { destination, status, sentAt: newSentAtStr, referenceNo, reason, nextLhppStatus },
            ip: req.ip
          },
          db
        );

        return afterRows[0];
      });

      const full = await fetchFullLhppContext({ query }, updated.id);
      return res.json({ lhpp: full });
    } catch (err) {
      return next(err);
    }
  }
);

// Endpoint approval lama dinonaktifkan agar keputusan review/reject tidak dapat dipicu lewat API.
router.post('/:id/review', authorize('ADMIN_SISTEM', 'ADMIN_KANTOR'), (_req, _res, next) => {
  next(new AppError(410, 'LEGACY_REVIEW_REMOVED', 'Alur review dan approval LHPP telah dihapus. Gunakan pratinjau dan finalisasi Admin Kantor.'));
});
router.post('/:id/submit-review', authorize('INSPECTOR'), (_req, _res, next) => {
  next(new AppError(410, 'LEGACY_REVIEW_REMOVED', 'Gunakan alur kirim finalisasi LHPP yang baru.'));
});

// M4-05: Unduh LHPP PDF
router.get('/:id/pdf', async (req, res, next) => {
  try {
    const cur = await fetchFullLhppContext({ query }, req.params.id);
    if (!cur) throw new AppError(404, 'LHPP_NOT_FOUND', 'LHPP tidak ditemukan.');
    const hasAccess = await canAccessLhpp({ query }, cur, req.user);
    if (!hasAccess) {
      throw new AppError(403, 'FORBIDDEN', 'Anda hanya dapat mengunduh LHPP milik sendiri.');
    }

    let pdfBuffer;
    if (cur.pdf_file_id) {
      const { rows } = await query(
        `SELECT storage_key FROM file_attachments
         WHERE id = $1 AND owner_type = 'LHPP_PDF' AND owner_id = $2 AND deleted_at IS NULL`,
        [cur.pdf_file_id, cur.id]
      );
      if (!rows[0]) throw new AppError(404, 'LHPP_PDF_NOT_FOUND', 'Berkas LHPP final tidak ditemukan.');
      pdfBuffer = await readFile(resolveAttachmentPath(rows[0].storage_key));
    } else {
      pdfBuffer = await generateLhppPdfBuffer(cur);
    }
    await recordAudit({
      userId: req.user.id,
      action: 'LHPP_DOWNLOAD_PDF',
      entity: 'lhpp_documents',
      entityId: cur.id,
      summary: { lhppNo: cur.lhpp_no || 'DRAF' },
      ip: req.ip
    });

    const filename = cur.lhpp_no ? `${cur.lhpp_no.replace(/\//g, '-')}.pdf` : `Draf-LHPP-${cur.id.slice(0, 8)}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
    return res.send(pdfBuffer);
  } catch (err) {
    return next(err);
  }
});

// Unduh / Pratinjau dokumen LHPP yang diunggah Inspector (hanya baca untuk Admin/Pimpinan)
router.get('/:id/uploaded-document', async (req, res, next) => {
  try {
    const cur = await fetchFullLhppContext({ query }, req.params.id);
    if (!cur) throw new AppError(404, 'LHPP_NOT_FOUND', 'LHPP tidak ditemukan.');
    const hasAccess = await canAccessLhpp({ query }, cur, req.user);
    if (!hasAccess) {
      throw new AppError(403, 'FORBIDDEN', 'Anda tidak memiliki akses ke dokumen LHPP ini.');
    }
    if (!cur.source_file_id) {
      throw new AppError(404, 'LHPP_UPLOAD_NOT_FOUND', 'Inspector belum mengunggah dokumen LHPP hasil penyuntingan.');
    }
    const { rows } = await query(
      `SELECT storage_key, original_name, mime_type
       FROM file_attachments
       WHERE id = $1 AND owner_type = 'LHPP_SOURCE' AND owner_id = $2 AND deleted_at IS NULL`,
      [cur.source_file_id, cur.id]
    );
    if (!rows[0]) {
      throw new AppError(404, 'LHPP_UPLOAD_NOT_FOUND', 'Berkas unggahan Inspector tidak ditemukan di penyimpanan.');
    }
    const fileBuf = await readFile(resolveAttachmentPath(rows[0].storage_key));
    const safeName = (rows[0].original_name || `LHPP-${cur.id.slice(0, 8)}.docx`).replace(/["\r\n]/g, '');
    const disposition = req.query.download === '1' ? 'attachment' : 'inline';

    await recordAudit({
      userId: req.user.id,
      action: 'LHPP_DOWNLOAD_UPLOADED_DOC',
      entity: 'lhpp_documents',
      entityId: cur.id,
      summary: { fileId: cur.source_file_id, originalName: safeName },
      ip: req.ip
    });

    res.setHeader('Content-Type', rows[0].mime_type || 'application/octet-stream');
    res.setHeader('Content-Disposition', `${disposition}; filename="${safeName}"`);
    return res.send(fileBuf);
  } catch (err) {
    return next(err);
  }
});

// M4-05b: Unduh LHPP DOCX (Editable format dokumen resmi)
router.get('/:id/docx', async (req, res, next) => {
  try {
    const cur = await fetchFullLhppContext({ query }, req.params.id);
    if (!cur) throw new AppError(404, 'LHPP_NOT_FOUND', 'LHPP tidak ditemukan.');
    const hasAccess = await canAccessLhpp({ query }, cur, req.user);
    if (!hasAccess) {
      throw new AppError(403, 'FORBIDDEN', 'Anda hanya dapat mengunduh LHPP milik sendiri.');
    }

    let docxBuffer;
    if (cur.source_file_id && req.query.template !== '1') {
      const { rows } = await query(
        `SELECT storage_key, mime_type FROM file_attachments
         WHERE id = $1 AND owner_type = 'LHPP_SOURCE' AND owner_id = $2 AND deleted_at IS NULL`,
        [cur.source_file_id, cur.id]
      );
      if (
        rows[0] &&
        rows[0].mime_type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      ) {
        docxBuffer = await readFile(resolveAttachmentPath(rows[0].storage_key));
      }
    }
    if (!docxBuffer && cur.docx_file_id) {
      const { rows } = await query(
        `SELECT storage_key FROM file_attachments
         WHERE id = $1 AND owner_type = 'LHPP_DOCX' AND owner_id = $2 AND deleted_at IS NULL`,
        [cur.docx_file_id, cur.id]
      );
      if (rows[0]) {
        docxBuffer = await readFile(resolveAttachmentPath(rows[0].storage_key));
      }
    }
    if (!docxBuffer) {
      docxBuffer = await generateLhppDocxBuffer(cur);
    }
    await recordAudit({
      userId: req.user.id,
      action: 'LHPP_DOWNLOAD_DOCX',
      entity: 'lhpp_documents',
      entityId: cur.id,
      summary: { lhppNo: cur.lhpp_no || 'DRAF' },
      ip: req.ip
    });

    const filename = cur.lhpp_no ? `${cur.lhpp_no.replace(/\//g, '-')}.docx` : `Draf-LHPP-${cur.id.slice(0, 8)}.docx`;
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.send(docxBuffer);
  } catch (err) {
    return next(err);
  }
});

// M4-07: Pencatatan pengiriman LHPP ke klien
router.post(
  '/:id/deliveries',
  authorize('ADMIN_SISTEM', 'ADMIN_KANTOR'),
  validate(deliverySchema),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { deliveredAt, channel, recipientName, recipientEmail, notes } = req.body;

      const delivery = await withTransaction(async (db) => {
        const { rows: lhpp } = await db.query(
          `SELECT l.*, i.order_id, i.object_id
           FROM lhpp_documents l
           JOIN inspections i ON i.id = l.inspection_id
           WHERE l.id = $1`,
          [id]
        );
        if (!lhpp[0]) throw new AppError(404, 'LHPP_NOT_FOUND', 'LHPP tidak ditemukan.');
        if (lhpp[0].status !== 'TERBIT' && lhpp[0].status !== 'FINAL') {
          throw new AppError(
            400,
            'LHPP_NOT_PUBLISHED',
            'Hanya LHPP yang sudah berstatus FINAL atau TERBIT yang dapat dicatat pengirimannya ke klien.'
          );
        }

        const { rows } = await db.query(
          `INSERT INTO delivery_logs
             (lhpp_id, delivered_at, channel, recipient_name, recipient_email, notes, recorded_by)
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           RETURNING *`,
          [
            id,
            deliveredAt,
            channel,
            recipientName.trim(),
            recipientEmail || null,
            notes || null,
            req.user.id
          ]
        );

        await syncOrderUnitStatus(db, {
          orderId: lhpp[0].order_id,
          objectId: lhpp[0].object_id,
          unitStatus: 'SELESAI',
          actorId: req.user.id
        });

        await recordAudit(
          {
            userId: req.user.id,
            action: 'LHPP_RECORD_DELIVERY',
            entity: 'delivery_logs',
            entityId: rows[0].id,
            summary: { lhppId: id, channel, recipientName },
            ip: req.ip
          },
          db
        );
        return rows[0];
      });

      return res.status(201).json({ delivery });
    } catch (err) {
      return next(err);
    }
  }
);

export default router;
