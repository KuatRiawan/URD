import { AppError } from '../utils/http.js';
import { computeDistributionPhase, toJakartaDateKey } from './duration-sla.js';
import { isPublishedLhpp } from './lhpp-status.js';
import { notifyRoles } from './notify.js';
import { recordAudit } from './audit.js';
import { syncOrderUnitStatus } from './workflow.js';

export async function recordDispatch(db, { id, destination, status, sentAt, referenceNo, notes, reason,
  proofFileId, requiresClient, requiresDinas, actorId, ip, fromQueue = false }) {
  await db.query('SELECT id FROM lhpp_documents WHERE id = $1 FOR UPDATE', [id]);
  const { rows: [cur] } = await db.query(
    `SELECT l.*,l.client_sent_at::text AS client_sent_at,l.dinas_sent_at::text AS dinas_sent_at,
            i.order_id,i.object_id,c.name AS client_name
     FROM lhpp_documents l JOIN inspections i ON i.id=l.inspection_id
     JOIN orders o ON o.id=i.order_id JOIN clients c ON c.id=o.client_id WHERE l.id=$1`, [id]);
  if (!cur) throw new AppError(404, 'LHPP_NOT_FOUND', 'LHPP tidak ditemukan.');

  if (!isPublishedLhpp(cur.status)) {
    throw new AppError(
      409,
      'LHPP_NOT_APPROVED',
      'Distribusi hanya dapat dicatat setelah LHPP disahkan oleh Ahli K3 Spesialis.'
    );
  }

  const isClient = destination === 'KLIEN';
  const prevSentAt = isClient ? cur.client_sent_at : cur.dinas_sent_at;
  const prevStatus = isClient ? cur.client_distribution_status : cur.dinas_distribution_status;
  if (prevStatus === 'DITERIMA' && status !== 'DITERIMA') {
    throw new AppError(409, 'RECEIPT_LOCKED', 'Penerimaan sudah tercatat untuk tujuan ini.');
  }
  const newSentAtStr = sentAt || null;
  const prevSentAtStr = toJakartaDateKey(prevSentAt);

  if (['DIKIRIM', 'DITERIMA'].includes(status) && !newSentAtStr) {
    throw new AppError(
      400,
      'SENT_DATE_REQUIRED',
      `Tanggal pengiriman aktual ke ${isClient ? 'Klien' : 'Dinas'} wajib diinput secara manual.`
    );
  }

  if (newSentAtStr && newSentAtStr > toJakartaDateKey(new Date())) {
    throw new AppError(400, 'FUTURE_SENT_DATE', 'Tanggal kirim aktual tidak boleh di masa depan.');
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

  if ((!nextReqClient && cur.client_sent_at) || (!nextReqDinas && cur.dinas_sent_at)) {
    throw new AppError(409, 'DESTINATION_IN_USE', 'Tujuan yang sudah dikirim tidak dapat dinonaktifkan.');
  }
  if (!nextReqClient && !nextReqDinas) {
    throw new AppError(400, 'DESTINATION_REQUIRED', 'Pilih minimal satu tujuan distribusi.');
  }
  if (!(isClient ? nextReqClient : nextReqDinas) && (fromQueue || status !== 'BELUM_DIKIRIM')) {
    throw new AppError(409, 'DESTINATION_DISABLED', 'Tujuan ini sudah tidak aktif.');
  }
  if (fromQueue) {
    const matches = await db.query(
      `SELECT id FROM document_distributions WHERE document_type='LHPP'
       AND document_id=$1 AND target_destination=$2`, [id, isClient ? 'KLIEN' : 'DISNAKER']);
    if (matches.rowCount !== 1) throw new AppError(409, 'AMBIGUOUS_QUEUE', 'Periksa penerima ganda di antrean.');
  }
  if (proofFileId) {
    const proof = await db.query(
      `SELECT id FROM file_attachments WHERE id=$1 AND owner_type='DISTRIBUTION_PROOF'
       AND deleted_at IS NULL AND (owner_id=$2 OR owner_id IN (
         SELECT id FROM document_distributions WHERE document_type='LHPP' AND document_id=$2 AND target_destination=$3))`,
      [proofFileId,id,isClient ? 'KLIEN' : 'DISNAKER']);
    if (!proof.rowCount) throw new AppError(400,'INVALID_PROOF','Bukti tidak sesuai dengan pengiriman ini.');
  }

  // Baris LHPP sudah terkunci. Retry identik tidak membuat riwayat dan notifikasi baru.
  const prefix = isClient ? 'client' : 'dinas';
  if (prevStatus === status && prevSentAtStr === newSentAtStr
      && nextReqClient === (cur.requires_client_distribution !== false)
      && nextReqDinas === (cur.requires_dinas_distribution !== false)
      && (!referenceNo || referenceNo === cur[`${prefix}_reference_no`])
      && (!notes || notes === cur[`${prefix}_distribution_notes`])
      && (!proofFileId || proofFileId === cur[`${prefix}_proof_file_id`])) return cur;

  let recipientName = null;
  if (status === 'DITERIMA') {
    if (![referenceNo, notes, cur[prefix + '_reference_no'], cur[prefix + '_distribution_notes']]
      .some(value => value?.trim()) && !proofFileId && !cur[prefix + '_proof_file_id']) {
      throw new AppError(400, 'DELIVERY_EVIDENCE_REQUIRED', 'Cantumkan resi atau catatan penerima.');
    }
    if (!['DIKIRIM', 'DITERIMA'].includes(prevStatus)) {
      throw new AppError(409, 'DISPATCH_REQUIRED', 'Catat pengiriman sebelum mengonfirmasi penerimaan.');
    }
    await prepareQueue(db, {...cur, requires_client_distribution:nextReqClient,
      requires_dinas_distribution:nextReqDinas}, cur, actorId);
    const recipients = await db.query(
      `SELECT recipient_name FROM document_distributions WHERE document_type='LHPP'
       AND document_id=$1 AND target_destination=$2`, [id, isClient ? 'KLIEN' : 'DISNAKER']);
    if (recipients.rowCount !== 1 || !recipients.rows[0].recipient_name?.trim()) {
      throw new AppError(409, 'RECIPIENT_REQUIRED', 'Periksa identitas penerima di antrean distribusi.');
    }
    recipientName = recipients.rows[0].recipient_name;
  }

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
        newSentAtStr ? actorId : null,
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
        newSentAtStr ? actorId : null,
        referenceNo !== undefined ? referenceNo : null,
        notes !== undefined ? notes : null,
        proofFileId || null,
        id
      ]
    );
  }

  await db.query(
    `INSERT INTO lhpp_distribution_history
       (lhpp_id, destination, action, previous_sent_at, new_sent_at, previous_status, new_status, reference_no, reason, notes, proof_file_id, actor_id, recipient_name)
     VALUES ($1, $2, $3, $4::date, $5::date, $6, $7, $8, $9, $10, $11, $12, $13)`,
    [
      id,
      destination,
      prevSentAtStr && newSentAtStr !== prevSentAtStr ? 'DATE_OR_STATUS_UPDATED' : 'DISPATCH_RECORDED',
      prevSentAtStr,
      newSentAtStr,
      prevStatus,
      status,
      referenceNo || cur[prefix + '_reference_no'] || null,
      reason ? String(reason).trim() : null,
      notes || cur[prefix + '_distribution_notes'] || null,
      proofFileId || cur[prefix + '_proof_file_id'] || null,
      actorId,
      recipientName
    ]
  );

  const { rows: afterRows } = await db.query(`SELECT *,client_sent_at::text AS client_sent_at,dinas_sent_at::text AS dinas_sent_at FROM lhpp_documents WHERE id = $1`, [id]);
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

  if (nextLhppStatus === 'SELESAI_DISTRIBUSI' && cur.order_id && cur.object_id) {
    await syncOrderUnitStatus(db, {
      orderId: cur.order_id,
      objectId: cur.object_id,
      unitStatus: 'SELESAI',
      actorId
    });
  }

  if (!fromQueue) await syncQueue(db, afterRows[0], cur, destination, actorId);
  await notifyRoles(
    {
      roles: ['ADMIN_KANTOR', 'PIMPINAN'],
      type: isClient ? 'LHPP_SENT_TO_CLIENT' : 'LHPP_SENT_TO_DINAS',
      title: `Distribusi LHPP (${isClient ? 'Klien' : 'Dinas'}): ${cur.lhpp_no || cur.object_name}`,
      body: `Status tujuan ${isClient ? 'Klien' : 'Dinas'}: ${status} · Progres keseluruhan: ${phase.label}.`,
      link: `/app/lhpp?lhppId=${id}`
    },
    db
  );

  await recordAudit(
    {
      userId: actorId,
      action: isClient ? 'LHPP_DIST_CLIENT_UPDATE' : 'LHPP_DIST_DINAS_UPDATE',
      entity: 'lhpp_documents',
      entityId: id,
      summary: { destination, status, sentAt: newSentAtStr, referenceNo, reason, nextLhppStatus },
      ip
    },
    db
  );

  return afterRows[0];
}

// LHPP dikunci sebelum antrean agar kedua jalur mengikuti urutan yang sama.
export async function prepareQueue(db, report, context, actorId) {
  for (const [target, recipient, media, required] of [
    ['KLIEN', context.client_name, 'PORTAL', report.requires_client_distribution],
    ['DISNAKER', 'Seksi Pengawasan K3 Disnaker', 'LANGSUNG', report.requires_dinas_distribution]
  ]) {
    if (!required) continue;
    await db.query(
      `INSERT INTO document_distributions
        (document_type,document_id,document_no,order_id,object_id,target_destination,recipient_name,
         dispatch_media,status,dispatched_by,dispatch_date)
       SELECT 'LHPP',$1,$2,$3,$4,$5,$6,$7,'SIAP_DIKIRIM', $8,NULL
       WHERE NOT EXISTS (SELECT 1 FROM document_distributions
         WHERE document_type='LHPP' AND document_id=$1 AND target_destination=$5)`,
      [report.id,report.lhpp_no,context.order_id,context.object_id,target,recipient,media,actorId]);
  }
}

async function syncQueue(db, report, context, destination, actorId) {
  await prepareQueue(db, report, context, actorId);
  const key = destination === 'KLIEN' ? 'client' : 'dinas';
  const state = report[key + '_distribution_status'];
  const { rowCount } = await db.query(
    `UPDATE document_distributions SET status=$3, dispatch_date=$4, tracking_reference=$5, notes=$6,
       proof_file_id=$7, dispatched_by=$8, updated_at=now()
     WHERE document_type='LHPP' AND document_id=$1 AND target_destination=$2`,
    [report.id, key === 'client' ? 'KLIEN' : 'DISNAKER', state === 'DALAM_PROSES' ? 'SIAP_DIKIRIM' : state,
      toJakartaDateKey(report[key + '_sent_at']),report[key + '_reference_no'],report[key + '_distribution_notes'],
      report[key + '_proof_file_id'],actorId]);
  if (rowCount > 1) throw new AppError(409,'AMBIGUOUS_QUEUE','Ada beberapa penerima. Periksa antrean distribusi terlebih dahulu.');
}
