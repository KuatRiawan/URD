# URD — Laporan Debugging Tahap 5: Super Admin, Otorisasi Kompetensi AK3, SLA Revisi, Keamanan CSV & Konsolidasi Branch

- **Tanggal:** 26 Desember 2026
- **Branch Git Aktif:** `develop` (basis commit `34f5b71`, 4 commit di atas `main` `c2e23c8`)
- **Cakupan:** Role `ADMIN_SISTEM` / `SUPER_ADMIN`, arsitektur kompetensi **AK3 Spesialis** (lintas `INSPECTOR` dan `MANAGER`), alur pengesahan LHPP, SLA revisi Inspector, ekspor CSV, keamanan sistem, serta konsolidasi branch pengembangan.
- **Status Akhir Tahap:** **PASS lokal (COMPLETED lokal)** — **BUKAN sertifikasi kesiapan produksi**. Pengujian perangkat fisik, environment produksi, serta pengiriman WhatsApp/SMTP eksternal nyata masih berstatus **`NOT TESTED`**.

> Catatan keamanan: Tidak ada kata sandi, token, secret, atau data pribadi klien nyata dalam laporan ini. Pengujian live dilakukan pada database lokal `urd_dev` dan `urd_test` menggunakan data sintetis tanpa memutasi data operasional.

---

## 1. Executive Summary

Tahap 5 menuntaskan audit menyeluruh dan remediasi pada role **Super Admin / Admin Sistem** sekaligus menyelaraskan seluruh keputusan bisnis lintas tahap (Stage 1–4):

1. **AK3 Spesialis dipisahkan dari role akun.** Sesuai keputusan bisnis terbaru (menggantikan pembatasan Stage 3 `A01`), AK3 Spesialis adalah **kompetensi** pada `inspector_competencies` yang dapat dimiliki pengguna ber-role `INSPECTOR`/`AHLI_K3` **maupun** `MANAGER`/`PIMPINAN`. Pengesahan LHPP hanya sah bila akun aktif, belum diarsipkan, memiliki SKP aktif & belum kedaluwarsa yang sesuai dengan `category_id` LHPP, LHPP sudah lolos QC Admin Kantor, dan `specialist_ak3_id` sesuai pengguna yang ditunjuk. Pengesahan dilakukan oleh **satu** AK3 Spesialis berwenang (tanpa tahap persetujuan Manager kedua yang wajib).
2. **SLA Revisi Inspector diperbaiki.** Sesuai keputusan final (menggantikan Stage 3 `A06`), jam kerja dimulai dari `tanggal_pemeriksaan` (`inspectedAt`) dan **tetap berjalan selama revisi terbuka** (tidak membeku pada `firstSubmittedAt`). Revisi terbuka >20 hari atau durasi kumulatif aktif >20 hari wajib berstatus **MERAH (`TERLAMBAT`)**. Metrik dipisah tegas menjadi `totalProcessDays`, `initialDays`, `totalRevisionDays`, dan `openRevisionDays`.
3. **Ekspor CSV bebas duplikat & aman dari formula injection (CWE-1236).** `GET /api/v1/dashboard/export-recap.csv` menggunakan korelasi `inspection_activities` + `LATERAL` joins serta sanitasi `=`, `+`, `-`, `@`, `\t`, `\r` melalui `backend/src/utils/csv.js` tanpa merusak angka valid maupun placeholder `'-'`.
4. **Hardening Super Admin & keamanan backend.** Menutup celah SSRF pada uji/pengiriman gateway WhatsApp dan SMTP, menambah guard `archived_at IS NULL`, mencabut `refresh_sessions` saat ubah/reset kata sandi, membatasi daftar kunci `system_settings`, memperbaiki kejujuran verifikasi SHA-256 backup, menghilangkan kebocoran `audit_logs` global ke `ADMIN_KANTOR`, memisahkan rate limiter (`/auth/refresh`, `/auth/password`, `POST /backups`, uji gateway), serta memperbaiki berbagai bug UI/UX di konsol Super Admin.
5. **Konsolidasi branch ke `develop`.** Seluruh perubahan Stage 1–4 telah berada dalam satu garis riwayat linear pada branch `develop` tanpa menyentuh `main` dan tanpa menghapus branch lama.

**Ringkasan Verifikasi Lokal:** Backend **34/34 file (349/349 test PASS)**, Frontend **30/30 file (115/115 test PASS)**, ESLint **0 error / 0 warning**, Vite build **PASS**, Live Chrome E2E **13/13 PASS (0 FAIL, 0 page error)**, Responsive 6 viewport **36/36 + 12/12 zero overflow**, dan snapshot PostgreSQL terverifikasi.

---

## 2. Branch dan Git Integrity

Seluruh pekerjaan konsolidasi dilakukan tanpa `git reset --hard`, tanpa `git push --force`, tanpa menimpa perubahan belum di-commit, dan tanpa menghapus branch lama.

### 2.1 Peta Branch & Commit SHA

| Branch | Commit SHA | Divergence vs `develop` (behind / ahead) | Status |
|---|---|---|---|
| `develop` *(aktif)* | `34f5b71376d811eb2f23ce491430aa38c83fb75e` (+ commit Stage 5) | `0 / 0` (basis) | **Branch pengembangan tunggal aktif** |
| `debug/admin-kantor-remediation` | `34f5b71376d811eb2f23ce491430aa38c83fb75e` | `0 / 0` | Dipertahankan (terintegrasi penuh di `develop`) |
| `debug/marketing-remediation` | `7728f19be4a0641482f79009889467915a8da13d` | `3 / 0` | Dipertahankan (terintegrasi penuh di `develop`) |
| `main` | `c2e23c823906e6e03a3c524c7ed94993d645e6c5` | `4 / 0` | **Utuh, tidak disentuh** |
| `codex/urd-operational-audit` | `231656e404ba52979519ec2bdfbe8b9608d3d92f` | `17 / 0` | Dipertahankan |
| `release/pre-deployment-audit` | `9b4d3b6102d48b1c7576b5744394d4cdf304f36f` | `50 / 0` | Dipertahankan |
| `release/production-hardening` | `440b3953f22268f43474a3c6e9708e6098e52647` | `58 / 0` | Dipertahankan |
| `Ceklist_LHPP` | `20f4b74f7e14c40e6c0c82138ca0bd58b933355d` | `66 / 2` | Dipertahankan (`ahead 1` dari remote; butuh tinjauan pemilik) |
| `origin/freebuff/cba02bf4dc20e40b2736b798` | `0b854e9f2b96cd6a648ae56fed67e58139bbd5c7` | Remote legacy | Dipertahankan (butuh tinjauan pemilik sebelum dihapus) |

### 2.2 Garis Riwayat Linear `main` → `develop`

```text
c2e23c8 (origin/main, origin/HEAD, main) Add six URD manual testing checklists for Booking through LHPP distribution
  └─ 7728f19 (origin/debug/marketing-remediation, debug/marketing-remediation) Checkpoint: Marketing (Tahap 1) & Inspector (Tahap 2) role-based debugging remediation
       └─ da748c7 Enforce Admin LHPP workflow and distribution tracking, remove LHPP QR fallback
            └─ 9c82b48 Check both original SKP attachments instead of counting a third QR image
                 └─ 34f5b71 (HEAD -> develop, debug/admin-kantor-remediation) Checkpoint: Marketing pre-flight fixes and Stage 4 Manager remediation
                      └─ [Stage 5 commit pada develop]
```

### 2.3 Rekomendasi Perintah Cleanup Branch Lama (Menunggu Persetujuan Pemilik)

Jangan dijalankan sebelum pemilik meninjau isi `Ceklist_LHPP` dan `origin/freebuff/cba02bf4dc20e40b2736b798` serta menyetujui penghapusan:

```bash
# Hanya setelah disetujui pemilik — branch yang sudah fully merged ke develop:
git branch -d debug/marketing-remediation debug/admin-kantor-remediation codex/urd-operational-audit release/pre-deployment-audit release/production-hardening

# Perlu tinjauan manual terlebih dahulu (tidak fully merged):
# git log develop..Ceklist_LHPP --oneline
# git log develop..origin/freebuff/cba02bf4dc20e40b2736b798 --oneline
```

---

## 3. Stage 1–4 Integration Verification

Seluruh enam laporan debugging sebelumnya terverifikasi ada di `docs/debugging/`:

| Tahap | Laporan | Status Integrasi pada `develop` | Catatan Sinkronisasi Stage 5 |
|---|---|---|---|
| 1 — Marketing | [MARKETING_DEBUG_REPORT.md](MARKETING_DEBUG_REPORT.md) | **PASS** (commit `7728f19`) | Tidak ada regresi; tes `marketing-workflow.test.js` diperbarui untuk aturan allowlist `avatarUrl` internal (Security Audit). |
| 1b — Marketing Pre-Flight | [MARKETING_REGRESSION_REPORT.md](MARKETING_REGRESSION_REPORT.md) | **PASS** (commit `34f5b71`) | Fix menu titik tiga & penutupan modal dari kalender tetap utuh. |
| 2 — Inspector | [INSPECTOR_DEBUG_REPORT.md](INSPECTOR_DEBUG_REPORT.md) | **PASS** (commit `7728f19`) | Diperluas dengan dukungan antrean pengesahan AK3 bagi Inspector yang memiliki SKP sesuai bidang. |
| 3 — Admin Kantor | [ADMIN_DEBUG_REPORT.md](ADMIN_DEBUG_REPORT.md) | **PASS** *(A01 & A06 digantikan keputusan bisnis Stage 5)* | `A01` (yang sebelumnya melarang Manager ber-SKP) digantikan keputusan bahwa `MANAGER`/`PIMPINAN` ber-SKP sah sebagai AK3 Spesialis. `A06` (yang membekukan SLA saat `firstSubmittedAt`) digantikan aturan bahwa revisi terbuka tetap menjalankan SLA. Transaksi `withTransaction`, distribusi, dan ketiadaan QR BAP/LHPP tetap dipertahankan. |
| 4 — Manager | [MANAGER_DEBUG_REPORT.md](MANAGER_DEBUG_REPORT.md) | **PASS** (commit `34f5b71`) | Manager tanpa kompetensi/penugasan tetap *read-only* (`403 MANAGER_READ_ONLY`); Manager ber-SKP aktif & ditugaskan kini berhak mengesahkan/mengembalikan LHPP bidangnya. |

Seluruh regression suite Stage 1–4 dijalankan bersama Stage 5 dalam `npm run test:backend` (34/34 file, 349/349 test PASS) dan `npm run test:frontend` (30/30 file, 115/115 test PASS).

---

## 4. Super Admin Audit

| # | Halaman / Modul Super Admin | Status | Catatan Audit & Perbaikan |
|---|---|---|---|
| 1 | Dashboard Super Admin (`SuperAdminDashboardView.jsx`) | **PASS** | Menampilkan `Belum Ada Backup` secara jujur saat `totalBackups === 0`, jumlah domain dinamis (`totalDomains`), status real `auditTriggerActive`, dan menghapus variabel mati `_filterPeriod`. |
| 2 | Manajemen Pengguna (`UsersPage.jsx`, `EditUserModal.jsx`, `UserDetailDrawer.jsx`) | **PASS** | Normalisasi alias `MANAGER` → `PIMPINAN`, mencegah pembuatan baris `inspectors` untuk non-inspector, perluasan cek FK 16 tabel saat `DELETE /users/:id`, revoke `refresh_sessions` saat reset kata sandi, guard `isCurrentUser`, dan `formatAuditSummary`. |
| 3 | RBAC Matrix (`RbacMatrixTab.jsx`) | **PASS** | Diperbarui mencerminkan pemisahan role akun vs kompetensi AK3 Spesialis (Inspector/Manager ber-SKP). |
| 4 | Manajemen Kompetensi AK3 (`InspectorCompetencyTab.jsx`) | **PASS** | Memuat kategori live dari `/objects/categories` (menghapus batas keras `.max(7)` sehingga kategori ID 8 `ANCHOR` dll. didukung), mendukung `scope` & `isActive`, `focusUserId`, serta memperbaiki clipping filter pill mobile `390×844` (`shrink-0`). |
| 5 | Master Bidang & Alat Uji (`EquipmentMasterSection.jsx`, `equipment-types/routes.js`) | **PASS** | `DELETE /domains/:code` memvalidasi eksistensi (`404`), cek referensi lintas tabel (`409`), dan `recordAudit`; UI memperbaiki `variant: 'danger'`, menghapus toast ganda, dan memperbaiki ekstraksi pesan error. |
| 6 | Template LHPP (`LhppTemplatesSection.jsx`) | **PASS** | Menyelaraskan payload camelCase, mempertahankan string UUID utuh, membaca `res.data.template`, `ver.is_active` / `ver.changelog`, dan menampilkan jumlah domain dinamis. |
| 7 | Penomoran Dokumen (`system-settings-service.js`) | **PASS** | Alias `{SEQ}` untuk `{COUNTER}` aktif dan teruji. *(Catatan sisa risiko: lihat Bagian 17 untuk template non-`surat_tugas` dan prefix yang belum terpakai.)* |
| 8 | Profil Perusahaan (`company_profile`) & Pengingat (`client-reminders.js`) | **PASS** | `getReminderTemplates()` dan `company_profile` dimuat dari DB dengan fallback default. *(Catatan: `IdCardTab.jsx` masih memakai fallback statis `URD_OFFICE` — lihat Bagian 17.)* |
| 9 | Gateway Notifikasi WhatsApp & SMTP (`system-settings/routes.js`, `notifier.js`) | **PASS** | Validasi Joi, `recordAudit`, rate limit `20/15 menit`, dan proteksi SSRF (`network-safety.js` + `redirect: 'error'`). |
| 10 | Database Backups (`DatabaseBackupsSection.jsx`, `system-settings/routes.js`) | **PASS** *(catatan re-run)* | Dump `pg_tables` dinamis ke `env.storageDir/backups` (dengan fallback baca legacy), verifikasi SHA-256 jujur (`verified: false` pada `FILE_MISSING` / `CHECKSUM_MISMATCH`, tidak pernah meregenerasi checksum), `404 BACKUP_FILE_MISSING` saat unduh, header Runbook `flex-wrap gap-3 w-full`, dan rate limiter `POST`-only. *(Catatan: re-run Chrome pasca-edit 1 baris `skip: req => req.method !== 'POST'` belum dijalankan.)* |
| 11 | Audit Log (`AuditLogPage.jsx`, `audit-log/routes.js`, `router.jsx`) | **PASS** | Rute disatukan ke `/app/audit-logs` (`router.jsx` baris 27 & 80), opsi entitas real dari DB, prefix kategori `LHPP`/`SYSTEM`/`INSP` diperbaiki, filter `toDate` menjadi `< ($n::date + interval '1 day')`, `try/catch` clipboard, dan `formatAuditSummary`. |
| 12 | Informasi Sistem (`SystemInfoSection.jsx`, `dashboard-files.js`) | **PASS** | Menampilkan telemetri nyata DB (`databaseEngine`, `databaseVersion`, `databaseSize`, `totalTables`, `totalDomains`, `configuredRolesCount: 5`) dan nama trigger real `audit_logs_no_update` (menggantikan label lama yang keliru). |
| 13 | Pengaturan Pribadi, Tanda Tangan & ID Card (`ProfileTab.jsx`, `navConfig.js`, `SettingsPage.jsx`) | **PASS** | Bagian tanda tangan dibatasi pada `canHoldSkp`, `'id_card'` masuk `isPersonalSettingsTab`, dan `avatarUrl` dibatasi pada jalur internal atau data URL gambar valid. |
| 14 | Dead Code & Error Handling (`SuperAdminConsole.jsx`) | **PASS** | Menghapus state/fungsi mati (`checklistItemModal`, `refreshChecklists`, import tak terpakai), menangani `verified === false` secara eksplisit, dan memperbaiki ekstraksi pesan error API. |

---

## 5. AK3 Competency Architecture

Keputusan bisnis utama Stage 5 memisahkan secara tegas **Role Akun** dan **Kompetensi AK3 Spesialis**:

- **A. Role Akun (Autentikasi & Batas Operasional):** `MARKETING`, `INSPECTOR` (alias legacy `AHLI_K3`), `ADMIN_KANTOR`, `MANAGER` (kanonik DB: `PIMPINAN`), dan `ADMIN_SISTEM` (alias `SUPER_ADMIN`).
- **B. Kompetensi AK3 (`inspector_competencies`):** Menyimpan `category_id` (bidang riksa uji), `certificate_no` (nomor SKP/sertifikat), `scope` (ruang lingkup kompetensi), `valid_until` (masa berlaku), `is_active` (status aktif/nonaktif), serta lampiran bukti SKP di `file_attachments`.

### Perubahan Kunci Arsitektur
- **Backend guard baru `authorizeAk3Approval()`** di [authorize.js](file:///Users/mac/Project/URD/backend/src/middleware/authorize.js): mengizinkan `INSPECTOR`, `AHLI_K3`, `PIMPINAN`, dan `MANAGER` mengakses endpoint pengesahan/pengembalian AK3, sementara seluruh mutasi Manager lainnya tetap diblokir (`403 MANAGER_READ_ONLY`).
- **Pembersihan dead helper:** Helper legacy `authorizeScheduleApproval` telah diaudit tidak lagi dipakai di route mana pun dan dihapus dari `authorize.js`.
- **Validasi kompetensi di backend (`hasValidAk3Competency`):** Seluruh syarat dicek ulang di server menggunakan zona waktu Jakarta (`Asia/Jakarta`), status `is_active = true`, `archived_at IS NULL`, `valid_until` belum lewat, kesesuaian `category_id` dengan LHPP, status LHPP `MENUNGGU_PENGESAHAN_AK3` + `admin_review_status = 'DISETUJUI'`, serta kecocokan `specialist_ak3_id === req.user.id`.
- **Manajemen pengguna & kompetensi:** `POST/PATCH` kompetensi di [inspectors/routes.js](file:///Users/mac/Project/URD/backend/src/modules/inspectors/routes.js) mendukung `scope` dan `isActive`, memvalidasi kategori langsung ke tabel `object_categories` (tanpa `.max(7)`), melakukan soft-delete lampiran lama saat diganti, dan menyajikan `scope`/`isActive`/`isValid` pada `/auth/me`.

---

## 6. LHPP Approval Workflow

Alur wajib end-to-end yang diimplementasikan dan terverifikasi:

1. Inspector menyelesaikan pemeriksaan dan mengirim LHPP kepada Admin Kantor.
2. Admin Kantor melakukan QC administrasi.
3. Jika tidak lolos QC, Admin mengembalikan LHPP kepada Inspector dengan catatan revisi.
4. Jika lolos QC, Admin memilih kandidat dari `GET /api/v1/lhpp/eligible-ak3` — menampilkan **baik `INSPECTOR`/`AHLI_K3` maupun `MANAGER`/`PIMPINAN`** yang memiliki kompetensi aktif & sesuai bidang LHPP (beserta nama, role akun, bidang, nomor SKP, dan status aktif; pengguna tidak memenuhi syarat tidak muncul).
5. Admin meneruskan LHPP ke AK3 Spesialis yang dipilih (`MENUNGGU_PENGESAHAN_AK3`).
6. AK3 Spesialis melihat antrean pada dashboard personal (`pendingAk3Approvals` untuk Inspector, `myPendingAk3Approvals` untuk Manager, serta bagian `4B` `LHPP_AK3_APPROVAL` pada `work-queue`).
7. Jika butuh revisi teknis, AK3 Spesialis mengembalikan LHPP kepada Inspector dengan catatan jelas (`POST /:id/ak3-return`).
8. Setelah diperbaiki, Inspector mengirim ulang ke Admin untuk QC ulang.
9. Setelah lolos QC ulang, Admin meneruskan kembali ke AK3 Spesialis.
10. AK3 Spesialis mengesahkan LHPP (`POST /:id/ak3-approve`) — **satu** AK3 Spesialis berwenang cukup, **tanpa** tahap pengesahan Manager tambahan wajib.
11. LHPP kembali ke Admin Kantor (`MENUNGGU_DISTRIBUSI_ADMIN`) untuk didistribusikan kepada klien dan/atau dinas.

### Snapshot Pengesahan & Catatan Tanda Tangan
Saat pengesahan, backend menyimpan snapshot permanen pada `lhpp_documents` (dan metadata `approval` di `buildLhppDataSnapshot` pada `lhpp-template-service.js`), `lhpp_revisions`, dan `audit_logs`:
- `ak3_approver_name`
- `ak3_approver_role`
- `ak3_competency_id`
- `ak3_competency_category_id`
- `ak3_competency_category_code`
- `ak3_certificate_no`
- `ak3_approved_version`

> **Catatan Kejujuran Tanda Tangan:** Tanda tangan digital menggunakan mekanisme gambar tanda tangan pengguna yang sudah ada di Pengaturan (bukan tanda tangan elektronik tersertifikasi BSrE/CA). QR Code **tidak** digunakan pada BAP maupun LHPP.

---

## 7. SLA Revision Fix

Perbaikan pada [duration-sla.js](file:///Users/mac/Project/URD/backend/src/services/duration-sla.js) (`computeInspectorDuration`):

- **Aturan waktu:** Dimulai dari `tanggal_pemeriksaan` (`inspectedAt`), berhenti saat LHPP dikirim, dan **tetap berjalan selama revisi terbuka** (tidak berhenti di `firstSubmittedAt`).
- **Ambang warna:**
  - `1–10 hari`: **HIJAU** (`AMAN` / on-track)
  - `11–20 hari`: **KUNING** (`PERINGATAN`)
  - `>20 hari`: **MERAH** (`TERLAMBAT`)
  - Revisi terbuka >20 hari atau durasi aktif kumulatif >20 hari wajib **MERAH**.
- **Pemisahan metrik:**
  1. `totalProcessDays` — total durasi proses sejak pemeriksaan
  2. `initialDays` — durasi pengerjaan awal
  3. `totalRevisionDays` — akumulasi seluruh periode revisi
  4. `openRevisionDays` — durasi revisi yang saat ini masih terbuka
- **Penanganan edge case:** Pengembalian berturut-turut, baris revisi kosong/hilang, penanda `hasOpenRevision`, `lastReturnedAt`, `resubmittedAt`, dan `stopped`.
- **Paritas UI:** Data `revisions` dan `completedAt` dipasok pada `GET /lhpp`, `GET /lhpp/:id`, `GET /lhpp/monitoring`, `fieldOpsRes`, serta `assignedUnits` Inspector; ditampilkan konsisten pada `LhppDetailModal.jsx`, `LhppMonitoringView.jsx`, `ExecutiveDashboardView.jsx`, dan `InspectorUnitCard.jsx`.

---

## 8. CSV Export Security

Perbaikan pada [dashboard-files.js](file:///Users/mac/Project/URD/backend/src/modules/dashboard-files.js) (`GET /api/v1/dashboard/export-recap.csv`) dan utilitas baru [csv.js](file:///Users/mac/Project/URD/backend/src/utils/csv.js):

1. **Deduplikasi baris:** Mengganti multiple `LEFT JOIN` yang tidak berkorelasi dengan korelasi `inspection_activities` + `LATERAL` joins sehingga unit dengan banyak aktivitas/dokumen tidak menghasilkan duplikasi Cartesian. Tanggal diformat dengan `toJakartaDateKey`.
2. **Proteksi CWE-1236 (CSV Formula Injection):** `sanitizeCsvCell()` menambahkan prefix kutip tunggal (`'`) pada sel teks yang diawali `=`, `+`, `-`, `@`, `\t`, atau `\r` (termasuk bila didahului spasi/tab), sambil tetap menjaga angka valid (`typeof value === 'number'` atau `PURE_NUMBER_RE`) dan placeholder kosong `'-'`. Header statis tetap tidak ber-quote demi kompatibilitas mundur.

---

## 9. Role and Permission Matrix

| Kemampuan | `MARKETING` | `INSPECTOR` (tanpa SKP) | `INSPECTOR` + SKP AK3 | `ADMIN_KANTOR` | `MANAGER` / `PIMPINAN` (tanpa SKP) | `MANAGER` + SKP AK3 | `ADMIN_SISTEM` / `SUPER_ADMIN` |
|---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| Kelola Booking & Penjadwalan | Ya | Baca (tugas) | Baca (tugas) | Operasional | Baca | Baca | Ya |
| Isi Pemeriksaan, Dokumentasi & BAP | Tidak | Ya (tugas) | Ya (tugas) | Lihat | Baca | Baca | Tidak (non-teknis) |
| Kirim / Kirim Ulang LHPP | Tidak | Ya (milik) | Ya (milik) | Tidak | Tidak | Tidak | Tidak |
| QC Administrasi & Pilih Kandidat AK3 | Tidak | Tidak | Tidak | Ya | Tidak | Tidak | Tidak |
| Sahkan / Kembalikan LHPP (AK3) | Tidak | **Tidak (403)** | **Ya (SKP cocok & ditunjuk)** | **Tidak (403)** | **Tidak (403)** | **Ya (SKP cocok & ditunjuk)** | **Tidak (403)** |
| Distribusi Klien / Dinas | Tidak | Tidak | Tidak | Ya | Baca | Baca | Tidak |
| Kelola Akun, Role & Kompetensi SKP | Tidak | Tidak | Tidak | Tidak | Tidak | Tidak | Ya |
| Akses `GET /inspectors?includeManagers=1` | **Tidak (403)** | Terbatas | Terbatas | Ya | Baca | Baca | Ya |
| Lihat Data Sensitif HR/SKP di `GET /inspectors` | **Disamarkan** | Sesuai hak | Sesuai hak | Ya | Baca | Baca | Ya |
| Lihat `audit_logs` Global & `systemInfo` | Tidak | Tidak | Tidak | **Tidak** | Terbatas | Terbatas | Ya |
| Backup & System Settings | Tidak | Tidak | Tidak | Tidak | Tidak | Tidak | Ya |

---

## 10. Database Changes

- **Backup pra-migrasi:** `.local/backups/pre_056_stage5_ak3_superadmin.sql` (**1.207.171 bytes**).
- **Migrasi baru (aditif & idempoten):** [056_ak3_competency_and_approval_snapshot.sql](file:///Users/mac/Project/URD/backend/migrations/056_ak3_competency_and_approval_snapshot.sql) — diterapkan ke `urd_dev` dan `urd_test` melalui `backend/src/database/migrate.js`.
  - Menambah pada `inspector_competencies`: `is_active boolean NOT NULL DEFAULT true`, `scope text`, `updated_at timestamptz NOT NULL DEFAULT now()`.
  - Menambah index `idx_inspector_comp_active_cat` pada `(inspector_id, category_id, is_active, valid_until)`.
  - Menambah pada `lhpp_documents`: `ak3_approver_name`, `ak3_approver_role`, `ak3_competency_id`, `ak3_competency_category_id`, `ak3_competency_category_code`, `ak3_certificate_no`, `ak3_approved_version`.
- **Pencatatan migrasi `urd_dev`:** `055_lhpp_receipt_recipient.sql` (yang skemanya sudah diterapkan sebelumnya) dicatat pada `schema_migrations` di `urd_dev`.
- **Integritas & keamanan DB:** Zero reset, zero drop, zero destructive migration; trigger append-only `audit_logs_no_update` terverifikasi aktif (`auditTriggerActive: true`).

---

## 11. Security Findings

Seluruh temuan keamanan yang diperbaiki pada Stage 5:

1. **SSRF pada gateway WA & SMTP:** Utilitas baru [network-safety.js](file:///Users/mac/Project/URD/backend/src/utils/network-safety.js) memblokir `localhost`, `.local`, `.internal`, `metadata.google.internal`, prefix `urd-`, serta rentang IP privat/link-local/loopback IPv4 & IPv6 dan protokol selain `http:`/`https:`. `notifier.js` menambahkan `redirect: 'error'`.
2. **Pengguna terarsip masih bisa login/refresh/akses:** Guard `archived_at IS NULL` ditambahkan di `auth/routes.js` (login & refresh) dan `middleware/authenticate.js`.
3. **Sesi refresh tetap hidup setelah ganti/reset kata sandi:** `PUT /auth/password` dan reset password di `users/routes.js` mencabut `refresh_sessions` dalam transaksi.
4. **Penyalahgunaan `avatarUrl` eksternal:** `auth/routes.js` membatasi `avatarUrl` hanya ke path internal `/api/v1/dashboard/files/<uuid>` atau data URL gambar PNG/JPEG/WEBP.
5. **Kebocoran audit log global ke `ADMIN_KANTOR`:** `dashboard-files.js` menghapus `audit_logs`, `totalAuditLogs`, dan `recentAudits` dari respons `ADMIN_KANTOR`.
6. **Eksposur HR/SKP ke `MARKETING`:** `inspectors/routes.js` menolak `includeManagers=1` untuk `MARKETING` dan menyamarkan field sensitif HR, file SKP, serta nomor SKP dari `MARKETING`.
7. **Arbitrary setting keys:** `system-settings/routes.js` menerapkan allowlist `ALLOWED_SETTING_KEYS`.
8. **Kejujuran verifikasi backup:** Endpoint verifikasi SHA-256 mengembalikan `verified: false` saat `FILE_MISSING` / `CHECKSUM_MISMATCH` (tidak pernah meregenerasi checksum palsu); download mengembalikan `404 BACKUP_FILE_MISSING`.
9. **Keamanan unduh lampiran SKP:** Filter `fa.deleted_at IS NULL` dan header `X-Content-Type-Options: nosniff`.
10. **Rate limiter operasional vs brute-force:** [app.js](file:///Users/mac/Project/URD/backend/src/app.js) memisahkan `/api/v1/auth/refresh` (`max: 200`), `/api/v1/auth/password` (`max: 20`), `/api/v1/system-settings/backups` (`max: 20`, **`skip: req => req.method !== 'POST'`**), serta `test-whatsapp`/`test-email` (`max: 20`).

---

## 12. UI/UX Findings

- **`InspectorCompetencyTab.jsx`:** Memuat kategori dinamis dari DB (termasuk ID 8 `ANCHOR`), menampilkan input `scope` & `isActive`, serta menambahkan `shrink-0` pada pill filter mobile (mencegah badge terpotong pada `390×844` — diverifikasi visual sebelum/sesudah).
- **`LhppDetailModal.jsx` & `LhppMonitoringView.jsx`:** Dropdown `#lhpp-approver` menampilkan nama, role akun, kategori, dan nomor SKP (memuat Inspector & Manager yang memenuhi syarat); panel pengesahan tampil bagi AK3-Manager yang ditugaskan tanpa banner *read-only*, sementara Manager tanpa SKP tetap melihat mode *read-only*.
- **`SuperAdminDashboardView.jsx` & `SystemInfoSection.jsx`:** Menghilangkan tampilan backup palsu (`Belum Ada Backup`), memakai `totalDomains` dinamis, dan menampilkan trigger real `audit_logs_no_update`.
- **`DatabaseBackupsSection.jsx`:** Menambahkan `flex-wrap gap-3 w-full` pada header Runbook agar rapi di layar sempit.
- **`LhppTemplatesSection.jsx`, `EquipmentMasterSection.jsx`, `AuditLogPage.jsx`, `SuperAdminConsole.jsx`:** Payload camelCase, UUID utuh, `variant: 'danger'`, hapus toast ganda, perbaiki rute `/app/audit-logs`, opsi entitas real, dan ekstraksi pesan error konsisten.
- **`ProfileTab.jsx` & `navConfig.js`:** Bagian tanda tangan hanya muncul bagi `canHoldSkp`; tab `id_card` dikelompokkan sebagai pengaturan pribadi.

---

## 13. Bugs Found and Fixed

| ID | Severity | File / Endpoint / Tabel | Root Cause | Perbaikan | Bukti Pengujian | Status |
|---|---|---|---|---|---|---|
| `BUG-SA-01` | **Critical** | `authorize.js`, `lhpp/routes.js`, `inspector_competencies`, `lhpp_documents` | Otorisasi AK3 terbatas pada `INSPECTOR`/`AHLI_K3` (menolak `MANAGER`/`PIMPINAN` ber-SKP) dan tidak menyimpan snapshot SKP/versi pengesah. | Migrasi `056`, `authorizeAk3Approval()`, perluasan `hasValidAk3Competency` & `eligible-ak3`, simpan snapshot 7 kolom di `lhpp_documents`. | BE `stage5` test #4, FE `Stage5SuperAdminAk3` #1–#2, Live E2E #6–#13 + DB snapshot | **PASS** |
| `BUG-SA-02` | **High** | `backend/src/services/duration-sla.js`, FE monitoring/detail/dashboard | `computeInspectorDuration` membekukan jam pada `firstSubmittedAt` sehingga revisi terbuka >20 hari tidak berstatus MERAH. | Hitung ulang dengan jam tetap berjalan selama revisi terbuka; pisah `totalProcessDays`, `initialDays`, `totalRevisionDays`, `openRevisionDays`. | BE `stage5` test #3 + full BE 349/349 | **PASS** |
| `BUG-SA-03` | **High** | `dashboard-files.js` (`GET /dashboard/export-recap.csv`), `utils/csv.js` | Multiple `LEFT JOIN` non-korelasi memicu duplikasi Cartesian dan sel teks rentan CSV Formula Injection (CWE-1236). | Korelasi `inspection_activities` + `LATERAL` joins, `toJakartaDateKey`, `escapeCsvCell` / `sanitizeCsvCell`. | BE `stage5` test #1–#2, Live E2E #2 (`lines=2`) | **PASS** |
| `BUG-SA-04` | **High** | `system-settings/routes.js`, `notifier.js`, `utils/network-safety.js` | Endpoint uji gateway & pengirim notifikasi tidak memblokir host lokal/privat (SSRF). | Tambah `assertSafeExternalUrl`, `assertSafeSmtpHost`, `redirect: 'error'`, Joi, `recordAudit`, rate limit. | BE `stage5` test #5, Live E2E #4 | **PASS** |
| `BUG-SA-05` | **High** | `auth/routes.js`, `middleware/authenticate.js`, `users/routes.js` | Akun `archived_at IS NOT NULL` masih dapat mengakses/refresh sesi; ganti/reset password tidak mencabut `refresh_sessions`; `avatarUrl` menerima URL eksternal bebas. | Tambah `archived_at IS NULL`, revoke `refresh_sessions` dalam transaksi, batasi `avatarUrl`, cek FK 16 tabel saat hapus user, normalisasi `MANAGER` → `PIMPINAN`. | BE `stage5` test #5 & #7, `marketing-workflow.test.js` | **PASS** |
| `BUG-SA-06` | **High** | `dashboard-files.js`, `inspectors/routes.js` | `ADMIN_KANTOR` menerima `audit_logs` global; `MARKETING` dapat meminta `includeManagers=1` dan membaca data HR/SKP sensitif. | Hapus audit log global dari `ADMIN_KANTOR`; tolak `includeManagers=1` dan samarkan field sensitif untuk `MARKETING`. | BE `stage5` test #5, `search-and-workqueue.test.js`, Live E2E #3 | **PASS** |
| `BUG-SA-07` | **High** | `system-settings/routes.js`, `SuperAdminConsole.jsx` | Verifikasi backup berpotensi meregenerasi checksum alih-alih melaporkan kegagalan; `ALLOWED_SETTING_KEYS` belum ditegakkan. | Return `verified: false` saat `FILE_MISSING`/`CHECKSUM_MISMATCH`, `404 BACKUP_FILE_MISSING`, allowlist kunci settings, dump `pg_tables` dinamis. | BE `stage5` test #5–#6 | **PASS** |
| `BUG-SA-08` | **High** | `backend/src/app.js` | Rate limiter `/auth/refresh` + `/auth/change-password` digabung (`max: 40`/15m) memicu logout `429` saat hard reload; rate limiter `/system-settings/backups` ikut membatasi `GET /backups`. | Pisahkan `/auth/refresh` (`max: 200`), `/auth/password` (`max: 20`), dan batasi limiter `/backups` khusus `POST` (`skip: req => req.method !== 'POST'`). | Lint & Vite build PASS (`task-1780`). *(Catatan: `429` `GET /backups` tertangkap saat `task-1771` sebelum edit 1 baris ini; re-run Chrome pasca-edit `NOT RE-RUN`.)* | **FIXED** |
| `BUG-SA-09` | **Medium** | `inspectors/routes.js`, `InspectorCompetencyTab.jsx`, `system-settings/routes.js` | Kategori kompetensi dikunci `.max(7)` sehingga ID ≥8 (`ANCHOR`) gagal; pill filter mobile terpotong di `390×844`. | Hapus `.max(7)`, validasi kategori di DB, muat `/objects/categories` dinamis, tambah `scope`/`isActive`, tambah `shrink-0` mobile pill. | FE `Stage5SuperAdminAk3` #3, screenshot `sa-competencies-390-fixed.png` | **PASS** |
| `BUG-SA-10` | **Medium** | `frontend/src/app/router.jsx` (baris 27 & 80), `audit-log/routes.js`, `AuditLogPage.jsx` | `ROUTE_LOADERS` menggunakan `/app/audit-log` (menyebabkan error load halaman); prefix kategori `LHPP`/`SYSTEM`/`INSP` dan batas `toDate` kurang tepat. | Samakan ke `/app/audit-logs` di kedua baris, perbaiki prefix & `toDate < ($n::date + interval '1 day')`, tambah opsi entitas real & `formatAuditSummary`. | FE `Stage5SuperAdminAk3` #5, `task-1753` 36/36 zero bounce | **PASS** |
| `BUG-SA-11` | **Medium** | `LhppTemplatesSection.jsx`, `EquipmentMasterSection.jsx`, `equipment-types/routes.js`, `system-settings-service.js` | Ketidakcocokan casing payload, ID UUID terganggu, `DELETE /domains/:code` tanpa cek 404/409/audit, `{SEQ}` belum dipetakan. | Perbaiki kontrak FE/BE, tambah 404/409/`recordAudit`, dukung `{SEQ}` sebagai alias `{COUNTER}`. | BE `stage5` test #7, FE `SuperAdminWorkspace.test.jsx` | **PASS** |
| `BUG-SA-12` | **Low** | `SystemInfoSection.jsx`, `SuperAdminDashboardView.jsx`, `DatabaseBackupsSection.jsx`, `SuperAdminConsole.jsx`, `authorize.js` | Label trigger audit fiktif, jumlah domain hardcode, header Runbook backup belum wrap, dead code (`authorizeScheduleApproval`, `refreshChecklists`, `checklistItemModal`). | Tampilkan trigger real `audit_logs_no_update`, `totalDomains` dinamis, `Belum Ada Backup`, `flex-wrap`, bersihkan seluruh dead code. | FE `Stage5SuperAdminAk3` #4, `SuperAdminWorkspace.test.jsx`, Live E2E #5 | **PASS** |

---

## 14. Automated Test Results

Hasil dipisahkan secara tegas berdasarkan jenis verifikasi:

| Jenis Verifikasi | Status | Hasil Aktual |
|---|---|---|
| **Backend Automated Tests** (`npm run test:backend`) | **PASS** | **34/34 file, 349/349 test PASS** (`68.88s`, `task-1710`). `stage5-superadmin-ak3-sla-csv.test.js` (7 test) juga di-run ulang pada `task-1722` setelah menambahkan asersi `mgrNoSkpToken` 403. |
| **Frontend Automated Tests** (`npm run test:frontend`) | **PASS** | **30/30 file, 115/115 test PASS** (`27.70s`, `task-1710`), termasuk `Stage5SuperAdminAk3.test.jsx` (5 test) & `SuperAdminWorkspace.test.jsx`. |
| **ESLint (`npm run lint`)** | **PASS** | Backend & Frontend **0 error, 0 warning** (`task-1780`). |
| **Production Build (`npm run build`)** | **PASS** | Vite build sukses (`8.01s`, `task-1780`); hanya peringatan advisory ukuran chunk >500 kB pada `pdfjs` (`500.10 kB`). |
| **Live Chrome E2E** (`stage5_live_qa.mjs`) | **PASS** | **13/13 PASS, 0 FAIL, 0 page error** (`task-1771`). |
| **Database Verification** | **PASS** | Migrasi `056` aktif di `urd_dev` & `urd_test`; snapshot pengesahan & trigger `audit_logs_no_update` terverifikasi (lihat Bagian 15). |
| **Visual Responsive (Headless Chrome)** | **PASS** | **36/36** (`task-1753`) + **12/12** (`task-1771`) zero horizontal overflow; 8 screenshot ditinjau. |
| **Physical Device Test (Android/iOS)** | **`NOT TESTED`** | Perangkat fisik tidak tersedia. |
| **Production Verification** | **`NOT TESTED`** | Belum dideploy; tidak diuji di environment produksi. |

### Daftar Test Baru Stage 5
- **Backend** ([stage5-superadmin-ak3-sla-csv.test.js](file:///Users/mac/Project/URD/backend/src/tests/stage5-superadmin-ak3-sla-csv.test.js)):
  1. `CSV sanitizer neutralizes spreadsheet formulas while preserving numbers and "-"`
  2. `GET /dashboard/export-recap.csv produces zero duplicates for multi-activity unit and neutralizes formulas`
  3. `SLA revision keeps clock running when returned and escalates open revision >20d to RED`
  4. `AK3 competency workflow: Inspector return -> resubmit -> Manager approve with snapshot & negative checks`
  5. `Security: SSRF blocked, unknown setting key rejected, archived user blocked, ADMIN_KANTOR has no audit logs`
  6. `Backups verify fails honestly on tamper/missing file & download returns 404 when missing`
  7. `Password change/reset revokes active refresh sessions, LHPP template CRUD works, {SEQ} numbering works`
- **Frontend** ([Stage5SuperAdminAk3.test.jsx](file:///Users/mac/Project/URD/frontend/src/features/settings/Stage5SuperAdminAk3.test.jsx)):
  1. `LhppDetailModal shows role + SKP in Admin AK3 dropdown (Inspector & Manager)`
  2. `LhppDetailModal shows AK3 approval controls to assigned Manager and read-only to unassigned Manager`
  3. `InspectorCompetencyTab loads live categories including ID 8 (ANCHOR)`
  4. `SuperAdminDashboardView displays honest "Belum Ada Backup" when totalBackups is 0`
  5. `AuditLogPage renders real entity options and formatted audit summary`

---

## 15. E2E Evidence

Seluruh 13 pemeriksaan pada `stage5_live_qa.mjs` (`task-1771`) lulus dengan **0 FAIL** dan **0 page errors**:

1. `PASS`: Registrasi SKP AK3 untuk Inspector & Manager via API.
2. `PASS`: Ekspor CSV live tanpa duplikat (`lines=2` untuk unit multi-aktivitas).
3. `PASS`: Summary `ADMIN_KANTOR` tidak membocorkan audit log global.
4. `PASS`: Guard SSRF memblokir uji gateway WhatsApp ke `localhost`.
5. `PASS`: Re-check responsif Super Admin **12/12 zero overflow, zero login bounces**.
6. `PASS`: `SystemInfoSection` menampilkan trigger real `audit_logs_no_update`.
7. `PASS`: Dropdown Admin Kantor `#lhpp-approver` menampilkan **keduanya** (Inspector & Manager ber-SKP) dan **mengecualikan** Manager tanpa SKP.
8. `PASS`: Admin Kantor meneruskan LHPP ke AK3-Manager.
9. `PASS`: Manager tanpa SKP bersifat *read-only* penuh (UI & API `403`).
10. `PASS`: Dashboard AK3-Manager menampilkan antrean pengesahan LHPP yang ditugaskan.
11. `PASS`: AK3-Manager yang ditugaskan melihat panel pengesahan tanpa banner *read-only*.
12. `PASS`: AK3-Manager mengesahkan LHPP via live API.
13. `PASS`: Snapshot kolom PostgreSQL & trigger `audit_logs_no_update` terverifikasi:

```json
{
  "dbLhpp": {
    "status": "MENUNGGU_DISTRIBUSI_ADMIN",
    "ak3_approver_name": "QA MGRAK3 3c3568",
    "ak3_approver_role": "PIMPINAN",
    "ak3_competency_category_code": "PAA",
    "ak3_certificate_no": "SKP-QA-MGR-3c3568",
    "ak3_approved_version": 1
  },
  "auditTriggerActive": true
}
```

> **Catatan Log Console pada `task-1771`:**
> - 3 entri `403 /api/v1/auth/logout` berasal dari pemanggilan `fetch()` tanpa header CSRF/origin oleh skrip QA saat berganti akun (bukan bug aplikasi).
> - Entri `429 /api/v1/system-settings/backups` terjadi **sebelum** perbaikan `skip: (req) => req.method !== 'POST'` diterapkan pada `backend/src/app.js`.
> - Folder sementara `.local/qa-stage5/` sudah dihapus.
> - **Tindak lanjut DB lokal:** Pemeriksaan akhir `task-1780` mencatat **`Active synthetic QA users remaining: 7`** pada `urd_dev` (dari rangkaian uji QA sintetis sebelumnya; tidak memengaruhi data operasional, perlu dinonaktifkan/dibersihkan secara terkendali saat akses DB lokal di luar sandbox tersedia).

---

## 16. Responsive Evidence

Pengujian dilakukan menggunakan headless Google Chrome pada **6 viewport wajib** (`360×800`, `390×844`, `430×932`, `768×1024`, `1366×768`, `1440×900`):

- **Sapuan penuh `task-1753`:** 6 viewport × 6 rute Super Admin (`/app/dashboard`, `/app/users`, `/app/users?tab=competencies`, `/app/users?tab=rbac_matrix`, `/app/settings`, `/app/audit-logs`) → **36/36 zero horizontal overflow**, zero login bounces.
- **Re-check pasca-perbaikan `task-1771`:** **12/12 zero horizontal overflow**.
- **Inspeksi visual 8 screenshot:** `sa-dashboard-1366.png`, `sa-auditlogs-1366.png`, `sa-lhpp-templates-1366.png`, `sa-backups-1366.png`, `sa-competencies-390.png` (sebelum fix pill), `sa-competencies-390-fixed.png` (sesudah fix `shrink-0`), `admin-lhpp-approver-1366.png`, dan `mgr-ak3-approve-1366.png`.

---

## 17. Remaining Risks

| Risiko / Item Terbuka | Prioritas | Penjelasan |
|---|---|---|
| `IdCardTab.jsx` fallback statis `URD_OFFICE` | Rendah | Sengaja tidak memanggil endpoint admin `/system-settings/keys/company_profile` dari role non-admin untuk menghindari error `403`. Jika profil dinamis dibutuhkan untuk semua role, tambahkan endpoint publik *read-only* khusus profil perusahaan. |
| `DocumentNumberingSection.jsx` template non-`surat_tugas` | Rendah | Template `bap`/`lhpp`/`suket`/`bast` tersimpan ke DB, tetapi backend saat ini baru membaca `surat_tugas`; prefix `order_prefix`/`suket_prefix`/`bast_prefix` belum terpakai. |
| `ChecklistBuilderSection.jsx` legacy | Rendah | Berkas lama (2.335 baris) masih ada di repo meski tidak dapat dijangkau dari `SYSTEM_CONFIG_SUBMENUS`. Pertimbangkan audit dependensi sebelum dihapus. |
| Skala `GET /lhpp/monitoring` | Sedang (skala tinggi) | Saat ini mengambil seluruh baris & revisi yang cocok sebelum filter/paginasi di memori; disarankan pindah ke paginasi SQL saat volume LHPP tumbuh besar. |
| Notifikasi `afterCommit` in-memory | Sedang | Efek samping notifikasi dijalankan di memori setelah commit, bukan durable job queue (berpotensi hilang jika proses crash tepat setelah commit). |
| Canonical DB role `users_role_check` | Catatan arsitektur | Constraint DB mengizinkan `'PIMPINAN'` (bukan `'MANAGER'`); lapisan aplikasi menormalisasi `'MANAGER'` → `'PIMPINAN'` secara konsisten. |
| 7 akun QA sintetis tersisa di `urd_dev` | Rendah (lokal) | `task-1780` mencatat 7 akun sintetis masih aktif di DB lokal; bersihkan/nonaktifkan di luar sandbox sebelum demo lokal. |
| Branch legacy belum tergabung | Tata kelola Git | `Ceklist_LHPP` (`20f4b74`, 2 commit ahead) dan `origin/freebuff/cba02bf4dc20e40b2736b798` (`0b854e9`) menunggu tinjauan pemilik sebelum keputusan cleanup. |

---

## 18. Not Tested

Item berikut **belum diuji** dan tidak boleh diklaim `PASS`:

1. **Perangkat HP fisik (Android/iOS)** — termasuk kamera langsung, rotasi layar, safe area notch, dan unggahan galeri nyata.
2. **Environment produksi & paritas PostgreSQL 16** — seluruh uji DB dilakukan pada PostgreSQL 18.3 lokal.
3. **Pengiriman eksternal WhatsApp / OpenWA & email SMTP nyata** — hanya uji guard SSRF, logika kode, dan simulasi.
4. **Load & concurrency testing skala produksi** — termasuk batas memori `GET /lhpp/monitoring`.
5. **Re-run Chrome live khusus `GET /system-settings/backups`** — setelah edit 1 baris `skip: (req) => req.method !== 'POST'` di `backend/src/app.js` (sudah lulus ESLint & Vite build di `task-1780`).

---

## 19. Final Recommendation

**Status: Siap lanjut ke Staging / UAT Terkendali — BELUM boleh diklaim *production ready*.**

Langkah yang direkomendasikan sebelum rilis produksi:
1. Lakukan backup database staging/produksi, lalu jalankan migrasi aditif `056_ak3_competency_and_approval_snapshot.sql` (pastikan `055_lhpp_receipt_recipient.sql` juga sudah tercatat).
2. Verifikasi ulang di Chrome bahwa navigasi berulang ke Settings → Backups tidak memicu `429`, dan nonaktifkan 7 akun QA sintetis di `urd_dev` lokal.
3. Lakukan UAT pada perangkat HP fisik (Inspector kamera/galeri & AK3-Manager/Inspector mobile) serta uji pengiriman WhatsApp/SMTP dengan penerima internal terkendali.
4. Evaluasi isi branch `Ceklist_LHPP` dan `origin/freebuff/cba02bf4dc20e40b2736b798` sebelum menyetujui penghapusan branch lama.
5. Gunakan branch `develop` sebagai satu-satunya branch pengembangan aktif dan merge ke `main` hanya setelah UAT staging selesai serta disetujui pemilik.
