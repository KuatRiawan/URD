import { documentFilename } from '../../utils/document-filename.js';
import { publishedLhppSql, isPublishedLhpp } from '../../services/lhpp-status.js';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import Joi from 'joi';
import { query, withTransaction } from '../../database/pool.js';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { recordAudit } from '../../services/audit.js';
import { createNotification } from '../../services/notify.js';
import { generateBapPdfBuffer, generateLhppPdfBuffer, generateRecommendationLetterPdfBuffer } from '../../services/pdf-generator.js';
import { generateBapDocxBuffer, generateLhppDocxBuffer } from '../../services/docx-generator.js';
import { formatDocumentNumber } from '../../services/system-settings-service.js';
import { BAP_SCOPE_CATALOG, syncOrderUnitStatus } from '../../services/workflow.js';
import { recordActivityHistory, hasActivityTeams } from '../../services/inspection-activities.js';
import { syncUnitSerialNumber } from '../../services/unit-serial-sync.js';
import { cleanFactualText, stripUnitOrderSuffix, toJakartaDateInput } from '../../utils/factual-data.js';
import { imageUploadMiddleware, resolveAttachmentPath, saveDataUrlPng, saveUploadedFile, validateFileMagicBytes } from '../../storage/file-storage.js';
import { AppError, parsePagination } from '../../utils/http.js';
import { canAccessBap, fetchFullBapContext } from '../bap/routes.js';
import { fetchFullLhppContext, canAccessLhpp } from '../lhpp/routes.js';

const router = Router();
router.use(authenticate);

const templateCreateSchema = Joi.object({
  categoryId: Joi.number().integer().min(1).max(20).optional(),
  domainCode: Joi.string().trim().uppercase().allow('', null).optional(),
  equipmentGroupId: Joi.string().uuid().allow('', null).optional(),
  equipmentTypeId: Joi.string().uuid().allow('', null).optional(),
  equipmentNameId: Joi.string().uuid().allow('', null).optional(),
  subtypeId: Joi.string().uuid().allow('', null).optional(),
  inspectionTypeCode: Joi.string().allow('', null).optional(),
  name: Joi.string().min(3).max(160).required(),
  isValidated: Joi.boolean().default(false),
  items: Joi.array()
    .items(
      Joi.object({
        seq: Joi.number().integer().min(1).required(),
        section: Joi.string().min(2).max(120).required(),
        label: Joi.string().min(2).max(300).required(),
        inputType: Joi.string()
          .valid(
            'CHOICE',
            'CONFORMITY',
            'YES_NO',
            'TEXT',
            'LONG_TEXT',
            'NUMBER',
            'MEASUREMENT',
            'SINGLE_SELECT',
            'MULTI_SELECT',
            'DATE',
            'PHOTO',
            'FILE'
          )
          .required(),
        unit: Joi.string().max(40).allow('', null),
        minValue: Joi.number().allow(null),
        maxValue: Joi.number().allow(null),
        isRequired: Joi.boolean().default(true),
        options: Joi.array().default([]),
        requiresNote: Joi.boolean().default(false),
        requiresPhoto: Joi.boolean().default(false),
        conditionParentSeq: Joi.number().integer().allow(null),
        conditionExpectedValue: Joi.string().allow('', null),
        validationRules: Joi.object().default({})
      })
    )
    .min(1)
    .required()
});

const startInspectionSchema = Joi.object({
  orderId: Joi.string().uuid(),
  objectId: Joi.string().uuid(),
  activityId: Joi.string().uuid().allow('', null),
  templateVersionId: Joi.string().uuid().allow('', null)
}).or('activityId', 'orderId');

const saveDraftSchema = Joi.object({
  conclusion: Joi.string()
    .valid('MEMENUHI_SYARAT', 'MEMENUHI_SYARAT_DENGAN_CATATAN', 'TIDAK_MEMENUHI_SYARAT')
    .allow('', null),
  conclusionNotes: Joi.string().max(4000).allow('', null),
  scopeItems: Joi.array().items(Joi.string().max(160)).optional(),
  inspectionDate: Joi.date().iso().allow('', null).optional(),
  prepareBapDraft: Joi.boolean().optional(),
  workPhase: Joi.string().valid('FIELD', 'OFFICE').optional(),
  results: Joi.array()
    .items(
      Joi.object({
        itemId: Joi.string().uuid().required(),
        choiceValue: Joi.string().valid('SESUAI', 'TIDAK_SESUAI', 'TIDAK_BERLAKU').allow('', null),
        numberValue: Joi.number().allow(null),
        textValue: Joi.string().max(4000).allow('', null),
        dateValue: Joi.date().iso().allow('', null),
        note: Joi.string().max(1500).allow('', null)
      })
    )
    .default([]),
  objectAttributes: Joi.object().unknown(true).optional(),
  generalData: Joi.object().unknown(true).optional()
});

async function saveGeneralData(db, id, body = {}) {
  const incoming = body.generalData ?? body.objectAttributes;
  const data = incoming && typeof incoming === 'object' && !Array.isArray(incoming) ? { ...incoming } : incoming;
  if (!data) return;
  if (typeof data !== 'object' || Array.isArray(data)) throw new AppError(400, 'INVALID_GENERAL_DATA', 'Data Umum harus berupa objek.');
  const hasSerialKey = Object.hasOwn(data, 'serial_number');
  if (hasSerialKey) {
    const { rows: [unit] } = await db.query(
      'SELECT order_id, object_id FROM inspections WHERE id = $1',
      [id]
    );
    if (!unit) throw new AppError(404, 'INSPECTION_NOT_FOUND', 'Form inspeksi tidak ditemukan.');
    const { cleanSerial } = await syncUnitSerialNumber(db, {
      inspectionId: id,
      orderId: unit.order_id,
      objectId: unit.object_id,
      rawSerial: data.serial_number,
      skipInspectionUpdate: true
    });
    data.serial_number = cleanSerial || null;
  }
  // Tanggal Bab I juga menjadi sumber SLA, termasuk inspeksi yang dibuat oleh BAP.
  const hasDate = Object.hasOwn(data, 'inspection_date');
  const date = data.inspection_date || null;
  if (date && (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)
    || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date)) {
    throw new AppError(400, 'INVALID_INSPECTION_DATE', 'Tanggal pemeriksaan tidak valid.');
  }
  await db.query(
    `UPDATE inspections
     SET general_data = jsonb_strip_nulls(COALESCE(general_data, '{}'::jsonb) || $1::jsonb),
         inspected_at = CASE WHEN $3 THEN $4::date::timestamp AT TIME ZONE 'Asia/Jakarta' ELSE inspected_at END,
         updated_at = now()
     WHERE id = $2`,
    [JSON.stringify(data), id, hasDate, date]
  );
}

const PHOTO_INPUT_TYPES = new Set(['PHOTO', 'FILE']);
const NUMERIC_INPUT_TYPES = new Set(['NUMBER', 'MEASUREMENT']);
const CONFORMITY_INPUT_TYPES = new Set(['CHOICE', 'CONFORMITY']);

function isResultFilled(item, result) {
  if (!result) return false;
  const t = String(item?.input_type || 'CHOICE').toUpperCase();
  if (CONFORMITY_INPUT_TYPES.has(t)) {
    return Boolean(result.choice_value || result.choiceValue || result.text_value || result.textValue);
  }
  if (NUMERIC_INPUT_TYPES.has(t)) {
    const nv = result.number_value !== undefined ? result.number_value : result.numberValue;
    return nv !== null && nv !== undefined && String(nv) !== '';
  }
  if (t === 'DATE') {
    return Boolean(result.date_value || result.dateValue || result.text_value || result.textValue);
  }
  return Boolean(result.text_value || result.textValue || result.choice_value || result.choiceValue);
}

function isConditionalItemActive(item, itemsBySeq, resultByItemId) {
  if (!item?.condition_parent_seq) return true;
  const parentItem = itemsBySeq.get(Number(item.condition_parent_seq));
  if (!parentItem) return true;
  const parentResult = resultByItemId.get(parentItem.id);
  if (!parentResult) return false;
  const expected = String(item.condition_expected_value || '').trim().toLowerCase();
  const actual = String(
    parentResult.choice_value ||
      parentResult.choiceValue ||
      parentResult.text_value ||
      parentResult.textValue ||
      (parentResult.number_value !== null && parentResult.number_value !== undefined ? parentResult.number_value : '') ||
      ''
  )
    .trim()
    .toLowerCase();
  if (!expected) return Boolean(actual);
  return actual === expected;
}

function resolveFactualIdentityPrefill(item, ctx, seenAddressRef) {
  const section = String(item.section || '').toLowerCase();
  if (!section.includes('data umum') && !section.includes('identitas')) {
    return null;
  }
  const t = String(item.input_type || 'TEXT').toUpperCase();
  if (!['TEXT', 'LONG_TEXT', 'NUMBER', 'MEASUREMENT', 'DATE'].includes(t)) {
    return null;
  }

  const label = String(item.label || '').toLowerCase();
  let textVal = null;
  let numVal = null;
  let dateVal = null;

  if (label === 'pemilik' || label.includes('perusahaan pemilik') || label.includes('nama perusahaan')) {
    textVal = cleanFactualText(ctx.client_name) || null;
  } else if (label === 'pemakai' || label.includes('perusahaan pemakai')) {
    textVal = null;
  } else if (label === 'alamat' || label.includes('alamat')) {
    if (seenAddressRef.count === 0 && !label.includes('pemakai')) {
      seenAddressRef.count += 1;
      textVal = cleanFactualText(ctx.client_address) || null;
    } else {
      seenAddressRef.count += 1;
      textVal = cleanFactualText(ctx.location_address) || null;
    }
  } else if (label.includes('pengurus') || label.includes('penanggung')) {
    textVal = cleanFactualText(ctx.contact_name) || null;
  } else if (label.includes('lokasi unit') || label === 'lokasi') {
    textVal = cleanFactualText(ctx.install_location) || null;
  } else if (label.includes('jenis pesawat') || label.includes('jenis bejana') || label.includes('jenis unit')) {
    textVal = stripUnitOrderSuffix(ctx.equipment_type_name || ctx.object_name) || null;
  } else if (label.includes('nomor seri') || label.includes('no. seri')) {
    textVal = cleanFactualText(ctx.serial_number) || null;
  } else if (label.includes('merk') || label.includes('model')) {
    const bm = [cleanFactualText(ctx.brand), cleanFactualText(ctx.model)].filter(Boolean).join(' / ');
    textVal = bm || null;
  } else if (label === 'tahun' || label.includes('tahun pembuatan')) {
    textVal = ctx.manufacture_year ? String(ctx.manufacture_year) : null;
  } else if (label.includes('kapasitas') || label.includes('swl')) {
    const cleanCap = cleanFactualText(ctx.capacity);
    if (NUMERIC_INPUT_TYPES.has(t)) {
      const parsed = parseFloat(cleanCap.replace(/[^0-9.,]/g, '').replace(',', '.'));
      if (!Number.isNaN(parsed)) numVal = parsed;
    } else {
      const cap = cleanCap
        ? /[a-zA-Z]/.test(cleanCap)
          ? cleanCap
          : [cleanCap, cleanFactualText(ctx.capacity_unit)].filter(Boolean).join(' ')
        : '';
      textVal = cap || null;
    }
  } else if (label.includes('standar')) {
    textVal = null;
  } else if (label.includes('tanggal diperiksa') || label.includes('tanggal pemeriksaan')) {
    const dt = ctx.planned_date || ctx.planned_start_at || null;
    if (dt) {
      const ymd = toJakartaDateInput(dt);
      if (t === 'DATE') {
        dateVal = ymd || null;
      } else if (ymd) {
        const [y, m, d] = ymd.split('-').map(Number);
        textVal = new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('id-ID', {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
          timeZone: 'UTC'
        });
      }
    }
  } else if (label.includes('jenis pemeriksaan') || label.includes('status riksa')) {
    textVal = cleanFactualText(ctx.inspection_type_name || ctx.inspection_type_code) || null;
  } else if (label.includes('ijin pemakai') || label.includes('izin pemakai')) {
    textVal = cleanFactualText(ctx.previous_permit_no) || null;
  } else if (label.includes('diperiksa oleh')) {
    textVal = 'PT UPAYA RIKSA DAYA';
  }

  if (textVal === null && numVal === null && dateVal === null) return null;
  return { textVal, numVal, dateVal };
}

const findingSchema = Joi.object({
  itemId: Joi.string().uuid().allow('', null),
  severity: Joi.string().valid('KRITIS', 'MAYOR', 'MINOR').required(),
  description: Joi.string().min(3).max(1500).required(),
  recommendation: Joi.string().min(3).max(1500).required()
});

const signatureSchema = Joi.object({
  signerRole: Joi.string()
    .valid('INSPECTOR', 'AHLI_K3', 'PERWAKILAN_KLIEN', 'PIC_KLIEN')
    .required(),
  signerName: Joi.string().min(2).max(120).required(),
  signerTitle: Joi.string().max(120).allow('', null),
  dataUrl: Joi.string().min(30).allow('', null).optional(),
  useSavedSignature: Joi.boolean().optional()
}).or('dataUrl', 'useSavedSignature');

const reopenSchema = Joi.object({
  reason: Joi.string().min(5).max(500).required(),
  targetSection: Joi.string().max(80).allow('', null).optional()
});

// Resolver Template Checklist Dinamis berdasarkan Bidang Riksa Uji, Jenis Alat, Nama Alat, dan Jenis Riksa
router.get('/templates/resolve', async (req, res, next) => {
  try {
    let domainCode = (req.query.domainCode || req.query.domain || '').trim().toUpperCase();
    const equipmentNameId = req.query.equipmentNameId || req.query.equipmentTypeId || req.query.equipmentType;
    const equipmentGroupId = req.query.equipmentGroupId || req.query.groupId;
    const subtypeId = req.query.subtypeId || req.query.subtype;
    const inspectionTypeCode = (req.query.inspectionTypeCode || req.query.inspectionType || '').trim().toUpperCase();
    let categoryId = req.query.categoryId ? Number(req.query.categoryId) : null;

    let resolvedGroupId = equipmentGroupId || null;

    if (equipmentNameId) {
      const { rows: etRows } = await query(
        'SELECT domain_code, group_id FROM equipment_types WHERE id = $1',
        [equipmentNameId]
      );
      if (etRows[0]?.domain_code && !domainCode) domainCode = etRows[0].domain_code;
      if (etRows[0]?.group_id && !resolvedGroupId) resolvedGroupId = etRows[0].group_id;
    }

    if (!categoryId && domainCode) {
      const { rows: domRows } = await query(
        'SELECT legacy_category_id FROM inspection_domains WHERE code = $1',
        [domainCode]
      );
      if (domRows[0]?.legacy_category_id) categoryId = domRows[0].legacy_category_id;
    }

    let matchedTemplate = null;
    let resolvedBy = null;

    // 1. Coba cari berdasarkan Nama Alat spesifik (equipment_name_id) + inspection_type_code
    if (equipmentNameId && inspectionTypeCode) {
      const { rows } = await query(
        `SELECT t.*, tv.id AS version_id, tv.version, tv.is_validated, tv.status AS version_status
         FROM inspection_templates t
         JOIN inspection_template_versions tv ON tv.template_id = t.id
         WHERE (t.equipment_name_id = $1 OR t.equipment_type_id = $1)
           AND t.inspection_type_code = $2 AND tv.status = 'AKTIF'
         ORDER BY tv.version DESC LIMIT 1`,
        [equipmentNameId, inspectionTypeCode]
      );
      if (rows[0]) {
        matchedTemplate = rows[0];
        resolvedBy = 'EQUIPMENT_NAME_AND_INSPECTION_TYPE';
      }
    }

    // 2. Coba cari berdasarkan Nama Alat spesifik (equipment_name_id)
    if (!matchedTemplate && equipmentNameId) {
      const { rows } = await query(
        `SELECT t.*, tv.id AS version_id, tv.version, tv.is_validated, tv.status AS version_status
         FROM inspection_templates t
         JOIN inspection_template_versions tv ON tv.template_id = t.id
         WHERE (t.equipment_name_id = $1 OR t.equipment_type_id = $1)
           AND tv.status = 'AKTIF'
         ORDER BY tv.version DESC LIMIT 1`,
        [equipmentNameId]
      );
      if (rows[0]) {
        matchedTemplate = rows[0];
        resolvedBy = 'EQUIPMENT_NAME';
      }
    }

    // 3. Fallback: Cari berdasarkan subtipe legacy jika ada
    if (!matchedTemplate && subtypeId && inspectionTypeCode) {
      const { rows } = await query(
        `SELECT t.*, tv.id AS version_id, tv.version, tv.is_validated, tv.status AS version_status
         FROM inspection_templates t
         JOIN inspection_template_versions tv ON tv.template_id = t.id
         WHERE t.subtype_id = $1 AND t.inspection_type_code = $2 AND tv.status = 'AKTIF'
         ORDER BY tv.version DESC LIMIT 1`,
        [subtypeId, inspectionTypeCode]
      );
      if (rows[0]) {
        matchedTemplate = rows[0];
        resolvedBy = 'SUBTYPE_AND_INSPECTION_TYPE';
      }
    }
    if (!matchedTemplate && subtypeId) {
      const { rows } = await query(
        `SELECT t.*, tv.id AS version_id, tv.version, tv.is_validated, tv.status AS version_status
         FROM inspection_templates t
         JOIN inspection_template_versions tv ON tv.template_id = t.id
         WHERE t.subtype_id = $1 AND tv.status = 'AKTIF'
         ORDER BY tv.version DESC LIMIT 1`,
        [subtypeId]
      );
      if (rows[0]) {
        matchedTemplate = rows[0];
        resolvedBy = 'SUBTYPE';
      }
    }

    // 4. Fallback: Cari berdasarkan Jenis Alat (equipment_group_id)
    if (!matchedTemplate && resolvedGroupId) {
      if (inspectionTypeCode) {
        const { rows } = await query(
          `SELECT t.*, tv.id AS version_id, tv.version, tv.is_validated, tv.status AS version_status
           FROM inspection_templates t
           JOIN inspection_template_versions tv ON tv.template_id = t.id
           WHERE t.equipment_group_id = $1 AND t.inspection_type_code = $2 AND tv.status = 'AKTIF'
           ORDER BY tv.version DESC LIMIT 1`,
          [resolvedGroupId, inspectionTypeCode]
        );
        if (rows[0]) {
          matchedTemplate = rows[0];
          resolvedBy = 'EQUIPMENT_GROUP_AND_INSPECTION_TYPE';
        }
      }
      if (!matchedTemplate) {
        const { rows } = await query(
          `SELECT t.*, tv.id AS version_id, tv.version, tv.is_validated, tv.status AS version_status
           FROM inspection_templates t
           JOIN inspection_template_versions tv ON tv.template_id = t.id
           WHERE t.equipment_group_id = $1 AND tv.status = 'AKTIF'
           ORDER BY tv.version DESC LIMIT 1`,
          [resolvedGroupId]
        );
        if (rows[0]) {
          matchedTemplate = rows[0];
          resolvedBy = 'EQUIPMENT_GROUP';
        }
      }
    }

    // 5. Coba cari berdasarkan domain_code + inspection_type_code
    if (!matchedTemplate && domainCode && inspectionTypeCode) {
      const { rows } = await query(
        `SELECT t.*, tv.id AS version_id, tv.version, tv.is_validated, tv.status AS version_status
         FROM inspection_templates t
         JOIN inspection_template_versions tv ON tv.template_id = t.id
         WHERE t.domain_code = $1 AND t.inspection_type_code = $2 AND tv.status = 'AKTIF'
         ORDER BY tv.version DESC LIMIT 1`,
        [domainCode, inspectionTypeCode]
      );
      if (rows[0]) {
        matchedTemplate = rows[0];
        resolvedBy = 'DOMAIN_AND_INSPECTION_TYPE';
      }
    }

    // 6. Coba cari berdasarkan domain_code
    if (!matchedTemplate && domainCode) {
      const { rows } = await query(
        `SELECT t.*, tv.id AS version_id, tv.version, tv.is_validated, tv.status AS version_status
         FROM inspection_templates t
         JOIN inspection_template_versions tv ON tv.template_id = t.id
         WHERE (t.domain_code = $1 OR t.category_id = $2) AND tv.status = 'AKTIF'
         ORDER BY tv.version DESC LIMIT 1`,
        [domainCode, categoryId || 0]
      );
      if (rows[0]) {
        matchedTemplate = rows[0];
        resolvedBy = 'DOMAIN';
      }
    }

    // 7. Fallback legacy category_id
    if (!matchedTemplate && categoryId) {
      const { rows } = await query(
        `SELECT t.*, tv.id AS version_id, tv.version, tv.is_validated, tv.status AS version_status
         FROM inspection_templates t
         JOIN inspection_template_versions tv ON tv.template_id = t.id
         WHERE t.category_id = $1 AND tv.status = 'AKTIF'
         ORDER BY tv.version DESC LIMIT 1`,
        [categoryId]
      );
      if (rows[0]) {
        matchedTemplate = rows[0];
        resolvedBy = 'LEGACY_CATEGORY';
      }
    }

    if (!matchedTemplate) {
      throw new AppError(404, 'TEMPLATE_NOT_CONFIGURED', 'Tidak ditemukan template checklist aktif yang sesuai kriteria.');
    }

    // Ambil item checklist
    const { rows: items } = await query(
      `SELECT * FROM inspection_template_items WHERE version_id = $1 ORDER BY seq ASC`,
      [matchedTemplate.version_id]
    );

    return res.json({
      template: matchedTemplate,
      versionId: matchedTemplate.version_id,
      version: matchedTemplate.version,
      isValidated: matchedTemplate.is_validated,
      items,
      resolvedBy
    });
  } catch (err) {
    return next(err);
  }
});

// Daftar template beserta versi aktif dan butirnya
router.get('/templates', async (req, res, next) => {
  try {
    const categoryId = req.query.categoryId ? Number(req.query.categoryId) : null;
    const domainCode = (req.query.domainCode || '').trim().toUpperCase();
    const equipmentTypeId = req.query.equipmentTypeId;
    const params = [];
    const conds = [];

    if (categoryId) {
      params.push(categoryId);
      conds.push(`t.category_id = $${params.length}`);
    }
    if (domainCode) {
      params.push(domainCode);
      conds.push(`t.domain_code = $${params.length}`);
    }
    if (equipmentTypeId) {
      params.push(equipmentTypeId);
      conds.push(`t.equipment_type_id = $${params.length}`);
    }

    const whereSql = conds.length ? `WHERE ${conds.join(' AND ')}` : '';

    const { rows: templates } = await query(
      `SELECT t.*, oc.code AS category_code, oc.name AS category_name,
              d.name AS domain_name, et.name AS equipment_type_name,
              tv.id AS active_version_id, tv.version AS active_version,
              tv.is_validated, tv.validated_at
       FROM inspection_templates t
       LEFT JOIN object_categories oc ON oc.id = t.category_id
       LEFT JOIN inspection_domains d ON d.code = t.domain_code
       LEFT JOIN equipment_types et ON et.id = t.equipment_type_id
       LEFT JOIN inspection_template_versions tv ON tv.template_id = t.id AND tv.status = 'AKTIF'
       ${whereSql}
       ORDER BY coalesce(t.category_id, 0) ASC, t.name ASC`,
      params
    );

    const versionIds = templates.map((t) => t.active_version_id).filter(Boolean);
    let itemsByVer = {};
    if (versionIds.length) {
      const { rows: items } = await query(
        `SELECT * FROM inspection_template_items
         WHERE version_id = ANY($1::uuid[])
         ORDER BY seq ASC`,
        [versionIds]
      );
      for (const it of items) {
        if (!itemsByVer[it.version_id]) itemsByVer[it.version_id] = [];
        itemsByVer[it.version_id].push(it);
      }
    }

    return res.json({
      items: templates.map((t) => ({
        ...t,
        items: itemsByVer[t.active_version_id] || []
      }))
    });
  } catch (err) {
    return next(err);
  }
});

// M3-02: Admin Sistem mengelola template berversi tanpa pemrograman
router.post(
  '/templates',
  authorize('ADMIN_SISTEM'),
  validate(templateCreateSchema),
  async (req, res, next) => {
    try {
      const {
        categoryId,
        domainCode,
        equipmentGroupId,
        equipmentTypeId,
        equipmentNameId,
        subtypeId,
        inspectionTypeCode,
        name,
        isValidated,
        items
      } = req.body;

      let finalCategoryId = categoryId;
      let finalDomainCode = domainCode || null;
      let finalGroupId = equipmentGroupId || null;
      const finalEquipmentNameId = equipmentNameId || equipmentTypeId || null;

      if (finalEquipmentNameId) {
        const { rows: etRows } = await query(
          `SELECT et.*, d.legacy_category_id FROM equipment_types et
           JOIN inspection_domains d ON d.code = et.domain_code
           WHERE et.id = $1`,
          [finalEquipmentNameId]
        );
        if (etRows[0]) {
          if (!finalCategoryId && etRows[0].legacy_category_id) {
            finalCategoryId = etRows[0].legacy_category_id;
          }
          if (!finalDomainCode) {
            finalDomainCode = etRows[0].domain_code;
          }
          if (!finalGroupId && etRows[0].group_id) {
            finalGroupId = etRows[0].group_id;
          }
        }
      }
      if (!finalCategoryId) finalCategoryId = 1;

      const result = await withTransaction(async (db) => {
        const { rows: tplRows } = await db.query(
          `INSERT INTO inspection_templates
             (category_id, domain_code, equipment_group_id, equipment_type_id, equipment_name_id, subtype_id, inspection_type_code, name, created_by)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
           ON CONFLICT (category_id, name) DO UPDATE
           SET name = EXCLUDED.name,
               domain_code = coalesce(EXCLUDED.domain_code, inspection_templates.domain_code),
               equipment_group_id = coalesce(EXCLUDED.equipment_group_id, inspection_templates.equipment_group_id),
               equipment_type_id = coalesce(EXCLUDED.equipment_type_id, inspection_templates.equipment_type_id),
               equipment_name_id = coalesce(EXCLUDED.equipment_name_id, inspection_templates.equipment_name_id),
               subtype_id = coalesce(EXCLUDED.subtype_id, inspection_templates.subtype_id),
               inspection_type_code = coalesce(EXCLUDED.inspection_type_code, inspection_templates.inspection_type_code)
           RETURNING *`,
          [
            finalCategoryId,
            finalDomainCode,
            finalGroupId,
            finalEquipmentNameId,
            finalEquipmentNameId,
            subtypeId || null,
            inspectionTypeCode || null,
            name.trim(),
            req.user.id
          ]
        );
        const tpl = tplRows[0];

        const { rows: maxVer } = await db.query(
          'SELECT coalesce(max(version), 0)::int AS max_v FROM inspection_template_versions WHERE template_id = $1',
          [tpl.id]
        );
        const nextVersion = maxVer[0].max_v + 1;

        await db.query(
          "UPDATE inspection_template_versions SET status = 'ARSIP' WHERE template_id = $1 AND status = 'AKTIF'",
          [tpl.id]
        );

        const { rows: verRows } = await db.query(
          `INSERT INTO inspection_template_versions
             (template_id, version, status, is_validated, validated_by, validated_at, published_at, created_by)
           VALUES ($1, $2, 'AKTIF', $3, $4, CASE WHEN $3 THEN now() ELSE NULL END, now(), $5)
           RETURNING *`,
          [tpl.id, nextVersion, Boolean(isValidated), isValidated ? req.user.id : null, req.user.id]
        );
        const ver = verRows[0];

        const insertedItems = [];
        for (const it of items) {
          const { rows: itemRows } = await db.query(
            `INSERT INTO inspection_template_items
               (version_id, seq, section, label, input_type, unit, min_value, max_value, is_required,
                options, requires_note, requires_photo, condition_parent_seq, condition_expected_value, validation_rules)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
             RETURNING *`,
            [
              ver.id,
              it.seq,
              it.section.trim(),
              it.label.trim(),
              it.inputType,
              it.unit || null,
              it.minValue ?? null,
              it.maxValue ?? null,
              it.isRequired ?? true,
              JSON.stringify(it.options || []),
              it.requiresNote ?? false,
              it.requiresPhoto ?? false,
              it.conditionParentSeq || null,
              it.conditionExpectedValue || null,
              JSON.stringify(it.validationRules || {})
            ]
          );
          insertedItems.push(itemRows[0]);
        }

        await recordAudit(
          {
            userId: req.user.id,
            action: 'TEMPLATE_VERSION_PUBLISH',
            entity: 'inspection_template_versions',
            entityId: ver.id,
            summary: { templateId: tpl.id, name: tpl.name, version: nextVersion, isValidated },
            ip: req.ip
          },
          db
        );

        return { template: tpl, version: ver, items: insertedItems };
      });

      return res.status(201).json(result);
    } catch (err) {
      return next(err);
    }
  }
);

// GET /templates/:id/versions: Riwayat versi template
router.get(
  '/templates/:id/versions',
  authorize('ADMIN_SISTEM', 'PIMPINAN', 'ADMIN_KANTOR'),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { rows: versions } = await query(
        `SELECT tv.*,
                u.full_name AS created_by_name,
                uv.full_name AS validated_by_name,
                (SELECT count(*)::int FROM inspection_template_items ti WHERE ti.version_id = tv.id) AS item_count,
                (SELECT count(*)::int FROM inspections i WHERE i.template_version_id = tv.id) AS inspection_count
         FROM inspection_template_versions tv
         LEFT JOIN users u ON u.id = tv.created_by
         LEFT JOIN users uv ON uv.id = tv.validated_by
         WHERE tv.template_id = $1
         ORDER BY tv.version DESC`,
        [id]
      );
      return res.json({ versions });
    } catch (err) {
      return next(err);
    }
  }
);

// POST /templates/:id/versions: Terbitkan versi baru template (Copy-on-Write)
router.post(
  '/templates/:id/versions',
  authorize('ADMIN_SISTEM'),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { rows: tpls } = await query('SELECT * FROM inspection_templates WHERE id = $1', [id]);
      if (!tpls[0]) throw new AppError(404, 'NOT_FOUND', 'Template tidak ditemukan.');
      const tpl = tpls[0];

      // Ambil versi aktif saat ini
      const { rows: activeVers } = await query(
        "SELECT * FROM inspection_template_versions WHERE template_id = $1 AND status = 'AKTIF' ORDER BY version DESC LIMIT 1",
        [id]
      );

      const result = await withTransaction(async (db) => {
        const { rows: maxVer } = await db.query(
          'SELECT coalesce(max(version), 0)::int AS max_v FROM inspection_template_versions WHERE template_id = $1',
          [id]
        );
        const nextVersion = maxVer[0].max_v + 1;

        // Arsipkan versi lama
        await db.query(
          "UPDATE inspection_template_versions SET status = 'ARSIP' WHERE template_id = $1 AND status = 'AKTIF'",
          [id]
        );

        // Buat versi baru
        const { rows: newVers } = await db.query(
          `INSERT INTO inspection_template_versions
             (template_id, version, status, is_validated, validated_by, validated_at, published_at, created_by)
           VALUES ($1, $2, 'AKTIF', false, NULL, NULL, now(), $3)
           RETURNING *`,
          [id, nextVersion, req.user.id]
        );
        const newVer = newVers[0];

        // Jika ada versi sebelumnya, salin butir-butirnya ke versi baru
        if (activeVers[0]) {
          await db.query(
            `INSERT INTO inspection_template_items
               (version_id, seq, section, label, input_type, unit, min_value, max_value, is_required,
                options, requires_note, requires_photo, condition_parent_seq, condition_expected_value, validation_rules)
             SELECT $1, seq, section, label, input_type, unit, min_value, max_value, is_required,
                    options, requires_note, requires_photo, condition_parent_seq, condition_expected_value, validation_rules
             FROM inspection_template_items
             WHERE version_id = $2
             ORDER BY seq ASC`,
            [newVer.id, activeVers[0].id]
          );
        }

        await recordAudit(
          {
            userId: req.user.id,
            action: 'TEMPLATE_VERSION_PUBLISH',
            entity: 'inspection_template_versions',
            entityId: newVer.id,
            summary: { templateId: id, name: tpl.name, version: nextVersion },
            ip: req.ip
          },
          db
        );

        return { template: tpl, version: newVer };
      });

      return res.status(201).json({
        message: `Versi v${result.version.version} untuk template "${tpl.name}" berhasil diterbitkan.`,
        newVersion: result.version.version,
        ...result
      });
    } catch (err) {
      return next(err);
    }
  }
);

router.patch(
  '/templates/versions/:versionId/validate',
  authorize('ADMIN_SISTEM'),
  async (req, res, next) => {
    try {
      const { versionId } = req.params;
      const isValidated = req.body?.isValidated !== false;
      const { rows } = await query(
        `UPDATE inspection_template_versions
         SET is_validated = $1,
             validated_by = CASE WHEN $1 THEN $2::uuid ELSE NULL END,
             validated_at = CASE WHEN $1 THEN now() ELSE NULL END
         WHERE id = $3
         RETURNING *`,
        [isValidated, req.user.id, versionId]
      );
      if (!rows[0]) throw new AppError(404, 'NOT_FOUND', 'Versi template tidak ditemukan.');
      await recordAudit({
        userId: req.user.id,
        action: 'TEMPLATE_VALIDATE',
        entity: 'inspection_template_versions',
        entityId: versionId,
        summary: { isValidated },
        ip: req.ip
      });
      return res.json({ version: rows[0] });
    } catch (err) {
      return next(err);
    }
  }
);

// Daftar form inspeksi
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
      conds.push(`i.inspector_id = $${params.length}`);
    }
    if (status) {
      params.push(status);
      conds.push(`i.status = $${params.length}`);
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
        `(o.order_no ILIKE $${params.length} OR coalesce(o.po_number, '') ILIKE $${params.length} OR c.name ILIKE $${params.length} OR t.name ILIKE $${params.length} OR coalesce(i.general_data->>'serial_number', '') ILIKE $${params.length} OR coalesce(t.serial_number, '') ILIKE $${params.length} OR u.full_name ILIKE $${params.length})`
      );
    }

    const whereSql = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const countRes = await query(
      `SELECT count(*)::int AS total
       FROM inspections i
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
      `SELECT i.*, o.order_no, o.po_number, o.valid_from, o.valid_until, c.name AS client_name,
              t.name AS object_name, COALESCE(NULLIF(NULLIF(btrim(i.general_data->>'serial_number'), ''), '-'), t.serial_number) AS serial_number,
              oc.code AS category_code, oc.name AS category_name,
              u.full_name AS inspector_name,
              tv.is_validated AS template_is_validated,
              act.inspection_type_code, itype.name AS inspection_type_name,
              act.planned_start_at AS activity_start_at, act.planned_end_at AS activity_end_at,
              act.schedule_status AS activity_schedule_status,
              b.id AS bap_id, b.bap_no, b.status AS bap_status,
              l.id AS lhpp_id, l.lhpp_no, l.status AS lhpp_status
       FROM inspections i
       JOIN orders o ON o.id = i.order_id
       JOIN clients c ON c.id = o.client_id
       JOIN test_objects t ON t.id = i.object_id
       JOIN object_categories oc ON oc.id = t.category_id
       JOIN users u ON u.id = i.inspector_id
       JOIN inspection_template_versions tv ON tv.id = i.template_version_id
       LEFT JOIN inspection_activities act ON act.id = i.activity_id
       LEFT JOIN inspection_types itype ON itype.code = act.inspection_type_code
       LEFT JOIN bap_documents b ON b.inspection_id = i.id
       LEFT JOIN lhpp_documents l ON l.inspection_id = i.id
       ${whereSql}
       ORDER BY i.updated_at DESC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );

    return res.json({ items: rows, page, limit, total: countRes.rows[0].total });
  } catch (err) {
    return next(err);
  }
});

async function seedIdentityPrefillIfEmpty(db, inspectionId, templateVersionId, orderId, objectId, activity) {
  const { rows: existingRes } = await db.query(
    'SELECT count(*)::int AS cnt FROM inspection_results WHERE inspection_id = $1',
    [inspectionId]
  );
  if ((existingRes[0]?.cnt || 0) > 0) return;

  const { rows: ctxRows } = await db.query(
    `SELECT c.name AS client_name, c.address AS client_address,
            cl.name AS location_name, cl.address AS location_address,
            COALESCE(r.name, cl.city) AS location_city,
            CASE p.id WHEN '31' THEN 'DKI Jakarta'
                      WHEN '32' THEN 'Jawa Barat'
                      WHEN '36' THEN 'Banten'
                      ELSE p.name END AS location_province,
            cc.name AS contact_name,
            t.name AS object_name, t.brand, t.model, t.manufacturer, t.serial_number,
            t.manufacture_year, t.capacity, t.capacity_unit, t.install_location, t.previous_permit_no,
            oc.code AS category_code,
            COALESCE(eq.domain_code, oc.code) AS domain_code,
            eq.name AS equipment_type_name,
            COALESCE(act.inspection_type_code, t.inspection_type_code) AS inspection_type_code,
            itype.name AS inspection_type_name,
            act.planned_start_at, act.planned_date
     FROM orders o
     JOIN clients c ON c.id = o.client_id
     LEFT JOIN client_locations cl ON cl.id = o.location_id
     LEFT JOIN indonesia_provinces p ON p.id = cl.province_id
     LEFT JOIN indonesia_regencies r ON r.id = cl.regency_id
     LEFT JOIN client_contacts cc ON cc.id = o.contact_id
     JOIN test_objects t ON t.id = $2
     JOIN object_categories oc ON oc.id = t.category_id
     LEFT JOIN equipment_types eq ON eq.id = COALESCE(t.equipment_name_id, t.equipment_type_id)
     LEFT JOIN inspection_activities act ON act.id = $3
     LEFT JOIN inspection_types itype ON itype.code = COALESCE(act.inspection_type_code, t.inspection_type_code)
     WHERE o.id = $1`,
    [orderId, objectId, activity?.id || null]
  );
  const ctx = ctxRows[0];
  if (!ctx) return;

  const { rows: items } = await db.query(
    'SELECT * FROM inspection_template_items WHERE version_id = $1 ORDER BY seq ASC',
    [templateVersionId]
  );
  const seenAddressRef = { count: 0 };
  for (const item of items) {
    const pre = resolveFactualIdentityPrefill(item, ctx, seenAddressRef);
    if (!pre) continue;
    await db.query(
      `INSERT INTO inspection_results (inspection_id, item_id, number_value, text_value, date_value)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (inspection_id, item_id) DO NOTHING`,
      [inspectionId, item.id, pre.numVal, pre.textVal, pre.dateVal]
    );
  }
}

// Mulai atau ambil form inspeksi untuk order & objek tertentu
router.post('/start', authorize('AHLI_K3', 'INSPECTOR'), validate(startInspectionSchema), async (req, res, next) => {
  try {
    const { templateVersionId } = req.body;
    let { orderId, objectId } = req.body;
    let { activityId } = req.body;

    const inspection = await withTransaction(async (db) => {
      // Urutan kunci sama dengan penjadwalan massal dan persiapan BAP.
      if (activityId) {
        await db.query('SELECT id FROM orders WHERE id = (SELECT order_id FROM inspection_activities WHERE id = $1) FOR UPDATE', [activityId]);
      } else if (orderId && objectId) {
        await db.query('SELECT id FROM orders WHERE id = $1 FOR UPDATE', [orderId]);
        const { rows } = await db.query(
          `SELECT id, status FROM inspection_activities WHERE order_id = $1 AND object_id = $2
           AND status <> 'DIBATALKAN' ORDER BY sequence_no DESC`,
          [orderId, objectId]
        );
        const active = rows.filter(row => row.status !== 'SELESAI');
        if (active.length > 1) {
          throw new AppError(409, 'ACTIVITY_REQUIRED', 'Pilih aktivitas pemeriksaan untuk unit ini.');
        }
        activityId = (active[0] || rows[0])?.id;
      }
      let activity = null;
      let claimedFromTeam = false;
      if (activityId) {
        const { rows: actRows } = await db.query(
          `SELECT ia.*, o.order_no, o.po_number, t.name AS object_name
           FROM inspection_activities ia
           JOIN orders o ON o.id = ia.order_id
           JOIN test_objects t ON t.id = ia.object_id
           WHERE ia.id = $1
           FOR UPDATE OF ia`,
          [activityId]
        );
        activity = actRows[0];
        if (!activity) throw new AppError(404, 'ACTIVITY_NOT_FOUND', 'Aktivitas pemeriksaan tidak ditemukan.');
        if (activity.status === 'DIBATALKAN') {
          throw new AppError(400, 'ACTIVITY_CANCELLED', 'Aktivitas pemeriksaan ini telah dibatalkan.');
        }
        if ((orderId && activity.order_id !== orderId) || (objectId && objectId !== activity.object_id)) {
          throw new AppError(400, 'ACTIVITY_MISMATCH', 'Aktivitas bukan bagian dari Booking yang dipilih.');
        }
        orderId = activity.order_id;
        objectId = activity.object_id;

        if (activity.inspector_id && activity.inspector_id !== req.user.id) {
          const { rows: ownerRows } = await db.query('SELECT full_name FROM users WHERE id = $1', [activity.inspector_id]);
          const ownerName = ownerRows[0]?.full_name || 'Ahli K3 lain';
          throw new AppError(403, 'FORBIDDEN', `Aktivitas ini sedang/sudah ditangani oleh ${ownerName}.`);
        }

        const { rows: teamRows } = await db.query(
          `SELECT 1 FROM inspection_activity_inspectors
           WHERE activity_id = $1 AND inspector_id = $2
           LIMIT 1`,
          [activityId, req.user.id]
        );
        const { rows: anyTeamRows } = await db.query(
          `SELECT 1 FROM inspection_activity_inspectors WHERE activity_id = $1 LIMIT 1`,
          [activityId]
        );
        const { rows: ownAssignment } = await db.query(
          `SELECT 1 FROM assignments
           WHERE order_id = $1 AND inspector_id = $2 AND status IN ('MENUNGGU', 'DITERIMA') LIMIT 1`,
          [orderId, req.user.id]
        );
        if (activity.inspector_id !== req.user.id) {
          if (anyTeamRows[0]) {
            if (!teamRows[0]) {
              throw new AppError(403, 'FORBIDDEN', 'Aktivitas ini tidak ditugaskan kepada Anda.');
            }
            claimedFromTeam = true;
          } else if (!ownAssignment[0] || await hasActivityTeams(db, orderId)) {
            throw new AppError(403, 'FORBIDDEN', 'Aktivitas ini tidak ditugaskan kepada Anda.');
          } else {
            claimedFromTeam = true;
          }
        }
      }

      if (!objectId) {
        throw new AppError(400, 'OBJECT_REQUIRED', 'Unit alat wajib dipilih untuk memulai pemeriksaan.');
      }

      if (!activity) {
        if (await hasActivityTeams(db, orderId)) {
          throw new AppError(403, 'FORBIDDEN', 'Unit ini belum ditugaskan kepada Anda.');
        }
        // Pastikan Ahli K3 ditugaskan ke order ini
        const { rows: asgRows } = await db.query(
          `SELECT * FROM assignments
           WHERE order_id = $1 AND inspector_id = $2 AND status IN ('MENUNGGU', 'DITERIMA')`,
          [orderId, req.user.id]
        );
        if (!asgRows[0]) {
          throw new AppError(
            403,
            'FORBIDDEN',
            'Anda tidak ditugaskan pada order ini untuk melakukan pemeriksaan.'
          );
        }
      }

      const { rows: objRows } = await db.query(
        `SELECT t.*, oo.inspector_id AS unit_inspector_id FROM order_objects oo
         JOIN test_objects t ON t.id = oo.object_id
         WHERE oo.order_id = $1 AND oo.object_id = $2 FOR UPDATE OF oo`,
        [orderId, objectId]
      );
      const obj = objRows[0];
      if (!obj) {
        throw new AppError(400, 'OBJECT_NOT_IN_ORDER', 'Objek uji tidak terdaftar pada order ini.');
      }

      if (['AHLI_K3', 'INSPECTOR'].includes(req.user.role)) {
        const assignedUnitInspector = activity?.inspector_id || obj.unit_inspector_id || null;
        if (assignedUnitInspector && assignedUnitInspector !== req.user.id) {
          throw new AppError(403, 'FORBIDDEN', 'Unit alat ini ditugaskan kepada Ahli K3 lain.');
        }
      }

      let { rows: existing } = activity
        ? await db.query('SELECT * FROM inspections WHERE activity_id = $1', [activityId])
        : await db.query(
            'SELECT * FROM inspections WHERE order_id = $1 AND object_id = $2 AND activity_id IS NULL',
            [orderId, objectId]
          );

      if (activity && !existing[0]) {
        const { rows: orphanRows } = await db.query(
          `SELECT * FROM inspections
           WHERE order_id = $1 AND object_id = $2 AND activity_id IS NULL AND status = 'DRAF'
           ORDER BY created_at DESC LIMIT 1`,
          [orderId, objectId]
        );
        if (orphanRows[0]) {
          const orphan = orphanRows[0];
          if (orphan.inspector_id && orphan.inspector_id !== req.user.id && ['AHLI_K3', 'INSPECTOR'].includes(req.user.role)) {
            throw new AppError(403, 'FORBIDDEN', 'Draf pemeriksaan ini milik Ahli K3 lain.');
          }
          const { rows: adopted } = await db.query(
            `UPDATE inspections
             SET activity_id = $1,
                 inspector_id = COALESCE(inspector_id, $2),
                 inspected_at = COALESCE(inspected_at, now()),
                 updated_at = now()
             WHERE id = $3
             RETURNING *`,
            [activityId, req.user.id, orphan.id]
          );
          existing = adopted;
        }
      }
      if (existing[0]) {
        if (existing[0].status !== 'DRAF') {
          if (existing[0].inspector_id !== req.user.id) {
            throw new AppError(409, 'INSPECTION_ALREADY_SUBMITTED',
              'Pemeriksaan unit ini sudah dikirim oleh Inspector lain. Hubungi Admin Kantor untuk melanjutkan laporan, atau minta Marketing membuat aktivitas baru jika ini pemeriksaan berbeda.');
          }
          return existing[0];
        }
        if (existing[0].inspector_id && existing[0].inspector_id !== req.user.id && ['AHLI_K3', 'INSPECTOR'].includes(req.user.role)) {
          throw new AppError(403, 'FORBIDDEN', 'Draf pemeriksaan ini milik Ahli K3 lain.');
        }
        const initialInspectedAt = activity?.planned_date
          ? toJakartaDateInput(activity.planned_date)
          : null;
        if (!existing[0].inspected_at && initialInspectedAt) {
          const { rows: touched } = await db.query(
            `UPDATE inspections
             SET inspected_at = $2::date::timestamp AT TIME ZONE 'Asia/Jakarta', updated_at = now()
             WHERE id = $1
             RETURNING *`,
            [existing[0].id, initialInspectedAt]
          );
          if (touched[0]) existing[0] = touched[0];
        }
        await seedIdentityPrefillIfEmpty(db, existing[0].id, existing[0].template_version_id, orderId, objectId, activity);
        // Pemeriksaan mungkin sudah dibuat lebih awal saat BAP disiapkan.
        // Memulai pemeriksaan tetap harus menandai aktivitas/unit sedang diperiksa.
        if (activity) {
          await db.query(
            `UPDATE inspection_activities
             SET status = 'SEDANG_DIPERIKSA', inspector_id = COALESCE(inspector_id, $1), updated_at = now()
             WHERE id = $2`,
            [req.user.id, activityId]
          );
          if (claimedFromTeam) {
            await db.query(
              `UPDATE order_objects SET inspector_id = $1, updated_at = now()
               WHERE order_id = $2 AND object_id = $3 AND inspector_id IS NULL`,
              [req.user.id, orderId, objectId]
            );
            const { rows: claimUserRows } = await db.query(
              'SELECT full_name, signer_title, signature_file_id FROM users WHERE id = $1',
              [req.user.id]
            );
            const claimUser = claimUserRows[0];
            if (claimUser) {
              await db.query(
                `UPDATE bap_documents
                 SET inspector_signer_name = $1,
                     inspector_signer_title = $2,
                     inspector_signature_file_id = $3,
                     inspector_signed_at = CASE WHEN $3::uuid IS NOT NULL THEN COALESCE(inspector_signed_at, now()) ELSE NULL END,
                     updated_at = now()
                 WHERE order_id = $4 AND object_id = $5 AND status = 'DRAF'`,
                [claimUser.full_name, claimUser.signer_title || 'Ahli K3 Spesialis', claimUser.signature_file_id || null, orderId, objectId]
              );
            }
          }
          await recordActivityHistory(db, {
            activityId,
            action: 'INSPECTION_STARTED',
            fromStatus: activity.status,
            toStatus: 'SEDANG_DIPERIKSA',
            note: claimedFromTeam ? 'Pemeriksaan lapangan dimulai dan unit diklaim oleh anggota tim' : 'Pemeriksaan lapangan dimulai',
            actorId: req.user.id
          });
        }
        await syncOrderUnitStatus(db, {
          orderId,
          objectId,
          unitStatus: 'SEDANG_DIPERIKSA',
          inspectorId: req.user.id,
          actorId: req.user.id
        });
        await recordAudit(
          {
            userId: req.user.id,
            action: 'INSPECTION_START',
            entity: 'inspections',
            entityId: existing[0].id,
            summary: { orderId, objectId, activityId: activityId || null },
            ip: req.ip
          },
          db
        );
        return existing[0];
      }

      let verId = templateVersionId;
      if (!verId) {
        // Dynamic Resolution: Subtype -> Equipment Name/Type -> Equipment Group -> Name Match -> Category
        const resolvedEqId = obj.equipment_name_id || obj.equipment_type_id || null;
        const { rows: verRows } = await db.query(
          `SELECT tv.id
           FROM inspection_templates t
           JOIN inspection_template_versions tv ON tv.template_id = t.id
           WHERE tv.status = 'AKTIF'
             AND (
               (t.subtype_id IS NOT NULL AND t.subtype_id = $1)
               OR (t.equipment_name_id IS NOT NULL AND t.equipment_name_id = $2)
               OR (t.equipment_type_id IS NOT NULL AND t.equipment_type_id = $2)
               OR (t.equipment_group_id IS NOT NULL AND t.equipment_group_id = $3)
               OR (lower(t.name) LIKE '%' || lower($4) || '%')
               OR (t.category_id = $5)
             )
           ORDER BY
             CASE
               WHEN t.subtype_id IS NOT NULL AND t.subtype_id = $1 THEN 1
               WHEN t.equipment_name_id IS NOT NULL AND t.equipment_name_id = $2 THEN 2
               WHEN t.equipment_type_id IS NOT NULL AND t.equipment_type_id = $2 THEN 3
               WHEN t.equipment_group_id IS NOT NULL AND t.equipment_group_id = $3 THEN 4
               WHEN lower(t.name) LIKE '%' || lower($4) || '%' THEN 5
               ELSE 6
             END ASC,
             tv.version DESC
           LIMIT 1`,
          [
            obj.equipment_subtype_id || null,
            resolvedEqId,
            obj.equipment_group_id || null,
            String(obj.name || '').trim() || '__NONE__',
            obj.category_id
          ]
        );
        if (!verRows[0]) {
          throw new AppError(
            400,
            'TEMPLATE_NOT_FOUND',
            'Belum ada template inspeksi aktif untuk kategori/jenis unit ini.'
          );
        }
        verId = verRows[0].id;
      }

      const plannedDateKey = activity?.planned_date ? toJakartaDateInput(activity.planned_date) : null;
      const { rows: created } = await db.query(
        `INSERT INTO inspections (order_id, object_id, activity_id, template_version_id, inspector_id, status, inspected_at)
         VALUES ($1, $2, $3, $4, $5, 'DRAF', CASE WHEN $6::date IS NOT NULL THEN $6::date::timestamp AT TIME ZONE 'Asia/Jakarta' ELSE NULL END)
         RETURNING *`,
        [orderId, objectId, activityId || null, verId, req.user.id, plannedDateKey]
      );

      await seedIdentityPrefillIfEmpty(db, created[0].id, verId, orderId, objectId, activity);

      if (activity) {
        await db.query(
          `UPDATE inspection_activities
           SET status = 'SEDANG_DIPERIKSA', inspector_id = COALESCE(inspector_id, $1), updated_at = now()
           WHERE id = $2`,
          [req.user.id, activityId]
        );
        if (claimedFromTeam) {
          const { rows: claimUserRows } = await db.query(
            'SELECT full_name, signer_title, signature_file_id FROM users WHERE id = $1',
            [req.user.id]
          );
          const claimUser = claimUserRows[0];
          if (claimUser) {
            await db.query(
              `UPDATE bap_documents
               SET inspector_signer_name = $1,
                   inspector_signer_title = $2,
                   inspector_signature_file_id = $3,
                   inspector_signed_at = CASE WHEN $3::uuid IS NOT NULL THEN COALESCE(inspector_signed_at, now()) ELSE NULL END,
                   updated_at = now()
               WHERE order_id = $4 AND object_id = $5 AND status = 'DRAF'`,
              [claimUser.full_name, claimUser.signer_title || 'Ahli K3 Spesialis', claimUser.signature_file_id || null, orderId, objectId]
            );
          }
        }
        await recordActivityHistory(db, {
          activityId,
          action: 'INSPECTION_STARTED',
          fromStatus: activity.status,
          toStatus: 'SEDANG_DIPERIKSA',
          note: claimedFromTeam ? 'Pemeriksaan lapangan dimulai dan unit diklaim oleh anggota tim' : 'Pemeriksaan lapangan dimulai',
          actorId: req.user.id
        });
      }

      await syncOrderUnitStatus(db, {
        orderId,
        objectId,
        unitStatus: 'SEDANG_DIPERIKSA',
        inspectorId: req.user.id,
        actorId: req.user.id
      });

      // Ubah status order ke SEDANG_DIPERIKSA bila masih DITUGASKAN
      const { rows: ord } = await db.query('SELECT status FROM orders WHERE id = $1', [orderId]);
      if (ord[0]?.status === 'DITUGASKAN') {
        await db.query("UPDATE orders SET status = 'SEDANG_DIPERIKSA', updated_at = now() WHERE id = $1", [orderId]);
        await db.query(
          `INSERT INTO order_status_history (order_id, from_status, to_status, note, changed_by)
           VALUES ($1, 'DITUGASKAN', 'SEDANG_DIPERIKSA', 'Pemeriksaan lapangan dimulai', $2)`,
          [orderId, req.user.id]
        );
      }

      await recordAudit(
        {
          userId: req.user.id,
          action: 'INSPECTION_START',
          entity: 'inspections',
          entityId: created[0].id,
                      summary: { orderId, objectId, activityId: activityId || null },
            ip: req.ip
          },
          db
        );

        return created[0];
      });

    return res.status(201).json({ inspection });
  } catch (err) {
    return next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    const { rows } = await query(
      `SELECT i.*, o.order_no, o.po_number, o.po_date, o.service_type, o.status AS order_status, o.notes AS order_notes,
              c.name AS client_name, c.address AS client_address, c.phone AS client_phone,
              cl.name AS location_name, cl.address AS location_address,
              concat_ws(', ', NULLIF(COALESCE(r.name, cl.city), ''),
                NULLIF(CASE p.id WHEN '31' THEN 'DKI Jakarta'
                                 WHEN '32' THEN 'Jawa Barat'
                                 WHEN '36' THEN 'Banten'
                                 ELSE p.name END, '')) AS location_city,
              cc.name AS contact_name, cc.phone AS contact_phone, cc.email AS contact_email,
              s.start_at AS schedule_start_at, s.end_at AS schedule_end_at, s.notes AS schedule_notes,
              COALESCE(act.inspection_type_code, oo.inspection_type_code, t.inspection_type_code, o.inspection_type_code) AS inspection_type_code, itype.name AS inspection_type_name,
              act.planned_start_at AS activity_start_at, act.planned_end_at AS activity_end_at,
              act.planned_date::text AS activity_date, act.planned_start_time AS activity_start_time,
              act.schedule_status AS activity_schedule_status,
              t.name AS object_name,
              COALESCE(NULLIF(NULLIF(btrim(i.general_data->>'serial_number'), ''), '-'), t.serial_number) AS serial_number,
              t.brand, t.manufacturer, t.model, t.capacity, t.capacity_unit,
              t.manufacture_year, t.install_location, t.previous_permit_no,
              t.equipment_group_id, t.equipment_type_id, t.equipment_name_id, t.equipment_subtype_id,
              t.attributes AS object_attributes,
              COALESCE(eq.domain_code, oc.code) AS domain_code,
              dm.name AS domain_name,
              COALESCE(eg.name, oc.name) AS equipment_group_name,
              eq.name AS equipment_type_name,
              eq.code AS equipment_type_code,
              sub.name AS equipment_subtype_name,
              oc.code AS category_code, oc.name AS category_name,
              COALESCE(eq.attribute_schema, oc.attribute_schema, '[]'::jsonb) AS attribute_schema,
              oc.default_bap_scopes,
              oo.scope_items AS unit_scope_items, oo.unit_status,
              u.full_name AS inspector_name,
              u.signature_file_id AS inspector_saved_sig_file_id,
              u.signature_url AS inspector_saved_sig_url,
              u.signer_title AS inspector_saved_signer_title,
              (SELECT ic.certificate_no FROM inspector_competencies ic
                WHERE ic.inspector_id = i.inspector_id
                ORDER BY ic.valid_until DESC NULLS LAST LIMIT 1) AS inspector_skp_no,
              tv.version AS template_version, tv.is_validated AS template_is_validated,
              it.name AS template_name,
              b.id AS bap_id, b.bap_no, b.status AS bap_status, b.finalized_at AS bap_finalized_at,
              b.scope_items AS bap_scope_items, b.conclusion AS bap_conclusion, b.notes AS bap_notes,
              b.inspection_date AS bap_inspection_date,
              b.inspector_signer_name AS bap_inspector_signer_name,
              b.inspector_signed_at AS bap_inspector_signed_at,
              b.inspector_signature_file_id AS bap_inspector_sig_file_id,
              b.client_signer_name AS bap_client_signer_name,
              b.client_signed_at AS bap_client_signed_at,
              b.client_signature_file_id AS bap_client_sig_file_id,
              l.id AS lhpp_id, l.lhpp_no, l.status AS lhpp_status,
              l.reviewed_by AS lhpp_reviewed_by, l.reviewed_at AS lhpp_reviewed_at,
              l.review_notes AS lhpp_review_notes, l.finalized_at AS lhpp_finalized_at
       FROM inspections i
       JOIN orders o ON o.id = i.order_id
       JOIN clients c ON c.id = o.client_id
       LEFT JOIN client_locations cl ON cl.id = o.location_id
       LEFT JOIN indonesia_provinces p ON p.id = cl.province_id
       LEFT JOIN indonesia_regencies r ON r.id = cl.regency_id
       LEFT JOIN client_contacts cc ON cc.id = o.contact_id
       LEFT JOIN schedules s ON s.order_id = o.id
       LEFT JOIN inspection_activities act ON act.id = i.activity_id
       JOIN test_objects t ON t.id = i.object_id
       LEFT JOIN order_objects oo ON oo.order_id = i.order_id AND oo.object_id = i.object_id
       LEFT JOIN inspection_types itype ON itype.code = COALESCE(act.inspection_type_code, oo.inspection_type_code, t.inspection_type_code, o.inspection_type_code)
       JOIN object_categories oc ON oc.id = t.category_id
       LEFT JOIN equipment_types eq ON eq.id = COALESCE(t.equipment_name_id, t.equipment_type_id)
       LEFT JOIN equipment_types sub ON sub.id = t.equipment_subtype_id
       LEFT JOIN equipment_groups eg ON eg.id = COALESCE(t.equipment_group_id, eq.group_id)
       LEFT JOIN inspection_domains dm ON dm.code = COALESCE(eq.domain_code, oc.code)
       JOIN users u ON u.id = i.inspector_id
       JOIN inspection_template_versions tv ON tv.id = i.template_version_id
       JOIN inspection_templates it ON it.id = tv.template_id
       LEFT JOIN bap_documents b ON b.order_id = i.order_id AND b.object_id = i.object_id
       LEFT JOIN lhpp_documents l ON l.inspection_id = i.id
       WHERE i.id = $1`,
      [id]
    );
    const insp = rows[0];
    if (!insp) throw new AppError(404, 'INSPECTION_NOT_FOUND', 'Data inspeksi tidak ditemukan.');

    if (['AHLI_K3', 'INSPECTOR'].includes(req.user.role) && insp.inspector_id !== req.user.id) {
      throw new AppError(403, 'FORBIDDEN', 'Anda tidak memiliki akses pada form inspeksi ini.');
    }

    const [items, results, findings, docCategories, photos, signatures, revisions] = await Promise.all([
      query(
        'SELECT * FROM inspection_template_items WHERE version_id = $1 ORDER BY seq ASC',
        [insp.template_version_id]
      ),
      query('SELECT * FROM inspection_results WHERE inspection_id = $1', [id]),
      query(
        `SELECT f.*,
                coalesce(
                  (SELECT json_agg(json_build_object(
                    'id', fa.id,
                    'originalName', fa.original_name,
                    'caption', fa.caption,
                    'createdAt', fa.created_at
                  ))
                  FROM file_attachments fa
                  WHERE fa.owner_type = 'INSPECTION_FINDING' AND fa.owner_id = f.id AND fa.deleted_at IS NULL),
                  '[]'::json
                ) AS photos
         FROM inspection_findings f
         WHERE f.inspection_id = $1
         ORDER BY f.created_at ASC`,
        [id]
      ),
      query(
        `SELECT id, inspection_id AS "inspectionId", order_id AS "orderId", object_id AS "objectId",
                activity_id AS "activityId", title, display_order AS "displayOrder",
                created_by AS "createdBy", created_at AS "createdAt", updated_at AS "updatedAt"
         FROM inspection_doc_categories
         WHERE inspection_id = $1 AND deleted_at IS NULL
         ORDER BY display_order ASC, created_at ASC`,
        [id]
      ),
      query(
        `SELECT id, original_name AS "originalName", caption, doc_category AS "docCategory",
                doc_category, doc_category_id AS "docCategoryId", doc_category_id,
                order_id AS "orderId", object_id AS "objectId", activity_id AS "activityId",
                display_order AS "displayOrder", mime_type AS "mimeType",
                storage_key AS "storageKey", created_at AS "createdAt"
         FROM file_attachments
         WHERE owner_type = 'INSPECTION_FINDING' AND owner_id = $1 AND deleted_at IS NULL
         ORDER BY COALESCE(display_order, 0) ASC, created_at ASC`,
        [id]
      ),
      query('SELECT * FROM inspection_signatures WHERE inspection_id = $1', [id]),
      query('SELECT * FROM inspection_revisions WHERE inspection_id = $1 ORDER BY created_at DESC', [id])
    ]);

    return res.json({
      inspection: insp,
      items: items.rows,
      results: results.rows,
      findings: findings.rows,
      docCategories: docCategories.rows,
      photos: photos.rows,
      signatures: signatures.rows,
      revisions: revisions.rows,
      scopeCatalog: BAP_SCOPE_CATALOG
    });
  } catch (err) {
    return next(err);
  }
});

// PRD Section 4.2 Dokumen #3: Lembar Temuan & Rekomendasi K3 (Corrective Action Notice PDF)
router.get('/:id/recommendation-letter.pdf', async (req, res, next) => {
  try {
    const { id } = req.params;
    const { rows } = await query(
      `SELECT i.*,
              c.name AS client_name, c.address AS client_address,
              cl.name AS location_name, cl.address AS location_address,
              t.name AS object_name,
              COALESCE(NULLIF(NULLIF(btrim(i.general_data->>'serial_number'), ''), '-'), t.serial_number) AS serial_number,
              t.capacity, t.capacity_unit, t.install_location,
              oc.name AS category_name, oc.code AS category_code,
              u.full_name AS inspector_name,
              ic.certificate_no AS inspector_skp_no
       FROM inspections i
       JOIN orders o ON o.id = i.order_id
       JOIN clients c ON c.id = o.client_id
       LEFT JOIN client_locations cl ON cl.id = o.location_id
       JOIN test_objects t ON t.id = i.object_id
       JOIN object_categories oc ON oc.id = t.category_id
       JOIN users u ON u.id = i.inspector_id
       LEFT JOIN LATERAL (
         SELECT certificate_no
         FROM inspector_competencies
         WHERE inspector_id = i.inspector_id AND category_id = t.category_id
         ORDER BY valid_until DESC
         LIMIT 1
       ) ic ON TRUE
       WHERE i.id = $1`,
      [id]
    );
    const insp = rows[0];
    if (!insp) throw new AppError(404, 'INSPECTION_NOT_FOUND', 'Data inspeksi tidak ditemukan.');

    if (['AHLI_K3', 'INSPECTOR'].includes(req.user.role) && insp.inspector_id !== req.user.id) {
      throw new AppError(403, 'FORBIDDEN', 'Anda tidak memiliki akses pada form inspeksi ini.');
    }

    const { rows: findings } = await query(
      `SELECT * FROM inspection_findings WHERE inspection_id = $1 ORDER BY created_at ASC`,
      [id]
    );

    const capStr = [insp.capacity, insp.capacity_unit].filter(Boolean).join(' ') || '-';
    const letterNo = `REK-K3/URD/${new Date(insp.inspected_at || insp.created_at).getFullYear()}/${String(insp.id).slice(-4).toUpperCase()}`;

    const buffer = await generateRecommendationLetterPdfBuffer({
      inspection_id: insp.id,
      recommendation_no: letterNo,
      inspection_date: insp.inspected_at || insp.created_at,
      client_name: insp.client_name,
      company_address: insp.location_address || insp.client_address || '-',
      object_name: insp.object_name,
      category_name: insp.category_name,
      serial_number: insp.serial_number,
      capacity: capStr,
      location: insp.install_location || insp.location_name || '-',
      findings: findings.map((f) => ({
        finding: f.description || '-',
        risk_level: f.severity || 'SEDANG',
        recommendation: f.recommendation || '-',
        deadline: '-'
      })),
      conclusion: insp.conclusion || 'PERLU PERBAIKAN SEBELUM OPERASI',
      conclusion_notes: insp.conclusion_notes || '',
      inspector_name: insp.inspector_name,
      inspector_skp_no: insp.inspector_skp_no || 'SKP-K3/URD'
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `inline; filename="rekomendasi-k3-${insp.serial_number || insp.id}.pdf"`
    );
    return res.send(buffer);
  } catch (err) {
    return next(err);
  }
});

async function assertEditableInspection(db, id, user) {
  const { rows } = await db.query('SELECT * FROM inspections WHERE id = $1', [id]);
  const insp = rows[0];
  if (!insp) throw new AppError(404, 'INSPECTION_NOT_FOUND', 'Form inspeksi tidak ditemukan.');

  await assertInspectionOwnership(db, insp, user);

  if (insp.status === 'TERKIRIM') {
    throw new AppError(
      409,
      'INSPECTION_LOCKED',
      'Form inspeksi telah terkirim dan terkunci. Perubahan hanya dapat dilakukan melalui pembukaan revisi tercatat.'
    );
  }

  return insp;
}

async function assertInspectionOwnership(_db, insp, user) {
  if (user.role === 'ADMIN_SISTEM') return;
  if (!['AHLI_K3', 'INSPECTOR'].includes(user.role)) {
    throw new AppError(
      403,
      'FORBIDDEN',
      'Hanya Ahli K3 / Inspector pemeriksa yang ditugaskan yang dapat mengisi form ini.'
    );
  }
  if (insp.inspector_id === user.id) return;

  throw new AppError(
    403,
    'FORBIDDEN',
    'Hanya Ahli K3 / Inspector pemeriksa yang ditugaskan pada unit ini yang dapat mengisi form ini.'
  );
}

// M3-03, M3-04, M3-06: Simpan draf otomatis, progres fase lapangan, & persiapan BAP situasional
router.put('/:id/draft', authorize('AHLI_K3', 'INSPECTOR', 'ADMIN_SISTEM'), validate(saveDraftSchema), async (req, res, next) => {
  try {
    const { id } = req.params;
    const {
      conclusion,
      conclusionNotes,
      results,
      scopeItems,
      inspectionDate,
      prepareBapDraft,
      workPhase
    } = req.body;

    const updatedResult = await withTransaction(async (db) => {
      const insp = await assertEditableInspection(db, id, req.user);

      const { rows: tplItems } = await db.query(
        'SELECT * FROM inspection_template_items WHERE version_id = $1',
        [insp.template_version_id]
      );
      const itemMap = new Map(tplItems.map((i) => [i.id, i]));

      for (const r of results) {
        const meta = itemMap.get(r.itemId);
        if (!meta) continue;
        const inputType = String(meta.input_type || 'CHOICE').toUpperCase();
        let outOfRange = false;
        if (NUMERIC_INPUT_TYPES.has(inputType) && r.numberValue !== null && r.numberValue !== undefined) {
          if (meta.min_value !== null && Number(r.numberValue) < Number(meta.min_value)) {
            outOfRange = true;
          }
          if (meta.max_value !== null && Number(r.numberValue) > Number(meta.max_value)) {
            outOfRange = true;
          }
        }

        const safeChoice =
          CONFORMITY_INPUT_TYPES.has(inputType) && ['SESUAI', 'TIDAK_SESUAI', 'TIDAK_BERLAKU'].includes(r.choiceValue)
            ? r.choiceValue
            : null;
        const safeText =
          r.textValue !== undefined && r.textValue !== null && String(r.textValue) !== ''
            ? String(r.textValue)
            : (!safeChoice && r.choiceValue ? String(r.choiceValue) : null);

        await db.query(
          `INSERT INTO inspection_results
             (inspection_id, item_id, choice_value, number_value, text_value, date_value, note, out_of_range, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,now())
           ON CONFLICT (inspection_id, item_id) DO UPDATE SET
             choice_value = EXCLUDED.choice_value,
             number_value = EXCLUDED.number_value,
             text_value = EXCLUDED.text_value,
             date_value = EXCLUDED.date_value,
             note = EXCLUDED.note,
             out_of_range = EXCLUDED.out_of_range,
             updated_at = now()`,
          [
            id,
            r.itemId,
            safeChoice,
            r.numberValue ?? null,
            safeText,
            r.dateValue || null,
            r.note || null,
            outOfRange
          ]
        );
      }

      // Simpan penyesuaian Data Umum (BAB I) hanya pada record inspeksi ini
      // agar data master alat / PO asli tidak tertimpa secara tidak sengaja.
      await saveGeneralData(db, id, req.body);

      if (Array.isArray(scopeItems) && scopeItems.length > 0) {
        await db.query(
          `UPDATE bap_documents
           SET scope_items = $1::jsonb, updated_at = now()
           WHERE inspection_id = $2 AND status <> 'FINAL'`,
          [JSON.stringify(scopeItems), id]
        );
      }

      const { rows: upd } = await db.query(
        `UPDATE inspections i
         SET conclusion = COALESCE(NULLIF($1, ''), i.conclusion),
             conclusion_notes = COALESCE($2, i.conclusion_notes),
             work_phase = COALESCE($3, i.work_phase),
             updated_at = now()
         FROM test_objects t
         WHERE i.id = $4 AND t.id = i.object_id
         RETURNING i.*, COALESCE(NULLIF(NULLIF(btrim(i.general_data->>'serial_number'), ''), '-'), t.serial_number) AS serial_number`,
        [
          conclusion || null,
          conclusionNotes !== undefined ? conclusionNotes : null,
          workPhase || null,
          id
        ]
      );

      let preparedBap = null;
      if (prepareBapDraft) {
        const { rows: curBapRows } = await db.query(
          'SELECT * FROM bap_documents WHERE inspection_id = $1',
          [id]
        );
        const { rows: sigRows } = await db.query(
          'SELECT * FROM inspection_signatures WHERE inspection_id = $1',
          [id]
        );
        const inspSig = sigRows.find((s) => ['INSPECTOR', 'AHLI_K3'].includes(s.signer_role));
        const clientSig = sigRows.find((s) => ['PERWAKILAN_KLIEN', 'PIC_KLIEN'].includes(s.signer_role));

        const { rows: unitMetaRows } = await db.query(
          `SELECT oc.code AS category_code, oo.scope_items, oc.default_bap_scopes
           FROM order_objects oo
           JOIN test_objects t ON t.id = oo.object_id
           JOIN object_categories oc ON oc.id = t.category_id
           WHERE oo.order_id = $1 AND oo.object_id = $2`,
          [insp.order_id, insp.object_id]
        );
        const unitMeta = unitMetaRows[0] || {};
        const finalScopes =
          Array.isArray(scopeItems) && scopeItems.length
            ? scopeItems
            : Array.isArray(unitMeta.scope_items) && unitMeta.scope_items.length
            ? unitMeta.scope_items
            : Array.isArray(unitMeta.default_bap_scopes) && unitMeta.default_bap_scopes.length
            ? unitMeta.default_bap_scopes
            : ['Pemeriksaan Data & Gambar', 'Pemeriksaan Visual', 'Uji Fungsi'];

        const effectiveConclusion = conclusion || upd[0].conclusion || null;

        if (!curBapRows[0]) {
          const { rows: seqRows } = await db.query("SELECT nextval('bap_no_seq') AS seq");
          const bapNo = await formatDocumentNumber('bap', {
            counter: seqRows[0].seq,
            categoryCode: unitMeta.category_code,
            date: new Date()
          }).catch(() => `BAP/URD/${new Date().getFullYear()}/${String(seqRows[0].seq).padStart(4, '0')}`);

          const { rows: createdBap } = await db.query(
            `INSERT INTO bap_documents
               (bap_no, inspection_id, order_id, object_id, status, inspection_date, scope_items, conclusion, notes,
                inspector_signer_name, inspector_signer_title, inspector_signature_file_id, inspector_signed_at,
                client_signer_name, client_signer_title, client_signature_file_id, client_signed_at, created_by)
             VALUES ($1,$2,$3,$4,'DRAF',COALESCE($5::date, CURRENT_DATE),$6::jsonb,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
             RETURNING *`,
            [
              bapNo,
              id,
              insp.order_id,
              insp.object_id,
              inspectionDate || null,
              JSON.stringify(finalScopes),
              effectiveConclusion,
              conclusionNotes || null,
              inspSig?.signer_name || null,
              inspSig?.signer_title || 'Ahli K3 Pemeriksa',
              inspSig?.file_id || null,
              inspSig?.signed_at || null,
              clientSig?.signer_name || null,
              clientSig?.signer_title || 'Pemilik Alat / Perwakilan Klien',
              clientSig?.file_id || null,
              clientSig?.signed_at || null,
              req.user.id
            ]
          );
          preparedBap = createdBap[0];

          await db.query(
            `INSERT INTO bap_revisions (bap_id, version, action, reason, snapshot, actor_id)
             VALUES ($1, 1, 'PREPARED', 'Draf BAP disiapkan dari fase inspeksi lapangan', $2, $3)`,
            [preparedBap.id, JSON.stringify({ scope_items: finalScopes, conclusion: effectiveConclusion }), req.user.id]
          );
        } else if (curBapRows[0].status !== 'FINAL') {
          const { rows: updatedBap } = await db.query(
            `UPDATE bap_documents
             SET inspection_date = COALESCE($1::date, inspection_date),
                 scope_items = $2::jsonb,
                 conclusion = COALESCE($3, conclusion),
                 notes = COALESCE($4, notes),
                 inspector_signer_name = COALESCE($5, inspector_signer_name),
                 inspector_signer_title = COALESCE($6, inspector_signer_title),
                 inspector_signature_file_id = COALESCE($7, inspector_signature_file_id),
                 inspector_signed_at = COALESCE($8, inspector_signed_at),
                 client_signer_name = COALESCE($9, client_signer_name),
                 client_signer_title = COALESCE($10, client_signer_title),
                 client_signature_file_id = COALESCE($11, client_signature_file_id),
                 client_signed_at = COALESCE($12, client_signed_at),
                 updated_at = now()
             WHERE id = $13
             RETURNING *`,
            [
              inspectionDate || null,
              JSON.stringify(finalScopes),
              effectiveConclusion,
              conclusionNotes !== undefined && conclusionNotes !== '' ? conclusionNotes : null,
              inspSig?.signer_name || null,
              inspSig?.signer_title || null,
              inspSig?.file_id || null,
              inspSig?.signed_at || null,
              clientSig?.signer_name || null,
              clientSig?.signer_title || null,
              clientSig?.file_id || null,
              clientSig?.signed_at || null,
              curBapRows[0].id
            ]
          );
          preparedBap = updatedBap[0];
        } else {
          preparedBap = curBapRows[0];
        }
      }

      return { inspection: upd[0], bap: preparedBap };
    });

    return res.json(updatedResult);
  } catch (err) {
    return next(err);
  }
});

// M3-08: Tambah temuan lapangan (Kritis / Mayor / Minor) beserta rekomendasi
router.post('/:id/findings', authorize('AHLI_K3'), validate(findingSchema), async (req, res, next) => {
  try {
    const { id } = req.params;
    const { itemId, severity, description, recommendation } = req.body;
    const finding = await withTransaction(async (db) => {
      await assertEditableInspection(db, id, req.user);
      const { rows } = await db.query(
        `INSERT INTO inspection_findings (inspection_id, item_id, severity, description, recommendation)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING *`,
        [id, itemId || null, severity, description.trim(), recommendation.trim()]
      );
      return rows[0];
    });
    return res.status(201).json({ finding: { ...finding, photos: [] } });
  } catch (err) {
    return next(err);
  }
});

// M3-05: Unggah bukti foto temuan
router.post(
  '/:id/findings/:findingId/photos',
  authorize('AHLI_K3', 'INSPECTOR', 'ADMIN_SISTEM'),
  imageUploadMiddleware.single('photo'),
  async (req, res, next) => {
    try {
      const { id, findingId } = req.params;
      if (!req.file) throw new AppError(400, 'NO_FILE', 'Foto wajib dipilih.');
      const insp = await withTransaction(async (db) => {
        const curInsp = await assertEditableInspection(db, id, req.user);
        const { rows } = await db.query(
          'SELECT 1 FROM inspection_findings WHERE id = $1 AND inspection_id = $2',
          [findingId, id]
        );
        if (!rows[0]) {
          throw new AppError(404, 'FINDING_NOT_FOUND', 'Temuan tidak ditemukan pada inspeksi ini.');
        }
        return curInsp;
      });
      const saved = await saveUploadedFile({
        buffer: req.file.buffer,
        originalName: req.file.originalname,
        mimeType: req.file.mimetype,
        ownerType: 'INSPECTION_FINDING',
        ownerId: findingId,
        orderId: insp.order_id,
        objectId: insp.object_id,
        activityId: insp.activity_id || null,
        caption: req.body.caption || null,
        uploadedBy: req.user.id
      });
      return res.status(201).json({ photo: saved });
    } catch (err) {
      return next(err);
    }
  }
);

// Pastikan inspeksi belum memiliki LHPP berstatus review/final/terbit sebelum mengubah kategori/foto.
async function assertInspectionNotFinalized(db, inspectionId) {
  const { rows } = await db.query(
    `SELECT status FROM lhpp_documents WHERE inspection_id = $1 ORDER BY created_at DESC LIMIT 1`,
    [inspectionId]
  );
  if (
    rows[0] &&
    (isPublishedLhpp(rows[0].status) ||
      ['MENUNGGU_REVIEW_ADMIN', 'MENUNGGU_PENGESAHAN_AK3'].includes(rows[0].status))
  ) {
    throw new AppError(
      409,
      'LHPP_FINALIZED',
      'Dokumentasi tidak dapat diubah karena LHPP sedang direview, menunggu pengesahan, atau sudah final/terbit.'
    );
  }
}

// CRUD Kategori Dokumentasi Dinamis (Tab Dokumentasi Inspector)
router.post(
  '/:id/doc-categories',
  authorize('AHLI_K3', 'INSPECTOR', 'ADMIN_KANTOR', 'ADMIN_SISTEM'),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const title = String(req.body?.title || '').trim();
      if (!title || title.length > 160) {
        throw new AppError(400, 'INVALID_CATEGORY_TITLE', 'Judul kategori dokumentasi wajib diisi (maks. 160 karakter).');
      }

      const category = await withTransaction(async (db) => {
        const { rows: inspRows } = await db.query('SELECT * FROM inspections WHERE id = $1', [id]);
        if (!inspRows[0]) throw new AppError(404, 'INSPECTION_NOT_FOUND', 'Form inspeksi tidak ditemukan.');
        if (['AHLI_K3', 'INSPECTOR'].includes(req.user.role)) {
          await assertEditableInspection(db, id, req.user);
        }
        await assertInspectionNotFinalized(db, id);

        const insp = inspRows[0];
        const { rows: maxOrderRows } = await db.query(
          `SELECT COALESCE(MAX(display_order), -1) + 1 AS next_order
           FROM inspection_doc_categories
           WHERE inspection_id = $1 AND deleted_at IS NULL`,
          [id]
        );
        const nextOrder = Number(maxOrderRows[0]?.next_order || 0);

        const { rows } = await db.query(
          `INSERT INTO inspection_doc_categories
             (inspection_id, order_id, object_id, activity_id, title, display_order, created_by)
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           RETURNING id, inspection_id AS "inspectionId", order_id AS "orderId", object_id AS "objectId",
                     activity_id AS "activityId", title, display_order AS "displayOrder",
                     created_by AS "createdBy", created_at AS "createdAt", updated_at AS "updatedAt"`,
          [id, insp.order_id, insp.object_id, insp.activity_id || null, title, nextOrder, req.user.id]
        );
        return rows[0];
      });

      return res.status(201).json({ category });
    } catch (err) {
      return next(err);
    }
  }
);

router.patch(
  '/:id/doc-categories/reorder',
  authorize('AHLI_K3', 'INSPECTOR', 'ADMIN_KANTOR', 'ADMIN_SISTEM'),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const orderedIds = Array.isArray(req.body?.orderedIds) ? req.body.orderedIds : [];
      if (orderedIds.length === 0) {
        throw new AppError(400, 'INVALID_REORDER', 'Daftar urutan kategori wajib disertakan.');
      }

      const categories = await withTransaction(async (db) => {
        const { rows: inspRows } = await db.query('SELECT * FROM inspections WHERE id = $1', [id]);
        if (!inspRows[0]) throw new AppError(404, 'INSPECTION_NOT_FOUND', 'Form inspeksi tidak ditemukan.');
        if (['AHLI_K3', 'INSPECTOR'].includes(req.user.role)) {
          await assertEditableInspection(db, id, req.user);
        }
        await assertInspectionNotFinalized(db, id);

        for (let idx = 0; idx < orderedIds.length; idx += 1) {
          await db.query(
            `UPDATE inspection_doc_categories
             SET display_order = $1, updated_at = now()
             WHERE id = $2 AND inspection_id = $3 AND deleted_at IS NULL`,
            [idx, orderedIds[idx], id]
          );
        }
        const { rows } = await db.query(
          `SELECT id, inspection_id AS "inspectionId", order_id AS "orderId", object_id AS "objectId",
                  activity_id AS "activityId", title, display_order AS "displayOrder",
                  created_by AS "createdBy", created_at AS "createdAt", updated_at AS "updatedAt"
           FROM inspection_doc_categories
           WHERE inspection_id = $1 AND deleted_at IS NULL
           ORDER BY display_order ASC, created_at ASC`,
          [id]
        );
        return rows;
      });

      return res.json({ categories });
    } catch (err) {
      return next(err);
    }
  }
);

router.patch(
  '/:id/doc-categories/:categoryId',
  authorize('AHLI_K3', 'INSPECTOR', 'ADMIN_KANTOR', 'ADMIN_SISTEM'),
  async (req, res, next) => {
    try {
      const { id, categoryId } = req.params;
      const title = String(req.body?.title || '').trim();
      if (!title || title.length > 160) {
        throw new AppError(400, 'INVALID_CATEGORY_TITLE', 'Judul kategori dokumentasi wajib diisi (maks. 160 karakter).');
      }

      const category = await withTransaction(async (db) => {
        const { rows: inspRows } = await db.query('SELECT * FROM inspections WHERE id = $1', [id]);
        if (!inspRows[0]) throw new AppError(404, 'INSPECTION_NOT_FOUND', 'Form inspeksi tidak ditemukan.');
        if (['AHLI_K3', 'INSPECTOR'].includes(req.user.role)) {
          await assertEditableInspection(db, id, req.user);
        }
        await assertInspectionNotFinalized(db, id);

        const { rows } = await db.query(
          `UPDATE inspection_doc_categories
           SET title = $1, updated_at = now()
           WHERE id = $2 AND inspection_id = $3 AND deleted_at IS NULL
           RETURNING id, inspection_id AS "inspectionId", order_id AS "orderId", object_id AS "objectId",
                     activity_id AS "activityId", title, display_order AS "displayOrder",
                     created_by AS "createdBy", created_at AS "createdAt", updated_at AS "updatedAt"`,
          [title, categoryId, id]
        );
        if (!rows[0]) throw new AppError(404, 'CATEGORY_NOT_FOUND', 'Kategori dokumentasi tidak ditemukan.');
        return rows[0];
      });

      return res.json({ category });
    } catch (err) {
      return next(err);
    }
  }
);

router.delete(
  '/:id/doc-categories/:categoryId',
  authorize('AHLI_K3', 'INSPECTOR', 'ADMIN_KANTOR', 'ADMIN_SISTEM'),
  async (req, res, next) => {
    try {
      const { id, categoryId } = req.params;
      await withTransaction(async (db) => {
        const { rows: inspRows } = await db.query('SELECT * FROM inspections WHERE id = $1', [id]);
        if (!inspRows[0]) throw new AppError(404, 'INSPECTION_NOT_FOUND', 'Form inspeksi tidak ditemukan.');
        if (['AHLI_K3', 'INSPECTOR'].includes(req.user.role)) {
          await assertEditableInspection(db, id, req.user);
        }
        await assertInspectionNotFinalized(db, id);

        const { rowCount } = await db.query(
          `UPDATE inspection_doc_categories
           SET deleted_at = now(), updated_at = now()
           WHERE id = $1 AND inspection_id = $2 AND deleted_at IS NULL`,
          [categoryId, id]
        );
        if (!rowCount) throw new AppError(404, 'CATEGORY_NOT_FOUND', 'Kategori dokumentasi tidak ditemukan.');

        await db.query(
          `UPDATE file_attachments
           SET deleted_at = now()
           WHERE owner_type = 'INSPECTION_FINDING'
             AND owner_id = $1
             AND doc_category_id = $2
             AND deleted_at IS NULL`,
          [id, categoryId]
        );
      });

      return res.json({ success: true, message: 'Kategori dokumentasi beserta fotonya berhasil dihapus.' });
    } catch (err) {
      return next(err);
    }
  }
);

// M3-05b: Unggah foto dokumentasi hasil riksa uji langsung pada lembar kerja inspeksi
router.post(
  '/:id/photos',
  authorize('AHLI_K3', 'INSPECTOR', 'ADMIN_KANTOR', 'ADMIN_SISTEM'),
  imageUploadMiddleware.single('photo'),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      if (!req.file) throw new AppError(400, 'NO_FILE', 'Foto hasil riksa uji wajib dipilih.');
      const { uploadId } = req.body;
      if (uploadId && Joi.string().guid({ version: 'uuidv4' }).validate(uploadId).error) {
        throw new AppError(400, 'INVALID_UPLOAD_ID', 'Identitas unggahan foto tidak valid.');
      }

      const result = await withTransaction(async (db) => {
        const { rows } = await db.query('SELECT * FROM inspections WHERE id = $1', [id]);
        if (!rows[0]) throw new AppError(404, 'INSPECTION_NOT_FOUND', 'Form inspeksi tidak ditemukan.');
        const insp = rows[0];
        const isInspector = ['AHLI_K3', 'INSPECTOR'].includes(req.user.role);
        if (isInspector) await assertInspectionOwnership(db, insp, req.user);

        if (uploadId) {
          // Serialize retries for the same upload before writing another file.
          await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`${id}:${req.user.id}:${uploadId}`]);
          const { rows: existing } = await db.query(
            `SELECT id, deleted_at FROM file_attachments
             WHERE owner_type = 'INSPECTION_FINDING' AND owner_id = $1 AND uploaded_by = $2 AND client_upload_id = $3`,
            [id, req.user.id, uploadId]
          );
          if (existing[0]) {
            if (existing[0].deleted_at) {
              throw new AppError(409, 'PHOTO_REMOVED', 'Foto unggahan ini sudah dihapus dari inspeksi.');
            }
            return { status: 200, photo: { id: existing[0].id } };
          }
        }
        if (isInspector) await assertEditableInspection(db, id, req.user);
        await assertInspectionNotFinalized(db, id);

        const itemId = req.body?.itemId || null;
        const docCategoryIdRaw = (req.body?.docCategoryId || '').trim();
        let docCategoryId = null;
        if (docCategoryIdRaw) {
          const { rows: catRows } = await db.query(
            `SELECT id FROM inspection_doc_categories
             WHERE id = $1 AND inspection_id = $2 AND deleted_at IS NULL`,
            [docCategoryIdRaw, id]
          );
          if (!catRows[0]) {
            throw new AppError(404, 'CATEGORY_NOT_FOUND', 'Kategori dokumentasi tidak ditemukan pada inspeksi ini.');
          }
          docCategoryId = catRows[0].id;
        }

        // Keterangan foto hanya diambil dari input manual Inspector; jangan pernah membuat keterangan otomatis.
        const resolvedCaption = req.body?.caption !== undefined ? String(req.body.caption).trim() : '';
        let matchedItem = null;
        if (itemId && /^[0-9a-f-]{36}$/i.test(itemId)) {
          const { rows: itemRows } = await db.query(
            'SELECT * FROM inspection_template_items WHERE id = $1 AND version_id = $2',
            [itemId, insp.template_version_id]
          );
          matchedItem = itemRows[0] || null;
        }

        const rawCat = (req.body?.docCategory || req.body?.category || '').trim().toUpperCase();
        const { rows: maxOrderRows } = await db.query(
          `SELECT COALESCE(MAX(display_order), -1) + 1 AS next_order
           FROM file_attachments
           WHERE owner_type = 'INSPECTION_FINDING'
             AND owner_id = $1
             AND ($2::uuid IS NULL OR doc_category_id = $2::uuid)
             AND deleted_at IS NULL`,
          [id, docCategoryId]
        );
        const nextDisplayOrder = Number(maxOrderRows[0]?.next_order || 0);

        const saved = await saveUploadedFile({
          buffer: req.file.buffer,
          originalName: req.file.originalname,
          mimeType: req.file.mimetype,
          ownerType: 'INSPECTION_FINDING',
          ownerId: id,
          caption: resolvedCaption,
          uploadedBy: req.user.id,
          docCategory: rawCat || null,
          docCategoryId,
          orderId: insp.order_id,
          objectId: insp.object_id,
          activityId: insp.activity_id || null,
          displayOrder: nextDisplayOrder,
          clientUploadId: uploadId || null
        }, db);

        if (matchedItem && PHOTO_INPUT_TYPES.has(String(matchedItem.input_type || '').toUpperCase())) {
          await db.query(
            `INSERT INTO inspection_results (inspection_id, item_id, text_value, updated_at)
             VALUES ($1, $2, $3, now())
             ON CONFLICT (inspection_id, item_id) DO UPDATE SET
               text_value = COALESCE(NULLIF(inspection_results.text_value, ''), EXCLUDED.text_value),
               updated_at = now()`,
            [id, matchedItem.id, resolvedCaption || 'Foto Terlampir']
          );
        }

        return { status: 201, photo: saved };
      });
      return res.status(result.status).json({ photo: result.photo });
    } catch (err) {
      return next(err);
    }
  }
);

// M3-05e: Atur ulang urutan foto dalam kategori dokumentasi
router.patch(
  '/:id/photos/reorder',
  authorize('INSPECTOR', 'AHLI_K3', 'ADMIN_KANTOR', 'ADMIN_SISTEM'),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const orderedIds = Array.isArray(req.body?.orderedIds) ? req.body.orderedIds : [];
      if (orderedIds.length === 0) {
        throw new AppError(400, 'INVALID_REORDER', 'Daftar urutan foto wajib disertakan.');
      }

      await withTransaction(async (db) => {
        const { rows: inspRows } = await db.query('SELECT * FROM inspections WHERE id = $1', [id]);
        if (!inspRows[0]) throw new AppError(404, 'INSPECTION_NOT_FOUND', 'Form inspeksi tidak ditemukan.');
        if (['AHLI_K3', 'INSPECTOR'].includes(req.user.role)) {
          await assertEditableInspection(db, id, req.user);
        }
        await assertInspectionNotFinalized(db, id);

        for (let idx = 0; idx < orderedIds.length; idx += 1) {
          await db.query(
            `UPDATE file_attachments
             SET display_order = $1
             WHERE id = $2 AND owner_type = 'INSPECTION_FINDING' AND owner_id = $3 AND deleted_at IS NULL`,
            [idx, orderedIds[idx], id]
          );
        }
      });

      return res.json({ success: true });
    } catch (err) {
      return next(err);
    }
  }
);

// M3-05f: Ganti berkas foto secara in-place (mempertahankan keterangan, kategori, dan urutan)
router.put(
  '/:id/photos/:photoId/replace',
  authorize('INSPECTOR', 'AHLI_K3', 'ADMIN_KANTOR', 'ADMIN_SISTEM'),
  imageUploadMiddleware.single('photo'),
  async (req, res, next) => {
    try {
      const { id, photoId } = req.params;
      if (!req.file) throw new AppError(400, 'NO_FILE', 'Foto pengganti wajib dipilih.');

      const updatedPhoto = await withTransaction(async (db) => {
        const { rows: inspRows } = await db.query('SELECT * FROM inspections WHERE id = $1', [id]);
        if (!inspRows[0]) throw new AppError(404, 'INSPECTION_NOT_FOUND', 'Form inspeksi tidak ditemukan.');
        if (['AHLI_K3', 'INSPECTOR'].includes(req.user.role)) {
          await assertEditableInspection(db, id, req.user);
        }
        await assertInspectionNotFinalized(db, id);

        const { rows: curRows } = await db.query(
          `SELECT * FROM file_attachments
           WHERE id = $1 AND owner_id = $2 AND owner_type = 'INSPECTION_FINDING' AND deleted_at IS NULL`,
          [photoId, id]
        );
        if (!curRows[0]) throw new AppError(404, 'PHOTO_NOT_FOUND', 'Foto tidak ditemukan.');

        validateFileMagicBytes(req.file.buffer, req.file.mimetype);
        const extMap = {
          'image/jpeg': '.jpg',
          'image/png': '.png',
          'image/webp': '.webp'
        };
        const ext = extMap[req.file.mimetype];
        if (!ext) throw new AppError(400, 'INVALID_IMAGE_TYPE', 'Format foto pengganti harus JPG, PNG, atau WEBP.');
        const storageKey = `${Date.now()}-${crypto.randomUUID()}${ext}`;
        const fullPath = resolveAttachmentPath(storageKey);
        fs.mkdirSync(path.dirname(fullPath), { recursive: true });
        fs.writeFileSync(fullPath, req.file.buffer);
        const safeName = path.basename(req.file.originalname || `foto${ext}`).slice(0, 180);

        const { rows: upd } = await db.query(
          `UPDATE file_attachments
           SET original_name = $1,
               mime_type = $2,
               size_bytes = $3,
               storage_key = $4
           WHERE id = $5 AND owner_id = $6 AND owner_type = 'INSPECTION_FINDING' AND deleted_at IS NULL
           RETURNING id, original_name AS "originalName", caption, doc_category AS "docCategory",
                     doc_category, doc_category_id AS "docCategoryId", doc_category_id,
                     order_id AS "orderId", object_id AS "objectId", activity_id AS "activityId",
                     display_order AS "displayOrder", mime_type AS "mimeType",
                     storage_key AS "storageKey", created_at AS "createdAt"`,
          [safeName, req.file.mimetype, req.file.buffer.length, storageKey, photoId, id]
        );
        return upd[0];
      });

      return res.json({ photo: updatedPhoto });
    } catch (err) {
      return next(err);
    }
  }
);

// M3-05d: Perbarui keterangan/bagian foto dokumentasi hasil riksa uji
router.patch(
  '/:id/photos/:photoId',
  authorize('INSPECTOR', 'AHLI_K3', 'ADMIN_KANTOR', 'ADMIN_SISTEM'),
  async (req, res, next) => {
    try {
      const { id, photoId } = req.params;
      if (['AHLI_K3', 'INSPECTOR'].includes(req.user.role)) {
        await assertEditableInspection({ query }, id, req.user);
      }
      await assertInspectionNotFinalized({ query }, id);
      const caption = req.body?.caption !== undefined ? String(req.body.caption).trim() : null;
      const rawCategory = (req.body?.docCategory || req.body?.category || '').trim().toUpperCase();
      const hasCategoryProp = Object.hasOwn(req.body || {}, 'docCategoryId');
      const docCategoryId = hasCategoryProp ? (req.body.docCategoryId || null) : undefined;
      if (docCategoryId) {
        const { rows: catRows } = await query(
          `SELECT id FROM inspection_doc_categories
           WHERE id = $1 AND inspection_id = $2 AND deleted_at IS NULL`,
          [docCategoryId, id]
        );
        if (!catRows[0]) {
          throw new AppError(404, 'CATEGORY_NOT_FOUND', 'Kategori dokumentasi tidak ditemukan pada inspeksi ini.');
        }
      }
      const displayOrder =
        req.body?.displayOrder !== undefined && req.body?.displayOrder !== null && !Number.isNaN(Number(req.body.displayOrder))
          ? Number(req.body.displayOrder)
          : null;
      const docCategory = rawCategory || null;
      if (caption !== null && caption.length > 300) {
        throw new AppError(400, 'INVALID_CAPTION', 'Keterangan foto maksimal 300 karakter.');
      }

      const { rows: updated } = await query(
        `UPDATE file_attachments
         SET caption = COALESCE($1, caption),
             doc_category = COALESCE($2, doc_category),
             doc_category_id = CASE WHEN $7::boolean THEN $3::uuid ELSE doc_category_id END,
             display_order = COALESCE($4, display_order)
         WHERE id = $5 AND owner_id = $6 AND owner_type = 'INSPECTION_FINDING' AND deleted_at IS NULL
         RETURNING id, original_name AS "originalName", caption, doc_category AS "docCategory",
                   doc_category, doc_category_id AS "docCategoryId", doc_category_id,
                   order_id AS "orderId", object_id AS "objectId", activity_id AS "activityId",
                   display_order AS "displayOrder", mime_type AS "mimeType", created_at AS "createdAt"`,
        [caption, docCategory, docCategoryId ?? null, displayOrder, photoId, id, hasCategoryProp]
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

// M3-05c: Hapus foto dokumentasi hasil riksa uji sebelum finalisasi
router.delete(
  '/:id/photos/:photoId',
  authorize('INSPECTOR', 'AHLI_K3', 'ADMIN_KANTOR', 'ADMIN_SISTEM'),
  async (req, res, next) => {
    try {
      const { id, photoId } = req.params;
      const { rows } = await query('SELECT * FROM inspections WHERE id = $1', [id]);
      if (!rows[0]) throw new AppError(404, 'INSPECTION_NOT_FOUND', 'Form inspeksi tidak ditemukan.');
      if (['AHLI_K3', 'INSPECTOR'].includes(req.user.role)) {
        await assertEditableInspection({ query }, id, req.user);
      }
      await assertInspectionNotFinalized({ query }, id);

      const { rowCount } = await query(
        `UPDATE file_attachments
         SET deleted_at = now()
         WHERE id = $1 AND owner_id = $2 AND owner_type = 'INSPECTION_FINDING' AND deleted_at IS NULL`,
        [photoId, id]
      );
      if (!rowCount) {
        throw new AppError(404, 'PHOTO_NOT_FOUND', 'Foto tidak ditemukan atau sudah dihapus.');
      }
      return res.json({ success: true, message: 'Foto dokumentasi berhasil dihapus.' });
    } catch (err) {
      return next(err);
    }
  }
);

// M3-10: Tanda tangan digital Ahli K3 & perwakilan klien di lokasi
router.post(
  '/:id/signatures',
  authorize('AHLI_K3', 'INSPECTOR', 'ADMIN_SISTEM'),
  validate(signatureSchema),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { signerRole: rawSignerRole, signerName, signerTitle, dataUrl, useSavedSignature } = req.body;
      const isInspectorRole = ['AHLI_K3', 'INSPECTOR'].includes(rawSignerRole);
      const signerRole = isInspectorRole ? 'AHLI_K3' : 'PERWAKILAN_KLIEN';

      if (signerRole === 'PERWAKILAN_KLIEN' && !['AHLI_K3', 'INSPECTOR'].includes(req.user.role)) {
        throw new AppError(
          403,
          'PIC_SIGNATURE_INSPECTOR_ONLY',
          'Tanda tangan PIC perusahaan hanya dapat diambil langsung oleh Inspector di lapangan.'
        );
      }

      if (useSavedSignature && !isInspectorRole) {
        throw new AppError(
          400,
          'INVALID_SIGNATURE_MODE',
          'Tanda tangan PIC Perusahaan tidak dapat menggunakan tanda tangan tersimpan akun.'
        );
      }

      const sig = await withTransaction(async (db) => {
        const curInsp = await assertEditableInspection(db, id, req.user);
        let file;
        if (useSavedSignature && !dataUrl) {
          if (['AHLI_K3', 'INSPECTOR'].includes(req.user.role) && curInsp.inspector_id !== req.user.id) {
            throw new AppError(403, 'FORBIDDEN', 'Anda hanya dapat menggunakan tanda tangan tersimpan milik Anda sendiri.');
          }
          const userRes = await db.query(
            'SELECT signature_file_id FROM users WHERE id = $1',
            [curInsp.inspector_id]
          );
          const userSigFileId = userRes.rows[0]?.signature_file_id;
          if (!userSigFileId) {
            throw new AppError(400, 'NO_SAVED_SIGNATURE', 'Inspector belum menyimpan tanda tangan digital di Pengaturan Profil.');
          }
          const fileRes = await db.query(
            'SELECT * FROM file_attachments WHERE id = $1',
            [userSigFileId]
          );
          const userFile = fileRes.rows[0];
          if (!userFile) {
            throw new AppError(404, 'SIGNATURE_FILE_NOT_FOUND', 'Berkas tanda tangan profil tidak ditemukan.');
          }
          const fullPath = resolveAttachmentPath(userFile.storage_key);
          const buffer = fs.readFileSync(fullPath);
          file = await saveUploadedFile(
            {
              buffer,
              originalName: `ttd-${signerRole.toLowerCase()}.png`,
              mimeType: userFile.mime_type || 'image/png',
              ownerType: 'INSPECTION_SIGNATURE',
              ownerId: id,
              uploadedBy: req.user.id
            },
            db
          );
        } else {
          file = await saveDataUrlPng(
            {
              dataUrl,
              ownerType: 'INSPECTION_SIGNATURE',
              ownerId: id,
              originalName: `ttd-${signerRole.toLowerCase()}.png`,
              uploadedBy: req.user.id
            },
            db
          );
        }

        const { rows } = await db.query(
          `INSERT INTO inspection_signatures (inspection_id, signer_role, signer_name, signer_title, file_id)
           VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT (inspection_id, signer_role) DO UPDATE SET
             signer_name = EXCLUDED.signer_name,
             signer_title = EXCLUDED.signer_title,
             file_id = EXCLUDED.file_id,
             signed_at = now()
           RETURNING *`,
          [id, signerRole, signerName.trim(), signerTitle || null, file.id]
        );

        if (signerRole === 'AHLI_K3') {
          await db.query(
            `UPDATE bap_documents
             SET inspector_signer_name = $1, inspector_signer_title = $2, inspector_signature_file_id = $3, inspector_signed_at = now(), updated_at = now()
             WHERE inspection_id = $4 AND status <> 'FINAL'`,
            [signerName.trim(), signerTitle || 'Ahli K3 Pemeriksa', file.id, id]
          );
        } else {
          await db.query(
            `UPDATE bap_documents
             SET client_signer_name = $1, client_signer_title = $2, client_signature_file_id = $3, client_signed_at = now(), updated_at = now()
             WHERE inspection_id = $4 AND status <> 'FINAL'`,
            [signerName.trim(), signerTitle || 'Pemilik Alat / Perwakilan Klien', file.id, id]
          );
        }

        return rows[0];
      });

      return res.status(201).json({ signature: sig });
    } catch (err) {
      return next(err);
    }
  }
);

// M3-09, M3-11, M4-01: Kirim & kunci form inspeksi, lalu buat draf BAP & draf LHPP otomatis
router.post('/:id/submit', authorize('AHLI_K3', 'INSPECTOR', 'ADMIN_SISTEM'), async (req, res, next) => {
  try {
    const { id } = req.params;
    const result = await withTransaction(async (db) => {
      // Periksa apakah formulir inspeksi sudah pernah dikirim sebelumnya (idempotent handling)
      const { rows: existingRows } = await db.query('SELECT * FROM inspections WHERE id = $1', [id]);
      if (!existingRows[0]) {
        throw new AppError(404, 'INSPECTION_NOT_FOUND', 'Form inspeksi tidak ditemukan.');
      }
      await assertInspectionOwnership(db, existingRows[0], req.user);
      if (existingRows[0].status === 'TERKIRIM') {
        const { rows: lhppRows } = await db.query(
          'SELECT * FROM lhpp_documents WHERE inspection_id = $1',
          [id]
        );
        const { rows: bapRows } = await db.query(
          'SELECT * FROM bap_documents WHERE inspection_id = $1',
          [id]
        );
        return {
          inspection: existingRows[0],
          lhpp: lhppRows[0] || null,
          bap: bapRows[0] || null,
          alreadySubmitted: true
        };
      }

      const insp = await assertEditableInspection(db, id, req.user);

      // Fase kerja efektif: pakai fase pada request bila valid, jika tidak fase
      // tersimpan (yang juga dipakai autosave draf) atau lapangan untuk data lama.
      const effectivePhase =
        req.body?.workPhase === 'OFFICE' || req.body?.workPhase === 'FIELD'
          ? req.body.workPhase
          : insp.work_phase || 'FIELD';

      // Simpan kesimpulan dan catatan jika disertakan langsung pada payload kirim
      if (req.body?.conclusion) {
        await db.query(
          `UPDATE inspections
           SET conclusion = $1,
               conclusion_notes = COALESCE($2, conclusion_notes),
               updated_at = now()
           WHERE id = $3`,
          [req.body.conclusion, req.body.conclusionNotes || null, id]
        );
        insp.conclusion = req.body.conclusion;
        if (req.body.conclusionNotes) insp.conclusion_notes = req.body.conclusionNotes;
      }

      // Simpan pembaruan parameter spesifikasi teknis objek uji (Bab II LHPP)
      // Simpan penyesuaian Data Umum (BAB I) hanya pada record inspeksi ini
      // agar data master alat / PO asli tidak tertimpa secara tidak sengaja.
      await saveGeneralData(db, id, req.body);

      const { rows: tplItems } = await db.query(
        'SELECT * FROM inspection_template_items WHERE version_id = $1 ORDER BY seq ASC',
        [insp.template_version_id]
      );
      const itemMap = new Map(tplItems.map((i) => [i.id, i]));
      const itemsBySeq = new Map(tplItems.map((i) => [Number(i.seq), i]));

      // Simpan hasil butir checklist jika disertakan langsung pada payload kirim
      if (Array.isArray(req.body?.results) && req.body.results.length > 0) {
        for (const r of req.body.results) {
          if (!r.itemId) continue;
          const meta = itemMap.get(r.itemId);
          const inputType = String(meta?.input_type || 'CHOICE').toUpperCase();
          const safeChoice =
            CONFORMITY_INPUT_TYPES.has(inputType) && ['SESUAI', 'TIDAK_SESUAI', 'TIDAK_BERLAKU'].includes(r.choiceValue)
              ? r.choiceValue
              : null;
          const safeText =
            r.textValue !== undefined && r.textValue !== null && String(r.textValue) !== ''
              ? String(r.textValue)
              : (!safeChoice && r.choiceValue ? String(r.choiceValue) : null);

          await db.query(
            `INSERT INTO inspection_results
               (inspection_id, item_id, choice_value, number_value, text_value, date_value, note)
             VALUES ($1, $2, $3, $4, $5, $6, $7)
             ON CONFLICT (inspection_id, item_id) DO UPDATE SET
               choice_value = EXCLUDED.choice_value,
               number_value = EXCLUDED.number_value,
               text_value = EXCLUDED.text_value,
               date_value = EXCLUDED.date_value,
               note = EXCLUDED.note,
               updated_at = now()`,
            [
              id,
              r.itemId,
              safeChoice,
              r.numberValue !== null && r.numberValue !== undefined && r.numberValue !== '' ? Number(r.numberValue) : null,
              safeText,
              r.dateValue || null,
              r.note || null
            ]
          );
        }
      }

      // Alur kerja lapangan baru: Inspector hanya menyelesaikan Data Umum, Dokumentasi (BAB VIII),
      // dan Tanda Tangan Inspector di aplikasi, lalu melengkapi BAB II-VII di dokumen Word (kantor).
      const explicitFieldHandoff =
        (Boolean(req.body?.fieldOnly) || Boolean(req.body?.handoffToWord)) &&
        effectivePhase === 'FIELD';
      const isWordHandoff =
        explicitFieldHandoff || (effectivePhase === 'FIELD' && !insp.conclusion);

      if (!isWordHandoff && !insp.conclusion) {
        throw new AppError(
          400,
          'CONCLUSION_REQUIRED',
          'Kesimpulan akhir pemeriksaan wajib dipilih sebelum mengirim form.'
        );
      }

      const [{ rows: curResults }, { rows: curPhotos }] = await Promise.all([
        db.query('SELECT * FROM inspection_results WHERE inspection_id = $1', [id]),
        db.query(
          `SELECT id, caption, doc_category, original_name FROM file_attachments
           WHERE owner_type = 'INSPECTION_FINDING' AND owner_id = $1 AND deleted_at IS NULL`,
          [id]
        )
      ]);
      const resMap = new Map(curResults.map((r) => [r.item_id, r]));

      if (!isWordHandoff) {
        for (const reqItem of tplItems.filter((it) => it.is_required)) {
          if (!isConditionalItemActive(reqItem, itemsBySeq, resMap)) continue;
          const val = resMap.get(reqItem.id);
          let filled = isResultFilled(reqItem, val);
          if (!filled && PHOTO_INPUT_TYPES.has(String(reqItem.input_type || '').toUpperCase())) {
            const cleanLabel = String(reqItem.label || '').toLowerCase();
            const numToken = cleanLabel.match(/^(\d+\.\d+)/)?.[1];
            filled = curPhotos.some((p) => {
              const cap = String(p.caption || '').toLowerCase();
              return (cleanLabel && cap.includes(cleanLabel)) || (numToken && cap.includes(numToken));
            });
          }
          if (!filled) {
            throw new AppError(
              400,
              'INCOMPLETE_FORM',
              `Butir wajib "${reqItem.label}" belum diisi.`
            );
          }
        }
      }

      let { rows: sigRows } = await db.query(
        'SELECT * FROM inspection_signatures WHERE inspection_id = $1',
        [id]
      );
      let hasInspectorSignature = sigRows.some((s) => ['INSPECTOR', 'AHLI_K3'].includes(s.signer_role));

      // Jika Inspector belum menyimpan TTD pada inspeksi ini, otomatis ambil tanda tangan tersimpan dari profilnya
      // (tanpa memaksa tab TTD tambahan dan tanpa memfabrikasi TTD jika belum diatur di Profil).
      if (!hasInspectorSignature && (req.body?.useSavedSignature || isWordHandoff)) {
        const { rows: userSigRows } = await db.query(
          `SELECT u.full_name, u.signer_title, u.signature_file_id, fa.storage_key, fa.mime_type
           FROM users u
           LEFT JOIN file_attachments fa ON fa.id = u.signature_file_id AND fa.deleted_at IS NULL
           WHERE u.id = $1`,
          [insp.inspector_id || req.user.id]
        );
        const uSig = userSigRows[0];
        if (uSig?.signature_file_id && uSig?.storage_key) {
          const fullPath = resolveAttachmentPath(uSig.storage_key);
          if (fs.existsSync(fullPath)) {
            const buffer = fs.readFileSync(fullPath);
            const copiedFile = await saveUploadedFile(
              {
                buffer,
                originalName: 'ttd-ahli_k3.png',
                mimeType: uSig.mime_type || 'image/png',
                ownerType: 'INSPECTION_SIGNATURE',
                ownerId: id,
                uploadedBy: req.user.id
              },
              db
            );
            await db.query(
              `INSERT INTO inspection_signatures (inspection_id, signer_role, signer_name, signer_title, file_id)
               VALUES ($1, 'AHLI_K3', $2, $3, $4)
               ON CONFLICT (inspection_id, signer_role) DO UPDATE SET
                 signer_name = EXCLUDED.signer_name,
                 signer_title = EXCLUDED.signer_title,
                 file_id = EXCLUDED.file_id,
                 signed_at = now()`,
              [id, uSig.full_name || req.user.fullName, uSig.signer_title || 'Ahli K3 Spesialis', copiedFile.id]
            );
            const refreshed = await db.query('SELECT * FROM inspection_signatures WHERE inspection_id = $1', [id]);
            sigRows = refreshed.rows;
            hasInspectorSignature = true;
          }
        }
      }

      const hasClientSignature = sigRows.some((s) => ['PERWAKILAN_KLIEN', 'PIC_KLIEN'].includes(s.signer_role));
      if (isWordHandoff) {
        if (!hasInspectorSignature) {
          throw new AppError(
            400,
            'SIGNATURES_REQUIRED',
            'Tanda tangan tersimpan Inspector belum diatur di Pengaturan Profil. Silakan atur tanda tangan di menu Pengaturan > Profil sebelum menyelesaikan dokumentasi lapangan.'
          );
        }
      } else if (!hasInspectorSignature || !hasClientSignature) {
        throw new AppError(
          400,
          'SIGNATURES_REQUIRED',
          'Tanda tangan Ahli K3 dan perwakilan klien wajib tersimpan sebelum pemeriksaan dikirim.'
        );
      }

      const { rows: lockedRows } = await db.query(
        `UPDATE inspections
         SET status = 'TERKIRIM',
             inspected_at = COALESCE(inspected_at, now()),
             submitted_at = now(),
             field_completed_at = COALESCE(field_completed_at, now()),
             work_phase = $2,
             word_handoff_at = CASE WHEN $3 THEN now() ELSE word_handoff_at END,
             updated_at = now()
         WHERE id = $1
         RETURNING *`,
        [id, effectivePhase, isWordHandoff]
      );

      // Ambil ruang lingkup BAP dari order_objects atau default kategori objek
      const { rows: scopeRows } = await db.query(
        `SELECT oo.scope_items, oc.default_bap_scopes
         FROM order_objects oo
         JOIN test_objects t ON t.id = oo.object_id
         JOIN object_categories oc ON oc.id = t.category_id
         WHERE oo.order_id = $1 AND oo.object_id = $2`,
        [insp.order_id, insp.object_id]
      );
      const customScopes = Array.isArray(req.body?.scopeItems) && req.body.scopeItems.length > 0
        ? req.body.scopeItems
        : null;
      const unitScopes = customScopes
        ? customScopes
        : Array.isArray(scopeRows[0]?.scope_items) && scopeRows[0].scope_items.length
        ? scopeRows[0].scope_items
        : Array.isArray(scopeRows[0]?.default_bap_scopes)
        ? scopeRows[0].default_bap_scopes
        : ['Pemeriksaan Data & Gambar', 'Pemeriksaan Visual', 'Uji Fungsi'];

      const checklistFindingNotes = tplItems
        .filter((it) => /temuan|finding/i.test(`${it.section || ''} ${it.label || ''}`) && it.input_type === 'LONG_TEXT')
        .map((it) => resMap.get(it.id)?.text_value)
        .filter(Boolean);
      const checklistRecNotes = tplItems
        .filter((it) => /rekomendasi/i.test(it.label || '') && ['TEXT', 'LONG_TEXT'].includes(String(it.input_type || '').toUpperCase()))
        .map((it) => resMap.get(it.id)?.text_value)
        .filter(Boolean);

      const { rows: findings } = await db.query(
        'SELECT severity, description, recommendation FROM inspection_findings WHERE inspection_id = $1',
        [id]
      );
      const findingsSummary = findings.length
        ? findings.map((f, idx) => `${idx + 1}. [${f.severity}] ${f.description} (Rekomendasi: ${f.recommendation})`).join('\n')
        : checklistFindingNotes.join('\n');
      const bapNotes = [lockedRows[0].conclusion_notes, findingsSummary].filter(Boolean).join('\n\n') ||
        'Pemeriksaan dan pengujian di lapangan telah dilaksanakan sesuai prosedur K3.';

      // M4-01: Pada alur kerja lapangan baru (isWordHandoff), LHPP dibuat sebagai DRAF
      // (belum SIAP_PREVIEW / selesai teknis) agar Inspector dapat mengunduh dokumen Word 8 bab,
      // melengkapi BAB II-VII di kantor, lalu mengunggah dan mengajukan ke Admin Kantor.
      const autoRecommendations = findings.length
        ? findings.map((f, idx) => `${idx + 1}. [${f.severity}] ${f.recommendation}`).join('\n')
        : checklistRecNotes.join('\n') || null;
      const autoTechnicalNotes =
        lockedRows[0].conclusion_notes ||
        checklistFindingNotes.join('\n') ||
        null;
      const oneYearLater = new Date(Date.now() + 365 * 86400 * 1000).toISOString().slice(0, 10);
      const validUntilDate = req.body?.recommendedValidUntil || oneYearLater;
      const initialLhppStatus = isWordHandoff ? 'DRAF' : 'SIAP_PREVIEW';

      const { rows: lhppRows } = await db.query(
        `INSERT INTO lhpp_documents
           (inspection_id, status, method_summary, technical_notes, recommendations, recommended_valid_until, prepared_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (inspection_id) DO UPDATE SET
           status = CASE WHEN lhpp_documents.status IN (${publishedLhppSql}) THEN lhpp_documents.status ELSE EXCLUDED.status END,
           technical_notes = COALESCE(NULLIF(lhpp_documents.technical_notes, ''), EXCLUDED.technical_notes),
           recommendations = COALESCE(NULLIF(lhpp_documents.recommendations, ''), EXCLUDED.recommendations),
           recommended_valid_until = COALESCE(lhpp_documents.recommended_valid_until, EXCLUDED.recommended_valid_until),
           updated_at = now()
         RETURNING *`,
        [
          id,
          initialLhppStatus,
          `Ruang lingkup pemeriksaan: ${unitScopes.join(', ')}.`,
          autoTechnicalNotes,
          autoRecommendations,
          validUntilDate,
          req.user.id
        ]
      );

      // Simpan tanggal pemeriksaan berikutnya pada test_objects untuk riwayat & pengingat
      await db.query(
        `UPDATE test_objects
         SET next_inspection_date = COALESCE(next_inspection_date, $1::date),
             updated_at = now()
         WHERE id = $2`,
        [validUntilDate, insp.object_id]
      );

      // Jika BAP sudah disiapkan pada fase lapangan, sinkronkan tautan LHPP dan kesimpulan teknis tanpa menimpa tanda tangan atau statusnya
      let bapResult;
      if (req.body?.autoFinalizeBap || req.body?.autoFinalizeLhpp) {
        throw new AppError(409, 'DOCUMENT_REVIEW_REQUIRED', 'Gunakan alur pengesahan masing-masing dokumen.');
      }
      {
        const { rows: syncedBapRows } = await db.query(
          `UPDATE bap_documents
           SET lhpp_id = COALESCE(lhpp_id, $1),
               scope_items = $2::jsonb,
               conclusion = $3,
               notes = COALESCE(NULLIF(notes, ''), $4),
               updated_at = now()
           WHERE inspection_id = $5 AND status IN ('DRAF', 'MENUNGGU_TANDA_TANGAN', 'REVISI')
           RETURNING *`,
          [lhppRows[0].id, JSON.stringify(unitScopes), lockedRows[0].conclusion, bapNotes, id]
        );
        bapResult = syncedBapRows[0] || null;
      }
      await syncOrderUnitStatus(db, {
        orderId: insp.order_id,
        objectId: insp.object_id,
        unitStatus: isWordHandoff ? 'LHPP_DRAF' : 'LHPP_SIAP_PREVIEW',
        inspectorId: req.user.id,
        actorId: req.user.id
      });

      await db.query(
        "UPDATE orders SET status = 'MENUNGGU_DOKUMEN', updated_at = now() WHERE id = $1 AND status IN ('DITUGASKAN','SEDANG_DIPERIKSA')",
        [insp.order_id]
      );

      await recordAudit(
        {
          userId: req.user.id,
          action: 'INSPECTION_SUBMIT',
          entity: 'inspections',
          entityId: id,
          summary: {
            conclusion: lockedRows[0].conclusion,
            lhppId: lhppRows[0].id,
            bapId: bapResult?.id || null
          },
          ip: req.ip
        },
        db
      );

      return { inspection: lockedRows[0], lhpp: lhppRows[0], bap: bapResult };
    });

    return res.json(result);
  } catch (err) {
    return next(err);
  }
});

// M3-11: Pembukaan kunci form melalui revisi tercatat
router.post(
  '/:id/reopen',
  authorize('ADMIN_SISTEM', 'ADMIN_KANTOR', 'AHLI_K3', 'INSPECTOR'),
  validate(reopenSchema),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { reason, targetSection } = req.body;
      const cleanSection = targetSection ? String(targetSection).trim() : '';
      const formattedReason = cleanSection
        ? `[Bagian: ${cleanSection}] ${reason.trim()}`
        : reason.trim();

      const reopened = await withTransaction(async (db) => {
        const { rows } = await db.query(
          `SELECT i.*, t.name AS object_name, o.order_no
           FROM inspections i
           JOIN test_objects t ON t.id = i.object_id
           JOIN orders o ON o.id = i.order_id
           WHERE i.id = $1
           FOR UPDATE OF i`,
          [id]
        );
        const insp = rows[0];
        if (!insp) throw new AppError(404, 'INSPECTION_NOT_FOUND', 'Inspeksi tidak ditemukan.');
        if (['AHLI_K3', 'INSPECTOR'].includes(req.user.role) && insp.inspector_id !== req.user.id) {
          throw new AppError(403, 'FORBIDDEN', 'Akses ditolak.');
        }
        if (insp.status !== 'TERKIRIM') {
          throw new AppError(400, 'NOT_LOCKED', 'Form masih berstatus DRAF.');
        }

        const { rows: lhpp } = await db.query(
          'SELECT id, status FROM lhpp_documents WHERE inspection_id = $1 FOR UPDATE',
          [id]
        );
        if (isPublishedLhpp(lhpp[0]?.status)) {
          throw new AppError(
            409,
            'LHPP_ALREADY_PUBLISHED',
            'LHPP telah terbit dan terkunci permanen. Form tidak dapat dibuka kembali.'
          );
        }

        const { rows: curResults } = await db.query(
          'SELECT * FROM inspection_results WHERE inspection_id = $1',
          [id]
        );
        const nextRev = insp.revision_no + 1;

        await db.query(
          `INSERT INTO inspection_revisions (inspection_id, revision_no, reason, snapshot, opened_by)
           VALUES ($1, $2, $3, $4, $5)`,
          [
            id,
            nextRev,
            formattedReason,
            { inspection: insp, results: curResults, targetSection: cleanSection || null },
            req.user.id
          ]
        );

        const { rows: upd } = await db.query(
          `UPDATE inspections
           SET status = 'DRAF', revision_no = $1, updated_at = now()
           WHERE id = $2
           RETURNING *`,
          [nextRev, id]
        );

        // Jika terdapat draf LHPP yang belum final, kembalikan statusnya ke DIKEMBALIKAN dengan catatan revisi
        if (lhpp[0]) {
          await db.query(
            `UPDATE lhpp_documents
             SET status = 'DIKEMBALIKAN',
                 review_notes = $1,
                 reviewed_by = $2,
                 reviewed_at = now(),
                 updated_at = now()
             WHERE id = $3`,
            [formattedReason, req.user.id, lhpp[0].id]
          );
        }

        // Sinkronisasi status pada level unit terkait saja tanpa memblokir unit lain di PO yang sama
        await syncOrderUnitStatus(db, {
          orderId: insp.order_id,
          objectId: insp.object_id,
          unitStatus: 'PERLU_REVISI',
          actorId: req.user.id
        });

        if (insp.inspector_id && insp.inspector_id !== req.user.id) {
          await createNotification(
            {
              userId: insp.inspector_id,
              type: 'INSPECTION_REVISION_REQUESTED',
              title: `Revisi Inspeksi: ${insp.object_name}`,
              body: `Catatan revisi (${insp.order_no}): ${formattedReason}`,
              link: `/app/dashboard?inspectionId=${id}`
            },
            db
          );
        }

        await recordAudit(
          {
            userId: req.user.id,
            action: 'INSPECTION_REOPEN_REVISION',
            entity: 'inspections',
            entityId: id,
            summary: { revisionNo: nextRev, reason: formattedReason, targetSection: cleanSection || null },
            ip: req.ip
          },
          db
        );
        return upd[0];
      });

      return res.json({ inspection: reopened });
    } catch (err) {
      return next(err);
    }
  }
);

async function resolveInspectionBapContextForRead(db, inspectionId, currentUser) {
  const { rows: inspRows } = await db.query(
    `SELECT id, order_id, object_id, inspector_id FROM inspections WHERE id = $1`,
    [inspectionId]
  );
  const insp = inspRows[0];
  if (!insp) throw new AppError(404, 'INSPECTION_NOT_FOUND', 'Form inspeksi tidak ditemukan.');

  if (['AHLI_K3', 'INSPECTOR'].includes(currentUser?.role)) {
    await assertInspectionOwnership(db, insp, currentUser);
  } else if (!['ADMIN_SISTEM', 'ADMIN_KANTOR', 'MARKETING', 'PIMPINAN', 'MANAGER'].includes(currentUser?.role)) {
    throw new AppError(403, 'FORBIDDEN', 'Anda tidak memiliki akses ke dokumen BAP ini.');
  }

  const { rows: curBap } = await db.query(
    `SELECT id FROM bap_documents
     WHERE inspection_id = $1 OR (order_id = $2 AND object_id = $3)
     ORDER BY CASE WHEN inspection_id = $1 THEN 0 ELSE 1 END, created_at DESC
     LIMIT 1`,
    [inspectionId, insp.order_id, insp.object_id]
  );
  if (!curBap[0]) {
    throw new AppError(404, 'BAP_NOT_FOUND', 'Dokumen BAP belum tersedia untuk unit pemeriksaan ini.');
  }
  const bap = await fetchFullBapContext(db, curBap[0].id);
  if (bap && !(await canAccessBap(db, bap, currentUser))) {
    throw new AppError(403, 'FORBIDDEN', 'BAP ini milik Inspector lain.');
  }
  return bap;
}

// M3-15: Unduh Pratinjau / File BAP PDF langsung dari form inspeksi (read-only, tanpa side-effect insert)
router.get('/:id/bap/pdf', async (req, res, next) => {
  try {
    const bap = await resolveInspectionBapContextForRead({ query }, req.params.id, req.user);
    if (!bap) throw new AppError(404, 'BAP_NOT_FOUND', 'Dokumen BAP tidak ditemukan.');
    const pdfBuf = await generateBapPdfBuffer(bap);
    const filename = documentFilename('BAP', bap, 'pdf');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
    return res.send(pdfBuf);
  } catch (err) {
    return next(err);
  }
});

// M3-16: Unduh File BAP DOCX langsung dari form inspeksi (read-only, tanpa side-effect insert)
router.get('/:id/bap/docx', async (req, res, next) => {
  try {
    const bap = await resolveInspectionBapContextForRead({ query }, req.params.id, req.user);
    if (!bap) throw new AppError(404, 'BAP_NOT_FOUND', 'Dokumen BAP tidak ditemukan.');
    const docxBuf = await generateBapDocxBuffer(bap);
    const filename = documentFilename('BAP', bap, 'docx');
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.send(docxBuf);
  } catch (err) {
    return next(err);
  }
});

// Konteks data LHPP dari dokumen LHPP tersimpan, atau fallback ke data inspeksi
// terstruktur (general_data + inspection_results + lampiran + tanda tangan) selama dokumen resmi belum dibuat.
async function resolveInspectionLhppContext(inspectionId, user = null) {
  const { rows: inspCheck } = await query('SELECT * FROM inspections WHERE id = $1', [inspectionId]);
  if (!inspCheck[0]) throw new AppError(404, 'INSPECTION_NOT_FOUND', 'Inspeksi tidak ditemukan.');
  if (user && ['AHLI_K3', 'INSPECTOR'].includes(user.role)) {
    await assertInspectionOwnership({ query }, inspCheck[0], user);
  }

  const { rows: lhppRows } = await query(
    'SELECT id FROM lhpp_documents WHERE inspection_id = $1 ORDER BY created_at DESC LIMIT 1',
    [inspectionId]
  );
  if (lhppRows[0]) {
    const lhpp = await fetchFullLhppContext({ query }, lhppRows[0].id);
    if (lhpp && user && !(await canAccessLhpp({ query }, lhpp, user))) {
      throw new AppError(403, 'FORBIDDEN', 'Anda tidak memiliki akses ke LHPP ini.');
    }
    return lhpp;
  }

  const detailRes = await query(
    `SELECT i.*, o.order_no, o.po_number, o.po_date, o.service_type,
            c.name AS client_name, c.address AS client_address,
            cl.name AS location_name, cl.address AS location_address,
            cc.name AS contact_name,
            COALESCE(act.inspection_type_code, oo.inspection_type_code, t.inspection_type_code, o.inspection_type_code) AS inspection_type_code, itype.name AS inspection_type_name,
            t.name AS object_name, t.brand, t.manufacturer, t.model,
            COALESCE(NULLIF(NULLIF(btrim(i.general_data->>'serial_number'), ''), '-'), t.serial_number) AS serial_number,
            t.manufacture_year, t.capacity, t.capacity_unit, t.install_location,
            t.previous_permit_no, t.attributes AS object_attributes,
            COALESCE(eq.domain_code, oc.code) AS domain_code,
            dm.name AS domain_name,
            eq.name AS equipment_type_name, eq.code AS equipment_type_code,
            sub.name AS equipment_subtype_name, sub.code AS equipment_subtype_code,
            oc.name AS category_name, oc.code AS category_code,
            u.full_name AS inspector_name,
            u.signature_file_id AS inspector_saved_sig_file_id,
            u.signer_title AS inspector_saved_signer_title,
            u_fa.storage_key AS inspector_saved_sig_storage_key,
            (SELECT ic.certificate_no FROM inspector_competencies ic
              WHERE ic.inspector_id = i.inspector_id
              ORDER BY ic.valid_until DESC NULLS LAST LIMIT 1) AS inspector_skp_no
     FROM inspections i
     JOIN orders o ON o.id = i.order_id
     JOIN clients c ON c.id = o.client_id
     LEFT JOIN client_locations cl ON cl.id = o.location_id
     LEFT JOIN client_contacts cc ON cc.id = o.contact_id
     LEFT JOIN inspection_activities act ON act.id = i.activity_id
     JOIN test_objects t ON t.id = i.object_id
     LEFT JOIN order_objects oo ON oo.order_id = i.order_id AND oo.object_id = i.object_id
     LEFT JOIN inspection_types itype ON itype.code = COALESCE(act.inspection_type_code, oo.inspection_type_code, t.inspection_type_code, o.inspection_type_code)
     JOIN object_categories oc ON oc.id = t.category_id
     LEFT JOIN equipment_types eq ON eq.id = COALESCE(t.equipment_name_id, t.equipment_type_id)
     LEFT JOIN equipment_types sub ON sub.id = t.equipment_subtype_id
     LEFT JOIN inspection_domains dm ON dm.code = COALESCE(eq.domain_code, oc.code)
     LEFT JOIN users u ON u.id = i.inspector_id
     LEFT JOIN file_attachments u_fa ON u_fa.id = u.signature_file_id AND u_fa.deleted_at IS NULL
     WHERE i.id = $1`,
    [inspectionId]
  );
  if (!detailRes.rows[0]) throw new AppError(404, 'INSPECTION_NOT_FOUND', 'Inspeksi tidak ditemukan.');
  const insp = detailRes.rows[0];
  const [{ rows: resRows }, { rows: docCatRows }, { rows: photoRows }, { rows: sigRows }] = await Promise.all([
    query(
      `SELECT r.*, it.seq, it.label, it.section, it.input_type, it.unit
       FROM inspection_results r
       JOIN inspection_template_items it ON it.id = r.item_id
       WHERE r.inspection_id = $1
       ORDER BY it.seq ASC`,
      [inspectionId]
    ),
    query(
      `SELECT id, inspection_id AS "inspectionId", order_id AS "orderId", object_id AS "objectId",
              activity_id AS "activityId", title, display_order AS "displayOrder",
              created_by AS "createdBy", created_at AS "createdAt"
       FROM inspection_doc_categories
       WHERE inspection_id = $1 AND deleted_at IS NULL
       ORDER BY display_order ASC, created_at ASC`,
      [inspectionId]
    ),
    query(
      `SELECT id, original_name AS "originalName", caption, doc_category, doc_category AS "docCategory",
              doc_category_id, doc_category_id AS "docCategoryId",
              order_id AS "orderId", object_id AS "objectId", activity_id AS "activityId",
              display_order, display_order AS "displayOrder", mime_type AS "mimeType",
              size_bytes AS "sizeBytes", storage_key, storage_key AS "storageKey", created_at AS "createdAt"
       FROM file_attachments
       WHERE owner_type = 'INSPECTION_FINDING' AND owner_id = $1 AND deleted_at IS NULL
       ORDER BY COALESCE(display_order, 0) ASC, created_at ASC`,
      [inspectionId]
    ),
    query(
      `SELECT s.*, fa.storage_key AS sig_storage_key
       FROM inspection_signatures s
       LEFT JOIN file_attachments fa ON fa.id = s.file_id AND fa.deleted_at IS NULL
       WHERE s.inspection_id = $1`,
      [inspectionId]
    )
  ]);

  const gd = insp.general_data && typeof insp.general_data === 'object' ? insp.general_data : {};
  const mergedAttributes = {
    ...(insp.object_attributes && typeof insp.object_attributes === 'object' ? insp.object_attributes : {}),
    ...gd
  };

  const inspSigRow = sigRows.find((s) => ['INSPECTOR', 'AHLI_K3'].includes(s.signer_role));
  const effectiveInspSigFileId = inspSigRow?.file_id || insp.inspector_saved_sig_file_id || null;
  const effectiveInspSigStorageKey =
    inspSigRow?.sig_storage_key || (!inspSigRow?.file_id ? insp.inspector_saved_sig_storage_key : null) || null;

  return {
    ...insp,
    client_name: gd.owner_name !== undefined && gd.owner_name !== null ? (cleanFactualText(gd.owner_name) || '-') : (cleanFactualText(insp.client_name) || '-'),
    client_address: gd.owner_address !== undefined && gd.owner_address !== null ? (cleanFactualText(gd.owner_address) || '-') : (cleanFactualText(insp.client_address) || '-'),
    user_name: gd.user_name !== undefined && gd.user_name !== null ? (cleanFactualText(gd.user_name) || '-') : '-',
    user_address: gd.user_address !== undefined && gd.user_address !== null ? (cleanFactualText(gd.user_address) || '-') : (cleanFactualText(insp.location_address) || '-'),
    pic_name: gd.pic_name !== undefined && gd.pic_name !== null ? (cleanFactualText(gd.pic_name) || null) : (cleanFactualText(insp.contact_name) || null),
    install_location: gd.install_location !== undefined && gd.install_location !== null ? (cleanFactualText(gd.install_location) || null) : (cleanFactualText(insp.install_location) || null),
    equipment_type_override: gd.equipment_type !== undefined && gd.equipment_type !== null ? (cleanFactualText(gd.equipment_type) || null) : null,
    object_name: stripUnitOrderSuffix(insp.object_name) || insp.object_name,
    serial_number: cleanFactualText(gd.serial_number) || insp.serial_number || '-',
    brand: gd.brand !== undefined && gd.brand !== null ? (cleanFactualText(gd.brand) || null) : (cleanFactualText(insp.brand) || null),
    model: gd.model !== undefined && gd.model !== null ? (cleanFactualText(gd.model) || null) : (cleanFactualText(insp.model) || null),
    brand_model: gd.brand_model !== undefined && gd.brand_model !== null ? (cleanFactualText(gd.brand_model) || null) : null,
    manufacture_year: gd.manufacture_year !== undefined && gd.manufacture_year !== null ? (cleanFactualText(gd.manufacture_year) || null) : insp.manufacture_year,
    capacity: gd.capacity !== undefined && gd.capacity !== null ? (cleanFactualText(gd.capacity) || null) : (cleanFactualText(insp.capacity) || null),
    capacity_unit: gd.capacity_unit !== undefined && gd.capacity_unit !== null ? (cleanFactualText(gd.capacity_unit) || null) : (cleanFactualText(insp.capacity_unit) || null),
    previous_permit_no: gd.previous_permit_no !== undefined && gd.previous_permit_no !== null ? (cleanFactualText(gd.previous_permit_no) || null) : (cleanFactualText(insp.previous_permit_no) || null),
    standard_used: gd.standard_used !== undefined && gd.standard_used !== null ? (cleanFactualText(gd.standard_used) || null) : null,
    usage_purpose: gd.usage_purpose !== undefined && gd.usage_purpose !== null ? (cleanFactualText(gd.usage_purpose) || null) : null,
    inspection_date: gd.inspection_date !== undefined && gd.inspection_date !== null ? (cleanFactualText(gd.inspection_date) || null) : (insp.inspected_at || null),
    inspection_type_override: gd.inspection_type !== undefined && gd.inspection_type !== null ? (cleanFactualText(gd.inspection_type) || null) : null,
    inspected_by: gd.inspected_by !== undefined && gd.inspected_by !== null ? (cleanFactualText(gd.inspected_by) || 'PT UPAYA RIKSA DAYA') : 'PT UPAYA RIKSA DAYA',
    object_attributes: mergedAttributes,
    general_data: gd,
    inspector_signer_name: inspSigRow?.signer_name || insp.inspector_name,
    inspector_signer_title: inspSigRow?.signer_title || insp.inspector_saved_signer_title || 'Ahli K3 Spesialis',
    inspector_signature_file_id: effectiveInspSigFileId,
    inspector_sig_file_id: effectiveInspSigFileId,
    inspector_signature_path: effectiveInspSigStorageKey ? resolveAttachmentPath(effectiveInspSigStorageKey) : null,
    results: resRows,
    docCategories: docCatRows,
    photos: photoRows,
    technical_data: mergedAttributes,
    conclusion: insp.conclusion || null,
    report_date: new Date()
  };
}

// M3-17: Unduh Blangko Tabel Kerja LHPP DOCX untuk penyusunan teknis di kantor
router.get('/:id/lhpp/docx', async (req, res, next) => {
  try {
    const lhppContext = await resolveInspectionLhppContext(req.params.id, req.user);

    const docxBuf = await generateLhppDocxBuffer(lhppContext);
    const filename = documentFilename('LHPP', { ...lhppContext, id: lhppContext.id || req.params.id }, 'docx');
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.send(docxBuf);
  } catch (err) {
    return next(err);
  }
});

// M3-18: Pratinjau LHPP PDF memakai konteks data terstruktur yang sama dengan DOCX
router.get('/:id/lhpp/pdf', async (req, res, next) => {
  try {
    const lhppContext = await resolveInspectionLhppContext(req.params.id, req.user);
    const pdfBuf = await generateLhppPdfBuffer(lhppContext);
    const filename = documentFilename('LHPP', { ...lhppContext, id: lhppContext.id || req.params.id }, 'pdf');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
    return res.send(pdfBuf);
  } catch (err) {
    return next(err);
  }
});

export default router;
