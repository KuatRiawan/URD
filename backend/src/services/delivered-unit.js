import { publishedLhppSql } from './lhpp-status.js';
import { incompleteDocumentsSql, syncOrderUnitStatus } from './workflow.js';

// A standalone Suket cannot identify which Booking of a recurring unit was served.
export async function syncDeliveredUnitStatus(db, { lhppId, objectId, actorId }) {
  if (!lhppId || !objectId) return;
  const { rows: [unit] } = await db.query(
    `SELECT oo.id, oo.order_id
     FROM lhpp_documents l
     JOIN inspections i ON i.id=l.inspection_id
     JOIN order_objects oo ON oo.order_id=i.order_id AND oo.object_id=i.object_id
     JOIN orders o ON o.id=oo.order_id
     LEFT JOIN inspection_activities a ON a.id=i.activity_id
     WHERE l.id=$1 AND oo.object_id=$2 AND l.status IN (${publishedLhppSql})
       AND (i.activity_id IS NULL OR (a.order_object_id=oo.id AND a.status <> 'DIBATALKAN'))
       AND o.status <> 'DIBATALKAN' AND oo.unit_status NOT IN ('DIBATALKAN','SELESAI')
     FOR UPDATE OF oo, o`,
    [lhppId, objectId]
  );
  if (!unit) return;

  // Re-read after the lock so concurrent deliveries see each other's commits.
  const { rowCount } = await db.query(
    `SELECT 1 FROM order_objects oo WHERE oo.id=$1
       AND NOT ${incompleteDocumentsSql}
       AND NOT EXISTS (
         SELECT 1 FROM inspections i JOIN lhpp_documents l ON l.inspection_id=i.id
         LEFT JOIN inspection_activities a ON a.id=i.activity_id
         WHERE i.order_id=oo.order_id AND i.object_id=oo.object_id
           AND (i.activity_id IS NULL OR a.status <> 'DIBATALKAN')
           AND l.status IN (${publishedLhppSql}) AND l.status <> 'SELESAI_DISTRIBUSI'
           AND NOT EXISTS (
             SELECT 1 FROM suket_documents s WHERE s.lhpp_id=l.id AND s.object_id=oo.object_id
               AND s.status='TERBIT' AND s.distribution_status IN ('DIKIRIM','DITERIMA_KLIEN')
           )
       )`,
    [unit.id]
  );
  if (rowCount) {
    await syncOrderUnitStatus(db, { orderId: unit.order_id, objectId, unitStatus: 'SELESAI', actorId });
  }
}
