# URD — Stage 6 UI/UX Page & Modal Coverage Checklist

- **Branch:** `feature/uiux-final-audit` (baseline `develop` `c95bbe3`)
- **Tanggal:** 28 Desember 2026
- **Keterangan Status:**
  - **PASS (Live Chrome)** = dibuka & diuji zero-overflow di headless Chrome (`stage6_uiux_audit.mjs` / `stage6_verify_final3.mjs`).
  - **PASS (Automated Test)** = diverifikasi dengan Vitest + React Testing Library.
  - **STATIC** = diaudit menyeluruh melalui kode sumber (tidak memutasi data dev saat live sweep).
  - **NOT TESTED** = membutuhkan perangkat fisik, layanan eksternal nyata, atau di luar cakupan read-only lokal.

---

## A. Halaman Publik

| Rute / Komponen | Live Chrome | Automated Test | Static Audit | Catatan |
|---|---|---|---|---|
| `/login` (`LoginPage`) | PASS (`320`, `1440`) | PASS | PASS | Typo diperbaiki, mobile `<h1>`, placeholder ringkas. Screenshot before/after tersedia. |
| `/privacy` (`PrivacyNoticePage`) | PASS (`320`, `1440`) | — | PASS | Zero overflow. |
| `/portal/:token` (`ClientPortalPage`) | NOT TESTED (token sintetis) | PASS (`Stage6UiUxRemediation.test.jsx`) | PASS | Nested `<table>` dihapus, label Indonesia, tautan `"Verifikasi LHPP"`. |
| `/verify/...` (`VerificationPage`) | NOT TESTED (kode sintetis) | — | PASS | Evaluasi `isLayak` diperluas untuk status Indonesia & final. |

## B. Role Marketing (`marketing@upayariksadaya.com`)

| Rute / Modal | Live Chrome | Automated Test | Static Audit | Catatan |
|---|---|---|---|---|
| `/app/dashboard` (`MarketingDashboardView`) | PASS (`320`, `390`, `768`, `1440`) | PASS | PASS | CSV export disembunyikan (RBAC check PASS); header actions wrap `320px`. |
| `/app/orders` (`OrderTable`, `OrderDetailModal`, `CreatePoWizardModal`, `CsvImportModal`) | PASS (`320`, `390`, `768`, `1440`) | PASS (`MarketingRemediation.test.jsx`) | PASS | Modal terkunci saat submit, input file `sr-only` + reset value. |
| `/app/schedule` (`SchedulePage`, `ScheduleCalendarView`) | PASS (`320`, `390`, `768`, `1440`) | — | PASS | Zero overflow. |
| `/app/clients` (`ClientsPage`, `ClientFormModal`, `ClientDetailModal`) | PASS (`320`, `390`, `768`, `1440`) | — | PASS | `setSubFeedback` dibersihkan, `busyAction`, `useConfirm`, `formatAuditSummary`. |
| `/app/objects` (`ObjectsPage`, `ObjectTable`, `ObjectCsvModal`, `ObjectQrModal`, `ObjectDetailModal`) | PASS (`320`, `390`, `768`, `1440`) | — | PASS | Authenticated blob download, CSV import guard, reset form. |
| `/app/reminders` (`RemindersPage`) | PASS (`320`, `390`, `768`, `1440`) | — | PASS | Zero overflow. |
| `/app/lhpp-monitoring` (`LhppMonitoringView`) | PASS (`390`, `1440` final re-check) | PASS (`LhppMonitoringView.test.jsx`) | PASS | `useDialogFocus` posisional diperbaiki; `0` page error. |
| `/app/certificate-monitoring` (`CertificateMonitoringView`) | PASS (`320`, `390`, `768`, `1440`) | — | PASS | `py-0.2` → `py-0.5`. |
| `/app/history` (`HistoryPage`) | PASS (`320`, `390`, `768`, `1440`) | — | PASS | Zero overflow. |
| `/app/issues` (`IssuesPage`) | PASS (`320`, `390`, `768`, `1440`) | PASS (`Stage6UiUxRemediation.test.jsx`) | PASS | Error `updateIssue` tampil lokal tanpa menghapus halaman. |
| `/app/notifications` (`NotificationsPage`) | PASS (`320`, `390`, `768`, `1440`) | — | PASS | Guard `busyId`/`markingAll`, target sentuh 44px. |
| `/app/settings` | PASS (`320`, `390`, `768`, `1440`) | — | PASS | Zero overflow. |

## C. Role Inspector & AK3 Spesialis (`ahlik3.paa@upayariksadaya.com`)

| Rute / Modal | Live Chrome | Automated Test | Static Audit | Catatan |
|---|---|---|---|---|
| `/app/dashboard` (`InspectorDashboardView`) | PASS (`320`, `390`, `768`, `1440`) | — | PASS | Header `320px` bersih, `pr-12` search, kontras badge dark. |
| `/app/inspections` (`InspectionsPage`, `InspectionDetailModal`, `StepDocumentation`, `InspectionHeaderSection`, `PdfPreviewModal`, `DocxPreviewModal`) | NOT TESTED live modal mutasi | PASS (`InspectorRemediation.test.jsx`) | PASS | P0 caption debounce/`flushPendingCaptions`, `lastQueuedDraftRef`, `REVISION_SECTIONS[0]`, mobile `Revisi #N`. |
| Kamera fisik (`capture="environment"`) & galeri HP | **NOT TESTED** | — | PASS | Perlu uji di perangkat Android/iOS nyata. |
| `/app/bap` (`BapPage`, `BapTable`, `BapDetailModal`, `ShareBapModal`) | PASS (`320`, `390` dark, `768`, `1440`) | — | PASS | True dark mode, filter pills wrap, `window.open` sinkron, `signerTitle`, `bg-white` sig box, React fallback. |
| `/app/lhpp` (termasuk antrean AK3 Spesialis) | PASS (`320`, `390`, `768`, `1440`) | PASS (`LhppWorkflow.test.jsx`) | PASS | Badge 5-tahap LHPP konsisten. |
| `/app/schedule`, `/app/orders`, `/app/objects`, `/app/issues`, `/app/certificate-monitoring`, `/app/history`, `/app/notifications`, `/app/settings` | PASS (`320`, `390`, `768`, `1440`) | — | PASS | Zero overflow, `OrderTable` menu BAST PDF disembunyikan untuk Inspector. |

## D. Role Admin Kantor (`admin.kantor@upayariksadaya.com`)

| Rute / Modal | Live Chrome | Automated Test | Static Audit | Catatan |
|---|---|---|---|---|
| `/app/dashboard` (`ManagementDashboardView`, `WorkQueueWidget`) | PASS (`320`, `390`, `768`, `1440`) | PASS (`AdminKantorWorkspaceV2.test.jsx`, `Stage6UiUxRemediation.test.jsx`) | PASS | CSV export tampil dengan `?period=`; `py-0.2` → `py-0.5`. |
| `/app/lhpp` & `/app/lhpp?view=monitoring` | PASS (`320`, `390`, `768`, `1440`) | PASS (`LhppMonitoringView.test.jsx`) | PASS | `useDialogFocus` drawer timeline diperbaiki. |
| `/app/distributions` (`DocumentDistributionPage`, `DistributionTable`) | PASS (`320`, `390`, `768`, `1440`) | PASS (`Stage6UiUxRemediation.test.jsx`) | PASS | `EmptyState description=`, `InfoHintButton` rata kanan mobile, `"Catat Suket"` tampil untuk Admin. |
| `/app/suket` (`SuketPage`, `SuketDetailModal`) | PASS (`320`, `390`, `768`, `1440`) | PASS (`OperationalTracking.test.jsx`) | PASS | Preview `Dokumen & Label Resmi` selalu tersedia. |
| `/app/orders`, `/app/schedule`, `/app/objects`, `/app/clients`, `/app/issues`, `/app/bap`, `/app/history`, `/app/reminders`, `/app/notifications`, `/app/settings` | PASS (`320`, `390`, `768`, `1440`) | — | PASS | Zero overflow. |

## E. Role Manager / Pimpinan (`pimpinan@upayariksadaya.com` — 0 SKP AK3)

| Rute / Fitur | Live Chrome | Automated Test | Static Audit | Catatan |
|---|---|---|---|---|
| `/app/dashboard` (`ExecutiveDashboardView`) | PASS (`320`, `390`, `768`, `1440`) | PASS (`ManagerRemediation.test.jsx`) | PASS | Monitoring-only; screenshot `manager-dashboard-1440.png` bersih. |
| `/app/distributions` | PASS (`320`, `390`, `768`, `1440`) | PASS (`Stage6UiUxRemediation.test.jsx`) | PASS | Tombol `"Catat Suket"` tersembunyi (RBAC check PASS). |
| `/app/suket?view=register` | PASS (RBAC check) | — | PASS | Form registrasi TIDAK dirender untuk Manager (RBAC check PASS). |
| `/app/orders`, `/app/schedule`, `/app/issues`, `/app/objects`, `/app/clients`, `/app/lhpp`, `/app/bap`, `/app/suket`, `/app/reminders`, `/app/history`, `/app/audit-logs`, `/app/notifications`, `/app/settings` | PASS (`320`, `390`, `768`, `1440`) | — | PASS | Zero overflow, monitoring-only. |

## F. Role Super Admin / Admin Sistem (`admin.sistem@upayariksadaya.com`)

| Rute / Subtab | Live Chrome | Automated Test | Static Audit | Catatan |
|---|---|---|---|---|
| `/app/dashboard` (`SuperAdminDashboardView`) | PASS (all 9 viewports) | PASS (`SuperAdminWorkspace.test.jsx`) | PASS | Nested `<Link><Button>` diperbaiki. |
| `/app/orders`, `/app/lhpp`, `/app/bap` | PASS (all 9 viewports) | — | PASS | Zero overflow. |
| `/app/users` & `/app/users?tab=competencies` (`InspectorCompetencyTab`, `UserTable`, `UserDetailDrawer`) | PASS (all 9 viewports + `390` screenshot) | — | PASS | Filter pills wrap bersih, `NONAKTIF` count, alias role `INSPECTOR`/`MANAGER`, chip `focusUserId` di luar wrapper input. |
| `/app/settings` & subtabs (`CompanyProfile`, `EquipmentMaster`, `DocumentNumbering`, `Gateways`, `ReminderTemplates`, `DatabaseBackups`, `SystemInfo`, `IdCardTab`) | PASS (all 9 viewports + `1366` dark screenshot) | — | PASS | True dark mode bersih (`dark:bg-slate-850/*` fixed), disable simpan penomoran invalid, `IdCardTab` XSS escape, `revokeObjectURL`. |
| `/app/audit-logs` (`AuditLogPage`) | PASS (`320`, `390`, `1440`) | PASS (`AuditLogPage.test.jsx`) | PASS | Kartu mobile `<button>`, `dark:bg-slate-850/*` diperbaiki. |
| `/app/schedule`, `/app/clients`, `/app/objects`, `/app/distributions`, `/app/suket`, `/app/reminders`, `/app/history`, `/app/issues`, `/app/notifications` | PASS (`320`, `390`, `1440`) | — | PASS | Zero overflow. |

## G. Komponen Global / Cross-Role

| Komponen | Live Chrome | Automated Test | Static Audit | Catatan |
|---|---|---|---|---|
| `TopHeader` (Profile Dropdown, Notif, Brand) | PASS (`1366` screenshot) | PASS (`Stage6UiUxRemediation.test.jsx`) | PASS | Footer push salah tempat dihapus, opaque background, `Escape` close, responsive `<380px`. |
| `GlobalSearchDialog` | PASS (open + `Escape`) | — | PASS | `createPortal`, `useDialogFocus`, scroll lock, `AbortController`. |
| `ThemeToggle` | PASS | — | PASS | Menutup dengan `Escape`. |
| `MobileBottomNav` | PASS (`320`, `390`) | PASS (`MobileBottomNav.test.jsx`) | PASS | Disembunyikan saat inspeksi aktif. |
| `Badge` | PASS | PASS (`Stage6UiUxRemediation.test.jsx`) | PASS | Pemetaan 5-tahap LHPP konsisten. |
