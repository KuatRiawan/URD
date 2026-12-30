import { AppError } from '../utils/http.js';
import { cleanFactualText } from '../utils/factual-data.js';

/**
 * Synchronizes a unit's serial number atomically inside the active transaction:
 * - enforces per-Booking uniqueness (409 DUPLICATE_UNIT_SERIAL)
 * - updates test_objects.serial_number when safe (no cross-client collision and not mutating a shared historical unit)
 * - updates non-FINAL bap_documents.document_data.serial_number for this (order_id, object_id)
 * - updates any inspection_results item labeled "Nomor Seri" / "No. Seri" for this inspection
 */
export async function syncUnitSerialNumber(db, { inspectionId, orderId, objectId, rawSerial, skipInspectionUpdate = false }) {
  if (rawSerial !== null && rawSerial !== undefined && typeof rawSerial !== 'string') {
    throw new AppError(400, 'INVALID_SERIAL', 'Nomor seri harus berupa teks hingga 120 karakter.');
  }
  const trimmed = typeof rawSerial === 'string' ? rawSerial.trim() : '';
  if (trimmed.length > 120) {
    throw new AppError(400, 'INVALID_SERIAL', 'Nomor seri harus berupa teks hingga 120 karakter.');
  }

  const cleanSerial = cleanFactualText(trimmed) || '';
  const displaySerial = cleanSerial || '-';

  // Lock order -> test_object row deterministically with advisory lock on order serial check
  await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1::text, 0))', [orderId]);

  const { rows: [unit] } = await db.query(
    `SELECT o.client_id, t.serial_number AS object_serial
     FROM orders o
     JOIN test_objects t ON t.id = $2
     WHERE o.id = $1
     FOR UPDATE OF t`,
    [orderId, objectId]
  );
  if (!unit) return { cleanSerial, displaySerial };

  if (cleanSerial) {
    const duplicate = await db.query(
      `SELECT 1 FROM order_objects oo
       JOIN test_objects t ON t.id = oo.object_id
       LEFT JOIN inspections i ON i.order_id = oo.order_id AND i.object_id = oo.object_id
       LEFT JOIN inspection_activities ia ON ia.id = i.activity_id
       WHERE oo.order_id = $1
         AND oo.object_id <> $2
         AND oo.unit_status <> 'DIBATALKAN'
         AND ia.status IS DISTINCT FROM 'DIBATALKAN'
         AND lower(coalesce(nullif(nullif(btrim(i.general_data->>'serial_number'), ''), '-'), btrim(t.serial_number))) = lower($3)
       LIMIT 1`,
      [orderId, objectId, cleanSerial]
    );
    if (duplicate.rowCount) {
      throw new AppError(
        409,
        'DUPLICATE_UNIT_SERIAL',
        'Nomor seri ini sudah digunakan unit lain di Booking yang sama. Periksa kembali pelat alat dan unit yang Anda pilih.'
      );
    }
  }

  const otherOrderRes = await db.query(
    `SELECT 1 FROM order_objects oo
     JOIN orders o2 ON o2.id = oo.order_id
     WHERE oo.object_id = $1
       AND oo.order_id <> $2
       AND oo.unit_status <> 'DIBATALKAN'
       AND o2.status <> 'DIBATALKAN'
     LIMIT 1`,
    [objectId, orderId]
  );
  const isDedicatedToThisOrder = otherOrderRes.rowCount === 0;

  if (!cleanSerial) {
    if (isDedicatedToThisOrder) {
      await db.query(
        `UPDATE test_objects SET serial_number = '-', updated_at = now() WHERE id = $1`,
        [objectId]
      );
    }
  } else {
    const clientDupRes = await db.query(
      `SELECT id FROM test_objects
       WHERE client_id = $1
         AND id <> $2
         AND serial_number IS NOT NULL
         AND btrim(serial_number) NOT IN ('', '-')
         AND lower(btrim(serial_number)) = lower($3)
       LIMIT 1`,
      [unit.client_id, objectId, cleanSerial]
    );
    const hasClientCollision = clientDupRes.rowCount > 0;
    const objectHasNoRealSerial = !cleanFactualText(unit.object_serial);
    if (!hasClientCollision && (isDedicatedToThisOrder || objectHasNoRealSerial)) {
      await db.query(
        `UPDATE test_objects SET serial_number = $1, updated_at = now() WHERE id = $2`,
        [cleanSerial, objectId]
      );
    }
  }

  if (inspectionId && !skipInspectionUpdate) {
    await db.query(
      `UPDATE inspections
       SET general_data = CASE
             WHEN $1::text IS NULL THEN COALESCE(general_data, '{}'::jsonb) - 'serial_number'
             ELSE jsonb_set(COALESCE(general_data, '{}'::jsonb), '{serial_number}', to_jsonb($1::text), true)
           END,
           updated_at = now()
       WHERE id = $2`,
      [cleanSerial || null, inspectionId]
    );
  }

  await db.query(
    `UPDATE bap_documents
     SET document_data = jsonb_set(
           COALESCE(document_data, '{}'::jsonb),
           '{serial_number}',
           to_jsonb($1::text),
           true
         ),
         updated_at = now()
     WHERE order_id = $2 AND object_id = $3 AND status <> 'FINAL'`,
    [displaySerial, orderId, objectId]
  );

  if (inspectionId) {
    await db.query(
      `UPDATE inspection_results ir
       SET text_value = $1, updated_at = now()
       FROM inspection_template_items ti
       WHERE ir.item_id = ti.id
         AND ir.inspection_id = $2
         AND ti.label ~* '(nomor\\s+seri|no\\.?\\s*seri)'`,
      [cleanSerial || null, inspectionId]
    );
  }

  return { cleanSerial, displaySerial };
}
