import { publishedLhppSql } from './lhpp-status.js';
export const BAP_SCOPE_CATALOG = [
  'Pemeriksaan Data & Gambar',
  'Pemeriksaan Visual',
  'Uji Fungsi',
  'Uji Beban',
  'Pengukuran Dimensi',
  'NDT PT/MPI',
  'Pemeriksaan Area/Lokasi',
  'Pengukuran Kebisingan',
  'Pengukuran Getaran',
  'Pengukuran Pencahayaan',
  'Pengukuran Thermal',
  'Pengukuran Grounding',
  'Pemeriksaan Down Conductor',
  'Pemeriksaan Air Terminal',
  'PengujianAPAR',
  'Pengujian Alarm Kebakaran',
  'Pengujian Sprinkler',
  'Pengujian Hydrant',
  'Pemeriksaan Ruang Mesin',
  'Pemeriksaan Atas Sangkar',
  'Pemeriksaan Pit',
  'Pemeriksaan Ruang Luncur',
  'Pengujian Wall Thickness',
  'Pengujian Safety Device',
  'Uji Tarik Angkur/Lifeline',
  'Pemeriksaan Pillar & Nozzle',
  'Pemeriksaan Panel MCFA',
  'Pemeriksaan ARD'
].map((s) => (s === 'PengujianAPAR' ? 'Pengujian APAR' : s));

// Gunakan alias oo untuk order_objects. Satu unit tetap dihitung sekali.
export const incompleteDocumentsSql = `(
  NOT EXISTS (SELECT 1 FROM bap_documents b
    WHERE b.order_id=oo.order_id AND b.object_id=oo.object_id AND b.status='FINAL')
  OR EXISTS (
    SELECT 1 FROM inspection_activities ia
    WHERE ia.order_object_id=oo.id AND ia.status <> 'DIBATALKAN'
    AND NOT EXISTS (SELECT 1 FROM inspections i JOIN lhpp_documents l ON l.inspection_id=i.id
      WHERE i.activity_id=ia.id AND i.order_id=oo.order_id AND i.object_id=oo.object_id
        AND l.status IN (${publishedLhppSql}))
  )
  OR NOT EXISTS (
    SELECT 1 FROM inspections i JOIN lhpp_documents l ON l.inspection_id=i.id
    LEFT JOIN inspection_activities ia ON ia.id=i.activity_id
    WHERE i.order_id=oo.order_id AND i.object_id=oo.object_id
      AND (i.activity_id IS NULL OR ia.status <> 'DIBATALKAN') AND l.status IN (${publishedLhppSql})
  )
)`;

export function computePoUnitProgress(units = []) {
  const totalUnits = units.length;
  let unscheduledUnits = 0;
  let awaitingApprovalUnits = 0;
  let scheduledUnits = 0;
  let inProgressUnits = 0;
  let waitingBapLhppUnits = 0;
  let completedUnits = 0;
  let cancelledUnits = 0;

  for (const u of units) {
    const st = u.unit_status || 'BELUM_DIJADWALKAN';
    if (st === 'DIBATALKAN') {
      cancelledUnits += 1;
    } else if (u.incomplete_documents === false) {
      completedUnits += 1;
    } else if (st === 'BELUM_DIJADWALKAN') {
      unscheduledUnits += 1;
    } else if (st === 'MENUNGGU_PERSETUJUAN') {
      awaitingApprovalUnits += 1;
    } else if (st === 'TERJADWAL' || st === 'DITUGASKAN') {
      scheduledUnits += 1;
    } else if (st === 'SEDANG_DIPERIKSA' || st === 'CHECKLIST_BELUM_LENGKAP' || st === 'MENUNGGU_TTD') {
      inProgressUnits += 1;
    } else if (
      [
        'FORM_TERKIRIM',
        'PEMERIKSAAN_TERKIRIM',
        'LHPP_DRAF',
        'LHPP_DIPROSES',
        'LHPP_MENUNGGU_REVIEW_ADMIN',
        'LHPP_MENUNGGU_PENGESAHAN_AK3',
        'LHPP_MENUNGGU_DISTRIBUSI',
        'LHPP_SIAP_PREVIEW',
        'LHPP_FINAL',
        'BAP_DRAF',
        'BAP_DIPROSES',
        'BAP_SIAP_PREVIEW',
        'PERLU_REVISI'
      ].includes(st)
    ) {
      waitingBapLhppUnits += 1;
    } else if (
      ['LHPP_TERBIT', 'BAP_FINAL', 'SIAP_DISTRIBUSI', 'SEBAGIAN_DOKUMEN_DIKIRIM', 'SELESAI'].includes(st)
    ) {
      if (u.incomplete_documents) inProgressUnits += 1;
      else completedUnits += 1;
    }
  }

  const activeUnits = totalUnits - cancelledUnits;
  const canCompletePo = activeUnits > 0 && completedUnits === activeUnits;

  let poProgressLabel = 'Terdaftar';
  if (totalUnits > 0 && cancelledUnits === totalUnits) {
    poProgressLabel = 'Dibatalkan';
  } else if (canCompletePo) {
    poProgressLabel = 'Selesai';
  } else if (completedUnits > 0 && completedUnits < activeUnits) {
    poProgressLabel = 'Sebagian Selesai';
  } else if (waitingBapLhppUnits > 0) {
    poProgressLabel = 'Menunggu Penyelesaian Dokumen';
  } else if (inProgressUnits > 0) {
    poProgressLabel = 'Sedang Berjalan';
  } else if (scheduledUnits > 0) {
    poProgressLabel = 'Terjadwal';
  } else if (awaitingApprovalUnits > 0) {
    poProgressLabel = 'Menunggu Persetujuan Jadwal';
  } else if (unscheduledUnits > 0) {
    poProgressLabel = 'Siap Dijadwalkan';
  }

  return {
    totalUnits,
    activeUnits,
    unscheduledUnits,
    awaitingApprovalUnits,
    scheduledUnits,
    inProgressUnits,
    waitingBapLhppUnits,
    completedUnits,
    cancelledUnits,
    unscheduled: unscheduledUnits,
    awaitingApproval: awaitingApprovalUnits,
    scheduled: scheduledUnits,
    inspecting: inProgressUnits,
    waitingDocs: waitingBapLhppUnits,
    completed: completedUnits,
    cancelled: cancelledUnits,
    canCompletePo,
    poProgressLabel
  };
}

export async function syncOrderUnitStatus(
  db,
  { orderId, objectId, unitStatus, inspectorId, actorId }
) {
  if (objectId && unitStatus) {
    await db.query(
      `UPDATE order_objects
       SET unit_status = $1,
           inspector_id = COALESCE($2, inspector_id),
           updated_at = now()
       WHERE order_id = $3 AND object_id = $4`,
      [unitStatus, inspectorId || null, orderId, objectId]
    );
  }

  const { rows: ordRows } = await db.query(
    'SELECT status FROM orders WHERE id = $1 FOR UPDATE',
    [orderId]
  );
  const { rows: unitRows } = await db.query(
    `SELECT oo.unit_status, ${incompleteDocumentsSql} AS incomplete_documents FROM order_objects oo WHERE oo.order_id = $1`,
    [orderId]
  );
  if (!ordRows[0] || ordRows[0].status === 'DIBATALKAN') {
    return computePoUnitProgress(unitRows);
  }

  const progress = computePoUnitProgress(unitRows);
  const currentOrderStatus = ordRows[0].status;
  let nextOrderStatus = currentOrderStatus;

  if (progress.canCompletePo) {
    nextOrderStatus = 'SELESAI';
  } else if (progress.waitingBapLhppUnits > 0 || progress.completedUnits > 0) {
    nextOrderStatus = 'MENUNGGU_LAPORAN';
  } else if (progress.inProgressUnits > 0) {
    nextOrderStatus = 'SEDANG_DIPERIKSA';
  } else if (unitRows.some((u) => u.unit_status === 'DITUGASKAN')) {
    nextOrderStatus = 'DITUGASKAN';
  } else if (unitRows.some((u) => u.unit_status === 'TERJADWAL')) {
    nextOrderStatus = 'TERJADWAL';
  } else if (unitRows.some((u) => u.unit_status === 'MENUNGGU_PERSETUJUAN')) {
    nextOrderStatus = 'TERJADWAL';
  }

  if (nextOrderStatus !== currentOrderStatus) {
    await db.query(
      `UPDATE orders
       SET status = $1,
           completed_at = CASE WHEN $1 = 'SELESAI' THEN now() ELSE NULL END,
           updated_at = now()
       WHERE id = $2`,
      [nextOrderStatus, orderId]
    );
    await db.query(
      `INSERT INTO order_status_history (order_id, from_status, to_status, note, changed_by)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        orderId,
        currentOrderStatus,
        nextOrderStatus,
        `Status PO diperbarui otomatis berdasarkan progres unit (${progress.completedUnits}/${progress.activeUnits} unit selesai)`,
        actorId || null
      ]
    );
  }

  return progress;
}
