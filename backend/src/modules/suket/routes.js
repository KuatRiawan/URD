import { isPublishedLhpp } from '../../services/lhpp-status.js';
import { Router } from 'express';
import Joi from 'joi';
import { query, withTransaction } from '../../database/pool.js';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { recordAudit } from '../../services/audit.js';
import { prepareQueue, recordDispatch } from '../../services/distribution-sync.js';
import { computeSuketProcessDuration, toJakartaDateKey } from '../../services/duration-sla.js';
import { generateObjectQrStickerPdfBuffer } from '../../services/pdf-generator.js';
import { saveUploadedFile, uploadMiddleware } from '../../storage/file-storage.js';
import { AppError, parsePagination } from '../../utils/http.js';

const router = Router();
router.use(authenticate);

const createSuketSchema = Joi.object({
  objectId: Joi.string().uuid().required(),
  lhppId: Joi.string().uuid().allow('', null),
  suketNo: Joi.string().max(120).allow('', null),
  applicationNo: Joi.string().max(120).allow('', null),
  status: Joi.string()
    .valid('BERKAS_DISIAPKAN', 'DIAJUKAN', 'DALAM_PROSES', 'TERBIT', 'PERLU_PERBAIKAN')
    .default('BERKAS_DISIAPKAN'),
  submittedDate: Joi.date().iso().allow('', null),
  issuedDate: Joi.date().iso().allow('', null),
  validUntil: Joi.date().iso().when('status', {
    is: 'TERBIT',
    then: Joi.date().iso().required(),
    otherwise: Joi.date().iso().allow('', null)
  }),
  receivedDate: Joi.date().iso().allow('', null),
  distributedDate: Joi.date().iso().allow('', null),
  distributionStatus: Joi.string()
    .valid('BELUM_DIKIRIM', 'DIKIRIM', 'DITERIMA_KLIEN')
    .default('BELUM_DIKIRIM'),
  requirementNotes: Joi.string().max(1500).allow('', null),
  issuer: Joi.string().max(180).default('Dinas Tenaga Kerja / Instansi Berwenang'),
  statusNotes: Joi.string().max(1000).allow('', null)
});

const updateSuketSchema = Joi.object({
  suketNo: Joi.string().max(120).allow('', null),
  applicationNo: Joi.string().max(120).allow('', null),
  status: Joi.string().valid(
    'BERKAS_DISIAPKAN',
    'DIAJUKAN',
    'DALAM_PROSES',
    'TERBIT',
    'PERLU_PERBAIKAN'
  ),
  submittedDate: Joi.date().iso().allow('', null),
  issuedDate: Joi.date().iso().allow('', null),
  validUntil: Joi.date().iso().allow('', null),
  receivedDate: Joi.date().iso().allow('', null),
  distributedDate: Joi.date().iso().allow('', null),
  distributionStatus: Joi.string().valid('BELUM_DIKIRIM', 'DIKIRIM', 'DITERIMA_KLIEN'),
  requirementNotes: Joi.string().max(1500).allow('', null),
  issuer: Joi.string().max(180),
  statusNotes: Joi.string().max(1000).allow('', null)
}).min(1);

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function toDateKey(value) {
  if (!value) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString().slice(0, 10);
  }
  return String(value).slice(0, 10);
}

function assertSuketDatesConsistent(issuedDate, validUntil) {
  const issuedKey = toDateKey(issuedDate);
  const validKey = toDateKey(validUntil);
  if (issuedKey && validKey && validKey < issuedKey) {
    throw new AppError(
      400,
      'SUKET_INVALID_VALIDITY',
      'Tanggal masa berlaku Suket tidak boleh sebelum tanggal terbit.'
    );
  }
}

async function syncDinasDistributionFromSuket(
  db,
  { lhppId, status, submittedDate, issuedDate, suketNo, applicationNo, actorId, ip }
) {
  if (!lhppId || !['DIAJUKAN', 'DALAM_PROSES', 'TERBIT'].includes(status)) return;

  const { rows: lhppRows } = await db.query(
    `SELECT l.*, i.order_id, i.object_id, c.name AS client_name
     FROM lhpp_documents l
     JOIN inspections i ON i.id = l.inspection_id
     JOIN orders o ON o.id = i.order_id
     JOIN clients c ON c.id = o.client_id
     WHERE l.id = $1
     FOR UPDATE OF l`,
    [lhppId]
  );
  const lhpp = lhppRows[0];
  if (!lhpp || !isPublishedLhpp(lhpp.status) || lhpp.requires_dinas_distribution === false) return;

  await prepareQueue(db, lhpp, lhpp, actorId);

  const { rows: dinasRows } = await db.query(
    `SELECT *, dispatch_date::text AS day
     FROM document_distributions
     WHERE document_type = 'LHPP' AND document_id = $1 AND target_destination = 'DISNAKER'
     FOR UPDATE`,
    [lhppId]
  );
  if (dinasRows.length !== 1) return;
  const dinasRow = dinasRows[0];

  const today = toJakartaDateKey(new Date());
  const clampPast = (value) => {
    const key = value ? toJakartaDateKey(value) : null;
    if (!key) return null;
    return key > today ? today : key;
  };

  if (
    ['DIAJUKAN', 'DALAM_PROSES'].includes(status) &&
    ['BELUM_DIKIRIM', 'SIAP_DIKIRIM', 'PERLU_KIRIM_ULANG'].includes(dinasRow.status)
  ) {
    const day = clampPast(submittedDate) || today;
    const ref = dinasRow.tracking_reference || applicationNo || null;
    const noteText = dinasRow.notes || 'Pengajuan Suket ke Disnaker';
    await db.query(
      `UPDATE document_distributions
       SET status = 'DIKIRIM',
           dispatch_date = $1::date,
           tracking_reference = $2,
           notes = $3,
           dispatched_by = $4,
           updated_at = now()
       WHERE id = $5`,
      [day, ref, noteText, actorId, dinasRow.id]
    );
    await recordDispatch(db, {
      id: lhppId,
      destination: 'DINAS',
      status: 'DIKIRIM',
      sentAt: day,
      referenceNo: ref,
      notes: noteText,
      actorId,
      ip,
      fromQueue: true
    });
    return;
  }

  if (status === 'TERBIT' && dinasRow.status !== 'DITERIMA') {
    const day = clampPast(dinasRow.day || submittedDate || issuedDate) || today;
    const ref = dinasRow.tracking_reference || suketNo || applicationNo || 'SUKET-TERBIT';
    const noteText = dinasRow.notes || `Suket terbit: ${suketNo || '-'}`;
    await db.query(
      `UPDATE document_distributions
       SET status = 'DITERIMA',
           dispatch_date = $1::date,
           tracking_reference = $2,
           notes = $3,
           dispatched_by = $4,
           updated_at = now()
       WHERE id = $5`,
      [day, ref, noteText, actorId, dinasRow.id]
    );
    if (dinasRow.status !== 'DIKIRIM') {
      await recordDispatch(db, {
        id: lhppId,
        destination: 'DINAS',
        status: 'DIKIRIM',
        sentAt: day,
        referenceNo: ref,
        notes: noteText,
        actorId,
        ip,
        fromQueue: true
      });
    }
    await recordDispatch(db, {
      id: lhppId,
      destination: 'DINAS',
      status: 'DITERIMA',
      sentAt: day,
      referenceNo: ref,
      notes: noteText,
      actorId,
      ip,
      fromQueue: true
    });
  }
}

// Monitoring Pengajuan Sertifikat / Suket K3 terintegrasi PO, Unit, dan histori status
router.get(
  '/monitoring',
  authorize('ADMIN_SISTEM', 'ADMIN_KANTOR', 'PIMPINAN', 'MANAGER', 'MARKETING', 'AHLI_K3', 'INSPECTOR'),
  async (req, res, next) => {
    try {
      const { page, limit, offset } = parsePagination(req.query);
      const { clientId, dateFrom, dateTo, inspectionTypeCode, status, issuer, q } = req.query;

      const conds = [];
      const params = [];

      if (['AHLI_K3', 'INSPECTOR'].includes(req.user.role)) {
        params.push(req.user.id);
        conds.push(`(i.inspector_id = $${params.length} OR l.specialist_ak3_id = $${params.length})`);
      }
      if (clientId && UUID_REGEX.test(clientId)) {
        params.push(clientId);
        conds.push(`t.client_id = $${params.length}`);
      }
      if (dateFrom) {
        params.push(dateFrom);
        conds.push(`COALESCE(s.submitted_date, (s.created_at AT TIME ZONE 'Asia/Jakarta')::date) >= $${params.length}::date`);
      }
      if (dateTo) {
        params.push(dateTo);
        conds.push(`COALESCE(s.submitted_date, (s.created_at AT TIME ZONE 'Asia/Jakarta')::date) <= $${params.length}::date`);
      }
      if (inspectionTypeCode) {
        params.push(String(inspectionTypeCode).trim());
        conds.push(`COALESCE(act.inspection_type_code, l.inspection_type_code, t.inspection_type_code) = $${params.length}`);
      }
      if (status) {
        params.push(String(status).trim());
        conds.push(`s.status = $${params.length}`);
      }
      if (req.query.perlu_dicek === 'true') conds.push('s.perlu_dicek');
      if (issuer && String(issuer).trim()) {
        params.push(`%${String(issuer).trim()}%`);
        conds.push(`s.issuer ILIKE $${params.length}`);
      }
      if (q && String(q).trim()) {
        params.push(`%${String(q).trim()}%`);
        conds.push(
          `(coalesce(s.suket_no, '') ILIKE $${params.length} OR coalesce(s.application_no, '') ILIKE $${params.length} OR coalesce(o.po_number, '') ILIKE $${params.length} OR coalesce(o.order_no, '') ILIKE $${params.length} OR c.name ILIKE $${params.length} OR t.name ILIKE $${params.length} OR s.issuer ILIKE $${params.length})`
        );
      }

      const whereSql = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
      const { rows } = await query(
        `SELECT s.*,
                t.name AS object_name, t.serial_number,
                oc.code AS category_code, oc.name AS category_name,
                c.id AS client_id, c.name AS client_name,
                l.lhpp_no, l.status AS lhpp_status,
                o.id AS order_id, o.order_no, o.po_number,
                COALESCE(act.inspection_type_code, l.inspection_type_code, t.inspection_type_code) AS inspection_type_code,
                COALESCE(itype.name, act.inspection_type_code, l.inspection_type_code, t.inspection_type_code, '-') AS inspection_type_name
         FROM suket_documents s
         JOIN test_objects t ON t.id = s.object_id
         JOIN object_categories oc ON oc.id = t.category_id
         JOIN clients c ON c.id = t.client_id
         LEFT JOIN lhpp_documents l ON l.id = s.lhpp_id
         LEFT JOIN inspections i ON i.id = l.inspection_id
         LEFT JOIN orders o ON o.id = i.order_id
         LEFT JOIN inspection_activities act ON act.id = i.activity_id
         LEFT JOIN inspection_types itype ON itype.code = COALESCE(act.inspection_type_code, l.inspection_type_code, t.inspection_type_code)
         ${whereSql}
         ORDER BY COALESCE(s.submitted_date, s.created_at::date) DESC, s.created_at DESC`,
        params
      );

      const suketIds = rows.map((r) => r.id);
      const historyMap = new Map();
      if (suketIds.length > 0) {
        const { rows: histRows } = await query(
          `SELECT h.*, u.full_name AS actor_name
           FROM suket_status_history h
           LEFT JOIN users u ON u.id = h.actor_id
           WHERE h.suket_id = ANY($1::uuid[])
           ORDER BY h.created_at DESC`,
          [suketIds]
        );
        for (const hr of histRows) {
          const list = historyMap.get(hr.suket_id) || [];
          list.push(hr);
          historyMap.set(hr.suket_id, list);
        }
      }

      const now = new Date();
      const enriched = rows.map((r) => {
        const processDuration = computeSuketProcessDuration({
          submittedDate: r.submitted_date,
          issuedDate: r.issued_date,
          status: r.status,
          updatedAt: r.updated_at,
          now
        });
        return {
          ...r,
          process_days: processDuration.days,
          processDuration,
          history: historyMap.get(r.id) || []
        };
      });

      const summary = {
        total: enriched.length,
        berkasDisiapkan: enriched.filter((r) => r.status === 'BERKAS_DISIAPKAN').length,
        diajukan: enriched.filter((r) => r.status === 'DIAJUKAN').length,
        dalamProses: enriched.filter((r) => r.status === 'DALAM_PROSES').length,
        perluPerbaikan: enriched.filter((r) => r.status === 'PERLU_PERBAIKAN').length,
        terbit: enriched.filter((r) => r.status === 'TERBIT').length,
        distributed: enriched.filter((r) => ['DIKIRIM', 'DITERIMA_KLIEN'].includes(r.distribution_status)).length
      };

      const paged = enriched.slice(offset, offset + limit);
      return res.json({ items: paged, summary, page, limit, total: enriched.length });
    } catch (err) {
      return next(err);
    }
  }
);

const followupSchema = Joi.object({
  status: Joi.string()
    .valid('BELUM_DIHUBUNGI', 'SUDAH_DIHUBUNGI', 'SETUJU_PERPANJANG', 'MENOLAK', 'TERJADWAL')
    .required(),
  note: Joi.string().min(3).max(1500).required(),
  contactPic: Joi.string().max(120).allow('', null)
});

router.get('/', authorize('ADMIN_SISTEM', 'ADMIN_KANTOR', 'PIMPINAN'), async (req, res, next) => {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const status = (req.query.status || '').trim();
    const search = (req.query.q || '').trim();

    const conds = [];
    const params = [];

    if (status === 'EXPIRING_SOON') {
      conds.push('s.valid_until IS NOT NULL AND s.valid_until - CURRENT_DATE <= 30');
    } else if (status === 'IN_PROGRESS') {
      conds.push("s.status IN ('BERKAS_DISIAPKAN', 'DIAJUKAN', 'DALAM_PROSES', 'PERLU_PERBAIKAN')");
    } else if (status) {
      params.push(status);
      conds.push(`s.status = $${params.length}`);
    }
    if (search) {
      params.push(`%${search.toLowerCase()}%`);
      conds.push(
        `(lower(coalesce(s.suket_no,'')) LIKE $${params.length} OR lower(t.name) LIKE $${params.length} OR lower(c.name) LIKE $${params.length})`
      );
    }

    const whereSql = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const countRes = await query(
      `SELECT count(*)::int AS total
       FROM suket_documents s
       JOIN test_objects t ON t.id = s.object_id
       JOIN clients c ON c.id = t.client_id
       ${whereSql}`,
      params
    );

    params.push(limit, offset);
    const { rows } = await query(
      `SELECT s.*,
              t.name AS object_name, t.serial_number,
              oc.code AS category_code, oc.name AS category_name,
              c.id AS client_id, c.name AS client_name,
              l.lhpp_no,
              l.source_file_id AS lhpp_source_file_id,
              src_fa.mime_type AS lhpp_source_file_mime,
              src_fa.original_name AS lhpp_source_file_name,
              CASE WHEN s.valid_until IS NOT NULL THEN (s.valid_until - CURRENT_DATE) ELSE NULL END AS days_remaining
       FROM suket_documents s
       JOIN test_objects t ON t.id = s.object_id
       JOIN object_categories oc ON oc.id = t.category_id
       JOIN clients c ON c.id = t.client_id
       LEFT JOIN lhpp_documents l ON l.id = s.lhpp_id
       LEFT JOIN file_attachments src_fa ON src_fa.id = l.source_file_id AND src_fa.deleted_at IS NULL
       ${whereSql}
       ORDER BY COALESCE(s.valid_until, '2099-12-31'::date) ASC, s.created_at DESC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );

    const now = new Date();
    const enrichedRows = rows.map((r) => {
      const processDuration = computeSuketProcessDuration({
        submittedDate: r.submitted_date,
        issuedDate: r.issued_date,
        status: r.status,
        updatedAt: r.updated_at,
        now
      });
      return {
        ...r,
        process_days: processDuration.days,
        processDuration
      };
    });

    return res.json({ items: enrichedRows, page, limit, total: countRes.rows[0].total });
  } catch (err) {
    return next(err);
  }
});

router.patch('/:id/review', authorize('ADMIN_SISTEM','ADMIN_KANTOR'),
  validate(Joi.object({ perlu_dicek: Joi.boolean().strict().required() })), async (req,res,next) => {
    try {
      const { id } = req.params;
      const flag = req.body.perlu_dicek;
      const suket = await withTransaction(async db => {
        const { rows: [cur] } = await db.query('SELECT * FROM suket_documents WHERE id=$1 FOR UPDATE',[id]);
        if (!cur) throw new AppError(404,'SUKET_NOT_FOUND','Suket tidak ditemukan.');
        if (cur.perlu_dicek === flag) return cur;
        const { rows: [updated] } = await db.query(
          'UPDATE suket_documents SET perlu_dicek=$2,updated_at=now() WHERE id=$1 RETURNING *',[id,flag]);
        await db.query(`INSERT INTO suket_status_history (suket_id,previous_status,new_status,note,actor_id)
          VALUES ($1,$2,$2,$3,$4)`,[id,cur.status,flag ? 'Perlu dicek' : 'Pengecekan selesai',req.user.id]);
        await recordAudit({userId:req.user.id, action:'SUKET_REVIEW_FLAG',entity:'suket_documents',
          entityId:id,summary:{perlu_dicek:flag},ip:req.ip},db);
        return updated;
      });
      return res.json({suket});
    } catch (err) { return next(err); }
  });

router.get('/:id', authorize('ADMIN_SISTEM', 'ADMIN_KANTOR', 'PIMPINAN'), async (req, res, next) => {
  try {
    const { id } = req.params;
    const { rows } = await query(
      `SELECT s.*, t.name AS object_name, t.serial_number, t.client_id,
              oc.code AS category_code, oc.name AS category_name,
              c.name AS client_name, c.phone AS client_phone, c.email AS client_email,
              l.lhpp_no,
              l.source_file_id AS lhpp_source_file_id,
              src_fa.mime_type AS lhpp_source_file_mime,
              src_fa.original_name AS lhpp_source_file_name,
              CASE WHEN s.valid_until IS NOT NULL THEN (s.valid_until - CURRENT_DATE) ELSE NULL END AS days_remaining
       FROM suket_documents s
       JOIN test_objects t ON t.id = s.object_id
       JOIN object_categories oc ON oc.id = t.category_id
       JOIN clients c ON c.id = t.client_id
       LEFT JOIN lhpp_documents l ON l.id = s.lhpp_id
       LEFT JOIN file_attachments src_fa ON src_fa.id = l.source_file_id AND src_fa.deleted_at IS NULL
       WHERE s.id = $1`,
      [id]
    );
    if (!rows[0]) throw new AppError(404, 'SUKET_NOT_FOUND', 'Data Suket K3 tidak ditemukan.');

    const [followups, history] = await Promise.all([
      query(
        `SELECT rf.*, u.full_name AS recorded_by_name
         FROM renewal_followups rf
         LEFT JOIN users u ON u.id = rf.recorded_by
         WHERE rf.suket_id = $1
         ORDER BY rf.created_at DESC`,
        [id]
      ),
      query(
        `SELECT h.*, u.full_name AS actor_name
         FROM suket_status_history h
         LEFT JOIN users u ON u.id = h.actor_id
         WHERE h.suket_id = $1
         ORDER BY h.created_at DESC`,
        [id]
      )
    ]);

    const processDuration = computeSuketProcessDuration({
      submittedDate: rows[0].submitted_date,
      issuedDate: rows[0].issued_date,
      status: rows[0].status,
      updatedAt: rows[0].updated_at
    });

    return res.json({
      suket: {
        ...rows[0],
        process_days: processDuration.days,
        processDuration
      },
      followups: followups.rows,
      history: history.rows
    });
  } catch (err) {
    return next(err);
  }
});

router.post(
  '/',
  authorize('ADMIN_SISTEM', 'ADMIN_KANTOR'),
  validate(createSuketSchema),
  async (req, res, next) => {
    try {
      const b = req.body;
      if (b.status === 'TERBIT' && (!b.suketNo || !toDateKey(b.issuedDate) || !toDateKey(b.validUntil))) {
        throw new AppError(
          400,
          'SUKET_TERBIT_INCOMPLETE',
          'Nomor Suket, Tanggal Terbit, dan Tanggal Masa Berlaku wajib diisi untuk status Terbit.'
        );
      }
      assertSuketDatesConsistent(b.issuedDate, b.validUntil);

      const created = await withTransaction(async (db) => {
        if (b.lhppId) {
          const { rows: lhppRows } = await db.query(
            `SELECT i.object_id, l.status
             FROM lhpp_documents l
             JOIN inspections i ON i.id = l.inspection_id
             WHERE l.id = $1
             FOR UPDATE OF l`,
            [b.lhppId]
          );
          if (!lhppRows[0]) {
            throw new AppError(400, 'INVALID_LHPP_ID', 'Referensi LHPP tidak ditemukan.');
          }
          if (lhppRows[0].object_id !== b.objectId) {
            throw new AppError(400, 'SUKET_LHPP_OBJECT_MISMATCH', 'LHPP harus berasal dari objek yang dipilih.');
          }
          if (!isPublishedLhpp(lhppRows[0].status)) {
            throw new AppError(409, 'LHPP_NOT_APPROVED', 'LHPP harus disahkan sebelum pengajuan Suket.');
          }
          const existingSuket = await db.query(
            'SELECT id FROM suket_documents WHERE lhpp_id = $1 LIMIT 1',
            [b.lhppId]
          );
          if (existingSuket.rows.length) {
            throw new AppError(409, 'SUKET_ALREADY_REGISTERED', 'LHPP ini sudah memiliki registrasi Suket.');
          }
        }

        const { rows } = await db.query(
          `INSERT INTO suket_documents
             (object_id, lhpp_id, suket_no, application_no, status, submitted_date, issued_date, valid_until,
              received_date, distributed_date, distribution_status, requirement_notes, issuer, status_notes, created_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
           RETURNING *`,
          [
            b.objectId,
            b.lhppId || null,
            b.suketNo ? b.suketNo.trim() : null,
            b.applicationNo ? b.applicationNo.trim() : null,
            b.status,
            b.submittedDate || null,
            b.issuedDate || null,
            b.validUntil || null,
            b.receivedDate || null,
            b.distributedDate || null,
            b.distributionStatus || 'BELUM_DIKIRIM',
            b.requirementNotes || null,
            b.issuer,
            b.statusNotes || null,
            req.user.id
          ]
        );
        await db.query(
          `INSERT INTO suket_status_history (suket_id, previous_status, new_status, note, actor_id)
           VALUES ($1, NULL, $2, $3, $4)`,
          [rows[0].id, rows[0].status, b.statusNotes || 'Pencatatan pengajuan sertifikat dibuat', req.user.id]
        );
        await syncDinasDistributionFromSuket(db, {
          lhppId: rows[0].lhpp_id,
          status: rows[0].status,
          submittedDate: rows[0].submitted_date,
          issuedDate: rows[0].issued_date,
          suketNo: rows[0].suket_no,
          applicationNo: rows[0].application_no,
          actorId: req.user.id,
          ip: req.ip
        });
        await recordAudit(
          {
            userId: req.user.id,
            action: 'SUKET_CREATE',
            entity: 'suket_documents',
            entityId: rows[0].id,
            summary: { suketNo: rows[0].suket_no, status: rows[0].status, validUntil: rows[0].valid_until },
            ip: req.ip
          },
          db
        );
        return rows[0];
      });

      return res.status(201).json({ suket: created });
    } catch (err) {
      return next(err);
    }
  }
);

router.patch(
  '/:id',
  authorize('ADMIN_SISTEM', 'ADMIN_KANTOR'),
  validate(updateSuketSchema),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const b = req.body;

      const updated = await withTransaction(async (db) => {
        const { rows: preRows } = await db.query(
          'SELECT id, lhpp_id FROM suket_documents WHERE id = $1',
          [id]
        );
        if (!preRows[0]) throw new AppError(404, 'SUKET_NOT_FOUND', 'Data Suket K3 tidak ditemukan.');
        // Lock order: LHPP document first, then Suket row (prevents deadlock with distribution flow).
        if (preRows[0].lhpp_id) {
          await db.query('SELECT id FROM lhpp_documents WHERE id = $1 FOR UPDATE', [preRows[0].lhpp_id]);
        }
        const { rows: curRows } = await db.query(
          'SELECT * FROM suket_documents WHERE id = $1 FOR UPDATE',
          [id]
        );
        const cur = curRows[0];
        if (!cur) throw new AppError(404, 'SUKET_NOT_FOUND', 'Data Suket K3 tidak ditemukan.');

        const nextStatus = b.status ?? cur.status;
        const nextSuketNo = b.suketNo !== undefined ? (b.suketNo ? b.suketNo.trim() : null) : cur.suket_no;
        const nextAppNo = b.applicationNo !== undefined ? (b.applicationNo ? b.applicationNo.trim() : null) : cur.application_no;
        const nextIssuedDate = b.issuedDate !== undefined ? b.issuedDate || null : cur.issued_date;
        const nextValidUntil = b.validUntil !== undefined ? b.validUntil || null : cur.valid_until;

        if (cur.status === 'TERBIT') {
          if (nextStatus !== 'TERBIT') {
            throw new AppError(
              409,
              'SUKET_STATUS_FINAL',
              'Suket yang sudah berstatus Terbit tidak dapat dikembalikan ke status sebelumnya.'
            );
          }
          const identityChanged =
            nextSuketNo !== (cur.suket_no || null) ||
            toDateKey(nextIssuedDate) !== toDateKey(cur.issued_date) ||
            toDateKey(nextValidUntil) !== toDateKey(cur.valid_until);
          if (identityChanged) {
            throw new AppError(
              409,
              'SUKET_TERBIT_FIELDS_LOCKED',
              'Nomor Suket, Tanggal Terbit, dan Tanggal Masa Berlaku yang sudah Terbit tidak dapat diubah.'
            );
          }
        }

        if (nextStatus === 'TERBIT' && (!nextSuketNo || !toDateKey(nextIssuedDate) || !toDateKey(nextValidUntil))) {
          throw new AppError(
            400,
            'SUKET_TERBIT_INCOMPLETE',
            'Nomor Suket, Tanggal Terbit, dan Tanggal Masa Berlaku wajib diisi untuk status Terbit.'
          );
        }
        assertSuketDatesConsistent(nextIssuedDate, nextValidUntil);

        const { rows } = await db.query(
          `UPDATE suket_documents
           SET suket_no = $1, application_no = $2, status = $3, submitted_date = $4, issued_date = $5,
               valid_until = $6, received_date = $7, distributed_date = $8, distribution_status = $9,
               requirement_notes = $10, issuer = $11, status_notes = $12, updated_at = now()
           WHERE id = $13
           RETURNING *`,
          [
            nextSuketNo,
            nextAppNo,
            nextStatus,
            b.submittedDate !== undefined ? b.submittedDate || null : cur.submitted_date,
            nextIssuedDate,
            nextValidUntil,
            b.receivedDate !== undefined ? b.receivedDate || null : cur.received_date,
            b.distributedDate !== undefined ? b.distributedDate || null : cur.distributed_date,
            b.distributionStatus ?? cur.distribution_status ?? 'BELUM_DIKIRIM',
            b.requirementNotes !== undefined ? b.requirementNotes || null : cur.requirement_notes,
            b.issuer ?? cur.issuer,
            b.statusNotes !== undefined ? b.statusNotes || null : cur.status_notes,
            id
          ]
        );

        await db.query(
          `INSERT INTO suket_status_history (suket_id, previous_status, new_status, note, actor_id)
           VALUES ($1, $2, $3, $4, $5)`,
          [id, cur.status, nextStatus, b.statusNotes || 'Pembaruan data pengajuan sertifikat', req.user.id]
        );

        await syncDinasDistributionFromSuket(db, {
          lhppId: rows[0].lhpp_id,
          status: rows[0].status,
          submittedDate: rows[0].submitted_date,
          issuedDate: rows[0].issued_date,
          suketNo: rows[0].suket_no,
          applicationNo: rows[0].application_no,
          actorId: req.user.id,
          ip: req.ip
        });
        await recordAudit(
          {
            userId: req.user.id,
            action: 'SUKET_UPDATE',
            entity: 'suket_documents',
            entityId: id,
            summary: { status: nextStatus, suketNo: nextSuketNo, validUntil: nextValidUntil },
            ip: req.ip
          },
          db
        );
        return rows[0];
      });

      return res.json({ suket: updated });
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/:id/scan',
  authorize('ADMIN_SISTEM', 'ADMIN_KANTOR'),
  (req, res, next) => {
    uploadMiddleware.any()(req, res, (err) => {
      if (err) return next(err);
      next();
    });
  },
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const uploadedFile = req.file || (req.files && req.files[0]);
      if (!uploadedFile) throw new AppError(400, 'NO_FILE', 'Berkas pindaian Suket wajib dipilih.');
      const saved = await withTransaction(async (db) => {
        const { rows: suketRows } = await db.query(
          'SELECT id FROM suket_documents WHERE id = $1 FOR UPDATE',
          [id]
        );
        if (!suketRows[0]) {
          throw new AppError(404, 'SUKET_NOT_FOUND', 'Data Suket K3 tidak ditemukan.');
        }
        const file = await saveUploadedFile(
          {
            buffer: uploadedFile.buffer,
            originalName: uploadedFile.originalname,
            mimeType: uploadedFile.mimetype,
            ownerType: 'SUKET',
            ownerId: id,
            caption: 'Berkas Pindaian Suket K3',
            uploadedBy: req.user.id
          },
          db
        );
        const { rows: updatedRows } = await db.query(
          'UPDATE suket_documents SET scan_file_id = $1, updated_at = now() WHERE id = $2 RETURNING id',
          [file.id, id]
        );
        if (!updatedRows[0]) {
          throw new AppError(404, 'SUKET_NOT_FOUND', 'Data Suket K3 tidak ditemukan.');
        }
        return file;
      });
      return res.status(201).json({ file: saved });
    } catch (err) {
      return next(err);
    }
  }
);

// PRD Section 4.2 Dokumen #6: Stiker / Label QR Code Suket Siap Cetak
router.get('/:id/qr-sticker.pdf', authorize('ADMIN_SISTEM', 'ADMIN_KANTOR', 'PIMPINAN', 'MANAGER', 'MARKETING', 'AHLI_K3', 'INSPECTOR'), async (req, res, next) => {
  try {
    const { id } = req.params;
    if (['AHLI_K3', 'INSPECTOR'].includes(req.user.role)) {
      const { rows: allowed } = await query(
        `SELECT 1 FROM suket_documents s
         LEFT JOIN lhpp_documents l ON l.id = s.lhpp_id
         LEFT JOIN inspections i ON i.id = l.inspection_id
         WHERE s.id = $1
           AND (i.inspector_id = $2 OR l.specialist_ak3_id = $2 OR EXISTS (
             SELECT 1 FROM order_objects oo
             JOIN assignments a ON a.order_id = oo.order_id
             WHERE oo.object_id = s.object_id AND a.inspector_id = $2 AND a.status IN ('MENUNGGU', 'DITERIMA')
           ))
         LIMIT 1`,
        [id, req.user.id]
      );
      if (!allowed[0]) {
        throw new AppError(403, 'FORBIDDEN', 'Suket ini tidak termasuk dalam penugasan Anda.');
      }
    }
    const { rows } = await query(
      `SELECT s.*,
              t.name AS object_name, t.serial_number, t.capacity, t.capacity_unit, t.install_location,
              oc.code AS category_code, oc.name AS category_name,
              c.id AS client_id, c.name AS client_name
       FROM suket_documents s
       JOIN test_objects t ON t.id = s.object_id
       JOIN object_categories oc ON oc.id = t.category_id
       JOIN clients c ON c.id = t.client_id
       WHERE s.id = $1`,
      [id]
    );
    const suket = rows[0];
    if (!suket) throw new AppError(404, 'SUKET_NOT_FOUND', 'Suket K3 tidak ditemukan.');

    const capStr = [suket.capacity, suket.capacity_unit].filter(Boolean).join(' ') || '-';
    const buffer = await generateObjectQrStickerPdfBuffer({
      ...suket,
      capacity: capStr,
      verification_code: suket.suket_no || suket.id
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `inline; filename="stiker-qr-${suket.serial_number || suket.id}.pdf"`
    );
    return res.send(buffer);
  } catch (err) {
    return next(err);
  }
});

// M5-06: Catat status tindak lanjut perpanjangan oleh Admin
router.post(
  '/:id/followups',
  authorize('ADMIN_SISTEM', 'ADMIN_KANTOR'),
  validate(followupSchema),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { status, note, contactPic } = req.body;

      const created = await withTransaction(async (db) => {
        const { rows: s } = await db.query('SELECT id FROM suket_documents WHERE id = $1', [id]);
        if (!s[0]) throw new AppError(404, 'SUKET_NOT_FOUND', 'Suket K3 tidak ditemukan.');

        const { rows } = await db.query(
          `INSERT INTO renewal_followups (suket_id, status, note, contact_pic, recorded_by)
           VALUES ($1, $2, $3, $4, $5)
           RETURNING *`,
          [id, status, note.trim(), contactPic || null, req.user.id]
        );
        await db.query(
          'UPDATE suket_documents SET followup_status = $1, updated_at = now() WHERE id = $2',
          [status, id]
        );
        await recordAudit(
          {
            userId: req.user.id,
            action: 'SUKET_FOLLOWUP_RECORD',
            entity: 'renewal_followups',
            entityId: rows[0].id,
            summary: { suketId: id, status },
            ip: req.ip
          },
          db
        );
        return rows[0];
      });

      return res.status(201).json({ followup: created });
    } catch (err) {
      return next(err);
    }
  }
);

export default router;

