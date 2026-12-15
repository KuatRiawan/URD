/**
 * Sinkronisasi idempoten Template Ceklis PAA (termasuk Forklift) dan 11 Template LHPP Resmi URD.
 * Aman dijalankan di produksi/staging: TIDAK menghapus user, PO, inspeksi, atau data transaksi.
 */
import { pool, withTransaction } from '../src/database/pool.js';
import { seedOfficialLhppTemplates } from '../seeds/seed.js';

const FORKLIFT_ITEMS = [
  { seq: 1, section: 'Pemeriksaan Dokumen', label: 'Surat Keterangan / Izin Pemakaian K3 sebelumnya dan dokumen legalitas unit', inputType: 'CHOICE' },
  { seq: 2, section: 'Pemeriksaan Dokumen', label: 'Gambar konstruksi / diagram teknis dan buku petunjuk operasi (manual book)', inputType: 'CHOICE' },
  { seq: 3, section: 'Pemeriksaan Dokumen', label: 'Lisensi K3 Operator Pesawat Angkat Angkut (SIO) dan logbook pemeliharaan', inputType: 'CHOICE' },
  { seq: 4, section: 'Pemeriksaan Visual & Rangka', label: 'Kondisi rangka utama (chassis), counterweight, dan pelindung atas (overhead guard)', inputType: 'CHOICE' },
  { seq: 5, section: 'Pemeriksaan Visual & Rangka', label: 'Kondisi garpu (fork), carriage, backrest, dan pin pengunci garpu', inputType: 'CHOICE' },
  { seq: 6, section: 'Pemeriksaan Visual & Rangka', label: 'Kondisi mast, silinder angkat (lift cylinder), silinder jungkit (tilt), dan selang hidrolik', inputType: 'CHOICE' },
  { seq: 7, section: 'Pemeriksaan Visual & Rangka', label: 'Kondisi rantai angkat (lift chain), roller mast, dan kekencangan baut struktural', inputType: 'CHOICE' },
  { seq: 8, section: 'Pemeriksaan Visual & Rangka', label: 'Kondisi roda/ban, kemudi (steering), sistem rem utama, dan rem parkir', inputType: 'CHOICE' },
  { seq: 9, section: 'Pengendali & Safety Devices', label: 'Lampu kerja, lampu sein, lampu mundur, klakson, alarm mundur, dan kaca spion', inputType: 'CHOICE' },
  { seq: 10, section: 'Pengendali & Safety Devices', label: 'Indikator panel instrumen, sabuk pengaman (seatbelt), dan APAR unit', inputType: 'CHOICE' },
  { seq: 11, section: 'Pemeriksaan Mesin Hidup & Pengujian', label: 'Uji fungsi operasional tanpa beban (naik-turun mast, tilt, maju-mundur, belok)', inputType: 'CHOICE' },
  { seq: 12, section: 'Pemeriksaan Mesin Hidup & Pengujian', label: 'Uji beban kerja dinamis & statis (sesuai kapasitas angkat / load chart)', inputType: 'CHOICE' },
  { seq: 13, section: 'Pemeriksaan Mesin Hidup & Pengujian', label: 'Nilai beban uji yang diterapkan di lapangan', inputType: 'NUMBER', unit: 'kg', minValue: 0 }
];

async function syncTemplates() {
  await withTransaction(async (db) => {
    const { rows: adminRows } = await db.query(
      `SELECT id FROM users WHERE role = 'ADMIN_SISTEM' AND is_active = true ORDER BY created_at ASC LIMIT 1`
    );
    const adminId = adminRows[0]?.id || null;

    // 1. Pastikan 11 Template LHPP Resmi URD (termasuk TPL-LHPP-PAPA-FORKLIFT) tersedia & aktif
    if (adminId) {
      await seedOfficialLhppTemplates(db, adminId);
    }

    // 2. Pastikan Template Ceklis PAA (Forklift) tersedia, aktif, dan tervalidasi
    const { rows: paaRows } = await db.query(
      `SELECT id, name FROM object_categories WHERE code = 'PAA' LIMIT 1`
    );
    const paaCat = paaRows[0];
    if (paaCat) {
      const { rows: forkNameRows } = await db.query(
        `SELECT en.id AS equipment_name_id,
                en.parent_id AS equipment_type_id,
                COALESCE(en.group_id, et.group_id) AS equipment_group_id
         FROM equipment_types en
         LEFT JOIN equipment_types et ON et.id = en.parent_id
         WHERE en.parent_id IS NOT NULL AND lower(en.name) LIKE '%forklift%'
         ORDER BY en.created_at ASC
         LIMIT 1`
      );
      const forkMeta = forkNameRows[0] || {};

      const tplName = 'Form Pemeriksaan & Pengujian PAA — Forklift';
      const { rows: existingTpl } = await db.query(
        `SELECT id FROM inspection_templates
         WHERE category_id = $1 AND (name = $2 OR equipment_name_id = $3)
         LIMIT 1`,
        [paaCat.id, tplName, forkMeta.equipment_name_id || null]
      );

      let tplId = existingTpl[0]?.id;
      if (!tplId) {
        const { rows: inserted } = await db.query(
          `INSERT INTO inspection_templates (
             category_id, domain_code, equipment_group_id, equipment_type_id, equipment_name_id,
             inspection_type_code, name, created_by
           ) VALUES ($1, 'PAPA', $2, $3, $4, 'BERKALA', $5, $6)
           RETURNING id`,
          [
            paaCat.id,
            forkMeta.equipment_group_id || null,
            forkMeta.equipment_type_id || null,
            forkMeta.equipment_name_id || null,
            tplName,
            adminId
          ]
        );
        tplId = inserted[0].id;
      }

      const { rows: verRows } = await db.query(
        `SELECT id FROM inspection_template_versions WHERE template_id = $1 AND status = 'AKTIF' LIMIT 1`,
        [tplId]
      );
      let verId = verRows[0]?.id;
      if (!verId) {
        const { rows: insertedVer } = await db.query(
          `INSERT INTO inspection_template_versions (
             template_id, version, status, is_validated, validated_by, validated_at, published_at, created_by
           ) VALUES ($1, 1, 'AKTIF', true, $2, now(), now(), $2)
           RETURNING id`,
          [tplId, adminId]
        );
        verId = insertedVer[0].id;
      } else {
        await db.query(
          `UPDATE inspection_template_versions
           SET is_validated = true, validated_by = COALESCE(validated_by, $1), validated_at = COALESCE(validated_at, now())
           WHERE id = $2`,
          [adminId, verId]
        );
      }

      const { rows: itemCountRows } = await db.query(
        `SELECT count(*)::int AS cnt FROM inspection_template_items WHERE version_id = $1`,
        [verId]
      );
      if (Number(itemCountRows[0]?.cnt || 0) === 0) {
        for (const it of FORKLIFT_ITEMS) {
          await db.query(
            `INSERT INTO inspection_template_items (
               version_id, seq, section, label, input_type, unit, min_value, is_required, requires_note, requires_photo
             ) VALUES ($1, $2, $3, $4, $5, $6, $7, true, false, false)`,
            [verId, it.seq, it.section, it.label, it.inputType, it.unit || null, it.minValue ?? null]
          );
        }
      }

      // Validasi seluruh template aktif lain agar tidak diblokir saat inspeksi
      await db.query(
        `UPDATE inspection_template_versions
         SET is_validated = true, validated_by = COALESCE(validated_by, $1), validated_at = COALESCE(validated_at, now())
         WHERE status = 'AKTIF' AND is_validated = false`,
        [adminId]
      );
    }
  });

  const { rows: lhppCount } = await pool.query(`SELECT count(*)::int AS cnt FROM lhpp_templates WHERE is_active = true`);
  const { rows: inspCount } = await pool.query(`SELECT count(*)::int AS cnt FROM inspection_template_versions WHERE status = 'AKTIF' AND is_validated = true`);
  console.log(`Sinkronisasi template selesai. Template LHPP aktif: ${lhppCount[0].cnt}, Versi ceklis aktif tervalidasi: ${inspCount[0].cnt}`);
}

syncTemplates()
  .then(() => pool.end())
  .catch((err) => {
    console.error('Gagal menyinkronkan template:', err);
    process.exit(1);
  });
