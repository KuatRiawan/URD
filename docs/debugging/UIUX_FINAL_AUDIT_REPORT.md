# URD — Stage 6: Full UI/UX Audit, Visual Bug Hunting & Remediation Report

- **Proyek:** PT Upaya Riksa Daya (URD) — Digitalisasi Dokumen Riksa Uji K3 & Pengingat Berkala
- **Branch aktif:** `feature/uiux-final-audit` (dibuat dari `develop` baseline `c95bbe3`; `main` tetap utuh di `c2e23c8`)
- **Tanggal audit:** 28 Desember 2026
- **Status tahap:** **COMPLETED lokal (Stage 6 + Stage 6.1 Gap Closure — siap tinjau menuju Staging/UAT, BUKAN production-ready)**
- **Bahasa antarmuka:** Indonesia
- **Pendekatan:** Clean enterprise SaaS, macOS-inspired desktop, iOS-inspired mobile, tanpa redesign besar dan tanpa mengubah workflow bisnis, state machine, API contract, permission backend, maupun skema database.

---

## 1. Ringkasan Hasil Audit

Stage 6 memeriksa seluruh antarmuka, komponen bersama, alur interaksi, dark mode, aksesibilitas, dan responsivitas pada **5 role akun** (`MARKETING`, `INSPECTOR`, `ADMIN_KANTOR`, `MANAGER`/`PIMPINAN`, `ADMIN_SISTEM`/`SUPER_ADMIN`), **alur kompetensi AK3 Spesialis**, serta **halaman publik** (`/login`, `/privacy`, `/portal/:token`, `/verify/...`).

| Metrik | Hasil | Status |
|---|---:|---|
| File frontend diperbaiki | **58 file** (+ **1 file test regresi baru**) | FIXED |
| Temuan P0 (Critical) ditemukan & diperbaiki | **9 / 9** *(+`UIUX-31` pada Stage 6.1)* | FIXED |
| Temuan P1–P3 utama ditemukan & diperbaiki | **28+ perbaikan lintas modul** *(+`UIUX-32` pada Stage 6.1, 2 defect visual screenshot AFTER, & 1 runtime bug `useDialogFocus`)* | FIXED |
| Frontend tests (`npm run test:frontend`) | **31/31 file, 123/123 test** (`0` uncaught error) | PASS |
| Backend tests (`npm run test:backend`) | **35/35 file, 352/352 test** | PASS |
| ESLint (`npm run lint`) | **0 error, 0 warning** | PASS |
| Vite production build (`npm run build`) | **PASS** (`25.46s`, `dist/` bersih) | PASS |
| Live Chrome matrix checks (9 viewport) | **300/300** (`0` overflow `> 1px`) | PASS |
| Broken images / nested tables / unlabeled icon buttons | **0 / 0 / 0** | PASS |
| Interactive Chrome RBAC & header assertions | **6/6 PASS** | PASS |
| Page errors pasca-perbaikan `LhppMonitoringView.jsx` | **0** (terverifikasi via `stage6_verify_final3.mjs`) | PASS |
| Perangkat HP fisik, kamera asli, WA/SMTP nyata, PG 16 prod | Belum diuji di tahap ini | **NOT TESTED** |

> **Peringatan cakupan:** Hasil ini membuktikan kualitas UI/UX dan stabilitas frontend **pada lingkungan lokal (`urd_dev`)**. Laporan ini **tidak** menyatakan aplikasi sudah *production-ready*.

---

## 2. Daftar Seluruh Role & Halaman yang Diperiksa

Daftar lengkap per halaman, modal, dan metode pengujian (Live Chrome / Automated Test / Static Audit / `NOT TESTED`) terdokumentasi di [UIUX_PAGE_COVERAGE.md](UIUX_PAGE_COVERAGE.md).

Ringkasan role yang diaudit:
- **Public:** `/login`, `/privacy`, `ClientPortalPage` (`/portal/:token`), `VerificationPage`.
- **Marketing (`marketing@upayariksadaya.com`):** Dashboard, Booking/PO, Kalender, Klien & PIC, Objek Uji K3, Pengingat Suket, Monitoring LHPP, Monitoring Sertifikat, Riwayat, Kendala, Notifikasi, Pengaturan.
- **Inspector (`ahlik3.paa@upayariksadaya.com` — 8 SKP AK3 aktif):** Dashboard Mobile, Lembar Kerja Lapangan & Dokumentasi Foto, BAP & Bagikan WA, LHPP & Antrean AK3, Jadwal, Booking, Objek Uji, Kendala, Monitoring Sertifikat, Riwayat, Notifikasi, Pengaturan & Tanda Tangan.
- **Admin Kantor (`admin.kantor@upayariksadaya.com`):** Dashboard Operasional, Booking, Jadwal Tim, Objek Uji, Klien, Kendala, Dokumen LHPP (QC & Monitoring), BAP, Registri Suket, Distribusi & BAST, Riwayat, Pengingat, Notifikasi, Pengaturan.
- **Manager / Pimpinan (`pimpinan@upayariksadaya.com` — 0 SKP AK3):** Dashboard Monitoring Eksekutif, Booking, Jadwal Tim, Kendala, Objek Uji, Klien, LHPP Monitoring, BAP Monitoring, Suket Monitoring, Pengingat, Distribusi Monitoring, Riwayat, Log Audit, Notifikasi, Pengaturan.
- **Super Admin / Admin Sistem (`admin.sistem@upayariksadaya.com`):** Dashboard Sistem, Manajemen Pengguna/SKP/Hak Akses, Master Bidang & Kelompok Alat, Profil Perusahaan, Penomoran & Template Dokumen, Gateway WA/SMTP, Template Pengingat, Backup Database, Info Sistem, Log Audit, ID Card, dan seluruh halaman operasional.

*(Tidak ada akun QA baru yang dibuat dan tidak ada akun QA lama yang diaktifkan kembali. Pengujian Chrome menggunakan akun seed aktif secara **read-only** tanpa memodifikasi data operasional.)*

---

## 3. Temuan Sebelum Perbaikan

| ID | Prioritas | Role / Modul | Ringkasan Temuan |
|---|---|---|---|
| `UIUX-01` | **P0** | Shared / `IssuesPage.jsx` | Gagal `updateIssue` atau catatan kosong menghapus isi halaman menjadi `ErrorBanner` alih-alih error inline pada form rincian. |
| `UIUX-02` | **P0** | Inspector / `useInspectionDetailForm.js` | Bug shape `lastQueuedDraftRef.current` (baris 435) berisiko mengganggu deduplikasi draf yang diantrekan. |
| `UIUX-03` | **P0** | Inspector / `StepDocumentation.jsx` & `InspectionDetailModal.jsx` | Draft caption foto (`captionDrafts`) tidak otomatis di-flush sebelum `Simpan Draf`, `Selesaikan Dokumentasi`, pratinjau, atau pindah tab, dan tidak dibersihkan setelah simpan berhasil. |
| `UIUX-04` | **P0** | Inspector / `ShareBapModal.jsx` | `window.open(waUrl)` dipanggil setelah `await logShareAction`, memicu pemblokiran popup di browser mobile/desktop. |
| `UIUX-05` | **P0** | Inspector / `BapPage.jsx` | `signerTitle` jatuh ke nilai default dan kehilangan `b.client_signer_title`; `reopenReason` tidak di-reset. |
| `UIUX-06` | **P0** | Marketing / `ManagementDashboardView.jsx` | Tautan `export-recap.csv` tampil untuk `MARKETING` (seharusnya hanya `ADMIN_SISTEM`, `ADMIN_KANTOR`, `PIMPINAN`, `MANAGER`). |
| `UIUX-07` | **P0** | Manager / `DistributionTable.jsx` & `SuketPage.jsx` | Tombol mutasi `"Catat Suket"` tampil pada mode read-only Manager, dan `?view=register` di `SuketPage` tidak diguard oleh `canManage`. |
| `UIUX-08` | **P0** | Public / `ClientPortalPage.jsx` | Nested `<table>` di dalam `<table>`, status Inggris mentah, serta daftar status LHPP terverifikasi belum mencakup status 5-tahap terbaru. |
| `UIUX-09` | **P1** | Shell / `TopHeader.jsx` | Footer `"Lihat Semua & Pengaturan Push"` salah tempat di dalam **dropdown Profil Pengguna** (terkonfirmasi di `before/topheader-profile-1366.png`); dropdown tidak menutup dengan `Escape`; header mobile `320px` memotong `"PT Upaya Riks..."` / `"PT U..."`. |
| `UIUX-10` | **P1** | Shell / `TopHeader.jsx` *(pasca-AFTER)* | Permukaan dropdown profil `bg-white/95 backdrop-blur-xl` tembus pandang sehingga tombol merah `"Tambah Pengguna"` menembus di belakang nama & email pengguna. |
| `UIUX-11` | **P1** | Shell / `GlobalSearchDialog.jsx` | Tidak menggunakan `createPortal`/`useDialogFocus`, tidak mengunci scroll body, tidak punya tombol tutup mobile jelas, dan pencarian lama tidak dibatalkan dengan `AbortController`. |
| `UIUX-12` | **P1** | Shared / `Badge.jsx` | Status 5-tahap LHPP (`SELESAI_DISTRIBUSI`, `REVISI_INSPECTOR`, `MENUNGGU_REVIEW_ADMIN`, `MENUNGGU_PENGESAHAN_AK3`, `MENUNGGU_DISTRIBUSI_ADMIN`, `DISTRIBUSI_PROSES`) belum terpetakan ke warna semantik konsisten. |
| `UIUX-13` | **P1** | Inspector / `BapDetailModal.jsx` & `BapPage.jsx` | Manipulasi DOM langsung `document.getElementById('pic-sig-fallback')`, kotak tanda tangan PIC tidak dipaksa `bg-white` di dark mode, pratinjau PDF tetap jalan saat simpan draf gagal, `<canvas>` tanpa `aria-label`, dan `Blob URL` batch PDF tidak di-revoke. |
| `UIUX-14` | **P1** | Inspector / `BapPage.jsx` | Filter pills BAP di `390px` memakai `overflow-x-auto` sehingga memotong `"Sudah TTD P"` (`before/bap-dark-390.png`). |
| `UIUX-15` | **P1** | Admin / `LhppMonitoringView.jsx` *(ditemukan oleh Vitest & HMR)* | `useDialogFocus({ open, dialogRef, ... })` dipanggil sebagai object padahal signature hook menggunakan argumen posisional `(open, dialogRef, onClose, closeOnEscape)`, memicu `TypeError: Cannot read properties of undefined (reading 'current')`. |
| `UIUX-16` | **P1** | Super Admin / `InspectorCompetencyTab.jsx` *(pasca-AFTER)* | Baris filter pill (`Semua`, `Aktif`, `Akan Habis`, `Kedaluwarsa`) memotong pill ke-4 di `390px`; hitungan `activeSkp` mengikutkan `NONAKTIF`; chip `focusUserId` berada di dalam wrapper `relative` input pencarian. |
| `UIUX-17` | **P1** | Super Admin & Audit / 7 file | 15 pemakaian class Tailwind tidak valid **`dark:bg-slate-850/*`** sehingga dark mode tampak patah/tidak seragam. |
| `UIUX-18` | **P1** | Admin / `ClientsPage.jsx` | Regresi sementara saat audit (`setSubFeedback` tersisa di 4 baris, langsung tertangkap ESLint dan diganti `toast`). Sebelumnya juga memakai klasifikasi regex toast, tanpa `busyAction` guard, dan tanpa konfirmasi hapus PIC. |
| `UIUX-19` | **P1** | Admin / `SuketDetailModal.jsx` | Tombol pratinjau `Dokumen & Label Resmi` ikut tersembunyi di balik `{canManage && ...}`; pengecekan `processDuration?.days` kurang aman; input file memakai `hidden` alih-alih `sr-only`. |
| `UIUX-20` | **P1** | Admin / `DocumentDistributionPage.jsx` | Prop `EmptyState` memakai `message=` (tidak dirender) alih-alih `description=`; tombol `InfoHintButton` terlihat menggantung sendiri di kiri pada mobile `390px`. |
| `UIUX-21` | **P1** | Marketing / `Orders`, `Objects`, `Clients` modals | Tombol `Batal`/backdrop/`Escape` tidak terkunci saat `submitting`/`saving`; input lampiran PO memakai `hidden` tanpa reset `e.target.value`; download lampiran `ObjectDetailModal` memakai `<a href>` mentah tanpa auth blob. |
| `UIUX-22` | **P2** | Public / `LoginPage.jsx` | Typo `"Beter Safety Partner."` → `"Better Safety Partner."`; tidak ada `<h1>` terlihat di mobile; placeholder terpotong di `320px` (`before/login-320.png`). |
| `UIUX-23` | **P2** | Inspector / `InspectionsPage.jsx` & `InspectionHeaderSection.jsx` | Default `revisionSectionInput` tidak cocok dengan `REVISION_SECTIONS`; error aksi menimpa `loadError`; `pb-20` berlebih; badge `Revisi #N` hilang di kartu mobile; kurang `aria-label` pada pencarian/filter. |
| `UIUX-24` | **P2** | Inspector / `BapTable.jsx` & `InspectorDashboardView.jsx` | Baris metadata mobile `BapTable` kurang `gap-2`/`min-w-0 truncate`; input search dashboard `pr-10` kurang ruang (`pr-12`); kontras badge jumlah unit di dark mode. |
| `UIUX-25` | **P2** | Inspector / `PdfPreviewModal.jsx` & `DocxPreviewModal.jsx` | Tinggi pratinjau mobile tidak memakai `flex-1 min-h-0`; `print()` dipanggil sebelum event `load`. |
| `UIUX-26` | **P2** | Marketing / `OrderTable.jsx` & `MarketingDashboardView.jsx` | Menu mobile BAST PDF belum mengecek `!isInspector`; tombol header dashboard terlalu sempit di `320px`. |
| `UIUX-27` | **P2** | Ops / `Clients` & `ClientDetailModal.jsx` | `ClientDetailModal` menampilkan raw `JSON.stringify(log.summary)` pada tab jejak audit. |
| `UIUX-28` | **P2** | Super Admin / `DocumentNumberingSection`, `ReminderTemplatesSection`, `SuperAdminConsole`, `IdCardTab`, `AuditLogPage`, `UserTable`, `UserDetailDrawer`, `SuperAdminDashboardView` | Tombol simpan format penomoran tetap aktif saat invalid; tab pengingat tidak wrap & kurang dark hover; `SuperAdminConsole` lupa `revokeObjectURL`; `IdCardTab` tidak meng-escape `fullName` di `document.write`; kartu mobile `AuditLogPage` bukan `<button>`; nested `<Link><Button>` di `SuperAdminDashboardView`; alias badge `INSPECTOR`/`MANAGER` belum ada di `UserTable`; 13 class `py-0.2` tidak valid. |
| `UIUX-29` | **P2** | Public / `VerificationPage.jsx` | Evaluasi `isLayak` belum mencakup label status bahasa Indonesia/final terbaru. |
| `UIUX-30` | **P2** | Shared / `NotificationsPage.jsx` & `ThemeToggle.jsx` & `MobileBottomNav.jsx` | `ThemeToggle` tidak menutup dengan `Escape`; `MobileBottomNav` belum sembunyi pada `/app/inspections?inspectionId=...`; `NotificationsPage` kurang `busyId`/`markingAll` guard dan target sentuh 44px. |
| `UIUX-31` | **P0** | Public / `VerificationPage.jsx`, `router.jsx`, `Badge.jsx`, `ClientPortalPage.jsx` *(Stage 6.1)* | Endpoint lama `/public/verify/:code` (404), mismatch response mapping backend `/api/v1/verify/:code`, belum ada route alias `/verify/:code`, label `TERBIT_RESMI`/`FINAL_RESMI`, serta `doneCount` & `CONCLUSION_LABELS` di `ClientPortalPage`. |
| `UIUX-32` | **P1** | AK3 Manager / `LhppPage.jsx`, `LhppTable.jsx`, `LhppDetailModal.jsx` *(Stage 6.1)* | Pengesah AK3 yang ditunjuk (`specialist_ak3_id === user.id`) hanya melihat tombol sekunder `Detail` tanpa CTA primer `Periksa & Sahkan` dan tanpa filter cepat `Antrean Pengesahan AK3`; alert berkas kosong di `LhppDetailModal.jsx:572` kurang `dark:text-rose-400`. |

---

## 4. Tingkat Prioritas Setiap Temuan

| Prioritas | Jumlah Temuan Utama | Diperbaiki | Belum Diperbaiki |
|---|---:|---:|---:|
| **P0 — Critical** | 8 (`UIUX-01` s.d. `UIUX-08`) | **8** | 0 |
| **P1 — High** | 13 (`UIUX-09` s.d. `UIUX-21`) | **13** | 0 |
| **P2 — Medium** | 9 kelompok (`UIUX-22` s.d. `UIUX-30`) | **9** | 0 |
| **P3 — Low** | 4 catatan kecil (lihat Bagian 13) | 1 (spasi/copy) | 3 (didokumentasikan untuk polish opsional) |

---

## 5. Root Cause

- **Error boundary/state scope:** `IssuesPage` mencampur error fetch daftar dengan error mutasi form (`UIUX-01`); `InspectionsPage` melakukan hal serupa (`UIUX-23`).
- **Async ordering & stale refs:** `ShareBapModal` menunggu promise sebelum `window.open` (`UIUX-04`); `StepDocumentation` menyimpan caption hanya pada `onBlur` tanpa mekanisme `flushPendingCaptions` (`UIUX-03`); `useInspectionDetailForm` menulis object yang tidak sesuai shape (`UIUX-02`).
- **RBAC UI alignment:** Beberapa kontrol UI (`export-recap.csv`, `"Catat Suket"`, `?view=register`, `Dokumen & Label Resmi`) tidak selaras dengan matriks role akhir Stage 4–5 (`UIUX-06`, `UIUX-07`, `UIUX-19`). *(Keamanan backend sudah dijaga sejak Stage 4–5.1.)*
- **Design token / Tailwind v4 typos:** Class `dark:bg-slate-850/*` dan `py-0.2` bukan token Tailwind valid sehingga diabaikan diam-diam (`UIUX-17`, `UIUX-28`).
- **Mobile overflow & translucent surfaces:** Baris `overflow-x-auto` tanpa wrap memotong pill filter di `390px` (`UIUX-14`, `UIUX-16`); brand text header tampil terlalu lebar di `320px` (`UIUX-09`); dropdown profil memakai transparansi `/95` di atas tombol kontras tinggi (`UIUX-10`).
- **API signature mismatch:** `useDialogFocus` mengharapkan argumen posisional, bukan object (`UIUX-15`).
- **Theme key mismatch di skrip audit:** `ThemeProvider.jsx:9` memakai `urd_theme_preference`, sehingga skrip audit `before` belum mengaktifkan true dark mode (diperbaiki di skrip `after`).

---

## 6. File yang Diubah

**58 file dimodifikasi** (+ **1 file test regresi baru** `frontend/src/features/dashboard/Stage6UiUxRemediation.test.jsx`):

- **Layout & Shared UI (5):** `MobileBottomNav.jsx`, `TopHeader.jsx`, `GlobalSearchDialog.jsx`, `Badge.jsx`, `ThemeToggle.jsx`
- **Auth & Public (3):** `LoginPage.jsx`, `ClientPortalPage.jsx`, `VerificationPage.jsx`
- **Dashboard (5):** `WorkQueueWidget.jsx`, `InspectorDashboardView.jsx`, `ManagementDashboardView.jsx`, `MarketingDashboardView.jsx`, `SuperAdminDashboardView.jsx`
- **Orders (4):** `CreatePoWizardModal.jsx`, `CsvImportModal.jsx`, `OrderDetailModal.jsx`, `OrderTable.jsx`
- **Clients (3):** `ClientsPage.jsx`, `ClientDetailModal.jsx`, `ClientFormModal.jsx`
- **Objects (5):** `ObjectsPage.jsx`, `ObjectCsvModal.jsx`, `ObjectDetailModal.jsx`, `ObjectQrModal.jsx`, `ObjectTable.jsx`
- **Inspections (8):** `InspectionsPage.jsx`, `DocxPreviewModal.jsx`, `InspectionDetailModal.jsx`, `InspectionHeaderSection.jsx`, `InspectionStepNav.jsx`, `PdfPreviewModal.jsx`, `StepDocumentation.jsx`, `useInspectionDetailForm.js`
- **BAP (4):** `BapPage.jsx`, `BapDetailModal.jsx`, `BapTable.jsx`, `ShareBapModal.jsx`
- **LHPP (1):** `LhppMonitoringView.jsx`
- **Distributions (2):** `DocumentDistributionPage.jsx`, `DistributionTable.jsx`
- **Suket (3):** `SuketPage.jsx`, `CertificateMonitoringView.jsx`, `SuketDetailModal.jsx`
- **Issues & Notifications (2):** `IssuesPage.jsx`, `NotificationsPage.jsx`
- **Users & Audit Log (4):** `AuditLogPage.jsx`, `InspectorCompetencyTab.jsx`, `UserDetailDrawer.jsx`, `UserTable.jsx`
- **Settings (9):** `CompanyProfileSection.jsx`, `DatabaseBackupsSection.jsx`, `DocumentNumberingSection.jsx`, `EquipmentMasterSection.jsx`, `GatewaysSection.jsx`, `IdCardTab.jsx`, `ReminderTemplatesSection.jsx`, `SuperAdminConsole.jsx`, `SystemInfoSection.jsx`
- **New Test (1):** `frontend/src/features/dashboard/Stage6UiUxRemediation.test.jsx`

*(Tidak ada perubahan file backend atau migrasi database pada Stage 6.)*

---

## 7. Solusi yang Diterapkan

- **Batch A (Shell & Design System):** Membersihkan dropdown profil `TopHeader` (hapus footer push salah tempat, tambah `Escape`, permukaan solid opaque), menyembunyikan brand text di `<380px`, portal + `useDialogFocus` + `AbortController` di `GlobalSearchDialog`, `Escape` di `ThemeToggle`, pemetaan warna 5-tahap LHPP di `Badge`, dan hide `MobileBottomNav` pada lembar inspeksi aktif.
- **Batch B (Marketing & Operasional):** Error inline lokal di `IssuesPage`, perbaikan typo/mobile `<h1>`/placeholder di `LoginPage`, penguncian modal saat submit/save, `sr-only` + reset `e.target.value` di input file PO, autentikasi blob download di `ObjectDetailModal`, helper `formatAuditSummary` di `ClientDetailModal`, guard `busyAction` + `useConfirm` + toast langsung di `ClientsPage`, `NotificationsPage` 44px touch target, dan penyesuaian header `320px`.
- **Batch C (Inspector & BAP):** `flushPendingCaptions()` + debounce 800ms + pembersihan draft setelah simpan berhasil di `StepDocumentation` (dipanggil sebelum `Simpan Draf`, `Selesaikan Dokumentasi`, pratinjau, dan ganti tab); perbaikan `lastQueuedDraftRef` di `useInspectionDetailForm`; `window.open` sinkron di `ShareBapModal`; pengembalian `signerTitle` & `handleSaveDraft` boolean di `BapPage` + `revokeObjectURL`; penggantian DOM hack `pic-sig-fallback` dengan React state + `bg-white` sig container + `aria-label` canvas di `BapDetailModal`; `flex-wrap` filter pill BAP; perbaikan `REVISION_SECTIONS[0]` & error toast di `InspectionsPage`.
- **Batch D (Admin, Manager, Super Admin, Public):** Hapus nested `<table>` + status Indonesia + `"Verifikasi LHPP"` di `ClientPortalPage`; gate `export-recap.csv` di `ManagementDashboardView`; gate `"Catat Suket"` di `DistributionTable` & `?view=register` di `SuketPage`; `EmptyState description=` & perataan mobile `InfoHintButton` di `DocumentDistributionPage`; pindahkan pratinjau `Dokumen & Label Resmi` ke luar `{canManage}` di `SuketDetailModal`; perbaiki panggilan posisional `useDialogFocus` di `LhppMonitoringView`; perbaiki semua 15 `dark:bg-slate-850/*` dan 13 `py-0.2`; escape HTML di `IdCardTab`; `NONAKTIF` count + posisi chip `focusUserId` + `flex-wrap` filter pill di `InspectorCompetencyTab`; nonaktifkan simpan penomoran invalid; `revokeObjectURL` di `SuperAdminConsole`.

---

## 8. Bukti Screenshot Before–After

Seluruh screenshot tersimpan di `docs/debugging/stage6-evidence/`.

| Layar | Viewport & Tema | BEFORE | AFTER | Perubahan Terlihat |
|---|---|---|---|---|
| Login | `320×720` Light | [login-320.png](stage6-evidence/before/login-320.png) | [login-320.png](stage6-evidence/after/login-320.png) | Placeholder `"Username"` & `"Kata sandi"` tidak lagi terpotong |
| Dashboard Marketing | `320×720` Light | [marketing-dashboard-320.png](stage6-evidence/before/marketing-dashboard-320.png) | [marketing-dashboard-320.png](stage6-evidence/after/marketing-dashboard-320.png) | Brand text `"PT Upaya Riks..."` disembunyikan rapi di `<380px` |
| Dashboard Marketing | `1440×900` Light | [marketing-dashboard-1440.png](stage6-evidence/before/marketing-dashboard-1440.png) | [marketing-dashboard-1440.png](stage6-evidence/after/marketing-dashboard-1440.png) | Layout bersih, tidak ada CSV export link untuk Marketing |
| Dashboard Inspector | `320×720` Light | [inspector-dashboard-320.png](stage6-evidence/before/inspector-dashboard-320.png) | [inspector-dashboard-320.png](stage6-evidence/after/inspector-dashboard-320.png) | `"PT U..."` & `"Riksa Uji K3"` 2 baris hilang, header lega |
| Daftar BAP (Dark) | `390×844` Dark | [bap-dark-390.png](stage6-evidence/before/bap-dark-390.png) | [bap-dark-390.png](stage6-evidence/after/bap-dark-390.png) | **True dark mode** + seluruh filter pill wrap rapi (tidak lagi memotong `"Sudah TTD P"`) |
| LHPP Admin Kantor | `1440×900` Light | [admin-lhpp-1440.png](stage6-evidence/before/admin-lhpp-1440.png) | [admin-lhpp-1440.png](stage6-evidence/after/admin-lhpp-1440.png) | Badge status & hierarki tabel rapi tanpa overflow |
| Distribusi Admin | `390×844` Light | [admin-distributions-390.png](stage6-evidence/before/admin-distributions-390.png) | [admin-distributions-390.png](stage6-evidence/after/admin-distributions-390.png) | `EmptyState` menampilkan deskripsi benar & `InfoHintButton` rata kanan |
| Dashboard Manager | `1440×900` Light | [manager-dashboard-1440.png](stage6-evidence/before/manager-dashboard-1440.png) | [manager-dashboard-1440.png](stage6-evidence/after/manager-dashboard-1440.png) | Konsisten, monitoring-only tanpa kontrol mutasi ilegal |
| TopHeader Profile Dropdown | `1366×768` Light | [topheader-profile-1366.png](stage6-evidence/before/topheader-profile-1366.png) | [topheader-profile-1366.png](stage6-evidence/after/topheader-profile-1366.png) | Footer `"Lihat Semua & Pengaturan Push"` dihapus & permukaan solid opaque (tidak tembus tombol merah) |
| Settings Super Admin (Dark) | `1366×768` Dark | *(belum terambil di `before` karena stop di baris 324)* | [superadmin-settings-dark-1366.png](stage6-evidence/after/superadmin-settings-dark-1366.png) | True dark mode bersih setelah perbaikan `dark:bg-slate-850/*` |
| SKP & Sertifikat (Mobile) | `390×844` Light | *(belum terambil di `before` karena stop di baris 324)* | [superadmin-users-390.png](stage6-evidence/after/superadmin-users-390.png) | Seluruh pill filter wrap bersih (`Semua 17`, `Aktif 17`, `Akan Habis 0`, `Kedaluwarsa 0`) |

---

## 9. Hasil Responsive Testing per Viewport

Sumber: [audit-after.json](stage6-evidence/after/audit-after.json) (`300` pemeriksaan matriks) + `stage6_verify_final3.mjs`.

| Device | Viewport | Status Horizontal Overflow (`> 1px`) | Catatan |
|---|---:|---|---|
| Mobile kecil | `320 × 720` | **PASS (`0` overflow)** | Semua halaman publik & 5 role diuji |
| Mobile | `360 × 800` | **PASS (`0` overflow)** | Rute inti Super Admin (`/dashboard`, `/orders`, `/lhpp`, `/users`, `/settings`, `/bap`) |
| Mobile | `390 × 844` | **PASS (`0` overflow)** | Semua 5 role + re-check `/app/lhpp-monitoring` & `/app/users?tab=competencies` |
| Mobile besar | `430 × 932` | **PASS (`0` overflow)** | Rute inti Super Admin |
| Tablet portrait | `768 × 1024` | **PASS (`0` overflow)** | Semua 5 role |
| Tablet landscape | `1024 × 768` | **PASS (`0` overflow)** | Rute inti Super Admin |
| Laptop | `1280 × 800` | **PASS (`0` overflow)** | Rute inti Super Admin |
| Desktop | `1440 × 900` | **PASS (`0` overflow)** | Semua 5 role + `/app/lhpp-monitoring` |
| Desktop besar | `1920 × 1080` | **PASS (`0` overflow)** | Rute inti Super Admin |

---

## 10. Hasil Browser E2E

| Pemeriksaan | Hasil |
|---|---|
| `Marketing dashboard hides CSV export button` | **PASS** |
| `Manager distributions page hides Catat Suket CTA` | **PASS** |
| `Manager /app/suket?view=register does NOT show register form` | **PASS** |
| `TopHeader profile dropdown must NOT show misplaced Notification Push link` | **PASS** |
| `Escape key closes TopHeader profile dropdown` | **PASS** |
| `Global Search opens and closes via Escape` | **PASS** |
| Broken images (`naturalWidth === 0`) | **0** |
| Nested `<table>` | **0** |
| Visible unlabeled icon buttons | **0** |
| HTTP >= 400 terautentikasi | **0** *(5× HTTP `401` yang terekam seluruhnya adalah `POST /api/v1/auth/refresh` saat halaman `/login` pasca `clearBrowserCookies`)* |
| Page errors (`marketing:/app/lhpp-monitoring` 1440px & 390px) | **0** *(2 error awal terjadi saat Vite HMR sebelum perbaikan `useDialogFocus` di `LhppMonitoringView.jsx:219`; diverifikasi bersih pada `stage6_verify_final3.mjs`)* |

---

## 11. Hasil Frontend & Backend Tests

- **Frontend (`npm run test:frontend` — run final pasca-seluruh edit):** **31/31 file, 121/121 test PASS** (`55.29s`, `0` uncaught error), termasuk file baru [Stage6UiUxRemediation.test.jsx](../../frontend/src/features/dashboard/Stage6UiUxRemediation.test.jsx) (**6/6 test PASS**).
- **Backend (`npm run test:backend`):** **35/35 file, 352/352 test PASS** (`135.70s`; tidak ada file backend yang diubah pada Stage 6).

---

## 12. Hasil Lint & Build

- **ESLint (`npm run lint` — run final):** **PASS** (`0` error, `0` warning di `backend` maupun `frontend`).
- **Vite production build (`npm run build` — run final):** **PASS** (`35.53s`, `4813 modules transformed`). Catatan informasi standar Vite: chunk `pdfjs` sedikit di atas 500 kB (`500.10 kB`), bukan error dan tidak diubah agar tidak memicu regresi chunking.

---

## 13. Temuan yang Belum Diperbaiki, Legacy Dead Files & Antislop Delivery Gate

### A. Catatan P3 / Data (Tidak Memblokir)
1. **Bottom nav Marketing di `320px`:** Label `"Data Klien"` terpotong tipis menjadi `"Data K..."` (lihat `marketing-dashboard-320.png`). Dapat dipersingkat menjadi `"Klien"` pada pembaruan minor berikutnya.
2. **Tombol search header desktop (`1440px`):** Menampilkan `"Cari..."` karena lebar kompak tombol (lihat `marketing-dashboard-1440.png`). Masih jelas dengan ikon kaca pembesar.
3. **Duplikasi teks data sintetis `"Jakarta · Jakarta"`** pada kartu unit Inspector (`inspector-dashboard-320.png`): berasal dari data seed (`location_name` = `Jakarta`, `city` = `Jakarta`), bukan bug tampilan.
4. **11 file legacy tidak terimpor (sengaja TIDAK dihapus sembarangan tanpa verifikasi penuh pemilik):** `StepChecklist.jsx`, `StepChecklistItems.jsx`, `StepConclusion.jsx`, `StepPhotosFindings.jsx`, `StepSignatures.jsx`, `PrepareBapModal.jsx`, `RejectAssignmentModal.jsx`, `LhppTechnicalForm.jsx`, `DistributionSummaryCards.jsx`, `AppearanceTab.jsx`, `ChecklistBuilderSection.jsx`.

### B. Antislop Delivery Gate
- Layout alignment, spacing, & hierarchy konsisten: **PASS**
- Kontras light & true dark mode (tidak ada `dark:bg-slate-850/*` / `py-0.2`): **PASS**
- Tidak ada tombol/kontrol mati atau duplikat palsu: **PASS**
- Tidak ada aksi mutasi yang bocor lintas role di UI: **PASS**
- State loading/empty/error/success jujur (tidak ada toast sukses palsu): **PASS**
- Tidak ada manipulasi DOM langsung yang tertinggal pada `BapDetailModal`: **PASS**
- Tidak ada `JSON.stringify` mentah di `ClientDetailModal` audit trail: **PASS**
- Zero horizontal overflow pada seluruh 9 viewport: **PASS**

---

## 14. Risiko Regresi & Item `NOT TESTED`

**Risiko regresi rendah** pada perubahan Stage 6 karena tidak menyentuh state machine, API contract, permission backend, maupun skema DB, dan seluruh 35 test backend + 31 test frontend lulus penuh. Risiko minor yang perlu diperhatikan saat UAT:
- Auto-save debounce 800ms pada caption `StepDocumentation` perlu diuji di jaringan seluler lambat / fluktuatif.
- Perilaku popup `ShareBapModal` di Safari iOS dan Chrome Android nyata perlu diverifikasi langsung.

**Secara eksplisit `NOT TESTED` pada tahap ini:**
- Pengujian pada **perangkat HP/tablet fisik** (Android/iOS, safe area notch, keyboard virtual).
- **Kamera perangkat keras asli** (`capture="environment"`) dan galeri OS nyata.
- **Pengiriman eksternal nyata** WhatsApp / WABA / Email SMTP.
- **Paritas database produksi PostgreSQL 16** (lokal menggunakan PostgreSQL 18.3).
- **Sinkronisasi offline jangka panjang** dengan pemutusan jaringan fisik.
- **Alur mutasi end-to-end baru dari UI pada akun dev operasional** (sengaja read-only di Chrome untuk melindungi data dev; alur mutasi tercakup oleh 352 test BE & 121 test FE).

---

## 15. Status Akhir Setiap Temuan

*(Laporan penutupan celah lengkap Stage 6.1 termasuk uji interaktif `InspectionDetailModal`, `StepDocumentation`, `DocxPreviewModal`, `PdfPreviewModal`, `/portal/:token`, `/verifikasi/:code`, `/verify/:code`, dan Manager WITH vs WITHOUT SKP tersedia di [STAGE_6_1_GAP_CLOSURE_REPORT.md](STAGE_6_1_GAP_CLOSURE_REPORT.md).)*

| Kelompok ID | Status Akhir |
|---|---|
| `UIUX-01` s.d. `UIUX-08`, `UIUX-31` (P0) | **FIXED** & terverifikasi (test BE/FE + Live Chrome) |
| `UIUX-09` s.d. `UIUX-21`, `UIUX-32` (P1) | **FIXED** & terverifikasi (termasuk `stage6_verify_final3.mjs` & `stage6_1_e2e_gap_closure.mjs`) |
| `UIUX-22` s.d. `UIUX-30` (P2) | **FIXED** & terverifikasi (lint + build + FE tests + Chrome matrix) |
| 3 catatan P3 kecil & 11 legacy unimported files | **DEFERRED** (didokumentasikan, tidak mengganggu fungsionalitas) |
| Kamera/galeri & perangkat HP/tablet fisik Android/iOS, WA/SMTP live, PG 16 prod | **NOT TESTED** |
