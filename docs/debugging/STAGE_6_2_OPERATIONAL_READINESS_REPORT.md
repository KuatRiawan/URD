# URD — STAGE 6.2: Final Operational Validation & Release Readiness Report

- **Tanggal:** 28 Desember 2026
- **Branch aktif:** `feature/uiux-final-audit` (baseline Stage 6.1 `0bca6e9`; `develop` utuh di `c95bbe3`; `main` utuh di `c2e23c8`)
- **Lingkungan Pengujian:** Lokal macOS, Node.js v22.20.0, React + Vite (`:5173`), Express (`:4000`), PostgreSQL 18.3 (`:5433/urd_dev`, `urd_test`), Headless Google Chrome (`puppeteer-core`).
- **Rekomendasi Akhir:** **SIAP MEMASUKI CONTROLLED STAGING / UAT — BELUM `PRODUCTION READY`** *(perangkat fisik Android/iOS, pengiriman WA/SMTP eksternal nyata, paritas PostgreSQL 16 produksi, dan pembersihan orphan FK legacy `urd_dev` belum diselesaikan).*

---

## 1. Ringkasan Status per Workstream

| No | Workstream | Status | Ringkasan Bukti |
|---:|---|---|---|
| 1 | **Distribusi Dokumen (P0)** | **PASS** | Validasi resi kosong, HTTP `500` recovery (input utuh), double-click guard sinkron (`PATCH = 1`), persistensi reload, sinkronisasi `document_distributions` + `lhpp_documents`, audit trail `DOCUMENT_DISTRIBUTION_UPDATE` lengkap 10 field, guard duplikat `409 DISTRIBUTION_DUPLICATE`. |
| 2 | **Penomoran Dokumen** | **PASS** | Root cause `{COUNTER}` ditemukan & diperbaiki (`normalizeAutoNumbering`), BAST PDF terhubung ke `auto_numbering.bast_prefix`, 20-way concurrency `0` duplikat, 5-way concurrent `POST /orders` `0` duplikat. Nomor historis tidak diubah. |
| 3 | **Kesiapan Perangkat Inspector** | **PARTIAL** *(Kode `PASS` / Fisik `NOT TESTED`)* | EXIF `imageOrientation: 'from-image'` ditambahkan di `image.js`; safe-area & `dvh` diaudit. Perangkat fisik Android/iOS **NOT TESTED** — checklist manual tersedia di [INSPECTOR_DEVICE_UAT_CHECKLIST.md](INSPECTOR_DEVICE_UAT_CHECKLIST.md). |
| 4 | **Integrasi Eksternal (WA/SMTP)** | **PARTIAL** *(Otomatis `PASS` / Live `NOT TESTED`)* | Retry, timeout, dedupe idempotensi, SSRF blocking, audit log `SYSTEM_TEST_EMAIL`/`SYSTEM_TEST_WHATSAPP`, dan penyelarasan skema `reminder_templates` flat/nested `PASS`. Pengiriman nyata ke gateway eksternal **NOT TESTED** (tidak ada pesan ke klien nyata). |
| 5 | **Database & Kompatibilitas** | **PARTIAL** | Migrasi `054`–`057` & PostgreSQL 18.3 `PASS`. Backup SQL dump aplikasi diperkuat (`setval`, `Buffer`, safe `session_replication_role`) + SHA-256 `PASS`. `pg_dump` isolated restore cocok **59/59 tabel, 10/10 row counts, 12/12 sequences**, namun strict `ON_ERROR_STOP=1` gagal di **2 orphan FK legacy `assignments.assigned_by` (`urd_dev`)** + 7 orphan `inspector_competencies` yang sudah dikenal. PostgreSQL 16 live runtime **NOT TESTED** (Docker daemon offline). |
| 6 | **Regression & Security** | **PASS** | BE **36/36 file (366/366 test PASS)**, FE **32/32 file (126/126 test PASS)**, ESLint **0/0**, Vite build **PASS (`26.69s`)**, Chrome E2E Stage 6.2 **PASS (0 console/page/HTTP error)**, matriks keamanan AK3/RBAC **9/9 skenario ditolak/diizinkan backend**. |
| 7 | **Git Safety** | **PASS** | Perubahan terisolasi pada `feature/uiux-final-audit`; tidak ada merge, force push, reset, atau hapus branch; `develop` (`c95bbe3`) dan `main` (`c2e23c8`) tidak tersentuh. |

---

## 2. Temuan, Root Cause, Perbaikan & Bukti Pengujian

### `S62-01` (P0) — Race Double-Click Sinkron pada `DocumentDistributionPage` & Modal Belum Terkunci
- **Gejala:** Saat pengujian live Chrome E2E Stage 6.2 mengetuk tombol `Simpan Pengiriman` dua kali dalam tick yang sama, **2 request `PATCH /api/v1/distributions/:id/status`** sempat terkirim sebelum React menyelesaikan re-render `disabled={submitting}`. Selain itu tombol `Batal`, backdrop, dan `Escape` belum dikunci saat `submitting`, serta `modalError` lama tidak dibersihkan saat modal baru dibuka.
- **Root cause:** Guard `if (submitting) return;` bergantung pada state React asinkron.
- **Perbaikan:**
  - [DocumentDistributionPage.jsx](file:///Users/mac/Project/URD/frontend/src/features/distributions/DocumentDistributionPage.jsx): menambah mutex sinkron `submitInFlightRef` (`useRef(false)`), membersihkan `modalError` di `openUpdateModal`, dan guard awal `if (!selectedItem || submitting || submitInFlightRef.current) return;`.
  - [UpdateDistributionModal.jsx](file:///Users/mac/Project/URD/frontend/src/features/distributions/components/UpdateDistributionModal.jsx): `closeOnBackdrop={!submitting}`, `closeOnEscape={!submitting}`, serta `disabled={submitting}` pada `Batal` dan seluruh kontrol form.
- **Bukti Verifikasi:** Re-run live Chrome E2E (`task-2873`) membuktikan **`patchRequestCountOnDoubleClick: 1`**, validasi resi kosong `KURIR_FISIK` inline, recovery HTTP `500` mempertahankan `RESI-QA-S62-20261228`, dan reload halaman tetap menampilkan `Telah Dikirim` + resi.

### `S62-02` (P1) — Audit Log Distribusi Kurang Lengkap
- **Root cause:** `PATCH /distributions/:id/status` hanya mencatat `{ status, trackingReference }` di `audit_logs.summary` (kehilangan nilai efektif ketika field diwarisi dari record sebelumnya).
- **Perbaikan:** [distributions/routes.js](file:///Users/mac/Project/URD/backend/src/modules/distributions/routes.js) memperkaya payload `DOCUMENT_DISTRIBUTION_UPDATE` menjadi 10 field: `previousStatus`, `status`, `documentType`, `documentNo`, `targetDestination`, `recipientName`, `dispatchMedia`, `dispatchDate`, `trackingReference`, `notes`. *(Nama aksi lama dipertahankan agar kompatibel mundur.)*
- **Bukti PostgreSQL (Live E2E `PO-QA-S61-967494` / `LHPP-URD/2026/XII/0006`):**
  - `document_distributions`: `status='DIKIRIM'`, `tracking_reference='RESI-QA-S62-20261228'`, `dispatch_media='KURIR_FISIK'`, `dispatch_date='2026-12-28'`, `recipient_name='PT QA Stage61 967494'`, `notes='Uji distribusi Stage 6.2'`.
  - `lhpp_documents`: `client_distribution_status='DIKIRIM'`, `client_reference_no='RESI-QA-S62-20261228'`, `client_sent_at='2026-12-28'`.
  - `audit_logs`: `action='DOCUMENT_DISTRIBUTION_UPDATE'` dengan seluruh 10 field terverifikasi.

### `S62-03` (P1) — Skema Legacy `auto_numbering` Tanpa `{COUNTER}` Menonaktifkan Tombol Simpan Super Admin
- **Root cause:** Baris `system_settings` `key='auto_numbering'` di `urd_dev` menyimpan skema legacy (`po_prefix: "PO-URD"`, `bap_prefix: "BAP-URD"`, `lhpp_prefix: "LHPP-URD"`, `suket_prefix: "560/URD/SUKET-K3"` serta `*_pattern` dengan token `{YYYY}`, `{MM}`, `{CAT}`, `{SEQ:4}`). `DocumentNumberingSection.jsx` memeriksa `{COUNTER}` secara ketat sehingga 3 field tampak merah dan tombol Simpan terkunci.
- **Perbaikan:**
  - [system-settings-service.js](file:///Users/mac/Project/URD/backend/src/services/system-settings-service.js): mengekspor `DEFAULT_AUTO_NUMBERING` dan `normalizeAutoNumbering(stored)` untuk mengonversi `*_pattern` legacy dan menambahkan `/{YEAR}/{ROMAN_MONTH}/{COUNTER}` pada prefix polos tanpa mengubah nomor historis.
  - [system-settings/routes.js](file:///Users/mac/Project/URD/backend/src/modules/system-settings/routes.js): menerapkan `normalizeAutoNumbering` pada `GET /` dan `GET /keys/:key` (+ fallback `DEFAULT_AUTO_NUMBERING`).
  - [distributions/routes.js](file:///Users/mac/Project/URD/backend/src/modules/distributions/routes.js) & [orders/routes.js](file:///Users/mac/Project/URD/backend/src/modules/orders/routes.js): menghubungkan generator `BAST` PDF ke `formatDocumentNumber('bast', ...)`.
- **Bukti Verifikasi:** Screenshot [07-settings-numbering-fixed.png](stage6-2-evidence/07-settings-numbering-fixed.png) menunjukkan **`0` warning `{COUNTER}`, `6/6` badge `Pola Valid`, dan tombol `Simpan Format Nomor Dokumen` aktif**. 20-way concurrency (`bap`, `lhpp`, `order`, `assignment`, `bast` + format `suket`) menghasilkan **20/20 unik**; 5-way concurrent `POST /orders` menghasilkan **5/5 `order_no` unik**.
- **Catatan Desain (Backward Compatibility):**
  - `orders.order_no` tetap memakai `ORD/{YYYYMM}/{SEQ}` via `order_no_seq` (dijaga unik oleh constraint `orders_order_no_key`) agar kontrak laporan dan tes lama tidak pecah.
  - Nomor `suket_no` diterbitkan eksternal oleh Disnaker dan dicatat manual oleh Admin (`suket_no_seq` memang tidak ada di PostgreSQL).

### `S62-04` (P2) — Ketidakcocokan Skema `reminder_templates` (Flat vs Nested)
- **Root cause:** `SuperAdminConsole.jsx` menyimpan key flat (`h30_subject`, `h30_message`, `h14_*`, `h7_*`) dengan token `{SERIAL_NUMBER}`, sedangkan `client-reminders.js` hanya membaca struktur nested `templates[stage].whatsapp_body` / `body`.
- **Perbaikan:** [client-reminders.js](file:///Users/mac/Project/URD/backend/src/services/client-reminders.js) sekarang mendukung keduanya (nested lama & flat `SuperAdminConsole`), termasuk token `{SERIAL_NUMBER}` dan `{stage}_subject`.
- **Bukti:** Unit test `buildReminderMessage` lulus di `stage6-2-operational-readiness.test.js`.

### `S62-05` (P2) — Orientasi EXIF Foto Kamera Seluler
- **Perbaikan:** [image.js](file:///Users/mac/Project/URD/frontend/src/lib/utils/image.js) menggunakan `createImageBitmap(file, { imageOrientation: 'from-image' })` dengan fallback aman untuk browser seluler lama.
- **Status Perangkat Fisik:** `NOT TESTED` — gunakan [INSPECTOR_DEVICE_UAT_CHECKLIST.md](INSPECTOR_DEVICE_UAT_CHECKLIST.md).

### `S62-06` (P1) — Hardening Dump Backup SQL Aplikasi & Temuan Orphan FK `urd_dev`
- **Perbaikan Dump:** [system-settings/routes.js](file:///Users/mac/Project/URD/backend/src/modules/system-settings/routes.js) memperbarui `generateGenuineSqlDump()` agar:
  - Menangani `Buffer` hex (`decode('...', 'hex')`) di `sqlLiteral()`.
  - Memancarkan statement `SELECT pg_catalog.setval('public."<seq>"', <last_value>, true);` agar database hasil restore tidak menabrak nomor urut dokumen/audit.
  - Membungkus `SET session_replication_role` dalam `DO $$ ... EXCEPTION WHEN insufficient_privilege THEN NULL; END $$;`.
- **Hasil Uji `pg_dump` + Restore Terisolasi (`PostgreSQL 18.3` → `urd_s62_restore_verify`):**
  - Ukuran dump: `1,544,345` bytes.
  - **59/59 tabel**, **10/10 jumlah baris tabel inti** (`users:73`, `orders:22`, `test_objects:24`, `inspections:26`, `bap_documents:25`, `lhpp_documents:14`, `document_distributions:4`, `inspector_competencies:40`, `audit_logs:857`, `assignments:16`), dan **12/12 nilai sequence non-null** cocok 100%.
  - Database sementara `urd_s62_restore_verify` dan `/tmp/urd_s62_pgdump.sql` sudah dibersihkan.
  - **Temuan Kebersihan Data `urd_dev` (`PARTIAL` pada `ON_ERROR_STOP=1`):** Restore strict berhenti di `assignments_assigned_by_fkey` karena terdapat **2 baris orphan legacy** di `urd_dev`:
    - `assignments.id`: `d64c889c-e7c5-4673-b4a9-ea5c6440ffe3` dan `3f2ae889-43c3-4e4e-bb9e-ffa8704d8f3d` (`ORD/202611/0001`), `assigned_by = 'c1a0b1dc-6960-4385-9991-5ee675b02a88'` (tidak ada di `users`).
    - Ditambah **7 baris orphan legacy** di `inspector_competencies` (`c66996c7-c5f2-419a-aae5-5ed518546eed`, dikenal sejak Stage 5.1, `convalidated: false`).
  - **Rekomendasi SQL Cleanup (Dijalankan pemilik setelah konfirmasi backup):**
    ```sql
    -- Opsional: tinjau dahulu sebelum dieksekusi di urd_dev
    SELECT id, order_id, inspector_id, assigned_by FROM assignments
    WHERE assigned_by = 'c1a0b1dc-6960-4385-9991-5ee675b02a88';
    -- Jika aman, tetapkan NULL atau arahkan ke akun Super Admin aktif:
    -- UPDATE assignments SET assigned_by = NULL WHERE assigned_by = 'c1a0b1dc-6960-4385-9991-5ee675b02a88';
    ```
  - **Migrasi `054`–`057`:** Seluruhnya terpasang di `urd_dev` (`schema_migrations`). Tidak ada kolom `ARRAY` atau `bytea`.
  - **PostgreSQL 16 Live Runtime:** `NOT TESTED` (daemon Docker tidak aktif; hanya `postgresql@18` terpasang lokal). DDL migrasi `054`–`057` kompatibel statis dengan PG16 (`ADD COLUMN IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`, `NOT VALID` + `VALIDATE CONSTRAINT`).

---

## 3. Bukti Screenshot Stage 6.2 (`docs/debugging/stage6-2-evidence/`)

| Berkas | Deskripsi |
|---|---|
| [01-dist-before.png](stage6-2-evidence/01-dist-before.png) | Daftar distribusi terfilter `PO-QA-S61-967494` sebelum aksi (`Siap Dikirim`). |
| [02-dist-modal-open.png](stage6-2-evidence/02-dist-modal-open.png) | Modal `Catat Pengiriman` terbuka pada baris `LHPP-URD/2026/XII/0006` (`Klien`). |
| [03-dist-empty-validation.png](stage6-2-evidence/03-dist-empty-validation.png) | Validasi inline saat resi dan catatan kosong untuk `KURIR_FISIK`. |
| [04-dist-api-error.png](stage6-2-evidence/04-dist-api-error.png) | Error alert simulasi HTTP `500` dengan input `RESI-QA-S62-20261228` tetap utuh. |
| [05-dist-after-save.png](stage6-2-evidence/05-dist-after-save.png) | Hasil simpan setelah rapid double-click (`PATCH = 1`). |
| [06-dist-after-reload.png](stage6-2-evidence/06-dist-after-reload.png) | Bukti persistensi pasca-reload: badge `Telah Dikirim`, resi `RESI-QA-S62-20261228`, `28 Des 2026`, aksi berubah menjadi `Konfirmasi Penerimaan`. |
| [07-settings-numbering-fixed.png](stage6-2-evidence/07-settings-numbering-fixed.png) | Super Admin Format Nomor Dokumen: `6/6` badge `Pola Valid`, `0` warning `{COUNTER}`, tombol Simpan aktif. |
| [stage6-2-e2e-results.json](stage6-2-evidence/stage6-2-e2e-results.json) | Output assertion E2E + bukti query PostgreSQL & audit log. |

---

## 4. Hasil Pengujian Regresi & Keamanan Final

| Pengujian | Perintah / Sumber | Hasil |
|---|---|---|
| Backend Test Suite (termasuk 14 tes baru Stage 6.2) | `npm run test:backend` | **PASS — 36/36 file, 366/366 test (`104.43s`)** |
| Frontend Test Suite (termasuk 3 tes baru Stage 6.2) | `npm run test:frontend` | **PASS — 32/32 file, 126/126 test (`48.17s`)** |
| ESLint (BE + FE) | `npm run lint` | **PASS — 0 error, 0 warning** |
| Vite Production Build | `npm run build` | **PASS (`26.69s`)** |
| Live Chrome E2E Stage 6.2 | `scratch/stage6_2_e2e.mjs` (`task-2873`) | **PASS — 0 console/page/HTTP error, `active_qa_users: 0`, `active_qa_tokens: 0`** |
| Matriks AK3 & RBAC Backend | `stage6-2-operational-readiness.test.js` | **PASS — Pre-QC ditolak, nonaktif ditolak, Manager tanpa SKP `403`, SKP nonaktif `403`, SKP expired `403`, tidak ditugaskan `403`, stale `expectedVersion` `409`, double approval ditolak, Manager & Inspector ber-SKP valid `200`** |
| Integrasi Eksternal (Mocked) | `stage6-2-operational-readiness.test.js` | **PASS — SMTP retry/dedupe/exhaust, WA SSRF block, audit `SYSTEM_TEST_*`, reminder flat/nested** |

*Catatan status konfigurasi gateway di `urd_dev` (hanya cek boolean, tanpa menampilkan secret):* `smtp_configuration` memiliki secret (`has_smtp_secret: true`) dan `whatsapp_gateway` (`FONNTE`) memiliki secret (`has_wa_secret: true`); **tidak ada pesan eksternal nyata yang dikirim** selama Stage 6.2.

---

## 5. Item `NOT TESTED` & Risiko Terbuka

1. **Perangkat fisik Android/iOS & kamera/galeri asli** (`NOT TESTED`) — wajib diuji dengan [INSPECTOR_DEVICE_UAT_CHECKLIST.md](INSPECTOR_DEVICE_UAT_CHECKLIST.md).
2. **Pengiriman nyata WhatsApp (Fonnte/OpenWA/WABA) & Email SMTP ke akun QA eksternal** (`NOT TESTED`).
3. **PostgreSQL 16 live runtime parity** (`NOT TESTED` — daemon Docker tidak aktif lokal).
4. **2 orphan FK legacy `assignments.assigned_by` + 7 orphan `inspector_competencies` di `urd_dev`** — tidak memblokir aplikasi berjalan, tetapi menggagalkan `psql -v ON_ERROR_STOP=1` pada restore dump polos.
5. **`orders.order_no` hardcoded `ORD/{YYYYMM}/{SEQ}`** — dicatat sebagai temuan kompatibilitas mundur; jika perusahaan ingin `order_no` mengikuti `auto_numbering.order_prefix`, diperlukan keputusan bisnis terpisah.

## 6. Rekomendasi Rilis

**READY FOR CONTROLLED STAGING / UAT.** Jangan menyatakan *production ready* sebelum keempat prasyarat berikut selesai di lingkungan Staging: (1) eksekusi checklist perangkat fisik Inspector, (2) uji pengiriman WA/SMTP nyata ke akun QA internal, (3) verifikasi migrasi + restore di PostgreSQL 16 Staging, dan (4) pembersihan orphan FK legacy dengan persetujuan pemilik data.
