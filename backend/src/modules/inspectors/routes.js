import fs from 'node:fs';
import { Router } from 'express';
import Joi from 'joi';
import { query, withTransaction } from '../../database/pool.js';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { recordAudit } from '../../services/audit.js';
import {
  resolveAttachmentPath,
  saveUploadedFile,
  uploadMiddleware
} from '../../storage/file-storage.js';
import { AppError } from '../../utils/http.js';

const router = Router();
router.use(authenticate);

const competencySchema = Joi.object({
  categoryId: Joi.number().integer().min(1).max(7).required(),
  certificateNo: Joi.string().min(2).max(120).required(),
  validFrom: Joi.date().iso().allow(null, ''),
  validUntil: Joi.date().iso().required()
}).custom((value, helpers) => {
  if (value.validFrom && new Date(value.validFrom) > new Date(value.validUntil)) {
    return helpers.error('date.invalid');
  }
  return value;
}).messages({
  'date.invalid': 'Tanggal mulai kompetensi tidak boleh setelah tanggal berakhir.'
});

const updateCompetencySchema = Joi.object({
  categoryId: Joi.number().integer().min(1).max(7),
  certificateNo: Joi.string().min(2).max(120),
  validFrom: Joi.date().iso().allow(null, ''),
  validUntil: Joi.date().iso()
})
  .min(1)
  .custom((value, helpers) => {
    if (value.validFrom && value.validUntil && new Date(value.validFrom) > new Date(value.validUntil)) {
      return helpers.error('date.invalid');
    }
    return value;
  })
  .messages({
    'date.invalid': 'Tanggal mulai kompetensi tidak boleh setelah tanggal berakhir.'
  });

const updateProfileSchema = Joi.object({
  employeeNo: Joi.string().max(100).allow('', null),
  notes: Joi.string().max(500).allow('', null)
}).min(1);

const competencyUpload = uploadMiddleware.fields([
  { name: 'skpFile', maxCount: 1 },
  { name: 'licenseFile', maxCount: 1 }
]);

function maybeMultipartCompetency(req, res, next) {
  if (req.is('multipart/form-data')) {
    return competencyUpload(req, res, next);
  }
  return next();
}

router.get('/', async (req, res, next) => {
  try {
    const isInspector = ['AHLI_K3', 'INSPECTOR'].includes(req.user?.role);
    const includeManagers = !isInspector && ['1', 'true'].includes(String(req.query.includeManagers || '').toLowerCase());
    const allowedRoles = includeManagers
      ? ['AHLI_K3', 'INSPECTOR', 'PIMPINAN', 'MANAGER']
      : ['AHLI_K3', 'INSPECTOR'];
    const { rows: inspectors } = isInspector
      ? await query(
          `SELECT u.id, u.full_name AS "fullName", u.email, u.phone, u.role, u.is_active AS "isActive",
                  COALESCE(i.employee_no, u.employee_id) AS "employeeNo", i.notes
           FROM users u
           LEFT JOIN inspectors i ON i.user_id = u.id
           WHERE u.id = $1 AND u.archived_at IS NULL`,
          [req.user.id]
        )
      : await query(
          `SELECT u.id, u.full_name AS "fullName", u.email, u.phone, u.role, u.is_active AS "isActive",
                  COALESCE(i.employee_no, u.employee_id) AS "employeeNo", i.notes
           FROM users u
           LEFT JOIN inspectors i ON i.user_id = u.id
           WHERE u.role = ANY($1::text[]) AND u.archived_at IS NULL
           ORDER BY CASE WHEN u.role IN ('AHLI_K3', 'INSPECTOR') THEN 0 ELSE 1 END, u.full_name ASC`,
          [allowedRoles]
        );

    const { rows: competencies } = await query(
      `SELECT ic.id, ic.inspector_id AS "inspectorId", ic.category_id AS "categoryId",
              oc.code AS "categoryCode", oc.name AS "categoryName",
              ic.certificate_no AS "certificateNo", ic.valid_from AS "validFrom", ic.valid_until AS "validUntil",
              ic.skp_file_id AS "skpFileId",
              sf.original_name AS "skpFileName",
              sf.mime_type AS "skpMimeType",
              ic.license_file_id AS "licenseFileId",
              lf.original_name AS "licenseFileName",
              lf.mime_type AS "licenseMimeType",
              (ic.valid_until >= CURRENT_DATE) AS "isValid",
              (ic.valid_until - CURRENT_DATE)::int AS "daysRemaining",
              CASE
                WHEN ic.valid_until < CURRENT_DATE THEN 'KEDALUWARSA'
                WHEN (ic.valid_until - CURRENT_DATE) <= 30 THEN 'AKAN_HABIS'
                ELSE 'AKTIF'
              END AS "validityStatus"
       FROM inspector_competencies ic
       JOIN object_categories oc ON oc.id = ic.category_id
       LEFT JOIN file_attachments sf ON sf.id = ic.skp_file_id
       LEFT JOIN file_attachments lf ON lf.id = ic.license_file_id
       ${isInspector ? 'WHERE ic.inspector_id = $1' : ''}
       ORDER BY ic.valid_until ASC`,
      isInspector ? [req.user.id] : []
    );

    const byInspector = {};
    for (const c of competencies) {
      if (!byInspector[c.inspectorId]) byInspector[c.inspectorId] = [];
      byInspector[c.inspectorId].push(c);
    }

    const items = inspectors.map((ins) => ({
      ...ins,
      competencies: byInspector[ins.id] || []
    }));

    return res.json({ items });
  } catch (err) {
    return next(err);
  }
});

router.patch(
  '/:inspectorId',
  authorize('ADMIN_SISTEM', 'ADMIN_KANTOR'),
  validate(updateProfileSchema),
  async (req, res, next) => {
    try {
      const { inspectorId } = req.params;
      const { employeeNo, notes } = req.body;

      const updated = await withTransaction(async (db) => {
        const { rows: u } = await db.query(
          "SELECT id, full_name FROM users WHERE id = $1 AND role IN ('AHLI_K3', 'INSPECTOR', 'PIMPINAN', 'MANAGER')",
          [inspectorId]
        );
        if (!u[0]) throw new AppError(404, 'INSPECTOR_NOT_FOUND', 'Personel Ahli K3 / Manager tidak ditemukan.');

        const { rows } = await db.query(
          `INSERT INTO inspectors (user_id, employee_no, notes)
           VALUES ($1, $2, $3)
           ON CONFLICT (user_id)
           DO UPDATE SET
             employee_no = CASE WHEN $4::boolean THEN $2 ELSE inspectors.employee_no END,
             notes = CASE WHEN $5::boolean THEN $3 ELSE inspectors.notes END
           RETURNING *`,
          [
            inspectorId,
            employeeNo !== undefined ? (employeeNo ? employeeNo.trim() : null) : null,
            notes !== undefined ? (notes ? notes.trim() : null) : null,
            employeeNo !== undefined,
            notes !== undefined
          ]
        );

        await recordAudit(
          {
            userId: req.user.id,
            action: 'INSPECTOR_PROFILE_UPDATE',
            entity: 'inspectors',
            entityId: inspectorId,
            summary: {
              inspectorName: u[0].full_name,
              employeeNo: rows[0].employee_no,
              notes: rows[0].notes
            },
            ip: req.ip
          },
          db
        );

        return rows[0];
      });

      return res.json({ inspector: updated });
    } catch (err) {
      return next(err);
    }
  }
);

// Hanya ADMIN_SISTEM yang boleh menambahkan SKP & berkas Lisensi Sertifikat AK3
router.post(
  '/:inspectorId/competencies',
  authorize('ADMIN_SISTEM'),
  maybeMultipartCompetency,
  async (req, res, next) => {
    try {
      const rawBody = {
        categoryId: req.body?.categoryId !== undefined ? Number(req.body.categoryId) : undefined,
        certificateNo: req.body?.certificateNo,
        validFrom: req.body?.validFrom || null,
        validUntil: req.body?.validUntil
      };
      const { error, value } = competencySchema.validate(rawBody, { abortEarly: false });
      if (error) {
        throw new AppError(400, 'VALIDATION_ERROR', error.details.map((d) => d.message).join(' '));
      }

      const { inspectorId } = req.params;
      const { categoryId, certificateNo, validFrom, validUntil } = value;
      const skpUploaded = req.files?.skpFile?.[0] || null;
      const licenseUploaded = req.files?.licenseFile?.[0] || null;

      const created = await withTransaction(async (db) => {
        const { rows: u } = await db.query(
          "SELECT id, full_name FROM users WHERE id = $1 AND role IN ('AHLI_K3', 'INSPECTOR', 'PIMPINAN', 'MANAGER')",
          [inspectorId]
        );
        if (!u[0]) throw new AppError(404, 'INSPECTOR_NOT_FOUND', 'Personel Ahli K3 / Manager tidak ditemukan.');

        await db.query(
          'INSERT INTO inspectors (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING',
          [inspectorId]
        );

        const { rows } = await db.query(
          `INSERT INTO inspector_competencies (inspector_id, category_id, certificate_no, valid_from, valid_until)
           VALUES ($1, $2, $3, $4, $5)
           RETURNING *`,
          [inspectorId, categoryId, certificateNo.trim(), validFrom || null, validUntil]
        );

        let comp = rows[0];
        let skpFileId = null;
        let licenseFileId = null;

        if (skpUploaded) {
          const saved = await saveUploadedFile(
            {
              buffer: skpUploaded.buffer,
              originalName: skpUploaded.originalname,
              mimeType: skpUploaded.mimetype,
              ownerType: 'INSPECTOR_SKP',
              ownerId: comp.id,
              caption: `SKP ${certificateNo.trim()}`,
              uploadedBy: req.user.id
            },
            db
          );
          skpFileId = saved.id;
        }

        if (licenseUploaded) {
          const saved = await saveUploadedFile(
            {
              buffer: licenseUploaded.buffer,
              originalName: licenseUploaded.originalname,
              mimeType: licenseUploaded.mimetype,
              ownerType: 'INSPECTOR_AK3_LICENSE',
              ownerId: comp.id,
              caption: `Lisensi AK3 ${certificateNo.trim()}`,
              uploadedBy: req.user.id
            },
            db
          );
          licenseFileId = saved.id;
        }

        if (skpFileId || licenseFileId) {
          const { rows: updatedRows } = await db.query(
            `UPDATE inspector_competencies
             SET skp_file_id = COALESCE($1, skp_file_id),
                 license_file_id = COALESCE($2, license_file_id)
             WHERE id = $3
             RETURNING *`,
            [skpFileId, licenseFileId, comp.id]
          );
          comp = updatedRows[0];
        }

        await recordAudit(
          {
            userId: req.user.id,
            action: 'INSPECTOR_COMPETENCY_ADD',
            entity: 'inspector_competencies',
            entityId: comp.id,
            summary: {
              inspectorId,
              inspectorName: u[0].full_name,
              categoryId,
              certificateNo: certificateNo.trim(),
              validUntil,
              hasSkpFile: Boolean(skpFileId),
              hasLicenseFile: Boolean(licenseFileId)
            },
            ip: req.ip
          },
          db
        );
        return comp;
      });

      return res.status(201).json({ competency: created });
    } catch (err) {
      return next(err);
    }
  }
);

router.patch(
  '/:inspectorId/competencies/:compId',
  authorize('ADMIN_SISTEM'),
  maybeMultipartCompetency,
  async (req, res, next) => {
    try {
      const rawBody = {};
      if (req.body?.categoryId !== undefined && req.body.categoryId !== '') {
        rawBody.categoryId = Number(req.body.categoryId);
      }
      if (req.body?.certificateNo !== undefined) rawBody.certificateNo = req.body.certificateNo;
      if (req.body?.validFrom !== undefined) rawBody.validFrom = req.body.validFrom;
      if (req.body?.validUntil !== undefined) rawBody.validUntil = req.body.validUntil;

      const skpUploaded = req.files?.skpFile?.[0] || null;
      const licenseUploaded = req.files?.licenseFile?.[0] || null;

      let validated = {};
      if (Object.keys(rawBody).length > 0) {
        const { error, value } = updateCompetencySchema.validate(rawBody, { abortEarly: false });
        if (error) {
          throw new AppError(400, 'VALIDATION_ERROR', error.details.map((d) => d.message).join(' '));
        }
        validated = value;
      } else if (!skpUploaded && !licenseUploaded) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Minimal satu field atau berkas harus diperbarui.');
      }

      const { inspectorId, compId } = req.params;
      const { categoryId, certificateNo, validFrom, validUntil } = validated;

      const updated = await withTransaction(async (db) => {
        const { rows: existing } = await db.query(
          'SELECT * FROM inspector_competencies WHERE id = $1 AND inspector_id = $2',
          [compId, inspectorId]
        );
        if (!existing[0]) {
          throw new AppError(404, 'NOT_FOUND', 'Data kompetensi SKP tidak ditemukan.');
        }
        const cur = existing[0];
        const nextValidFrom = validFrom !== undefined ? (validFrom || null) : cur.valid_from;
        const nextValidUntil = validUntil !== undefined ? validUntil : cur.valid_until;

        if (nextValidFrom && new Date(nextValidFrom) > new Date(nextValidUntil)) {
          throw new AppError(400, 'INVALID_DATE_RANGE', 'Tanggal mulai kompetensi tidak boleh setelah tanggal berakhir.');
        }

        let skpFileId = cur.skp_file_id;
        let licenseFileId = cur.license_file_id;

        if (skpUploaded) {
          const saved = await saveUploadedFile(
            {
              buffer: skpUploaded.buffer,
              originalName: skpUploaded.originalname,
              mimeType: skpUploaded.mimetype,
              ownerType: 'INSPECTOR_SKP',
              ownerId: compId,
              caption: `SKP ${certificateNo ? certificateNo.trim() : cur.certificate_no}`,
              uploadedBy: req.user.id
            },
            db
          );
          skpFileId = saved.id;
        }

        if (licenseUploaded) {
          const saved = await saveUploadedFile(
            {
              buffer: licenseUploaded.buffer,
              originalName: licenseUploaded.originalname,
              mimeType: licenseUploaded.mimetype,
              ownerType: 'INSPECTOR_AK3_LICENSE',
              ownerId: compId,
              caption: `Lisensi AK3 ${certificateNo ? certificateNo.trim() : cur.certificate_no}`,
              uploadedBy: req.user.id
            },
            db
          );
          licenseFileId = saved.id;
        }

        const { rows } = await db.query(
          `UPDATE inspector_competencies
           SET category_id = $1, certificate_no = $2, valid_from = $3, valid_until = $4,
               skp_file_id = $5, license_file_id = $6
           WHERE id = $7 AND inspector_id = $8
           RETURNING *`,
          [
            categoryId ?? cur.category_id,
            certificateNo !== undefined ? certificateNo.trim() : cur.certificate_no,
            nextValidFrom,
            nextValidUntil,
            skpFileId,
            licenseFileId,
            compId,
            inspectorId
          ]
        );

        await recordAudit(
          {
            userId: req.user.id,
            action: 'INSPECTOR_COMPETENCY_UPDATE',
            entity: 'inspector_competencies',
            entityId: compId,
            summary: {
              inspectorId,
              categoryId: rows[0].category_id,
              certificateNo: rows[0].certificate_no,
              validUntil: rows[0].valid_until,
              hasSkpFile: Boolean(skpFileId),
              hasLicenseFile: Boolean(licenseFileId)
            },
            ip: req.ip
          },
          db
        );

        return rows[0];
      });

      return res.json({ competency: updated });
    } catch (err) {
      return next(err);
    }
  }
);

router.get('/:inspectorId/competencies/:compId/files/:fileType', async (req, res, next) => {
  try {
    const { inspectorId, compId, fileType } = req.params;
    const allowedViewer =
      ['ADMIN_SISTEM', 'ADMIN_KANTOR', 'PIMPINAN', 'MANAGER'].includes(req.user.role) ||
      req.user.id === inspectorId;
    if (!allowedViewer) {
      throw new AppError(403, 'FORBIDDEN', 'Anda tidak memiliki akses ke berkas kompetensi ini.');
    }

    const col =
      fileType === 'skp'
        ? 'skp_file_id'
        : fileType === 'license'
          ? 'license_file_id'
          : null;
    if (!col) {
      throw new AppError(400, 'INVALID_FILE_TYPE', 'Jenis berkas harus skp atau license.');
    }

    const { rows } = await query(
      `SELECT fa.original_name, fa.mime_type, fa.storage_key
       FROM inspector_competencies ic
       JOIN file_attachments fa ON fa.id = ic.${col}
       WHERE ic.id = $1 AND ic.inspector_id = $2`,
      [compId, inspectorId]
    );
    if (!rows[0]) {
      throw new AppError(404, 'FILE_NOT_FOUND', 'Berkas kompetensi belum diunggah.');
    }

    const filePath = resolveAttachmentPath(rows[0].storage_key);
    if (!fs.existsSync(filePath)) {
      throw new AppError(404, 'FILE_MISSING', 'Berkas fisik tidak ditemukan di penyimpanan.');
    }

    const disposition = req.query.download === '1' ? 'attachment' : 'inline';
    res.setHeader('Content-Type', rows[0].mime_type || 'application/octet-stream');
    res.setHeader(
      'Content-Disposition',
      `${disposition}; filename="${encodeURIComponent(rows[0].original_name || `${fileType}.pdf`)}"`
    );
    return fs.createReadStream(filePath).pipe(res);
  } catch (err) {
    return next(err);
  }
});

router.delete(
  '/:inspectorId/competencies/:compId',
  authorize('ADMIN_SISTEM'),
  async (req, res, next) => {
    try {
      const { inspectorId, compId } = req.params;
      await withTransaction(async (db) => {
        const { rows } = await db.query(
          'DELETE FROM inspector_competencies WHERE id = $1 AND inspector_id = $2 RETURNING *',
          [compId, inspectorId]
        );
        if (!rows[0]) throw new AppError(404, 'NOT_FOUND', 'Data kompetensi tidak ditemukan.');

        await recordAudit(
          {
            userId: req.user.id,
            action: 'INSPECTOR_COMPETENCY_DELETE',
            entity: 'inspector_competencies',
            entityId: compId,
            summary: {
              inspectorId,
              categoryId: rows[0].category_id,
              certificateNo: rows[0].certificate_no
            },
            ip: req.ip
          },
          db
        );
      });
      return res.json({ message: 'Kompetensi dihapus.' });
    } catch (err) {
      return next(err);
    }
  }
);

export default router;
