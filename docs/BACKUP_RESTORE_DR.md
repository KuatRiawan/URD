# Backup, Restore & Disaster Recovery (DR) — URD

Dokumen ini menetapkan strategi pencadangan otomatis, enkripsi, verifikasi pemulihan, serta target pemulihan operasional untuk database PostgreSQL dan penyimpanan berkas (`storage/uploads`) PT Upaya Riksa Daya.

---

## 1. Sasaran Pemulihan (RPO & RTO) — Usulan Operasional

| Parameter | Nilai Target | Keterangan |
|---|---|---|
| **RPO (Recovery Point Objective)** | Maksimal 24 jam (harian) atau 1 jam bila WAL archiving diaktifkan | Dengan cron harian `scripts/backup-urd.sh`, data maksimal sejak backup harian terakhir; dapat diperketat dengan scheduled backup tiap 6 jam / PITR WAL |
| **RTO (Recovery Time Objective)** | <= 2 jam untuk pemulihan penuh PostgreSQL + storage dokumen | Diukur berdasarkan restore skema+data (`~1-5 menit` pada skala dataset URD saat ini) ditambah waktu sinkronisasi container/storage |
| **Frekuensi Backup** | Harian (otomatis via cron/systemd timer jam 02:00 WIB) + wajib sebelum migrasi/rilis | Menjalankan `./scripts/backup-urd.sh` |
| **Periode Retensi** | 30 hari lokal terenkripsi + salinan off-site terpisah (`BACKUP_RETENTION_DAYS=30`) | Pembersihan otomatis direktori backup yang lebih tua dari `BACKUP_RETENTION_DAYS` |
| **Pemilik Restore (DR Owner)** | Administrator Sistem / DevOps URD *(perlu penetapan nama personel resmi)* | |

---

## 2. Mekanisme Backup & Enkripsi (`scripts/backup-urd.sh`)

Setiap eksekusi `scripts/backup-urd.sh` menghasilkan satu direktori bertimestamp UTC (`urd-backup-YYYYMMDDTHHMMSSZ/`) berisi:
1. `db.dump` / `db.dump.enc` — PostgreSQL custom archive (`pg_dump --format=custom --no-owner --no-privileges`).
2. `uploads.tar.gz` / `uploads.tar.gz.enc` — Arsip seluruh dokumen lampiran, tanda tangan digital, foto lapangan, dan templat `.docx` pada `STORAGE_DIR` pada titik waktu yang sama dengan backup DB.
3. `manifest.sha256` — Checksum SHA-256 seluruh artefak backup.
4. `metadata.json` — Timestamp, status enkripsi, jumlah tabel, jumlah migrasi, versi `pg_dump` (tanpa password atau URL DB).

- **Enkripsi:** Ketika `BACKUP_ENCRYPTION_KEY` disetel, berkas `db.dump` dan `uploads.tar.gz` dienkripsi menggunakan `openssl enc -aes-256-cbc -pbkdf2 -salt`, lalu berkas plaintext perantara dihapus segera.
- **Pemisahan Failure Domain:** Direktori `BACKUP_DIR` pada produksi wajib diarahkan ke mount/object storage terpisah (mis. S3-compatible/off-site bucket dengan akses write-only/versioning) — bukan di dalam volume PostgreSQL primer.
- **Monitoring Kegagalan:** Kegagalan pada tahap mana pun memicu hook `ALERT_WEBHOOK_URL` bila dikonfigurasi.

---

## 3. Prosedur Pemulihan & Uji Restore Terisolasi (`scripts/restore-verify.sh`)

Untuk membuktikan backup benar-benar dapat dipulihkan (bukan hanya eksis), jalankan secara berkala pada host staging/terisolasi:

```bash
DATABASE_ADMIN_URL="postgres://urd:<ADMIN_PW>@localhost:5433/postgres" \
SOURCE_DATABASE_URL="postgres://urd:<SOURCE_PW>@localhost:5433/<SOURCE_DB>" \
BACKUP_ENCRYPTION_KEY="<KEY>" \
./scripts/restore-verify.sh /path/ke/urd-backup-<STAMP>
```

Skrip `restore-verify.sh` akan:
1. Memverifikasi `manifest.sha256`.
2. Mendekripsi `db.dump.enc` dan `uploads.tar.gz.enc` ke direktori sementara.
3. Membuat database sementara terisolasi (`urd_restore_verify_*`) dan **selalu menghapusnya** saat selesai/gagal (`trap EXIT`).
4. Menjalankan `pg_restore --no-owner --no-privileges --exit-on-error`.
5. Memeriksa jumlah migrasi (`schema_migrations`), jumlah foreign key & indeks, menghitung referensi FK yatim (harus `0`), dan membandingkan jumlah baris tabel kritikal terhadap database sumber.
6. Mengekstrak arsip `uploads.tar.gz` ke direktori sementara untuk memastikan arsip dokumen utuh dan terbaca.

---

## 4. Hasil Uji Restore Terisolasi Nyata (9 Desember 2026)

Detail log tersedia pada [backup_restore_verify.txt](file:///Users/mac/Project/URD/docs/PRODUCTION_EVIDENCE/backup_restore_verify.txt):

1. **Uji terhadap `urd_dev` (Database Development Historis):** **FAIL — Mendeteksi Temuan `DATA-INT-01`**
   - Backup terenkripsi AES-256-CBC dan verifikasi SHA-256 berhasil (`56` tabel, `43` migrasi; ukuran arsip uploads dev `~634 MB` akibat akumulasi berkas uji).
   - `pg_restore --exit-on-error` menolak restore karena menemukan **data yatim historis** di `urd_dev` (termasuk 2 baris `assignments.assigned_by` per Nov 2026 yang mereferensikan UUID user yang sudah tidak ada, serta total 19 kelompok FK yatim historis dev).
   - **Kesimpulan Operasional:** Skrip verifikasi berhasil mencegah database development yang kotor dipromosikan ke staging/produksi. Lingkungan staging/produksi wajib dimulai dari migrasi bersih (`001`–`041`), bukan klon `urd_dev`.
2. **Uji terhadap `urd_test` (Database Hasil Migrasi & Seed Bersih):** **PASS (100% Parity)**
   - Backup terenkripsi + SHA-256 (`OK`) → restore ke DB terisolasi `urd_restore_verify_*` → **0 kesalahan**, `43` migrasi, `156` foreign keys, `182` indexes, `0` referensi FK yatim, **100% kecocokan jumlah baris** (`users=10`, `clients=5`, `orders=6`, `test_objects=10`, `inspections=9`, `bap=9`, `lhpp=1`, `audit_logs=80`), dan ekstraksi sampel arsip `uploads` berhasil sebelum DB sementara dihapus otomatis.

---

## 5. Batasan Backup SQL dari Konsol Super Admin (`POST /api/v1/system-settings/backups`)

Fitur unduh backup di konsol Super Admin bukan pengganti mekanisme DR utama (`scripts/backup-urd.sh`). Batasannya:

1. **Bukan dump DDL lengkap.** Berkas hanya memuat komentar metadata dan `INSERT ... ON CONFLICT DO NOTHING` + `setval` sequence. Objek skema (tabel, constraint, index, view, trigger, function, tipe enum, ekstensi) tidak dibuat ulang oleh berkas ini; pemulihan wajib memakai database kosong yang sudah menjalankan seluruh migrasi `001`–terbaru terlebih dahulu.
2. **Redaksi kredensial parsial.** Nilai `smtp_configuration` dan `whatsapp_gateway` pada `system_settings` disamarkan pada dump. Kredensial gateway harus diisi ulang dari secret manager saat restore; jika tidak, fitur pengiriman email/WhatsApp tidak akan berfungsi.
3. **Data sensitif tetap ada.** Tabel `users` diekspor dengan `password_hash` (bcrypt) agar pemulihan akun tetap mungkin; tabel lain memuat data klien dan dokumen operasional. Berkas dump dari endpoint ini tidak dienkripsi di aplikasi dan harus disimpan di media terenkripsi dengan akses terbatas, lalu dihapus setelah selesai.
4. **Kegagalan ekspor tidak boleh menghasilkan arsip parsial.** Jika satu tabel gagal diekspor, endpoint mengembalikan `500 BACKUP_EXPORT_FAILED` dan tidak menyimpan arsip.
5. **Verifikasi restore.** Backup produksi tetap wajib melalui `scripts/backup-urd.sh` + `scripts/restore-verify.sh` pada database terisolasi sebelum dinyatakan layak DR.
