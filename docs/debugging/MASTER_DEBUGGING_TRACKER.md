# URD — Master Debugging Tracker

- **Strategi:** Debugging bertahap **satu role per tahap** (selesai + regression test + laporan sebelum berpindah role).
- **Terakhir diperbarui:** 28 Desember 2026
- **Branch aktif:** `feature/uiux-final-audit` (Stage 6 dari `develop` `c95bbe3`; `main` utuh di `c2e23c8`)

## Status Progres Seluruh Role

| Urutan | Role | Status | Temuan | Diperbaiki | Verified | Laporan |
|---:|---|---|---:|---:|---|---|
| 1 | **Marketing** | **COMPLETED** | 18 (+2 pre-flight) | 20 | PASS (BE/FE/Lint/Build, Live E2E 8/8 pre-flight, Responsive) | [MARKETING_DEBUG_REPORT.md](MARKETING_DEBUG_REPORT.md) · [MARKETING_REGRESSION_REPORT.md](MARKETING_REGRESSION_REPORT.md) |
| 2 | **Inspector & Ahli K3** | **COMPLETED lokal** | 28 | 28 | Laporan tahap 2 mencatat 326 BE, 102 FE, 15/15 E2E lokal | [INSPECTOR_DEBUG_REPORT.md](INSPECTOR_DEBUG_REPORT.md) |
| 3 | **Admin Kantor** | **COMPLETED lokal** *(A01/A06 diperbarui di Stage 5)* | 12 | 12 perubahan lokal | 335 BE, 104 FE, lint, build, alur API dan Chrome. Keputusan A01/A06 diselaraskan pada Stage 5 | [ADMIN_DEBUG_REPORT.md](ADMIN_DEBUG_REPORT.md) |
| 4 | **Manager (`PIMPINAN`/`MANAGER`)** | **COMPLETED lokal** | 16 | 16 | PASS (341/341 BE, 110/110 FE, Lint/Build, Live E2E 10/10, 6-Viewport 42/42; HP fisik `NOT TESTED`) | [MANAGER_DEBUG_REPORT.md](MANAGER_DEBUG_REPORT.md) |
| 5 | **Super Admin / Admin Sistem + AK3 Competency** | **FINAL ACCEPTED lokal (Stage 5.1 PASS)** | 12 (+2 Stage 5.1) | 14 | PASS lokal (35/35 BE [352/352] terverifikasi, 30/30 FE [115/115], ESLint 0/0, Vite build PASS, Live E2E rate limiter & AK3 PASS, 0 akun QA aktif; HP fisik, produksi, WA/SMTP nyata `NOT TESTED`) | [SUPER_ADMIN_DEBUG_REPORT.md](SUPER_ADMIN_DEBUG_REPORT.md) · [STAGE_5_1_FINAL_VERIFICATION_REPORT.md](STAGE_5_1_FINAL_VERIFICATION_REPORT.md) |
| 6 | **Full UI/UX Audit, Remediation & Operational Readiness (All Roles)** | **COMPLETED lokal (Stage 6 + 6.1 + 6.2)** (`feature/uiux-final-audit`) | 9 P0 + 14 P1 + 9 P2 + 6 Stage 6.2 | 38 kelompok | PASS lokal (BE **36/36 [366/366]**, FE **32/32 [126/126]**, ESLint 0/0, Build PASS, Chrome E2E Stage 6.2 PASS, `active_qa_users=0`; HP fisik, WA/SMTP live, PG 16 live `NOT TESTED`; `pg_dump` restore `PARTIAL` karena 2 orphan FK legacy `assignments.assigned_by` `urd_dev`) | [UIUX_FINAL_AUDIT_REPORT.md](UIUX_FINAL_AUDIT_REPORT.md) · [STAGE_6_1_GAP_CLOSURE_REPORT.md](STAGE_6_1_GAP_CLOSURE_REPORT.md) · [STAGE_6_2_OPERATIONAL_READINESS_REPORT.md](STAGE_6_2_OPERATIONAL_READINESS_REPORT.md) · [UIUX_PAGE_COVERAGE.md](UIUX_PAGE_COVERAGE.md) |

## Ringkasan Tahap 1 — Marketing

- **Perubahan DB:** Migrasi aditif `backend/migrations/054_client_internal_notes.sql` (`clients.internal_notes`), backup tersimpan di `.local/backups/pre_054_marketing_debug.sql`.
- **Jumlah file diubah:** 17 file sumber (+1 migrasi, +2 file test regresi baru).
- **Bug utama yang dituntaskan:** `BUG-MKT-01` s.d. `BUG-MKT-18` (notifikasi `"Booking undefined"`, link `/app/schedules` rusak, timezone shift `planned_date`, agregasi aktivitas di `GET /orders`, validasi wilayah/PO/serial/RBAC unit, sinkronisasi & pembatalan penugasan Inspector, konflik jadwal untuk Marketing, unduh lampiran PO terautentikasi, `internalNotes` & pencarian wilayah klien, metrik/audit dashboard, wizard Booking dari Dashboard, CSV impor 9 kolom, form edit Booking `Sumber Booking` & `PEMERIKSAAN_KHUSUS`, refresh langsung `OrderTable`, overlap pill mobile `/app/schedule`, error alert inline di `OrderDetailModal` & isolasi error `CsvImportModal`, clipping tombol `Detail` di desktop `1440×900`).
- **Verifikasi:**
  - `npm run test:backend`: **31/31 file, 319/319 test PASS**
  - `npm run test:frontend`: **27/27 file, 95/95 test PASS**
  - `npm run lint && npm run build`: **PASS (0 error)**
  - Live E2E & visual responsive (`1440×900`, `768×1024`, `390×844`): **PASS** (menggunakan headless Google Chrome via `puppeteer-core`; subagent `browser` DevTools `BLOCKED` karena `DevToolsActivePort` tidak aktif).

## Ringkasan Tahap 4 — Manager & Pre-Flight Marketing

- **Pre-Flight Marketing ([MARKETING_REGRESSION_REPORT.md](MARKETING_REGRESSION_REPORT.md)):**
  - Bug 1: Memindahkan `ActionMenu` titik tiga (`Aksi Booking`) di `OrderDetailModal.jsx` ke header kanan kartu *Ringkasan Booking* sejajar dengan `<Badge>` status, serta menghilangkan baris pemisah kosong saat belum ada penugasan/BAST.
  - Bug 2: Memoize `openOrderDetail` dengan `detailRequest` cancellation guard, menambah `closeOrderDetail`, memakai `closedParamRef` di `OrdersPage.jsx`, dan membersihkan query `orderNo`/`orderId`/`activityId`/`q` saat tutup modal — seluruh metode penutupan (`X`, `Escape`, `Tutup`, klik backdrop) lulus `8/8` live Chrome & `18/18` unit test.
- **Stage 4 — Manager ([MANAGER_DEBUG_REPORT.md](MANAGER_DEBUG_REPORT.md)):**
  - 16 temuan (`BUG-MGR-01` s.d. `BUG-MGR-16`) dituntaskan: penghapusan `'PIMPINAN'` dari 4 endpoint mutasi `inspections`, `authorize` di `lhpp-templates/:id/preview`, penghentian timer SLA distribusi saat status `DITERIMA`, perbaikan agregasi dashboard (`fieldOpsRes`, `unitStatusRes`, `overdueUnits`, `suketExpiring`, `unassignedSchedules`, `work-queue`), ekspansi alias `PIMPINAN` ↔ `MANAGER` di `notifyRoles()`, penyembunyian `systemInfo`/backup dari Manager, validasi tanggal `/audit-logs`, penyembunyian `Bagikan BAP` & `Minta Revisi` untuk Manager, perbaikan `WorkQueueWidget` (`SUKET_EXPIRING` & `LHPP_AK3_APPROVAL`), `ExecutiveDashboardView` (`Proses BAP` → `bapDraft`, `LHPP Terbit`, responsive `flex-wrap`, sinkronisasi hitungan aktivitas), dan penghapusan tombol pratinjau LHPP ganda di `LhppDetailModal`.
  - **Verifikasi:** `33/33` file BE (`341/341` test), `29/29` file FE (`110/110` test), ESLint `0` error/warning, `vite build` PASS, Live E2E `10/10` PASS, 6-viewport responsive `42/42` zero overflow.
  - **Tahap 5 (Super Admin / Admin Sistem)** dilanjutkan dan diselesaikan lokal pada branch `develop`.

## Ringkasan Tahap 5 — Super Admin, AK3 Competency, SLA Revisi, CSV Security & Konsolidasi Branch

- **Konsolidasi Branch:** Branch aktif tunggal **`develop`** dibuat dari `34f5b71` (4 commit linear di atas `main` `c2e23c8`). Branch `main` tidak disentuh dan seluruh branch lama dipertahankan untuk ditinjau pemilik sebelum dihapus.
- **Perubahan DB:** Migrasi aditif `backend/migrations/056_ak3_competency_and_approval_snapshot.sql` (`is_active`, `scope`, `updated_at` + index pada `inspector_competencies`, serta 7 kolom snapshot pengesahan AK3 pada `lhpp_documents`) diterapkan ke `urd_dev` dan `urd_test` setelah backup `.local/backups/pre_056_stage5_ak3_superadmin.sql` (1.207.171 bytes). `055_lhpp_receipt_recipient.sql` dicatat di `urd_dev`.
- **Perubahan Utama (`BUG-SA-01` s.d. `BUG-SA-12`):**
  - **AK3 Spesialis sebagai kompetensi** (menggantikan Stage 3 `A01`): pengguna `INSPECTOR`/`AHLI_K3` maupun `MANAGER`/`PIMPINAN` sah mengesahkan/mengembalikan LHPP bila akun aktif & tidak terarsip, SKP aktif & belum kedaluwarsa sesuai `category_id`, LHPP lolos QC Admin, dan ditugaskan (`specialist_ak3_id`). Satu pengesah AK3 cukup (tanpa tahap Manager kedua wajib). Dead helper `authorizeScheduleApproval` dihapus.
  - **SLA Revisi Inspector** (menggantikan Stage 3 `A06`): jam dimulai dari `tanggal_pemeriksaan` dan tetap berjalan selama revisi terbuka; revisi terbuka >20 hari atau kumulatif >20 hari wajib **MERAH**. Metrik dipisah: `totalProcessDays`, `initialDays`, `totalRevisionDays`, `openRevisionDays`.
  - **CSV Export & Keamanan:** Korelasi `inspection_activities` + `LATERAL` joins menghilangkan duplikat Cartesian di `GET /api/v1/dashboard/export-recap.csv`; sanitasi CWE-1236 via `backend/src/utils/csv.js`.
  - **Hardening Super Admin & Security:** Guard SSRF (`backend/src/utils/network-safety.js` + `redirect: 'error'`), `archived_at IS NULL`, revoke `refresh_sessions` saat ubah/reset password, allowlist `avatarUrl` & `ALLOWED_SETTING_KEYS`, penghapusan kebocoran `audit_logs` global ke `ADMIN_KANTOR`, pembatasan `MARKETING` pada `GET /inspectors`, kejujuran verifikasi SHA-256 backup, pemisahan rate limiter (`/auth/refresh` 200, `/auth/password` 20, `POST /backups` 20, gateway test 20), perbaikan `/app/audit-logs`, `InspectorCompetencyTab` (`scope`/`isActive`, live categories, mobile pill `shrink-0`), `LhppTemplatesSection`, `EquipmentMasterSection`, `DatabaseBackupsSection`, `SystemInfoSection` (`audit_logs_no_update`), dan pembersihan dead code `SuperAdminConsole`.
- **Verifikasi Lokal:**
  - `npm run test:backend`: **34/34 file, 349/349 test PASS** (`68.88s`, plus re-run `stage5-superadmin-ak3-sla-csv.test.js` 7/7).
  - `npm run test:frontend`: **30/30 file, 115/115 test PASS** (`27.70s`).
  - `npm run lint && npm run build`: **0 error / 0 warning**, Vite build **PASS** (`8.01s`).
  - Live Chrome E2E & DB: **13/13 PASS, 0 FAIL, 0 page error**, snapshot PostgreSQL terverifikasi (`MENUNGGU_DISTRIBUSI_ADMIN`, `PIMPINAN`, `PAA`, versi `1`, `auditTriggerActive: true`).
  - Responsive 6 viewport: **36/36** (`task-1753`) + **12/12** (`task-1771`) zero horizontal overflow.
  - **`NOT TESTED`:** Perangkat HP fisik, environment produksi/PostgreSQL 16 parity, pengiriman WA/SMTP eksternal nyata, load testing, dan re-run Chrome pasca-edit 1 baris `POST`-only backup limiter.
  - Catatan lokal: `task-1780` mendeteksi 7 akun QA sintetis masih aktif di `urd_dev` (perlu dinonaktifkan sebelum demo lokal).

## Ringkasan Tahap 5.1 — Final Verification & Stabilization

- **Laporan:** [STAGE_5_1_FINAL_VERIFICATION_REPORT.md](STAGE_5_1_FINAL_VERIFICATION_REPORT.md)
- **Relasi DB Kompetensi AK3 (Migrasi `057`):** `inspector_competencies_inspector_id_fkey` dialihkan dari `inspectors(user_id)` ke **`users(id) ON DELETE CASCADE`** (`NOT VALID` + auto-`VALIDATE`). `urd_test` `convalidated: true`; `urd_dev` `NOT VALID` karena 7 baris orphan duplikat legacy `c66996c7-...` sengaja dipertahankan menunggu persetujuan pemilik (SQL cleanup disediakan). Backup: `.local/backups/pre_057_stage5_1_competencies_users_fk.sql` (1.324.977 bytes).
- **Zero polusi tabel `inspectors` & guard versi:** `POST /:id/competencies` dan `PATCH /:id` tidak lagi membuat baris `inspectors` untuk `MANAGER`/`PIMPINAN`; `ak3-approve`/`ak3-return` menambahkan guard `expectedVersion` (`409 VERSION_CONFLICT`); konsistensi `is_active = true` / `archived_at IS NULL` ditambahkan di `lhpp/routes.js`, `dashboard-files.js`, dan `reminders/routes.js`.
- **E2E Rate Limiter (`BUG-SA-08`):** 25/25 `GET /system-settings/backups` HTTP `200`, 21× `POST /backups` unauth → #1–20 `401` (`limit=20`), #21 `429 RATE_LIMITED`, `GET /backups` tetap `200` saat `POST` `429`, auth limits `login=25`, `refresh=200`, `password=20`, screenshot [backups-rate-limit-1366.png](stage5-1-evidence/backups-rate-limit-1366.png).
- **Cleanup QA & Git:** 7 akun QA aktif `5e50f5` dinonaktifkan & diarsipkan (`ACTIVE_QA_USERS = 0`); test `lhpp-workflow-and-monitoring.test.js` diperbaiki agar hanya memulihkan Manager aktif non-arsip; koreksi `git rev-list --left-right --count main...develop` = `0 5` sebelum commit Stage 5.1.
- **Verifikasi:** `stage5-1-ak3-verification.test.js` **3/3 PASS**, `lhpp-workflow-and-monitoring.test.js` **26/26 PASS** (dan 34 file BE lain lulus di `task-1967` → total **35/35 file, 352/352 test**), FE **30/30 file (115/115 test PASS)**, ESLint **0/0**, Vite build **PASS** (`8.28s`), integritas DB `urd_dev` terverifikasi.

## Ringkasan Tahap 6 — Full UI/UX Audit, Visual Bug Hunting & Remediation

- **Branch & Baseline:** `feature/uiux-final-audit` dibuat dari `develop` (`c95bbe3`); `develop` dan `main` tidak disentuh.
- **Laporan & Bukti:** [UIUX_FINAL_AUDIT_REPORT.md](UIUX_FINAL_AUDIT_REPORT.md), [UIUX_PAGE_COVERAGE.md](UIUX_PAGE_COVERAGE.md), serta screenshot before/after di `docs/debugging/stage6-evidence/`.
- **Cakupan Perbaikan (58 file FE + 1 test file baru, 0 perubahan BE/DB):**
  - **8 P0 dituntaskan:** `IssuesPage` error inline tanpa wiping halaman, `useInspectionDetailForm` shape `lastQueuedDraftRef`, `StepDocumentation` auto-save debounce + `flushPendingCaptions`, `ShareBapModal` `window.open` sinkron, `BapPage` `signerTitle` & `reopenReason`, gate `export-recap.csv` di `ManagementDashboardView`, gate `"Catat Suket"` di `DistributionTable` & `?view=register` di `SuketPage`, serta `ClientPortalPage` single non-nested `<table>` + status Indonesia + `"Verifikasi LHPP"`.
  - **P1/P2 visual & interaktif:** `TopHeader` (hapus footer push salah tempat di menu profil, permukaan solid opaque, `Escape`, header `320px` bersih), `GlobalSearchDialog` portal/`useDialogFocus`/`AbortController`, `Badge` warna 5-tahap LHPP, `LhppMonitoringView` (`useDialogFocus` argumen posisional), `BapPage` & `InspectorCompetencyTab` filter pill `flex-wrap` di `390px`, `BapDetailModal` React signature fallback + `bg-white` sig box, 15 `dark:bg-slate-850/*` → `dark:bg-slate-800/50`, 13 `py-0.2` → `py-0.5`, `DocumentDistributionPage` `EmptyState description=` & `InfoHintButton` mobile, `LoginPage` typo/placeholder/mobile `<h1>`, `ClientsPage` cleanup `setSubFeedback`/guard/confirm, `ClientDetailModal` `formatAuditSummary`, `OrderDetailModal` file input `sr-only`/reset, dan `IdCardTab` XSS escape.
- **Verifikasi Lokal:**
  - `npm run test:frontend`: **31/31 file, 121/121 test PASS** (termasuk `Stage6UiUxRemediation.test.jsx` **6/6 PASS**).
  - `npm run test:backend`: **35/35 file, 352/352 test PASS**.
  - `npm run lint && npm run build`: **0 error / 0 warning**, Vite build **PASS** (`35.53s`).
  - Live Chrome 9-viewport audit: **300/300 checks**, **0 overflow `> 1px`**, **0 broken images**, **0 nested tables**, **0 unlabeled icon buttons**, **6/6 interactive RBAC/header checks PASS**, **0 page error** pasca-perbaikan `LhppMonitoringView`.
  - **`NOT TESTED`:** HP/tablet fisik, kamera asli, pengiriman WA/SMTP eksternal nyata, paritas PostgreSQL 16 produksi.

## Ringkasan Tahap 6.1 — Gap Closure, Interactive & Business-Flow Verification

- **Laporan & Bukti:** [STAGE_6_1_GAP_CLOSURE_REPORT.md](STAGE_6_1_GAP_CLOSURE_REPORT.md), matriks 3-kolom (`VISUAL` / `INTERACTION` / `BUSINESS FLOW`) pada [UIUX_PAGE_COVERAGE.md](UIUX_PAGE_COVERAGE.md), serta 16 screenshot nyata di `docs/debugging/stage6-1-evidence/`.
- **2 Bug Baru Ditemukan & Diperbaiki:**
  - **`UIUX-31` (P0):** `VerificationPage.jsx` diperbaiki dari `/public/verify/:code` → `/verify/:code` + normalisasi field backend aktual + alias route `/verify/:code` (`router.jsx`) + badge `TERBIT_RESMI`/`FINAL_RESMI` (`Badge.jsx`) + `doneCount` & `CONCLUSION_LABELS` (`ClientPortalPage.jsx`).
  - **`UIUX-32` (P1):** `LhppPage.jsx` & `LhppTable.jsx` menampilkan filter **`Antrean Pengesahan AK3`** & CTA primer **`Periksa & Sahkan`** untuk pengesah AK3 yang ditunjuk (`specialist_ak3_id === user.id`, termasuk Manager WITH SKP); kontras dark mode alert berkas kosong di `LhppDetailModal.jsx` diperbaiki.
- **Celah `NOT TESTED` yang Ditutup (Data QA Sintetis Terisolasi):**
  - `InspectionDetailModal` (`390×844` zero overflow), `StepDocumentation` (kategori kustom, upload kamera/galeri programatik, P0 `flushPendingCaptions` persist pasca-reload), `DocxPreviewModal` (9 hlm `.docx`), `PdfPreviewModal` (PDF BAP + TTD `AHLI_K3` & `PERWAKILAN_KLIEN` + `FINAL`).
  - **Manager TANPA SKP (`pimpinan@upayariksadaya.com`):** 0 tombol pengesahan, tidak muncul di dropdown Admin, direct API `POST /ak3-approve` → **`403`**.
  - **Manager DENGAN SKP (`qa.mgr.skp.s61.967494`, `PAA`, direct FK `users(id)`):** Return → `REVISI_INSPECTOR` → resubmit → re-QC → Approve → **`MENUNGGU_DISTRIBUSI_ADMIN`** (`ak3_approver_role='PIMPINAN'`, `ak3_certificate_no='SKP-MGR-S61-967494'`, `ak3_approved_version=2`, `verification_code='URD-52DE4FB62D'`).
  - **Public `/portal/:token` & `/verifikasi/:code` + `/verify/:code`:** `0` nested `<table>`, status Indonesia, validasi kode valid & invalid bersih.
  - **Cleanup DB:** Seluruh 14 akun QA `qa.%.s61.%` diarsipkan (`activeQaUsers: 0`, `activeQaTokens: 0`).
- **Verifikasi Regression Final:** `test:frontend` **31/31 (123/123)**, `test:backend` **35/35 (352/352)**, `lint` **0/0**, `build` **PASS (`25.46s`)**.
- **Masih `NOT TESTED`:** Kamera & galeri perangkat fisik Android/iOS, perangkat HP/tablet fisik, pengiriman WA/SMTP eksternal nyata, paritas PostgreSQL 16 produksi, dan submit akhir resi `KURIR_FISIK` di `UpdateDistributionModal`.

## Ringkasan Tahap 6.2 — Final Operational Validation & Release Readiness

- **Laporan & Artefak:** [STAGE_6_2_OPERATIONAL_READINESS_REPORT.md](STAGE_6_2_OPERATIONAL_READINESS_REPORT.md), [INSPECTOR_DEVICE_UAT_CHECKLIST.md](INSPECTOR_DEVICE_UAT_CHECKLIST.md), [E2E_TESTING_GUIDE.md](E2E_TESTING_GUIDE.md), serta 7 screenshot nyata di `docs/debugging/stage6-2-evidence/`.
- **Perbaikan Utama (`S62-01` s.d. `S62-06`):**
  - **Distribusi Dokumen P0 (`S62-01`, `S62-02`):** Menambahkan mutex sinkron `submitInFlightRef` di `DocumentDistributionPage.jsx` (menutup race double-click 2 `PATCH` → `1 PATCH`), mengunci `Batal`/backdrop/`Escape`/input saat `submitting`, membersihkan `modalError` saat modal dibuka, dan memperkaya audit `DOCUMENT_DISTRIBUTION_UPDATE` menjadi 10 field. Terverifikasi live Chrome (`DIKIRIM` + `RESI-QA-S62-20261228` persist reload, `document_distributions` + `lhpp_documents` + `audit_logs`).
  - **Penomoran Dokumen (`S62-03`):** `normalizeAutoNumbering()` mengonversi skema legacy `auto_numbering` tanpa `{COUNTER}` pada `GET /system-settings` & `GET /keys/:key`; BAST PDF dihubungkan ke `formatDocumentNumber('bast', ...)`. Super Admin menampilkan `6/6` `Pola Valid`, `0` warning, tombol Simpan aktif. 20-way concurrency & 5-way concurrent `POST /orders` = `0` duplikat.
  - **Reminder Templates & EXIF (`S62-04`, `S62-05`):** `client-reminders.js` mendukung skema flat `SuperAdminConsole` (`h30_subject`/`h30_message` + `{SERIAL_NUMBER}`) dan nested lama; `image.js` memakai `imageOrientation: 'from-image'`.
  - **Hardening Backup SQL (`S62-06`):** `generateGenuineSqlDump()` menambahkan hex `Buffer`, `pg_catalog.setval()`, dan guard `insufficient_privilege` pada `session_replication_role`. Uji `pg_dump` + restore terisolasi (PG 18.3): 59/59 tabel, 10/10 row counts, 12/12 sequences cocok; temuan strict `ON_ERROR_STOP=1`: 2 orphan FK legacy `assignments.assigned_by` (`ORD/202611/0001`) + 7 orphan `inspector_competencies` di `urd_dev`.
- **Verifikasi Final:** BE **36/36 (366/366 PASS)**, FE **32/32 (126/126 PASS)**, ESLint **0/0**, Build **PASS (`26.69s`)**, Chrome E2E **ALL PASS (`active_qa_users: 0, active_qa_tokens: 0`)**.
- **Rekomendasi:** **READY FOR CONTROLLED STAGING / UAT** *(belum production ready; perangkat fisik Android/iOS, WA/SMTP live, PG 16 live runtime, dan pembersihan orphan FK legacy masih terbuka).*

## Evaluasi Tahap 3

Regresi akhir mencakup tahap sebelumnya. Jumlah tes tiap tahap tidak dijumlahkan. QR dihapus dari generator LHPP sesuai keputusan pemilik. Pemeriksaan sebelum rilis menemukan nol LHPP produksi. Arti identitas serta waktu penerima masih perlu evaluasi. Seluruh Tahap 1–5 kini selesai diuji **lokal** pada branch `develop` (lihat [SUPER_ADMIN_DEBUG_REPORT.md](SUPER_ADMIN_DEBUG_REPORT.md) untuk catatan risiko & item `NOT TESTED` sebelum staging/produksi).

## Catatan historis dari Tahap 1

1. **Inspector (Tahap 2):**
   - Sudah mendapatkan perbaikan tidak langsung pada notifikasi aktivitas (`order_no`/`po_number`, tautan `/app/schedule`) dan `planned_date::text`.
   - Perlu diaudit terpisah: dashboard penugasan, jadwal pemeriksaan, detail pekerjaan, form pemeriksaan, foto dokumentasi, BAP, LHPP, pengiriman laporan, dan revisi.
2. **Admin Kantor (Tahap 3):**
   - `GET /orders` sudah mengagregasi aktivitas per unit sambil menjaga kompatibilitas mundur dengan `schedules`/`assignments` legacy.
   - `OrderDetailModal` menggunakan `handleReloadOrder` untuk refresh instan tabel Booking.
3. **Manager (Tahap 4):**
   - `GET /orders` dan `regionalMappingRes` di dashboard tetap kompatibel dengan tampilan monitoring pimpinan.
4. **Super Admin / Admin Sistem (Tahap 5):**
   - Verifikasi akhir bahwa integritas `audit_logs` (*append-only*) dan seluruh RBAC tetap utuh.
