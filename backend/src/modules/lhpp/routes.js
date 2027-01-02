import { documentFilename } from '../../utils/document-filename.js';
import { cleanFactualText, stripUnitOrderSuffix } from '../../utils/factual-data.js';
import { readReportSource } from '../../services/report-source.js';
import { recordDispatch, prepareQueue } from '../../services/distribution-sync.js';
import { recordActivityHistory } from '../../services/inspection-activities.js';
import JSZip from 'jszip';
import { isPublishedLhpp, reviewStatusSql } from '../../services/lhpp-status.js';
import crypto from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { Router } from 'express';
import Joi from 'joi';
import { query, withTransaction } from '../../database/pool.js';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize, authorizeAk3Approval } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { recordAudit } from '../../services/audit.js';
import { notifyRoles, createNotification } from '../../services/notify.js';
import { generateLhppPdfBuffer } from '../../services/pdf-generator.js';
import { generateLhppDocxBuffer } from '../../services/docx-generator.js';
import { formatDocumentNumber, getCompanyProfile } from '../../services/system-settings-service.js';
import {
  buildLhppTimeline,
  computeDistributionDuration,
  computeDinasDistributionDuration,
  computeDistributionPhase,
  computeInspectorDuration,
  toJakartaDateKey
} from '../../services/duration-sla.js';
import {
  resolveLhppTemplate,
  isDocxTemplateCompatibleWithUnit,
  validateLhppDocumentData,
  buildLhppDataSnapshot
} from '../../services/lhpp-template-service.js';
import { syncOrderUnitStatus } from '../../services/workflow.js';
import { imageUploadMiddleware, resolveAttachmentPath, saveUploadedFile, uploadMiddleware } from '../../storage/file-storage.js';
import { AppError, parsePagination } from '../../utils/http.js';

async function validateSource(buffer, mime) {
  if (mime === 'application/pdf' && buffer.subarray(0, 5).toString() === '%PDF-') return;
  if (mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
    const zip = await JSZip.loadAsync(buffer).catch(() => null);
    if (zip?.file('word/document.xml') && zip.file('[Content_Types].xml')) return;
  }
  throw new AppError(400, 'INVALID_LHPP_FILE', 'Gunakan berkas PDF atau DOCX yang valid.');
}

const router = Router();
router.use(authenticate);

const updateDraftSchema = Joi.object({
  methodSummary: Joi.string().min(5).max(3000).required(),
  technicalNotes: Joi.string().max(4000).allow('', null),
  recommendations: Joi.string().max(4000).allow('', null),
  technicalData: Joi.object().default({}),
  recommendedValidUntil: Joi.date().iso().allow('', null)
});


// Alasan pengembalian wajib dan harus spesifik agar Ahli K3 tahu apa yang harus diperbaiki.
const returnLhppSchema = Joi.object({
  note: Joi.string().trim().min(10).max(1500).required()
});

const submitToAdminSchema = Joi.object({
  note: Joi.string().max(1500).allow('', null),
  inspectionDate: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/)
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
  note: Joi.string().max(1500).allow('', null),
  expectedVersion: Joi.number().integer().min(1)
}).default({});

const ak3ReturnSchema = Joi.object({
  note: Joi.string().trim().min(5).max(1500).required(),
  expectedVersion: Joi.number().integer().min(1)
});

const distributionUpdateSchema = Joi.object({
  destination: Joi.string().valid('KLIEN', 'DINAS').required(),
  status: Joi.string().valid('BELUM_DIKIRIM', 'DALAM_PROSES', 'DIKIRIM', 'DITERIMA').required(),
  sentAt: Joi.string().trim().custom((value, helpers) => {
    const day = value.slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}(?:T.*(?:Z|[+-]\d{2}:\d{2}))?$/.test(value)
        || Number.isNaN(Date.parse(value)) || Number.isNaN(Date.parse(day))
        || new Date(day).toISOString().slice(0, 10) !== day) return helpers.error('string.isoDate');
    return toJakartaDateKey(value);
  }).allow('', null),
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
  recipientName: Joi.string().trim().min(2).max(160).required(),
  recipientEmail: Joi.string().email().allow('', null),
  notes: Joi.string().max(1000).allow('', null)
});

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const EDITABLE_LHPP_PHOTO_STATUSES = new Set([
  'DRAF',
  'SIAP_PREVIEW',
  'REVISI_INSPECTOR',
  'DIKEMBALIKAN',
  'PERLU_REVISI'
]);

export async function fetchFullLhppContext(db, id) {
  if (!id || typeof id !== 'string' || !UUID_REGEX.test(id)) {
    return null;
  }
  const runner = typeof db === 'function' ? db : (db?.query ? db.query.bind(db) : query);
  const { rows } = await runner(
    `SELECT l.*, ${reviewStatusSql} AS status, l.client_sent_at::text AS client_sent_at, l.dinas_sent_at::text AS dinas_sent_at,
            i.status AS inspection_status, i.order_id, i.object_id, i.inspector_id, i.conclusion, i.conclusion_notes,
            i.inspected_at, i.submitted_at, i.template_version_id, i.general_data AS inspection_general_data,
            o.order_no, o.po_number, o.po_date, o.service_type,
            b.id AS bap_id, b.bap_no, b.status AS bap_status, b.finalized_at AS bap_finalized_at,
            b.inspection_date::text AS bap_inspection_date,
            c.name AS client_name, c.address AS client_address,
            cl.name AS location_name, cl.address AS location_address,
            cc.name AS contact_name,
            act.inspection_type_code AS activity_inspection_type_code, itype.name AS inspection_type_name,
            t.name AS object_name, t.brand, t.manufacturer, t.model,
            COALESCE(NULLIF(NULLIF(btrim(i.general_data->>'serial_number'), ''), '-'), t.serial_number) AS serial_number,
            t.manufacture_year, t.capacity, t.capacity_unit, t.install_location, t.previous_permit_no,
            t.attributes AS object_attributes,
            COALESCE(eq.domain_code, oc.code) AS domain_code,
            t.equipment_group_id, t.equipment_name_id, t.equipment_type_id, t.equipment_subtype_id,
            COALESCE(act.inspection_type_code, t.inspection_type_code) AS inspection_type_code,
            eq.name AS equipment_type_name, eq.code AS equipment_type_code,
            sub.name AS equipment_subtype_name, sub.code AS equipment_subtype_code,
            dm.name AS domain_name,
            ltv.title AS template_version_title, ltv.regulation_reference AS template_regulation_reference,
            ltv.sections AS template_sections, ltv.field_mappings AS template_field_mappings,
            ltv.docx_template_file_id AS template_docx_file_id,
            tpl_fa.storage_key AS template_docx_storage_key,
            tpl_fa.original_name AS template_docx_file_name,
            lt.code AS template_code, lt.name AS template_name,
            lt.equipment_group_id AS template_equipment_group_id,
            lt.equipment_type_id AS template_equipment_type_id,
            lt.equipment_name_id AS template_equipment_name_id,
            lt.equipment_subtype_id AS template_equipment_subtype_id,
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
            u_spec_ak3.role AS specialist_ak3_role,
            u_ak3_app.full_name AS ak3_approver_user_name,
            u_ak3_app.role AS ak3_approver_user_role,
            u_c_sent.full_name AS client_sender_name,
            u_d_sent.full_name AS dinas_sender_name,
            src_fa.original_name AS source_file_name,
            src_fa.mime_type AS source_file_mime,
            src_fa.created_at AS source_file_uploaded_at
     FROM lhpp_documents l
     JOIN inspections i ON i.id = l.inspection_id
     JOIN orders o ON o.id = i.order_id
     LEFT JOIN bap_documents b ON b.order_id=i.order_id AND b.object_id=i.object_id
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
    `SELECT id, owner_type AS "ownerType", original_name AS "originalName", caption, doc_category, doc_category AS "docCategory",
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
    `SELECT ic.certificate_no,
            ic.id AS competency_id,
            fa.storage_key AS skp_storage_key,
            fa.mime_type AS skp_mime_type
     FROM inspector_competencies ic
     LEFT JOIN file_attachments fa
       ON fa.id = ic.skp_file_id
      AND fa.deleted_at IS NULL
     WHERE ic.is_active = true
       AND (
         ($1::uuid IS NOT NULL AND ic.id = $1::uuid)
         OR ($2::uuid IS NOT NULL AND ic.inspector_id = $2::uuid)
         OR ($3::uuid IS NOT NULL AND ic.inspector_id = $3::uuid)
         OR ic.inspector_id = $4::uuid
       )
     ORDER BY
       (CASE WHEN $1::uuid IS NOT NULL AND ic.id = $1::uuid THEN 0
             WHEN $2::uuid IS NOT NULL AND ic.inspector_id = $2::uuid THEN 1
             WHEN $3::uuid IS NOT NULL AND ic.inspector_id = $3::uuid THEN 2
             ELSE 3 END),
       (CASE WHEN ic.category_id = (SELECT category_id FROM test_objects WHERE id = $5::uuid) THEN 0 ELSE 1 END),
       (CASE WHEN fa.id IS NOT NULL AND lower(coalesce(fa.mime_type, '')) IN ('image/jpeg', 'image/jpg', 'image/png') THEN 0 ELSE 1 END),
       ic.valid_until DESC
     LIMIT 5`,
    [
      base.ak3_competency_id || null,
      base.ak3_approved_by || null,
      base.specialist_ak3_id || null,
      base.inspector_id,
      base.object_id
    ]
  );
  const expertSkpRow = compRes.rows.find(
    (row) =>
      row.skp_storage_key &&
      ['image/jpeg', 'image/jpg', 'image/png'].includes(String(row.skp_mime_type || '').toLowerCase())
  );
  const expertSkpFilePath = expertSkpRow?.skp_storage_key
    ? resolveAttachmentPath(expertSkpRow.skp_storage_key)
    : null;

  const gd =
    base.inspection_general_data && typeof base.inspection_general_data === 'object'
      ? base.inspection_general_data
      : {};

  const unitTemplateCtx = {
    equipmentGroupId: base.equipment_group_id,
    equipmentNameId: base.equipment_name_id,
    equipmentTypeId: base.equipment_type_id,
    equipmentSubtypeId: base.equipment_subtype_id,
    objectName: base.object_name,
    equipmentTypeName: base.equipment_type_name,
    equipmentSubtypeName: base.equipment_subtype_name
  };
  const baseTplCompatible = base.template_docx_storage_key
    ? isDocxTemplateCompatibleWithUnit(
        {
          code: base.template_code,
          name: base.template_name,
          template_docx_file_name: base.template_docx_file_name,
          equipment_group_id: base.template_equipment_group_id,
          equipment_type_id: base.template_equipment_type_id,
          equipment_name_id: base.template_equipment_name_id,
          equipment_subtype_id: base.template_equipment_subtype_id
        },
        unitTemplateCtx
      )
    : false;
  let effectiveTemplateDocxKey = baseTplCompatible ? base.template_docx_storage_key : null;
  let effectiveTemplateDocxName = baseTplCompatible ? (base.template_docx_file_name || null) : null;
  if (!effectiveTemplateDocxKey) {
    try {
      const resolvedTpl = await resolveLhppTemplate(runner, {
        domainCode: base.domain_code || base.category_code,
        ...unitTemplateCtx,
        inspectionTypeCode: base.inspection_type_code,
        objectName: base.object_name
      });
      if (
        resolvedTpl?.template_docx_storage_key &&
        isDocxTemplateCompatibleWithUnit(resolvedTpl, unitTemplateCtx)
      ) {
        effectiveTemplateDocxKey = resolvedTpl.template_docx_storage_key;
        effectiveTemplateDocxName = resolvedTpl.template_docx_file_name || null;
      }
    } catch {
      // Gunakan fallback generator bawaan jika template aktif belum dikonfigurasi
    }
  }

  const clientReceivedEntry = distHistoryRes.rows.find(
    (h) => h.destination === 'KLIEN' && h.new_status === 'DITERIMA'
  );
  const dinasReceivedEntry = distHistoryRes.rows.find(
    (h) => h.destination === 'DINAS' && h.new_status === 'DITERIMA'
  );
  const enrichedBase = {
    ...base,
    ak3_approver_name: base.ak3_approver_name || base.ak3_approver_user_name || null,
    ak3_approver_role: base.ak3_approver_role || base.ak3_approver_user_role || null,
    inspectorDuration: computeInspectorDuration({
      inspectedAt: gd.inspection_date || base.inspected_at,
      submittedToAdminAt: base.submitted_to_admin_at,
      firstSubmittedAt: base.first_submitted_at,
      status: base.status,
      lastReturnedAt: base.reviewed_at || base.updated_at,
      revisions: revisions.rows
    }),
    clientDistributionDuration: computeDistributionDuration({
      sentAt: base.client_sent_at,
      status: base.client_distribution_status,
      completedAt:
        base.client_distribution_status === 'DITERIMA'
          ? clientReceivedEntry?.created_at || base.distribution_completed_at || base.updated_at
          : null
    }),
    dinasDistributionDuration: computeDinasDistributionDuration({
      sentAt: base.dinas_sent_at,
      status: base.dinas_distribution_status,
      completedAt:
        base.dinas_distribution_status === 'DITERIMA'
          ? dinasReceivedEntry?.created_at || base.distribution_completed_at || base.updated_at
          : null
    }),
    distributionPhase: computeDistributionPhase(base),
    timeline: buildLhppTimeline(base, revisions.rows, distHistoryRes.rows)
  };

  return {
    ...enrichedBase,
    template_docx_storage_key: effectiveTemplateDocxKey,
    template_docx_file_name: effectiveTemplateDocxName,
    client_name: gd.owner_name !== undefined && gd.owner_name !== null ? (cleanFactualText(gd.owner_name) || '-') : (cleanFactualText(base.client_name) || '-'),
    client_address: gd.owner_address !== undefined && gd.owner_address !== null ? (cleanFactualText(gd.owner_address) || '-') : (cleanFactualText(base.client_address) || '-'),
    user_name: gd.user_name !== undefined && gd.user_name !== null ? (cleanFactualText(gd.user_name) || '-') : '-',
    user_address: gd.user_address !== undefined && gd.user_address !== null ? (cleanFactualText(gd.user_address) || '-') : (cleanFactualText(base.location_address) || '-'),
    pic_name: gd.pic_name !== undefined && gd.pic_name !== null ? (cleanFactualText(gd.pic_name) || null) : (cleanFactualText(base.contact_name) || null),
    install_location: gd.install_location !== undefined && gd.install_location !== null ? (cleanFactualText(gd.install_location) || null) : (cleanFactualText(base.install_location) || null),
    equipment_type_override: gd.equipment_type !== undefined && gd.equipment_type !== null ? (cleanFactualText(gd.equipment_type) || null) : null,
    object_name: stripUnitOrderSuffix(base.object_name) || base.object_name,
    serial_number: cleanFactualText(gd.serial_number) || base.serial_number || '-',
    brand: gd.brand !== undefined && gd.brand !== null ? (cleanFactualText(gd.brand) || null) : (cleanFactualText(base.brand) || null),
    model: gd.model !== undefined && gd.model !== null ? (cleanFactualText(gd.model) || null) : (cleanFactualText(base.model) || null),
    brand_model: gd.brand_model !== undefined && gd.brand_model !== null ? (cleanFactualText(gd.brand_model) || null) : null,
    manufacture_year: gd.manufacture_year !== undefined && gd.manufacture_year !== null ? (cleanFactualText(gd.manufacture_year) || null) : base.manufacture_year,
    capacity: gd.capacity !== undefined && gd.capacity !== null ? (cleanFactualText(gd.capacity) || null) : (cleanFactualText(base.capacity) || null),
    capacity_unit: gd.capacity_unit !== undefined && gd.capacity_unit !== null ? (cleanFactualText(gd.capacity_unit) || null) : (cleanFactualText(base.capacity_unit) || null),
    previous_permit_no: gd.previous_permit_no !== undefined && gd.previous_permit_no !== null ? (cleanFactualText(gd.previous_permit_no) || null) : (cleanFactualText(base.previous_permit_no) || null),
    standard_used: gd.standard_used !== undefined && gd.standard_used !== null ? (cleanFactualText(gd.standard_used) || null) : null,
    usage_purpose: gd.usage_purpose !== undefined && gd.usage_purpose !== null ? (cleanFactualText(gd.usage_purpose) || null) : null,
    inspection_date: gd.inspection_date !== undefined && gd.inspection_date !== null ? (cleanFactualText(gd.inspection_date) || null) : (base.inspected_at || null),
    inspection_type_override: gd.inspection_type !== undefined && gd.inspection_type !== null ? (cleanFactualText(gd.inspection_type) || null) : null,
    inspected_by: gd.inspected_by !== undefined && gd.inspected_by !== null ? (cleanFactualText(gd.inspected_by) || 'PT UPAYA RIKSA DAYA') : 'PT UPAYA RIKSA DAYA',
    general_data: gd,
    inspector_skp_no: base.ak3_certificate_no || compRes.rows[0]?.certificate_no || null,
    expert_skp_file_path: expertSkpFilePath,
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
  if (lhpp.object_id && lhpp.inspector_id) return false;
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
      conds.push(`(${reviewStatusSql}) = $${params.length}`);
    }
    if (orderId) {
      if (!UUID_REGEX.test(orderId)) throw new AppError(400, 'INVALID_ID', 'ID Booking tidak valid.');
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
        `(coalesce(l.lhpp_no, '') ILIKE $${params.length} OR o.order_no ILIKE $${params.length} OR coalesce(o.po_number, '') ILIKE $${params.length} OR c.name ILIKE $${params.length} OR t.name ILIKE $${params.length} OR coalesce(i.general_data->>'serial_number', '') ILIKE $${params.length} OR coalesce(t.serial_number, '') ILIKE $${params.length} OR u.full_name ILIKE $${params.length})`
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
      `SELECT l.*, ${reviewStatusSql} AS status, l.client_sent_at::text AS client_sent_at, l.dinas_sent_at::text AS dinas_sent_at, i.object_id AS object_id, o.order_no, o.po_number, c.name AS client_name,
              t.name AS object_name, COALESCE(NULLIF(NULLIF(btrim(i.general_data->>'serial_number'), ''), '-'), t.serial_number) AS serial_number,
              oc.id AS category_id, oc.code AS category_code, oc.name AS category_name,
              COALESCE(itype.name, act.inspection_type_code, t.inspection_type_code) AS inspection_type_name,
              b.id AS bap_id_ref, b.bap_no, b.status AS bap_status,
              i.inspector_id, u.full_name AS inspector_name,
              u_spec.full_name AS specialist_ak3_name,
              u_spec.role AS specialist_ak3_role,
              u_adm.full_name AS admin_reviewer_name,
              COALESCE(l.ak3_approver_name, u_ak3.full_name) AS ak3_approver_name,
              COALESCE(l.ak3_approver_role, u_ak3.role) AS ak3_approver_role,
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
       LEFT JOIN bap_documents b ON b.order_id=i.order_id AND b.object_id=i.object_id
       LEFT JOIN file_attachments src_fa ON src_fa.id = l.source_file_id AND src_fa.deleted_at IS NULL
       JOIN users u ON u.id = i.inspector_id
       LEFT JOIN users u_spec ON u_spec.id = l.specialist_ak3_id
       LEFT JOIN users u_adm ON u_adm.id = l.admin_reviewed_by
       LEFT JOIN users u_ak3 ON u_ak3.id = l.ak3_approved_by
       ${whereSql}
       ORDER BY l.updated_at DESC, l.id
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );

    const pageLhppIds = rows.map((r) => r.id);
    const listRevMap = new Map();
    const listDistMap = new Map();
    if (pageLhppIds.length > 0) {
      const [revsRes, distsRes] = await Promise.all([
        query(
          `SELECT lhpp_id, action, note, created_at
           FROM lhpp_revisions
           WHERE lhpp_id = ANY($1::uuid[])
           ORDER BY created_at DESC`,
          [pageLhppIds]
        ),
        query(
          `SELECT lhpp_id, destination, new_status, created_at
           FROM lhpp_distribution_history
           WHERE lhpp_id = ANY($1::uuid[])
           ORDER BY created_at DESC`,
          [pageLhppIds]
        )
      ]);
      for (const rev of revsRes.rows) {
        const list = listRevMap.get(rev.lhpp_id) || [];
        list.push(rev);
        listRevMap.set(rev.lhpp_id, list);
      }
      for (const dist of distsRes.rows) {
        const list = listDistMap.get(dist.lhpp_id) || [];
        list.push(dist);
        listDistMap.set(dist.lhpp_id, list);
      }
    }

    const now = new Date();
    const enrichedItems = rows.map((row) => {
      const gd = row.inspection_general_data && typeof row.inspection_general_data === 'object' ? row.inspection_general_data : {};
      const revisions = listRevMap.get(row.id) || [];
      const distHistory = listDistMap.get(row.id) || [];
      const clientReceivedEntry = distHistory.find(
        (h) => h.destination === 'KLIEN' && h.new_status === 'DITERIMA'
      );
      const dinasReceivedEntry = distHistory.find(
        (h) => h.destination === 'DINAS' && h.new_status === 'DITERIMA'
      );
      return {
        ...row,
        inspectorDuration: computeInspectorDuration({
          inspectedAt: gd.inspection_date || row.inspected_at,
          submittedToAdminAt: row.submitted_to_admin_at,
          firstSubmittedAt: row.first_submitted_at,
          status: row.status,
          lastReturnedAt: row.reviewed_at || row.updated_at,
          revisions,
          now
        }),
        clientDistributionDuration: computeDistributionDuration({
          sentAt: row.client_sent_at,
          status: row.client_distribution_status,
          completedAt:
            row.client_distribution_status === 'DITERIMA'
              ? clientReceivedEntry?.created_at || row.distribution_completed_at || row.updated_at
              : null,
          now
        }),
        dinasDistributionDuration: computeDinasDistributionDuration({
          sentAt: row.dinas_sent_at,
          status: row.dinas_distribution_status,
          completedAt:
            row.dinas_distribution_status === 'DITERIMA'
              ? dinasReceivedEntry?.created_at || row.distribution_completed_at || row.updated_at
              : null,
          now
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

      if (lhppId) {
        if (!UUID_REGEX.test(lhppId)) throw new AppError(400, 'INVALID_ID', 'Format lhppId tidak valid.');
        const curLhpp = await fetchFullLhppContext(query, lhppId);
        if (!curLhpp) throw new AppError(404, 'LHPP_NOT_FOUND', 'LHPP tidak ditemukan.');
        const allowed = await canAccessLhpp({ query }, curLhpp, req.user);
        if (!allowed) throw new AppError(403, 'FORBIDDEN', 'Anda tidak memiliki akses ke LHPP ini.');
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
                ic.id AS competency_id, ic.certificate_no, ic.scope, ic.is_active,
                ic.valid_from, ic.valid_until,
                oc.id AS category_id, oc.code AS category_code, oc.name AS category_name
         FROM users u
         JOIN inspector_competencies ic ON ic.inspector_id = u.id
         JOIN object_categories oc ON oc.id = ic.category_id
         WHERE u.is_active = true
           AND u.archived_at IS NULL
           AND u.role IN ('AHLI_K3', 'INSPECTOR', 'PIMPINAN', 'MANAGER')
           AND ic.is_active = true
           AND ic.category_id = $1
           AND (ic.valid_from IS NULL OR ic.valid_from <= (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta')::date)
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
      // Use the same examination day as the list, detail and timeline, including historical records.
      const inspectionDay = `COALESCE(NULLIF(i.general_data->>'inspection_date',''),
        to_char(i.inspected_at AT TIME ZONE 'Asia/Jakarta','YYYY-MM-DD'))`;
      for (const [day, operator] of [[dateFrom, '>='], [dateTo, '<=']]) {
        if (!day) continue;
        if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)
            || !Number.isFinite(Date.parse(day)) || new Date(day).toISOString().slice(0, 10) !== day) {
          throw new AppError(400, 'INVALID_DATE', 'Tanggal pemeriksaan tidak valid.');
        }
        params.push(day);
        conds.push(`${inspectionDay} ${operator} $${params.length}`);
      }
      if (dateFrom && dateTo && dateFrom > dateTo) {
        throw new AppError(400, 'INVALID_RANGE', 'Tanggal akhir mendahului tanggal awal.');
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
        conds.push(`(${reviewStatusSql}) = $${params.length}`);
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
          `(coalesce(l.lhpp_no, '') ILIKE $${params.length} OR o.order_no ILIKE $${params.length} OR coalesce(o.po_number, '') ILIKE $${params.length} OR c.name ILIKE $${params.length} OR t.name ILIKE $${params.length} OR coalesce(i.general_data->>'serial_number', '') ILIKE $${params.length} OR coalesce(t.serial_number, '') ILIKE $${params.length} OR u_insp.full_name ILIKE $${params.length})`
        );
      }

      const whereSql = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
      const { rows } = await query(
        `SELECT l.*, ${reviewStatusSql} AS status, l.client_sent_at::text AS client_sent_at, l.dinas_sent_at::text AS dinas_sent_at,
                o.id AS order_id, o.order_no, o.po_number,
                c.id AS client_id, c.name AS client_name,
                t.id AS object_id, t.name AS object_name, COALESCE(NULLIF(NULLIF(btrim(i.general_data->>'serial_number'), ''), '-'), t.serial_number) AS serial_number,
                oc.id AS category_id, oc.code AS category_code, oc.name AS category_name,
                COALESCE(act.inspection_type_code, l.inspection_type_code, t.inspection_type_code) AS inspection_type_code,
                COALESCE(itype.name, act.inspection_type_code, l.inspection_type_code, t.inspection_type_code, '-') AS inspection_type_name,
                i.inspector_id, i.inspected_at, i.general_data AS inspection_general_data, i.status AS inspection_status,
                u_insp.full_name AS inspector_name,
                u_adm.full_name AS admin_reviewer_name,
                u_spec.full_name AS specialist_ak3_name,
                u_spec.role AS specialist_ak3_role,
                COALESCE(l.ak3_approver_name, u_ak3.full_name) AS ak3_approver_name,
                COALESCE(l.ak3_approver_role, u_ak3.role) AS ak3_approver_role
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
         ORDER BY l.updated_at DESC, l.id`,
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
          inspectedAt: row.inspection_general_data?.inspection_date || row.inspected_at,
          submittedToAdminAt: row.submitted_to_admin_at,
          firstSubmittedAt: row.first_submitted_at,
          status: row.status,
          lastReturnedAt: row.reviewed_at || row.updated_at,
          revisions,
          now
        });
        const clientReceivedEntry = distHistory.find(
          (h) => h.destination === 'KLIEN' && h.new_status === 'DITERIMA'
        );
        const dinasReceivedEntry = distHistory.find(
          (h) => h.destination === 'DINAS' && h.new_status === 'DITERIMA'
        );
        const clientDistributionDuration = computeDistributionDuration({
          sentAt: row.client_sent_at,
          status: row.client_distribution_status,
          completedAt:
            row.client_distribution_status === 'DITERIMA'
              ? clientReceivedEntry?.created_at || row.distribution_completed_at || row.updated_at
              : null,
          now
        });
        const dinasDistributionDuration = computeDinasDistributionDuration({
          sentAt: row.dinas_sent_at,
          status: row.dinas_distribution_status,
          completedAt:
            row.dinas_distribution_status === 'DITERIMA'
              ? dinasReceivedEntry?.created_at || row.distribution_completed_at || row.updated_at
              : null,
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
        waitingAdminReview: enriched.filter((r) => r.status === 'MENUNGGU_REVIEW_ADMIN').length,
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

      // Scope options to authorized results before pagination.
      const facets = {
        categories: Array.from(new Map(rows.map(r => [r.category_id, r.category_name])),
          ([id, name]) => ({id, name})),
        types: Array.from(new Map(rows.filter(r => r.inspection_type_code)
          .map(r => [r.inspection_type_code, r.inspection_type_name])), ([code, name]) => ({code, name}))
      };
      const paged = enriched.slice(offset, offset + limit);
      return res.json({ items: paged, summary, facets, page, limit, total: enriched.length });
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
        equipmentNameId: data.equipment_name_id,
        equipmentSubtypeId: data.equipment_subtype_id,
        inspectionTypeCode: data.inspection_type_code,
        objectName: data.object_name
      });
      validation = validateLhppDocumentData(data, resolvedTemplate);
    } catch {
      // Template belum dikonfigurasi / fallback
    }

    return res.json({
      lhpp: {
        ...data,
        // Foto lapangan mengikuti hak akses /dashboard/files.
        photos: ['AHLI_K3', 'INSPECTOR'].includes(req.user.role) && data.inspector_id !== req.user.id
          ? data.photos.filter(photo => photo.ownerType === 'LHPP_PHOTO' && data.specialist_ak3_id === req.user.id)
          : data.photos,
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
        equipmentNameId: cur.equipment_name_id,
        equipmentSubtypeId: cur.equipment_subtype_id,
        inspectionTypeCode: cur.inspection_type_code,
        objectName: cur.object_name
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
        const hasAccess = req.user.role === 'ADMIN_SISTEM' || cur.inspector_id === req.user.id;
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
  imageUploadMiddleware.single('photo'),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      if (!req.file) throw new AppError(400, 'NO_FILE', 'Foto dokumentasi hasil riksa uji wajib dipilih.');
      const cur = await fetchFullLhppContext(query, id);
      if (!cur) throw new AppError(404, 'LHPP_NOT_FOUND', 'LHPP tidak ditemukan.');
      const hasAccess = ['ADMIN_SISTEM', 'ADMIN_KANTOR'].includes(req.user.role) || cur.inspector_id === req.user.id;
      if (!hasAccess) {
        throw new AppError(403, 'FORBIDDEN', 'Anda hanya dapat mengelola foto LHPP milik sendiri.');
      }
      if (!EDITABLE_LHPP_PHOTO_STATUSES.has(cur.status) || isPublishedLhpp(cur.status)) {
        throw new AppError(409, 'LHPP_LOCKED', 'Foto dokumentasi tidak dapat ditambah saat LHPP sedang direview, menunggu pengesahan, atau sudah terbit.');
      }
      const saved = await saveUploadedFile({
        buffer: req.file.buffer,
        originalName: req.file.originalname,
        mimeType: req.file.mimetype,
        ownerType: 'LHPP_PHOTO',
        ownerId: id,
        orderId: cur.order_id,
        objectId: cur.object_id,
        activityId: cur.activity_id || null,
        caption: req.body?.caption !== undefined ? String(req.body.caption).trim() : '',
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
      const hasAccess = ['ADMIN_SISTEM', 'ADMIN_KANTOR'].includes(req.user.role) || cur.inspector_id === req.user.id;
      if (!hasAccess) {
        throw new AppError(403, 'FORBIDDEN', 'Anda hanya dapat mengelola foto LHPP milik sendiri.');
      }
      if (!EDITABLE_LHPP_PHOTO_STATUSES.has(cur.status) || isPublishedLhpp(cur.status)) {
        throw new AppError(409, 'LHPP_LOCKED', 'Foto dokumentasi tidak dapat dihapus saat LHPP sedang direview, menunggu pengesahan, atau sudah terbit.');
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
      const hasAccess = ['ADMIN_SISTEM', 'ADMIN_KANTOR'].includes(req.user.role) || cur.inspector_id === req.user.id;
      if (!hasAccess) {
        throw new AppError(403, 'FORBIDDEN', 'Anda hanya dapat mengelola foto LHPP milik sendiri.');
      }
      if (!EDITABLE_LHPP_PHOTO_STATUSES.has(cur.status) || isPublishedLhpp(cur.status)) {
        throw new AppError(409, 'LHPP_LOCKED', 'Keterangan foto tidak dapat diubah saat LHPP sedang direview, menunggu pengesahan, atau sudah terbit.');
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
        await db.query('SELECT id FROM lhpp_documents WHERE id=$1 FOR UPDATE', [id]);
        const cur = await fetchFullLhppContext(db, id);
        if (!cur) throw new AppError(404, 'LHPP_NOT_FOUND', 'LHPP tidak ditemukan.');
        const hasAccess = req.user.role === 'ADMIN_SISTEM' || cur.inspector_id === req.user.id;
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

        await validateSource(req.file.buffer, req.file.mimetype);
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

// Klien lama tidak boleh melewati review Admin dan pengesahan spesialis.
router.post('/:id/finalize', authorize('ADMIN_KANTOR', 'ADMIN_SISTEM'), (_req, _res, next) => {
  next(new AppError(409, 'LHPP_NOT_READY', 'Gunakan review Admin dan pengesahan Ahli K3 Spesialis.'));
});

async function ensureBapAfterApproval(db, cur, actorId) {
  const id = cur.id;
  if (!cur.bap_id) {
    // Serialize per unit and reuse an existing BAP instead of consuming a new sequence number.
    await db.query(
      'SELECT 1 FROM order_objects WHERE order_id = $1 AND object_id = $2 FOR UPDATE',
      [cur.order_id, cur.object_id]
    );
    const { rows: existingBap } = await db.query(
      'SELECT id FROM bap_documents WHERE order_id = $1 AND object_id = $2 LIMIT 1',
      [cur.order_id, cur.object_id]
    );
    if (existingBap[0]) {
      await db.query(
        `UPDATE bap_documents SET lhpp_id = COALESCE(lhpp_id, $1), updated_at = now() WHERE id = $2`,
        [id, existingBap[0].id]
      );
      return;
    }
    const now = new Date();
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

    await db.query(
      `INSERT INTO bap_documents
         (bap_no, inspection_id, lhpp_id, order_id, object_id, status, inspection_date, scope_items,
          conclusion, notes,
          inspector_signer_name, inspector_signer_title, inspector_signature_file_id, inspector_signed_at,
          client_signer_name, client_signer_title, client_signature_file_id, client_signed_at,
          created_by)
       VALUES ($1, $2, $3, $4, $5, 'DRAF', COALESCE($18::date, CURRENT_DATE), $6::jsonb, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
       ON CONFLICT (order_id, object_id) DO NOTHING`,
      [
        generatedBapNo,
        cur.inspection_id,
        id,
        cur.order_id,
        cur.object_id,
        JSON.stringify(bapScopes),
        cur.conclusion,
        cur.technical_notes || null,
        inspSig?.signer_name || cur.inspector_name,
        inspSig?.signer_title || 'Inspector K3',
        inspSig?.file_id || null,
        inspSig?.signed_at || null,
        clientSig?.signer_name || null,
        clientSig?.signer_title || 'PIC / Pemilik Unit',
        clientSig?.file_id || null,
        clientSig?.signed_at || null,
        actorId,
        toJakartaDateKey(cur.inspected_at)
      ]
    );

  }
  await db.query(
    `UPDATE bap_documents SET lhpp_id = $1 WHERE inspection_id = $2 AND lhpp_id IS NULL AND status <> 'FINAL'`,
    [id, cur.inspection_id]
  );
}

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
        await db.query('SELECT id FROM lhpp_documents WHERE id=$1 FOR UPDATE', [id]);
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
            link: `/app/lhpp?lhppId=${id}`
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
    `SELECT ic.id, ic.certificate_no, ic.scope, ic.is_active, ic.valid_from, ic.valid_until,
            u.full_name, u.role,
            oc.id AS category_id, oc.code AS category_code, oc.name AS category_name
     FROM inspector_competencies ic
     JOIN users u ON u.id = ic.inspector_id
     JOIN object_categories oc ON oc.id = ic.category_id
     WHERE ic.inspector_id = $1
       AND ic.category_id = $2
       AND ic.is_active = true
       AND u.is_active = true
       AND u.archived_at IS NULL
       AND u.role IN ('AHLI_K3', 'INSPECTOR', 'PIMPINAN', 'MANAGER')
       AND (ic.valid_from IS NULL OR ic.valid_from <= (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta')::date)
       AND ic.valid_until >= (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta')::date
     ORDER BY ic.valid_until DESC
     LIMIT 1`,
    [userId, categoryId]
  );
  return rows[0] || null;
}

// Tahap 1: Inspector mengirim LHPP yang telah diunggah ke Admin Kantor untuk review
router.post(
  ['/:id/submit-to-admin', '/:id/submit-finalization'],
  authorize('AHLI_K3', 'INSPECTOR'),
  validate(submitToAdminSchema),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { note, inspectionDate } = req.body || {};

      const updated = await withTransaction(async (db) => {
        await db.query('SELECT id FROM lhpp_documents WHERE id = $1 FOR UPDATE', [id]);
        const cur = await fetchFullLhppContext(db, id);
        if (!cur) throw new AppError(404, 'LHPP_NOT_FOUND', 'LHPP tidak ditemukan.');

        if (cur.inspector_id !== req.user.id) {
          throw new AppError(403, 'FORBIDDEN', 'Hanya Inspector penyusun yang dapat mengirim LHPP ke Admin Kantor.');
        }
        if (!['DRAF', 'REVISI_INSPECTOR', 'DIKEMBALIKAN', 'PERLU_REVISI', 'SIAP_PREVIEW'].includes(cur.status)) {
          throw new AppError(409, 'INVALID_LHPP_STATE', 'LHPP tidak berada pada tahap draf atau revisi Inspector.');
        }
        if (!cur.inspected_at && !inspectionDate) {
          throw new AppError(400, 'INSPECTION_DATE_REQUIRED', 'Tanggal pemeriksaan aktual wajib diisi sebelum mengirim LHPP.');
        }
        if (!cur.source_file_name) {
          throw new AppError(400, 'LHPP_FILE_REQUIRED', 'Unggah dokumen LHPP (.docx / .pdf) terlebih dahulu sebelum mengirim ke review Admin.');
        }

        let inspectedAt = cur.inspected_at;
        if (!inspectedAt) {
          if (inspectionDate > toJakartaDateKey(new Date())
            || toJakartaDateKey(new Date(inspectionDate)) !== inspectionDate) {
            throw new AppError(400, 'INVALID_INSPECTION_DATE', 'Tanggal pemeriksaan aktual tidak valid atau masih akan datang.');
          }
          const { rows: [inspection] } = await db.query(
            `UPDATE inspections
             SET inspected_at = COALESCE(inspected_at, $2::date::timestamp AT TIME ZONE 'Asia/Jakarta'),
                 general_data = CASE WHEN inspected_at IS NULL
                   THEN COALESCE(general_data, '{}'::jsonb) || jsonb_build_object('inspection_date', $2::text)
                   ELSE general_data END,
                 updated_at = now()
             WHERE id = $1 RETURNING inspected_at`,
            [cur.inspection_id, inspectionDate]
          );
          inspectedAt = inspection.inspected_at;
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
              inspected_at: inspectedAt
            }),
            req.user.id
          ]
        );

        await db.query(
          `UPDATE inspections
           SET status = 'TERKIRIM',
               submitted_at = COALESCE(submitted_at, now()),
               updated_at = now()
           WHERE id = $1 AND status <> 'TERKIRIM'`,
          [cur.inspection_id]
        );

        await syncOrderUnitStatus(db, {
          orderId: cur.order_id,
          objectId: cur.object_id,
          unitStatus: 'LHPP_MENUNGGU_REVIEW_ADMIN',
          actorId: req.user.id
        });

        await db.query(
          "UPDATE orders SET status = 'MENUNGGU_DOKUMEN', updated_at = now() WHERE id = $1 AND status NOT IN ('SELESAI', 'DIBATALKAN')",
          [cur.order_id]
        );

        await notifyRoles(
          {
            roles: ['ADMIN_KANTOR', 'ADMIN_SISTEM'],
            type: 'LHPP_SUBMITTED_TO_ADMIN',
            title: `LHPP Dikirim Inspector: ${cur.object_name}`,
            body: `Booking ${cur.po_number || cur.order_no} (${cur.client_name}) menunggu review Admin Kantor.`,
            link: `/app/lhpp?lhppId=${id}`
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
              link: `/app/lhpp?lhppId=${id}`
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

        if (!cur.source_file_name) {
          throw new AppError(409, 'LHPP_FILE_REQUIRED', 'Berkas LHPP tidak tersedia. Kembalikan laporan ke Inspector untuk mengunggah berkas.');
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
            JSON.stringify({
              status: 'MENUNGGU_PENGESAHAN_AK3',
              specialist_ak3_id: specialistAk3Id,
              specialist_ak3_role: comp.role,
              competency_id: comp.id,
              category_code: comp.category_code,
              certificate_no: comp.certificate_no
            }),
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
            body: `Admin Kantor meneruskan LHPP Booking ${cur.po_number || cur.order_no} (${cur.client_name}) untuk pengesahan Ahli K3 Spesialis.`,
            link: `/app/lhpp?lhppId=${id}`
          },
          db
        );

        await notifyRoles(
          {
            roles: ['ADMIN_KANTOR'],
            type: 'LHPP_FORWARDED_TO_AK3',
            title: `LHPP Diteruskan ke AK3 Spesialis: ${cur.object_name}`,
            body: `Dokumen menunggu pengesahan Ahli K3 Spesialis berwenang.`,
            link: `/app/lhpp?lhppId=${id}`
          },
          db
        );

        await recordAudit(
          {
            userId: req.user.id,
            action: 'LHPP_ADMIN_APPROVE',
            entity: 'lhpp_documents',
            entityId: id,
            summary: {
              specialistAk3Id,
              specialistAk3Role: comp.role,
              competencyId: comp.id,
              categoryCode: comp.category_code,
              certificateNo: comp.certificate_no,
              version: cur.version
            },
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

// Tahap 3A: Pengesahan resmi oleh pemegang kompetensi Ahli K3 Spesialis (INSPECTOR maupun MANAGER/PIMPINAN)
router.post(
  '/:id/ak3-approve',
  authorizeAk3Approval(),
  validate(ak3ApproveSchema),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { note, expectedVersion } = req.body || {};

      const updated = await withTransaction(async (db) => {
        await db.query('SELECT id FROM lhpp_documents WHERE id = $1 FOR UPDATE', [id]);
        const cur = await fetchFullLhppContext(db, id);
        if (!cur) throw new AppError(404, 'LHPP_NOT_FOUND', 'LHPP tidak ditemukan.');

        if (expectedVersion !== undefined && Number(expectedVersion) !== Number(cur.version || 1)) {
          throw new AppError(
            409,
            'VERSION_CONFLICT',
            'Versi dokumen LHPP telah berubah. Muat ulang dokumen untuk meninjau versi terbaru sebelum memproses.'
          );
        }

        if (cur.status !== 'MENUNGGU_PENGESAHAN_AK3' || cur.admin_review_status !== 'DISETUJUI') {
          throw new AppError(
            409,
            'ADMIN_REVIEW_REQUIRED',
            'Ahli K3 Spesialis hanya dapat mengesahkan LHPP yang telah lolos review Admin Kantor.'
          );
        }
        if (cur.specialist_ak3_id !== req.user.id) {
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

        const { rows: sources } = await db.query(
          `SELECT storage_key FROM file_attachments WHERE id=$1 AND owner_id=$2
           AND owner_type='LHPP_SOURCE' AND deleted_at IS NULL FOR SHARE`,
          [cur.source_file_id, id]
        );
        if (!sources.length) throw new AppError(409, 'LHPP_FILE_REQUIRED', 'Berkas LHPP yang ditinjau tidak tersedia.');
        const source = await readFile(resolveAttachmentPath(sources[0].storage_key));
        await validateSource(source, cur.source_file_mime);
        let template = null;
        try {
          template = await resolveLhppTemplate(db, {
            domainCode: cur.domain_code || cur.category_code,
            equipmentTypeId: cur.equipment_type_id,
            equipmentNameId: cur.equipment_name_id,
            equipmentSubtypeId: cur.equipment_subtype_id,
            inspectionTypeCode: cur.inspection_type_code,
            objectName: cur.object_name
          });
        } catch (err) {
          if (err?.code !== 'TEMPLATE_NOT_CONFIGURED') throw err;
        }
        const sourceHash = crypto.createHash('sha256').update(source).digest('hex');

        let lhppNo = cur.lhpp_no;
        if (!lhppNo) {
          const seqRes = await db.query("SELECT nextval('lhpp_no_seq') AS seq");
          lhppNo = await formatDocumentNumber('lhpp', {
            counter: seqRes.rows[0].seq,
            categoryCode: cur.category_code,
            date: new Date()
          }, db);
        }
        const verificationCode =
          cur.verification_code || `URD-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;

        const approvalSnapshot = {
          ak3_approver_id: req.user.id,
          ak3_approver_name: comp.full_name || req.user.fullName,
          ak3_approver_role: comp.role || req.user.role,
          ak3_competency_id: comp.id,
          ak3_competency_category_id: comp.category_id,
          ak3_competency_category_code: comp.category_code,
          ak3_certificate_no: comp.certificate_no,
          ak3_approved_at: new Date().toISOString(),
          ak3_approved_version: Number(cur.version || 1)
        };
        const snapshot = buildLhppDataSnapshot(
          {
            ...cur,
            ...approvalSnapshot,
            lhpp_no: lhppNo,
            verification_code: verificationCode,
            approver_name: approvalSnapshot.ak3_approver_name
          },
          template, await getCompanyProfile()
        );
        const { rows } = await db.query(
          `UPDATE lhpp_documents
           SET status = 'MENUNGGU_DISTRIBUSI_ADMIN',
               lhpp_no = $1,
               verification_code = $2,
               ak3_approval_status = 'DISETUJUI',
               document_hash = $6, data_snapshot = $7, template_version_id = $8,
               ak3_approved_by = $3,
               ak3_approved_at = now(),
               ak3_approver_name = $9,
               ak3_approver_role = $10,
               ak3_competency_id = $11,
               ak3_competency_category_id = $12,
               ak3_competency_category_code = $13,
               ak3_certificate_no = $14,
               ak3_approved_version = $15,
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
          [
            lhppNo,
            verificationCode,
            req.user.id,
            note || null,
            id,
            sourceHash,
            JSON.stringify(snapshot),
            template?.version_id || null,
            approvalSnapshot.ak3_approver_name,
            approvalSnapshot.ak3_approver_role,
            approvalSnapshot.ak3_competency_id,
            approvalSnapshot.ak3_competency_category_id,
            approvalSnapshot.ak3_competency_category_code,
            approvalSnapshot.ak3_certificate_no,
            approvalSnapshot.ak3_approved_version
          ]
        );

        await db.query(
          `INSERT INTO lhpp_revisions (lhpp_id, version, action, note, snapshot, actor_id)
           VALUES ($1, $2, 'AK3_APPROVED', $3, $4::jsonb, $5)`,
          [
            id,
            cur.version,
            note || `Disahkan oleh Ahli K3 Spesialis (${comp.certificate_no})`,
            JSON.stringify({
              status: 'MENUNGGU_DISTRIBUSI_ADMIN',
              lhpp_no: lhppNo,
              approver_id: req.user.id,
              approver_name: approvalSnapshot.ak3_approver_name,
              approver_role: approvalSnapshot.ak3_approver_role,
              competency_id: comp.id,
              category_code: comp.category_code,
              certificate_no: comp.certificate_no,
              approved_version: approvalSnapshot.ak3_approved_version,
              source_file_id: cur.source_file_id
            }),
            req.user.id
          ]
        );

        const { rows: [activity] } = await db.query(
          `SELECT a.id,a.status FROM inspection_activities a JOIN inspections i ON i.activity_id=a.id
           WHERE i.id=$1 FOR UPDATE OF a`, [cur.inspection_id]);
        if (activity?.status === 'DIBATALKAN') throw new AppError(409, 'ACTIVITY_CANCELLED', 'Aktivitas sudah dibatalkan.');
        if (activity && activity.status !== 'SELESAI') {
          await db.query("UPDATE inspection_activities SET status='SELESAI', updated_at=now() WHERE id=$1", [activity.id]);
          await recordActivityHistory(db, { activityId: activity.id, action: 'COMPLETED', fromStatus: activity.status,
            toStatus: 'SELESAI', note: 'Pengesahan LHPP oleh AK3', actorId: req.user.id });
        }
        await ensureBapAfterApproval(db, cur, req.user.id);
        await prepareQueue(db, rows[0], cur, req.user.id);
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
            link: `/app/lhpp?lhppId=${id}`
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
              link: `/app/lhpp?lhppId=${id}`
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
            summary: {
              lhppNo,
              approverName: approvalSnapshot.ak3_approver_name,
              approverRole: approvalSnapshot.ak3_approver_role,
              competencyId: comp.id,
              categoryCode: comp.category_code,
              certificateNo: comp.certificate_no,
              approvedVersion: approvalSnapshot.ak3_approved_version
            },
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

// Tahap 3B: Ahli K3 Spesialis (INSPECTOR maupun MANAGER/PIMPINAN berwenang) mengembalikan dokumen untuk perbaikan
router.post(
  '/:id/ak3-return',
  authorizeAk3Approval(),
  validate(ak3ReturnSchema),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const cleanNote = req.body.note.trim();
      const { expectedVersion } = req.body || {};

      const updated = await withTransaction(async (db) => {
        await db.query('SELECT id FROM lhpp_documents WHERE id = $1 FOR UPDATE', [id]);
        const cur = await fetchFullLhppContext(db, id);
        if (!cur) throw new AppError(404, 'LHPP_NOT_FOUND', 'LHPP tidak ditemukan.');

        if (expectedVersion !== undefined && Number(expectedVersion) !== Number(cur.version || 1)) {
          throw new AppError(
            409,
            'VERSION_CONFLICT',
            'Versi dokumen LHPP telah berubah. Muat ulang dokumen untuk meninjau versi terbaru sebelum memproses.'
          );
        }

        if (cur.status !== 'MENUNGGU_PENGESAHAN_AK3' || cur.admin_review_status !== 'DISETUJUI') {
          throw new AppError(409, 'ADMIN_REVIEW_REQUIRED', 'LHPP belum berada pada tahap pengesahan Ahli K3 Spesialis.');
        }
        if (cur.specialist_ak3_id !== req.user.id) {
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
            JSON.stringify({
              status: 'REVISI_INSPECTOR',
              returned_by_role: comp.role || req.user.role,
              returned_by_name: comp.full_name || req.user.fullName,
              competency_id: comp.id,
              category_code: comp.category_code,
              certificate_no: comp.certificate_no,
              source_file_id: cur.source_file_id
            }),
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
            link: `/app/lhpp?lhppId=${id}`
          },
          db
        );

        await notifyRoles(
          {
            roles: ['ADMIN_KANTOR'],
            type: 'LHPP_AK3_RETURNED',
            title: `LHPP Dikembalikan Ahli K3: ${cur.object_name}`,
            body: `Ahli K3 Spesialis mengembalikan LHPP untuk perbaikan: ${cleanNote}`,
            link: `/app/lhpp?lhppId=${id}`
          },
          db
        );

        await recordAudit(
          {
            userId: req.user.id,
            action: 'LHPP_AK3_RETURN',
            entity: 'lhpp_documents',
            entityId: id,
            summary: {
              note: cleanNote,
              version: cur.version,
              returnedByRole: comp.role || req.user.role,
              competencyId: comp.id,
              categoryCode: comp.category_code,
              certificateNo: comp.certificate_no
            },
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
        return recordDispatch(db, { id, destination, status, sentAt, referenceNo, notes, reason,
          proofFileId, requiresClient, requiresDinas, actorId: req.user.id, ip: req.ip });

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
  next(new AppError(410, 'LEGACY_REVIEW_REMOVED', 'Gunakan QC Admin dan pengesahan Ahli K3 Spesialis.'));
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
    if (cur.ak3_approved_at && cur.source_file_id) {
      if (cur.source_file_mime !== 'application/pdf') {
        throw new AppError(409, 'LHPP_SOURCE_FORMAT', 'Dokumen disahkan dalam format Word. Unduh berkas asli.');
      }
      const { rows } = await query(
        `SELECT storage_key FROM file_attachments WHERE id=$1 AND owner_id=$2
         AND owner_type='LHPP_SOURCE' AND deleted_at IS NULL`, [cur.source_file_id, cur.id]
      );
      if (!rows.length) throw new AppError(404, 'LHPP_PDF_NOT_FOUND', 'PDF yang disahkan tidak tersedia.');
      pdfBuffer = await readReportSource(cur, rows[0].storage_key);
    } else if (cur.pdf_file_id) {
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

    const filename = documentFilename('LHPP', cur, 'pdf');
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
    const fileBuf = await readReportSource(cur, rows[0].storage_key);
    const extension = rows[0].mime_type === 'application/pdf' ? 'pdf' : 'docx';
    const safeName = req.query.download === '1'
      ? documentFilename('LHPP', cur, extension)
      : (rows[0].original_name || documentFilename('LHPP', cur, extension)).replace(/["\r\n]/g, '');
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
    if (cur.source_file_id) {
      const { rows } = await query(
        `SELECT storage_key, mime_type FROM file_attachments
         WHERE id = $1 AND owner_type = 'LHPP_SOURCE' AND owner_id = $2 AND deleted_at IS NULL`,
        [cur.source_file_id, cur.id]
      );
      if (
        rows[0] &&
        rows[0].mime_type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      ) {
        docxBuffer = await readReportSource(cur, rows[0].storage_key);
      }
    }
    if (!docxBuffer && cur.ak3_approved_at && cur.source_file_id) {
      throw new AppError(409, 'LHPP_SOURCE_FORMAT', 'Gunakan berkas asli yang disahkan.');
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

    const filename = documentFilename('LHPP', cur, 'docx');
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
           WHERE l.id = $1 FOR UPDATE OF l`,
          [id]
        );
        if (!lhpp[0]) throw new AppError(404, 'LHPP_NOT_FOUND', 'LHPP tidak ditemukan.');
        if (!isPublishedLhpp(lhpp[0].status)) {
          throw new AppError(
            400,
            'LHPP_NOT_PUBLISHED',
            'Hanya LHPP yang sudah disahkan yang dapat dicatat pengirimannya ke klien.'
          );
        }

        // The parent row lock serializes concurrent retries for the same report.
        const { rows: [existing] } = await db.query(
          `SELECT * FROM delivery_logs WHERE lhpp_id=$1 AND delivered_at=$2 AND channel=$3
           AND recipient_name=$4 AND recipient_email IS NOT DISTINCT FROM $5
           AND notes IS NOT DISTINCT FROM $6 AND recorded_by=$7 LIMIT 1`,
          [id, deliveredAt, channel, recipientName.trim(), recipientEmail || null, notes || null, req.user.id]
        );
        if (existing) return existing;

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

        if (lhpp[0].client_distribution_status !== 'DITERIMA') {
          await recordDispatch(db, { id, destination:'KLIEN', status:'DIKIRIM',
            sentAt:toJakartaDateKey(deliveredAt), notes, actorId:req.user.id, ip:req.ip });
          const media = { KURIR:'KURIR_FISIK', SERAH_TERIMA_LANGSUNG:'LANGSUNG' }[channel] || channel;
          await db.query(`UPDATE document_distributions SET dispatch_media=$2,recipient_name=$3
            WHERE document_id=$1 AND document_type='LHPP' AND target_destination='KLIEN'`,
            [id,media,recipientName.trim()]);
        }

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
