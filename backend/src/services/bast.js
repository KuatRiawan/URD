import { query } from '../database/pool.js';
import { publishedLhppSql } from './lhpp-status.js';

// Satu baris per unit. Suket harus terkait dengan LHPP pada Booking yang sama.
export async function listBastUnits(orderId) {
  const { rows } = await query(
    `SELECT oo.unit_status, t.id AS object_id, t.name AS object_name, t.serial_number,
            oc.code AS category_code, oc.name AS category_name, b.bap_no,
            string_agg(DISTINCT l.lhpp_no, ', ' ORDER BY l.lhpp_no) AS lhpp_no,
            string_agg(DISTINCT s.suket_no, ', ' ORDER BY s.suket_no) AS suket_no,
            to_char(MAX(s.valid_until), 'YYYY-MM-DD') AS suket_valid_until
     FROM order_objects oo
     JOIN test_objects t ON t.id=oo.object_id
     JOIN object_categories oc ON oc.id=t.category_id
     LEFT JOIN bap_documents b ON b.order_id=oo.order_id AND b.object_id=oo.object_id AND b.status='FINAL'
     LEFT JOIN inspections i ON i.order_id=oo.order_id AND i.object_id=oo.object_id
     LEFT JOIN inspection_activities a ON a.id=i.activity_id
     LEFT JOIN lhpp_documents l ON l.inspection_id=i.id AND l.status IN (${publishedLhppSql})
       AND a.status IS DISTINCT FROM 'DIBATALKAN'
     LEFT JOIN suket_documents s ON s.lhpp_id=l.id AND s.object_id=oo.object_id AND s.status='TERBIT'
     WHERE oo.order_id=$1 AND oo.unit_status <> 'DIBATALKAN'
     GROUP BY oo.unit_status,t.id,t.name,t.serial_number,oc.code,oc.name,b.bap_no ORDER BY t.name,t.id`, [orderId]);
  return rows;
}
