import { listBastUnits } from '../../services/bast.js';
import { recordDispatch } from '../../services/distribution-sync.js';
import { toJakartaDateKey } from '../../services/duration-sla.js';
import { publishedLhppSql } from '../../services/lhpp-status.js';
import { Router } from 'express';
import Joi from 'joi';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { query, withTransaction } from '../../database/pool.js';
import { recordAudit } from '../../services/audit.js';
import { generateBastPdfBuffer } from '../../services/pdf-generator.js';
import { formatDocumentNumber } from '../../services/system-settings-service.js';
import { AppError, parsePagination } from '../../utils/http.js';

const router = Router();
router.use(authenticate);

const dispatchDay = Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).custom((value, helpers) => {
  if (!Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value
      || value > toJakartaDateKey(new Date())) return helpers.error('string.isoDate');
  return value;
});

function actualDay(status, input, previous) {
  if (!['DIKIRIM', 'DITERIMA'].includes(status)) return null;
  const day = input || previous;
  if (!day) throw new AppError(400, 'SENT_DATE_REQUIRED', 'Isi tanggal pengiriman aktual.');
  return day;
}

async function syncReport(db, row, day, req, previousStatus) {
  if (row.document_type !== 'LHPP' || row.target_destination === 'LAINNYA') return;
  const pending = ['PERLU_KIRIM_ULANG','SIAP_DIKIRIM'].includes(row.status);
  const destination = row.target_destination === 'KLIEN' ? 'KLIEN' : 'DINAS';
  const basePayload = {
    id: row.document_id,
    destination,
    sentAt: day,
    referenceNo: row.tracking_reference,
    notes: row.notes,
    actorId: req.user.id,
    ip: req.ip,
    fromQueue: true,
    reason: req.body?.reason
  };
  // Izinkan pencatatan langsung DITERIMA dalam 1 langkah bila bukti serah terima sudah tersedia
  if (row.status === 'DITERIMA' && !['DIKIRIM', 'DITERIMA'].includes(previousStatus)) {
    await recordDispatch(db, { ...basePayload, status: 'DIKIRIM' });
  }
  await recordDispatch(db, {
    ...basePayload,
    status: pending ? 'DALAM_PROSES' : row.status
  });
}

const isoCalendarDay = Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).custom((value, helpers) => {
  if (!Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value) {
    return helpers.error('string.isoDate');
  }
  return value;
});

const suketIssuedSchema = Joi.object({
  suketNo: Joi.string().trim().min(1).max(120).required(),
  issuedDate: dispatchDay.required(),
  validUntil: isoCalendarDay.required(),
  issuer: Joi.string().trim().max(180).default('Dinas Tenaga Kerja / Instansi Berwenang'),
  notes: Joi.string().trim().max(1000).allow('', null)
}).custom((value, helpers) => {
  if (value.validUntil < value.issuedDate) {
    return helpers.message('Tanggal berlaku sampai tidak boleh lebih awal dari tanggal terbit.');
  }
  return value;
});

const createDistributionSchema = Joi.object({
  documentType: Joi.string().valid('BAP', 'LHPP').required(),
  documentId: Joi.string().uuid().required(),
  documentNo: Joi.string().required(),
  orderId: Joi.string().uuid().required(),
  objectId: Joi.string().uuid().required(),
  targetDestination: Joi.string().valid('KLIEN', 'DISNAKER', 'LAINNYA').required(),
  recipientName: Joi.string().trim().required(),
  dispatchDate: dispatchDay,
  dispatchMedia: Joi.string()
    .valid('EMAIL', 'WHATSAPP', 'KURIR_FISIK', 'LANGSUNG', 'PORTAL', 'LAINNYA')
    .required(),
  trackingReference: Joi.string().allow('', null),
  status: Joi.string()
    .valid('BELUM_DIKIRIM', 'SIAP_DIKIRIM', 'DIKIRIM', 'DITERIMA', 'PERLU_KIRIM_ULANG')
    .default('SIAP_DIKIRIM'),
  notes: Joi.string().allow('', null)
});

const updateDistributionStatusSchema = Joi.object({
  dispatchDate: dispatchDay,
  reason: Joi.string().trim().max(500),
  status: Joi.string()
    .valid('BELUM_DIKIRIM', 'SIAP_DIKIRIM', 'DIKIRIM', 'DITERIMA', 'PERLU_KIRIM_ULANG')
    .required(),
  trackingReference: Joi.string().allow('', null),
  dispatchMedia: Joi.string()
    .valid('EMAIL', 'WHATSAPP', 'KURIR_FISIK', 'LANGSUNG', 'PORTAL', 'LAINNYA'),
  notes: Joi.string().allow('', null)
});

async function validateDistributionDocument(db, input) {
  const documentQuery =
    input.documentType === 'BAP'
      ? `SELECT b.id, b.bap_no AS document_no, b.order_id, b.object_id
         FROM bap_documents b
         WHERE b.id = $1 AND b.status = 'FINAL' FOR UPDATE OF b`
      : `SELECT l.id, l.lhpp_no AS document_no, i.order_id, i.object_id
         FROM lhpp_documents l
         JOIN inspections i ON i.id = l.inspection_id
         WHERE l.id = $1 AND l.status IN (${publishedLhppSql}) FOR UPDATE OF l`;
  const { rows } = await db.query(documentQuery, [input.documentId]);
  const document = rows[0];
  if (!document) {
    throw new AppError(
      400,
      'DOCUMENT_NOT_READY',
      `${input.documentType} tidak ditemukan atau belum berstatus final.`
    );
  }
  if (document.document_no !== input.documentNo) {
    throw new AppError(400, 'DOCUMENT_NUMBER_MISMATCH', 'Nomor dokumen tidak sesuai dengan dokumen yang dipilih.');
  }
  if (document.order_id !== input.orderId || document.object_id !== input.objectId) {
    throw new AppError(400, 'DOCUMENT_REFERENCE_MISMATCH', 'Dokumen tidak sesuai dengan Booking atau unit yang dipilih.');
  }
  return document;
}

// GET /api/v1/distributions - Daftar pelacakan distribusi dokumen
const monitor = authorize('ADMIN_KANTOR', 'ADMIN_SISTEM', 'PIMPINAN', 'MANAGER');
router.get('/', monitor, async (req, res, next) => {
  try {
    const { page, limit, offset } = parsePagination(req.query);


    const {
      orderId,
      objectId,
      targetDestination,
      documentType,
      status,
      q
    } = req.query;

    const whereClauses = [];
    const params = [];

    if (orderId) {
      params.push(orderId);
      whereClauses.push(`d.order_id = $${params.length}`);
    }

    if (objectId) {
      params.push(objectId);
      whereClauses.push(`d.object_id = $${params.length}`);
    }

    if (targetDestination) {
      params.push(targetDestination);
      whereClauses.push(`d.target_destination = $${params.length}`);
    }

    if (documentType) {
      params.push(documentType);
      whereClauses.push(`d.document_type = $${params.length}`);
    }

    if (status) {
      params.push(status);
      whereClauses.push(`d.status = $${params.length}`);
    }

    if (q && q.trim()) {
      params.push(`%${q.trim()}%`);
      whereClauses.push(
        `(d.document_no ILIKE $${params.length} OR d.tracking_reference ILIKE $${params.length} OR d.recipient_name ILIKE $${params.length} OR o.order_no ILIKE $${params.length} OR o.po_number ILIKE $${params.length} OR c.name ILIKE $${params.length} OR t.name ILIKE $${params.length} OR coalesce(nullif(nullif(btrim(i_sn.general_data->>'serial_number'), ''), '-'), t.serial_number) ILIKE $${params.length})`
      );
    }

    const whereSql = whereClauses.length ? `WHERE ${whereClauses.join(' AND ')}` : '';

    const countRes = await query(
      `SELECT count(*)::int AS total
       FROM tracked_distributions d
       JOIN orders o ON o.id = d.order_id
       JOIN clients c ON c.id = o.client_id
       JOIN test_objects t ON t.id = d.object_id
       LEFT JOIN LATERAL (
         SELECT general_data FROM inspections i
         WHERE i.order_id = d.order_id AND i.object_id = d.object_id
         ORDER BY i.updated_at DESC, i.created_at DESC
         LIMIT 1
       ) i_sn ON true
       ${whereSql}`,
      params
    );

    params.push(limit, offset);
    const { rows } = await query(
      `SELECT d.*,
              d.target_destination AS recipient_target,
              d.tracking_reference AS tracking_number,
              d.dispatch_date::text AS dispatched_at,
              CASE WHEN d.document_type = 'LHPP'
                THEN EXISTS (SELECT 1 FROM suket_documents s WHERE s.lhpp_id = d.document_id)
                ELSE false
              END AS suket_registered,
              CASE WHEN d.document_type = 'BAP' THEN d.document_no ELSE NULL END AS bap_no,
              CASE WHEN d.document_type = 'LHPP' THEN d.document_no ELSE NULL END AS lhpp_no,
              l.source_file_id AS lhpp_source_file_id,
              src_fa.mime_type AS lhpp_source_file_mime,
              src_fa.original_name AS lhpp_source_file_name,
              l.pdf_file_id AS lhpp_pdf_file_id,
              s.id AS suket_id,
              s.suket_no,
              s.status AS suket_status,
              s.submitted_date::text AS suket_submitted_date,
              s.issued_date::text AS suket_issued_date,
              s.valid_until::text AS suket_valid_until,
              s.distribution_status AS suket_distribution_status,
              s.distributed_date::text AS suket_distributed_date,
              s.issuer AS suket_issuer,
              o.order_no, o.po_number,
              c.name AS client_name,
              t.name AS object_name,
              COALESCE(NULLIF(NULLIF(btrim(i_sn.general_data->>'serial_number'), ''), '-'), t.serial_number) AS serial_number,
              u.full_name AS dispatched_by_name
       FROM tracked_distributions d
       JOIN orders o ON o.id = d.order_id
       JOIN clients c ON c.id = o.client_id
       JOIN test_objects t ON t.id = d.object_id
       LEFT JOIN LATERAL (
         SELECT general_data FROM inspections i
         WHERE i.order_id = d.order_id AND i.object_id = d.object_id
         ORDER BY i.updated_at DESC, i.created_at DESC
         LIMIT 1
       ) i_sn ON true
       LEFT JOIN lhpp_documents l ON d.document_type = 'LHPP' AND l.id = d.document_id
       LEFT JOIN file_attachments src_fa ON src_fa.id = l.source_file_id AND src_fa.deleted_at IS NULL
       LEFT JOIN LATERAL (
         SELECT id, suket_no, status, submitted_date, issued_date, valid_until,
                distribution_status, distributed_date, issuer
         FROM suket_documents
         WHERE lhpp_id = d.document_id
         ORDER BY created_at DESC
         LIMIT 1
       ) s ON d.document_type = 'LHPP'
       LEFT JOIN users u ON u.id = d.dispatched_by
       ${whereSql}
       ORDER BY d.created_at DESC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );

    return res.json({
      items: rows,
      total: countRes.rows[0].total,
      page,
      limit
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/v1/distributions/summary - Ringkasan metrik distribusi
router.get('/summary', monitor, async (_req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT
         count(*)::int AS total_records,
         count(*) FILTER (WHERE status = 'SIAP_DIKIRIM')::int AS ready_to_dispatch,
         count(*) FILTER (WHERE status = 'DIKIRIM')::int AS dispatched,
         count(*) FILTER (WHERE status = 'DITERIMA')::int AS received,
         count(*) FILTER (WHERE target_destination = 'KLIEN' AND document_type = 'BAP')::int AS bap_client_total,
         count(*) FILTER (WHERE target_destination = 'DISNAKER' AND document_type = 'LHPP')::int AS lhpp_disnaker_total,
         count(*) FILTER (WHERE target_destination = 'DISNAKER' AND document_type = 'BAP')::int AS bap_disnaker_total
       FROM tracked_distributions`
    );
    return res.json({ summary: rows[0] });
  } catch (err) {
    return next(err);
  }
});

// POST /api/v1/distributions - Catat pengiriman dokumen baru
router.post(
  '/',
  authorize('ADMIN_KANTOR', 'ADMIN_SISTEM'),
  validate(createDistributionSchema),
  async (req, res, next) => {
    try {
      const {
        documentType,
        documentId,
        documentNo,
        orderId,
        objectId,
        targetDestination,
        recipientName,
        dispatchDate,
        dispatchMedia,
        trackingReference,
        status,
        notes
      } = req.body;

      const result = await withTransaction(async (db) => {
        await validateDistributionDocument(db, {
          documentType,
          documentId,
          documentNo,
          orderId,
          objectId
        });

        const day = actualDay(status, dispatchDate);
        if (status === 'DITERIMA' && !trackingReference?.trim() && !notes?.trim()) {
          throw new AppError(400,'DELIVERY_EVIDENCE_REQUIRED','Bukti penerimaan wajib diisi.');
        }
        if (status === 'DIKIRIM' && dispatchMedia === 'KURIR_FISIK' && !trackingReference?.trim() && !notes?.trim()) {
          throw new AppError(400,'TRACKING_REFERENCE_REQUIRED','Isi nomor resi atau keterangan pengiriman.');
        }
        const managed = documentType === 'LHPP' && targetDestination !== 'LAINNYA';
        const queued = managed && (await db.query(
          `SELECT id,status FROM document_distributions WHERE document_type='LHPP'
           AND document_id=$1 AND target_destination=$2 FOR UPDATE`, [documentId,targetDestination])).rows;
        if (managed && queued.length) {
          if (queued.length !== 1 || queued[0].status !== 'SIAP_DIKIRIM' || !day) {
            throw new AppError(409,'DISTRIBUTION_DUPLICATE','Gunakan catatan distribusi yang sudah tersedia.');
          }
          const { rows: [item] } = await db.query(
            `UPDATE document_distributions SET recipient_name=$2,dispatch_media=$3,dispatch_date=$4,
             tracking_reference=$5,status=$6,notes=$7,dispatched_by=$8,updated_at=now() WHERE id=$1 RETURNING *`,
            [queued[0].id,recipientName,dispatchMedia,day,trackingReference,status,notes,req.user.id]);
          await syncReport(db, item, day, req, queued[0].status);
          await recordAudit({userId:req.user.id,action:'DOCUMENT_DISTRIBUTION_CREATE',entity:'document_distributions',
            entityId:item.id,summary:{status,documentType,targetDestination},ip:req.ip},db);
          return item;
        }
        const duplicate = await db.query(
          `SELECT id FROM document_distributions
           WHERE document_id = $1
             AND target_destination = $2
             AND lower(btrim(recipient_name)) = lower(btrim($3))
             AND status <> 'PERLU_KIRIM_ULANG'
           LIMIT 1`,
          [documentId, targetDestination, recipientName]
        );
        if (duplicate.rows[0]) {
          throw new AppError(
            409,
            'DISTRIBUTION_DUPLICATE',
            'Dokumen ini sudah memiliki catatan distribusi aktif untuk penerima tersebut.'
          );
        }

        const { rows } = await db.query(
          `INSERT INTO document_distributions
             (document_type, document_id, document_no, order_id, object_id,
              target_destination, recipient_name, dispatch_date, dispatch_media,
              tracking_reference, status, notes, dispatched_by)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
           RETURNING *`,
          [
            documentType,
            documentId,
            documentNo,
            orderId,
            objectId,
            targetDestination,
            recipientName,
            day,
            dispatchMedia,
            trackingReference || null,
            status || 'SIAP_DIKIRIM',
            notes || null,
            req.user.id
          ]
        );

        await syncReport(db, rows[0], day, req, null);

        // Sinkronisasi otomatis status distribusi Suket saat paket LHPP klien dikirim/diterima
        if (
          rows[0].document_type === 'LHPP' &&
          rows[0].target_destination === 'KLIEN' &&
          ['DIKIRIM', 'DITERIMA'].includes(status)
        ) {
          const suketDistStatus = status === 'DITERIMA' ? 'DITERIMA_KLIEN' : 'DIKIRIM';
          await db.query(
            `UPDATE suket_documents
             SET distribution_status = CASE
                   WHEN distribution_status = 'DITERIMA_KLIEN' THEN distribution_status
                   ELSE $2
                 END,
                 distributed_date = COALESCE(distributed_date, $3::date),
                 updated_at = now()
             WHERE lhpp_id = $1`,
            [rows[0].document_id, suketDistStatus, day]
          );
        }

        await recordAudit(
          {
            userId: req.user.id,
            action: 'DOCUMENT_DISTRIBUTION_CREATE',
            entity: 'document_distributions',
            entityId: rows[0].id,
            summary: {
              documentType,
              documentNo,
              targetDestination,
              status
            },
            ip: req.ip
          },
          db
        );

        return rows[0];
      });

      return res.status(201).json({ distribution: result });
    } catch (err) {
      return next(err);
    }
  }
);

// PATCH /api/v1/distributions/:id/status - Perbarui status pengiriman
router.patch(
  '/:id/status',
  authorize('ADMIN_KANTOR', 'ADMIN_SISTEM'),
  validate(updateDistributionStatusSchema),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { status, trackingReference, dispatchMedia, notes } = req.body;

      const result = await withTransaction(async (db) => {
        const { rows: [source] } = await db.query('SELECT * FROM document_distributions WHERE id=$1', [id]);
        if (source) await validateDistributionDocument(db, {
          documentId: source.document_id, documentType: source.document_type, documentNo: source.document_no,
          orderId: source.order_id, objectId: source.object_id
        });
        const cur = await db.query(
          'SELECT *,dispatch_date::text AS day FROM document_distributions WHERE id = $1 FOR UPDATE',
          [id]
        );
        if (!cur.rows.length) {
          throw new AppError(404, 'DISTRIBUTION_NOT_FOUND', 'Catatan distribusi tidak ditemukan.');
        }
        const existing = cur.rows[0];
        const nextMedia = dispatchMedia || existing.dispatch_media;
        const nextRef =
          trackingReference !== undefined && String(trackingReference).trim() !== ''
            ? String(trackingReference).trim()
            : existing.tracking_reference;
        const nextNotes =
          notes !== undefined && String(notes).trim() !== ''
            ? String(notes).trim()
            : existing.notes;

        if (status === 'DITERIMA' && !nextRef && !nextNotes) {
          throw new AppError(
            400,
            'DELIVERY_EVIDENCE_REQUIRED',
            'Cantumkan nomor bukti serah terima / resi atau catatan penerima sebelum menandai dokumen DITERIMA.'
          );
        }
        if (status === 'DIKIRIM' && nextMedia === 'KURIR_FISIK' && !nextRef && !nextNotes) {
          throw new AppError(
            400,
            'TRACKING_REFERENCE_REQUIRED',
            'Pengiriman via Kurir Fisik wajib mencantumkan nomor resi/AWB atau keterangan pengiriman.'
          );
        }

        const previous = ['DIKIRIM','DITERIMA'].includes(existing.status) ? existing.day : null;
        const day = actualDay(status,req.body.dispatchDate,previous);
        if (existing.status === status && existing.day === day && existing.dispatch_media === nextMedia
            && existing.tracking_reference === nextRef && existing.notes === nextNotes) {
          return {...existing, recipient_target: existing.target_destination,
            tracking_number: existing.tracking_reference, dispatched_at: existing.dispatch_date};
        }
        const { rows } = await db.query(
          `UPDATE document_distributions
           SET status = $1,
               tracking_reference = COALESCE($2, tracking_reference),
               dispatch_media = COALESCE($3, dispatch_media),
               notes = COALESCE($4, notes),
               dispatch_date = $7::date,
               dispatched_by = $5,
               updated_at = now()
           WHERE id = $6
           RETURNING *,
                     target_destination AS recipient_target,
                     tracking_reference AS tracking_number,
                     dispatch_date AS dispatched_at`,
          [status, nextRef || null, nextMedia || null, nextNotes || null, req.user.id, id, day]
        );

        await syncReport(db, rows[0], day, req, existing.status);

        // Sinkronisasi otomatis status distribusi Suket saat paket LHPP klien dikirim/diterima
        if (
          rows[0].document_type === 'LHPP' &&
          rows[0].target_destination === 'KLIEN' &&
          ['DIKIRIM', 'DITERIMA'].includes(status)
        ) {
          const suketDistStatus = status === 'DITERIMA' ? 'DITERIMA_KLIEN' : 'DIKIRIM';
          await db.query(
            `UPDATE suket_documents
             SET distribution_status = CASE
                   WHEN distribution_status = 'DITERIMA_KLIEN' THEN distribution_status
                   ELSE $2
                 END,
                 distributed_date = COALESCE(distributed_date, $3::date),
                 updated_at = now()
             WHERE lhpp_id = $1`,
            [rows[0].document_id, suketDistStatus, day]
          );
        }

        await recordAudit(
          {
            userId: req.user.id,
            action: 'DOCUMENT_DISTRIBUTION_UPDATE',
            entity: 'document_distributions',
            entityId: id,
            summary: {
              previousStatus: existing.status,
              status,
              documentType: existing.document_type,
              documentNo: existing.document_no,
              targetDestination: existing.target_destination,
              recipientName: existing.recipient_name,
              dispatchMedia: nextMedia,
              dispatchDate: day,
              trackingReference: nextRef,
              notes: nextNotes
            },
            ip: req.ip
          },
          db
        );

        return rows[0];
      });

      return res.json({ distribution: result });
    } catch (err) {
      return next(err);
    }
  }
);

// POST /api/v1/distributions/:id/suket-issued - Catat Suket terbit & otomatis selesaikan pengiriman Dinas
router.post(
  '/:id/suket-issued',
  authorize('ADMIN_KANTOR', 'ADMIN_SISTEM'),
  validate(suketIssuedSchema),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { suketNo, issuedDate, validUntil, issuer, notes } = req.body;

      const result = await withTransaction(async (db) => {
        const { rows: [pre] } = await db.query(
          'SELECT document_type, target_destination, document_id, document_no, order_id, object_id FROM document_distributions WHERE id = $1',
          [id]
        );
        if (!pre) {
          throw new AppError(404, 'DISTRIBUTION_NOT_FOUND', 'Catatan distribusi tidak ditemukan.');
        }
        if (pre.document_type !== 'LHPP' || pre.target_destination !== 'DISNAKER') {
          throw new AppError(
            400,
            'INVALID_DISTRIBUTION_FOR_SUKET',
            'Pencatatan Suket terbit hanya berlaku untuk distribusi LHPP ke Disnaker.'
          );
        }

        // Lock order: LHPP document -> Suket -> distribution row (consistent with other writers).
        await validateDistributionDocument(db, {
          documentId: pre.document_id,
          documentType: pre.document_type,
          documentNo: pre.document_no,
          orderId: pre.order_id,
          objectId: pre.object_id
        });

        const cleanNotes = notes ? String(notes).trim() : null;
        const existingSuketRes = await db.query(
          'SELECT * FROM suket_documents WHERE lhpp_id = $1 ORDER BY created_at DESC LIMIT 1 FOR UPDATE',
          [pre.document_id]
        );
        const { rows: [existing] } = await db.query(
          'SELECT *, dispatch_date::text AS day FROM document_distributions WHERE id = $1 FOR UPDATE',
          [id]
        );
        if (!existing) {
          throw new AppError(404, 'DISTRIBUTION_NOT_FOUND', 'Catatan distribusi tidak ditemukan.');
        }
        const submittedDate = existing.day || issuedDate;

        let suket;
        if (existingSuketRes.rows[0]) {
          const prevSuket = existingSuketRes.rows[0];
          const { rows: [updatedSuket] } = await db.query(
            `UPDATE suket_documents
             SET suket_no = $1,
                 status = 'TERBIT',
                 submitted_date = COALESCE(submitted_date, $2::date),
                 issued_date = $3::date,
                 valid_until = $4::date,
                 received_date = COALESCE(received_date, $3::date),
                 issuer = $5,
                 status_notes = COALESCE($6, status_notes),
                 updated_at = now()
             WHERE id = $7
             RETURNING *`,
            [suketNo, submittedDate, issuedDate, validUntil, issuer, cleanNotes, prevSuket.id]
          );
          suket = updatedSuket;
          await db.query(
            `INSERT INTO suket_status_history (suket_id, previous_status, new_status, note, actor_id)
             VALUES ($1, $2, 'TERBIT', $3, $4)`,
            [suket.id, prevSuket.status, cleanNotes || `Suket terbit dicatat dari Distribusi (${suketNo})`, req.user.id]
          );
        } else {
          const { rows: [createdSuket] } = await db.query(
            `INSERT INTO suket_documents
               (object_id, lhpp_id, suket_no, status, submitted_date, issued_date, valid_until,
                received_date, distribution_status, issuer, status_notes, created_by)
             VALUES ($1, $2, $3, 'TERBIT', $4::date, $5::date, $6::date, $5::date, 'BELUM_DIKIRIM', $7, $8, $9)
             RETURNING *`,
            [
              existing.object_id,
              existing.document_id,
              suketNo,
              submittedDate,
              issuedDate,
              validUntil,
              issuer,
              cleanNotes || `Suket terbit dicatat dari Distribusi (${suketNo})`,
              req.user.id
            ]
          );
          suket = createdSuket;
          await db.query(
            `INSERT INTO suket_status_history (suket_id, previous_status, new_status, note, actor_id)
             VALUES ($1, NULL, 'TERBIT', $2, $3)`,
            [suket.id, cleanNotes || `Suket terbit dicatat dari Distribusi (${suketNo})`, req.user.id]
          );
        }

        let updatedDist;
        if (existing.status !== 'DITERIMA') {
          const effectiveDispatchDate = existing.day || issuedDate;
          const effectiveRef = existing.tracking_reference || suketNo;
          const effectiveNotes = existing.notes || `Suket terbit: ${suketNo}`;
          const { rows: [savedDist] } = await db.query(
            `UPDATE document_distributions
             SET status = 'DITERIMA',
                 dispatch_date = $1::date,
                 tracking_reference = $2,
                 notes = $3,
                 dispatched_by = $4,
                 updated_at = now()
             WHERE id = $5
             RETURNING *,
                       target_destination AS recipient_target,
                       tracking_reference AS tracking_number,
                       dispatch_date AS dispatched_at`,
            [effectiveDispatchDate, effectiveRef, effectiveNotes, req.user.id, id]
          );
          updatedDist = savedDist;
          await syncReport(db, updatedDist, effectiveDispatchDate, req, existing.status);
        } else {
          updatedDist = {
            ...existing,
            recipient_target: existing.target_destination,
            tracking_number: existing.tracking_reference,
            dispatched_at: existing.dispatch_date
          };
        }

        await recordAudit(
          {
            userId: req.user.id,
            action: 'DISTRIBUTION_SUKET_ISSUED',
            entity: 'document_distributions',
            entityId: id,
            summary: {
              suketId: suket.id,
              suketNo,
              issuedDate,
              validUntil,
              issuer,
              lhppId: existing.document_id,
              previousStatus: existing.status,
              status: updatedDist.status
            },
            ip: req.ip
          },
          db
        );

        return { suket, distribution: updatedDist };
      });

      return res.json(result);
    } catch (err) {
      return next(err);
    }
  }
);

// GET /api/v1/distributions/orders/:orderId/bast/pdf - Unduh Berita Acara Serah Terima (BAST) untuk Order PO
router.get(
  '/orders/:orderId/bast/pdf',
  authorize('ADMIN_SISTEM', 'ADMIN_KANTOR', 'PIMPINAN', 'MANAGER', 'MARKETING'),
  async (req, res, next) => {
    try {
      const { orderId } = req.params;

      const orderRes = await query(
        `SELECT o.*, c.name AS client_name, c.address AS client_address,
                coalesce(ct.name, '') AS contact_name,
                coalesce(ct.phone, '') AS contact_phone,
                u.full_name AS dispatched_by_name
         FROM orders o
         JOIN clients c ON c.id = o.client_id
         LEFT JOIN LATERAL (
           SELECT name, phone
           FROM client_contacts
           WHERE client_id = c.id
           ORDER BY is_primary DESC NULLS LAST, created_at ASC
           LIMIT 1
         ) ct ON true
         LEFT JOIN users u ON u.id = $2
         WHERE o.id = $1`,
        [orderId, req.user.id]
      );

      if (!orderRes.rows.length) {
        throw new AppError(404, 'ORDER_NOT_FOUND', 'Booking tidak ditemukan.');
      }
      const order = orderRes.rows[0];

      // Ambil seluruh unit di PO beserta nomor LHPP, BAP, dan Suket tanpa duplikasi baris
      const unitRows = await listBastUnits(orderId);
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
        dispatched_by_name: req.user.fullName || 'Admin Operasional PT Upaya Riksa Daya',
        items: unitRows
      });

      await recordAudit({
        userId: req.user.id,
        action: 'BAST_PDF_GENERATE',
        entity: 'orders',
        entityId: order.id,
        summary: { orderNo: order.order_no, unitCount: unitRows.length },
        ip: req.ip
      });

      const filename = `BAST-${String(order.po_number || order.order_no || order.id)
        .replace(/[^a-zA-Z0-9._-]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 120)}.pdf`;
      const disposition = req.query.download === '1' ? 'attachment' : 'inline';
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `${disposition}; filename="${filename}"`);
      return res.send(bastBuffer);
    } catch (err) {
      return next(err);
    }
  }
);

// GET /api/v1/distributions/:id/bast/pdf - Unduh BAST berdasarkan catatan distribusi
router.get(
  '/:id/bast/pdf',
  authorize('ADMIN_SISTEM', 'ADMIN_KANTOR', 'PIMPINAN', 'MANAGER', 'MARKETING'),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { rows } = await query(
        `SELECT d.*, o.order_no, o.po_number, c.name AS client_name, c.address AS client_address
         FROM tracked_distributions d
         JOIN orders o ON o.id = d.order_id
         JOIN clients c ON c.id = o.client_id
         WHERE d.id = $1`,
        [id]
      );
      if (!rows.length) {
        throw new AppError(404, 'DISTRIBUTION_NOT_FOUND', 'Distribusi tidak ditemukan.');
      }
      const dist = rows[0];
      const downloadQuery = req.query.download === '1' ? '?download=1' : '';
      return res.redirect(`/api/v1/distributions/orders/${dist.order_id}/bast/pdf${downloadQuery}`);
    } catch (err) {
      return next(err);
    }
  }
);

export default router;
