# URD — UI/UX Page & Modal Coverage Matrix (Stage 6 + 6.1)

- **Branch:** `feature/uiux-final-audit` (baseline Stage 6 `f4a282a`, dari `develop` `c95bbe3`)
- **Terakhir diperbarui:** 28 Desember 2026 (Stage 6.2 Final Operational Validation)
- **Aturan Pelaporan:** Status dipisah tegas menjadi 3 dimensi — tidak ada halaman yang diberi `PASS` menyeluruh hanya karena *zero-overflow*.
  - **`VISUAL`** — layout, typography, alignment, warna light/dark mode, dan responsivitas (9 viewport pada Stage 6 + screenshot Stage 6.1).
  - **`INTERACTION`** — tombol, modal, dropdown, form, validasi kosong/invalid, filter, tab, pagination, `Escape`, loading/error feedback.
  - **`BUSINESS FLOW`** — API terintegrasi, persistensi PostgreSQL lintas reload, transisi status, dan RBAC / permission enforcement.
  - **Legend:** **`PASS (Live)`** = diuji langsung di Chrome terhadap `urd_dev` (data sintetis terisolasi); **`PASS (Auto)`** = diuji otomatis Vitest/RTL; **`PASS (BE+UI)`** = diverifikasi gabungan test otomatis + live; **`STATIC`** = hanya inspeksi kode sumber; **`NOT TESTED`** = butuh perangkat fisik / layanan eksternal nyata / belum dijalankan live.

---

## A. Halaman Publik

| Rute / Komponen | `VISUAL` | `INTERACTION` | `BUSINESS FLOW` | Catatan & Bukti |
|---|---|---|---|---|
| `/login` (`LoginPage`) | **PASS (Live)** (`320`, `1440`) | **PASS (Live)** | **PASS (Live)** | Typo, mobile `<h1>`, placeholder `320px` fixed. Screenshot `login-320.png`. |
| `/privacy` (`PrivacyNoticePage`) | **PASS (Live)** (`320`, `1440`) | **PASS (Live)** (nav link) | N/A (konten statis) | Zero overflow. |
| `/portal/:token` (`ClientPortalPage`) | **PASS (Live)** (`1440`, `390` dark) | **PASS (Live)** (filter & link) | **PASS (Live)** | Token sintetis unauthenticated, `0` nested `<table>`, label Indonesia, tautan `Verifikasi BAP`/`Verifikasi LHPP`. Screenshot `public-portal-1440.png`, `public-portal-dark-390.png`. |
| `/verifikasi/:code` & `/verify/:code` (`VerificationPage`) | **PASS (Live)** (`1440`, `390`) | **PASS (Live)** (valid + invalid code) | **PASS (Live)** | **Bug P0 `UIUX-31` diperbaiki:** `/public/verify` → `/verify`, mapping response aktual, alias route `/verify/:code`, badge `Terbit Resmi` / `Memenuhi Syarat K3`. Screenshot `public-verify-lhpp-1440.png`, `public-verify-bap-390.png`. |

## B. Role Marketing (`marketing@upayariksadaya.com`)

| Rute / Modal | `VISUAL` | `INTERACTION` | `BUSINESS FLOW` | Catatan & Bukti |
|---|---|---|---|---|
| `/app/dashboard` (`MarketingDashboardView`) | **PASS (Live)** (`320`, `390`, `768`, `1440`) | **PASS (Live)** | **PASS (Live)** | CSV export disembunyikan (RBAC check PASS). Screenshot `marketing-dashboard-320.png`, `marketing-dashboard-1440.png`. *(P3: `"Data K..."` di bottom nav `320px`.)* |
| `/app/clients` (`ClientsPage`, `ClientFormModal`, `ClientDetailModal`) | **PASS (Live)** (`320`, `390`, `768`, `1440`) | **PASS (Live)** (empty validation blocked) | **PASS (Live)** (`PT QA Stage61` persist reload) | `setSubFeedback` dibersihkan, `busyAction`, `useConfirm`, `formatAuditSummary`. |
| `/app/orders` (`OrderTable`, `CreatePoWizardModal`, `OrderDetailModal`, `CsvImportModal`) | **PASS (Live)** (`320`, `390`, `768`, `1440`) | **PASS (Live)** (wizard open/Escape, deep-link open/Escape) | **PASS (Live)** (order created, scheduled, assigned, persisted) | Screenshot `marketing-booking-form-1440.png`. |
| `/app/schedule` (`SchedulePage`, `ScheduleCalendarView`) | **PASS (Live)** (`320`, `390`, `768`, `1440`) | **PASS (Auto)** (`MarketingRemediation.test.jsx`) | **STATIC** (API terverifikasi Stage 1) | Zero overflow. |
| `/app/objects` (`ObjectsPage`, `ObjectTable`, `ObjectDetailModal`, `ObjectCsvModal`, `ObjectQrModal`) | **PASS (Live)** (`320`, `390`, `768`, `1440`) | **STATIC** | **STATIC** (API terverifikasi Stage 1) | Authenticated blob download, CSV import guard. |
| `/app/lhpp-monitoring` (`LhppMonitoringView`) | **PASS (Live)** (`390`, `1440`) | **PASS (Auto)** (`LhppMonitoringView.test.jsx`) | **PASS (Live)** (`0` page error pasca-fix `useDialogFocus`) | Zero overflow & zero runtime error. |
| `/app/issues` (`IssuesPage`) | **PASS (Live)** (`320`, `390`, `768`, `1440`) | **PASS (Auto)** (`Stage6UiUxRemediation.test.jsx`) | **PASS (Auto)** | Error mutasi inline tanpa wipe halaman. |
| `/app/reminders`, `/app/certificate-monitoring`, `/app/history`, `/app/notifications`, `/app/settings` | **PASS (Live)** (`320`, `390`, `768`, `1440`) | **STATIC** | **STATIC** | Zero overflow, `py-0.2` fixed, 44px mobile touch targets di Notifikasi. |

## C. Role Inspector & AK3 Spesialis (`qa.insp.s61.*` terisolasi + `ahlik3.paa`)

| Rute / Modal | `VISUAL` | `INTERACTION` | `BUSINESS FLOW` | Catatan & Bukti |
|---|---|---|---|---|
| `/app/dashboard` (`InspectorDashboardView`) | **PASS (Live)** (`320`, `390`, `768`, `1440`) | **PASS (Live)** | **PASS (Live)** | Header `320px` bersih, `pr-12` search. Screenshot `inspector-dashboard-320.png`. |
| `InspectionDetailModal` Step 1 (`StepDataUmum`) | **PASS (Live)** (`390`, `1440`) | **PASS (Live)** (buka, navigasi tab, simpan draf) | **PASS (Live)** | Zero overflow `390px`. Screenshot `inspector-form-390.png`, `inspector-form-1440.png`. |
| `StepDocumentation` (Bab VIII foto & kategori) | **PASS (Live)** (`390` light & dark) | **PASS (Live)** (tambah kategori, input foto, ketik caption tanpa blur → `Simpan Draf`) | **PASS (Live)** (kategori, 2 foto & caption persist pasca-reload!) | **P0 `flushPendingCaptions()` terverifikasi live!** Screenshot `inspector-docs-390.png`, `inspector-docs-dark-390.png`. |
| Kamera & galeri **perangkat fisik Android/iOS** | **NOT TESTED** | **NOT TESTED** | **NOT TESTED** | Upload file programatik lulus di desktop Chrome; hardware kamera nyata (`capture="environment"`) & galeri OS fisik tidak tersedia. |
| `DocxPreviewModal` (Pratinjau LHPP 8 Bab) | **PASS (Live)** (`1440`) | **PASS (Live)** (buka & tutup `Escape`) | **PASS (Live)** (render 9 hlm `.docx` dari backend) | Screenshot `inspector-docx-preview-1440.png`. |
| `/app/bap` (`BapPage`, `BapTable`, `BapDetailModal`, `ShareBapModal`) | **PASS (Live)** (`320`, `390` dark, `768`, `1440`) | **PASS (Live)** (filter pill wrap, buka modal) | **PASS (Live)** (TTD `AHLI_K3` & `PERWAKILAN_KLIEN`, finalisasi `FINAL`, `verification_code` terbit) | True dark mode verified. Screenshot `bap-dark-390.png`. |
| `PdfPreviewModal` (Pratinjau PDF BAP) | **PASS (Live)** (`1440`) | **PASS (Live)** (buka & tutup `Escape`) | **PASS (Live)** (render PDF BAP aktual) | Screenshot `inspector-bap-pdf-preview-1440.png`. |
| `/app/lhpp` (Upload `.docx` & kirim ke Admin) | **PASS (Live)** (`320`, `390`, `768`, `1440`) | **PASS (Auto)** (`LhppWorkflow.test.jsx`) | **PASS (Live)** (`POST /document` `201`, `POST /submit-to-admin` `200`, resubmit v2) | Badge 5-tahap LHPP konsisten. |
| `/app/schedule`, `/app/orders`, `/app/objects`, `/app/issues`, `/app/certificate-monitoring`, `/app/history`, `/app/notifications`, `/app/settings` | **PASS (Live)** (`320`, `390`, `768`, `1440`) | **STATIC** | **STATIC** | Zero overflow; menu BAST PDF disembunyikan untuk Inspector. |

## D. Role Admin Kantor (`admin.kantor@upayariksadaya.com`)

| Rute / Modal | `VISUAL` | `INTERACTION` | `BUSINESS FLOW` | Catatan & Bukti |
|---|---|---|---|---|
| `/app/dashboard` (`ManagementDashboardView`, `WorkQueueWidget`) | **PASS (Live)** (`1440`) | **PASS (Auto)** (`AdminKantorWorkspaceV2.test.jsx`, `Stage6UiUxRemediation.test.jsx`) | **PASS (Live)** | CSV export tampil dengan `?period=`. Screenshot `admin-kantor-dashboard-1440.png`. |
| `/app/lhpp` QC (`LhppDetailModal` Admin Review) | **PASS (Live)** (`1440`) | **PASS (Live)** (validasi alasan kosong → error inline) | **PASS (Live)** (dropdown AK3 memuat Manager WITH SKP, mengecualikan Manager WITHOUT SKP, teruskan → `MENUNGGU_PENGESAHAN_AK3`) | Screenshot `admin-qc-lhpp-1440.png`, `admin-lhpp-1440.png`. |
| `/app/lhpp?view=monitoring` (`LhppMonitoringView`) | **PASS (Live)** (`390`, `1440`) | **PASS (Auto)** (`LhppMonitoringView.test.jsx`) | **PASS (Auto)** | `useDialogFocus` posisional diperbaiki. |
| `/app/distributions` (`DocumentDistributionPage`, `DistributionTable`, `UpdateDistributionModal`) | **PASS (Live)** (`1440`, `390` modal) | **PASS (Live)** (resi kosong `KURIR_FISIK` ditolak, HTTP `500` recovery + nilai input utuh, double-click hanya 1 `PATCH` via `submitInFlightRef`, modal terkunci saat `submitting`, `overflowX=0` di `390px`) | **PASS (Live)** (`DIKIRIM` + `RESI-QA-S62-20261228` persist pasca-reload, `document_distributions` & `lhpp_documents` sinkron, `audit_logs` `DOCUMENT_DISTRIBUTION_UPDATE` lengkap 10 field, 409 duplikat & 400 resi kosong terverifikasi otomatis) | Screenshot `stage6-2-evidence/01-dist-before.png` s.d. `06-dist-after-reload.png`. |
| `/app/suket` (`SuketPage`, `SuketDetailModal`) | **PASS (Live)** (`320`, `390`, `768`, `1440`) | **PASS (Auto)** (`OperationalTracking.test.jsx`) | **PASS (Auto)** | Preview `Dokumen & Label Resmi` di luar `{canManage}`. |
| `/app/orders`, `/app/schedule`, `/app/objects`, `/app/clients`, `/app/issues`, `/app/bap`, `/app/history`, `/app/reminders`, `/app/notifications`, `/app/settings` | **PASS (Live)** (`320`, `390`, `768`, `1440`) | **STATIC** | **STATIC** | Zero overflow. |

## E. Role Manager / Pimpinan — **TANPA SKP** (`pimpinan@upayariksadaya.com`) vs **DENGAN SKP** (`qa.mgr.skp.s61.*`)

| Kondisi / Rute | `VISUAL` | `INTERACTION` | `BUSINESS FLOW` | Catatan & Bukti |
|---|---|---|---|---|
| Manager **TANPA SKP** — `/app/dashboard` (`ExecutiveDashboardView`) | **PASS (Live)** (`1440`) | **PASS (Auto)** (`ManagerRemediation.test.jsx`) | **PASS (Live)** | Monitoring-only. Screenshot `manager-dashboard-1440.png`. |
| Manager **TANPA SKP** — `/app/distributions` & `/app/suket?view=register` | **PASS (Live)** (`1440`) | **PASS (Live)** (`Catat Suket` & form register disembunyikan) | **PASS (Live)** | RBAC read-only terverifikasi. |
| Manager **TANPA SKP** — `/app/lhpp` & `LhppDetailModal` | **PASS (Live)** (`1440`) | **PASS (Live)** (0 tombol `Antrean Pengesahan AK3`, `Periksa & Sahkan`, `Sahkan LHPP`, `Kembalikan`) | **PASS (Live)** (API `POST /ak3-approve` → **`403`**) | Screenshot `manager-no-skp-lhpp-1440.png`. |
| Manager **DENGAN SKP** — `/app/lhpp` (`LhppPage`, `LhppTable`) | **PASS (Live)** (`1440`, `390`) | **PASS (Live)** (`Antrean Pengesahan AK3` & CTA **`Periksa & Sahkan`** tampil) | **PASS (Live)** (**Bug P1 `UIUX-32` diperbaiki**; terverifikasi juga oleh Vitest `Stage6UiUxRemediation.test.jsx`) | `direct user FK` (`users(id)`). |
| Manager **DENGAN SKP** — `LhppDetailModal` (Return & Approve) | **PASS (Live)** (`1440`, `390`) | **PASS (Live)** (validasi alasan kosong → error inline; confirm dialog) | **PASS (Live)** (Return → `REVISI_INSPECTOR` → Inspector resubmit → Admin re-QC → Approve → **`MENUNGGU_DISTRIBUSI_ADMIN`**, snapshot DB `ak3_approver_role='PIMPINAN'`, `ak3_certificate_no='SKP-MGR-S61-967494'`, `ak3_approved_version=2`, `verification_code='URD-52DE4FB62D'`) | Screenshot `manager-ak3-approval-1440.png`, `manager-ak3-approval-mobile-390.png`. |

## F. Role Super Admin / Admin Sistem (`admin.sistem@upayariksadaya.com`)

| Rute / Subtab | `VISUAL` | `INTERACTION` | `BUSINESS FLOW` | Catatan & Bukti |
|---|---|---|---|---|
| `/app/dashboard` (`SuperAdminDashboardView`) | **PASS (Live)** (9 viewport) | **PASS (Auto)** (`SuperAdminWorkspace.test.jsx`) | **PASS (Live)** | Nested `<Link><Button>` fixed. |
| `/app/users?tab=competencies` (`InspectorCompetencyTab`, `UserTable`, `UserDetailDrawer`) | **PASS (Live)** (9 viewport + `390`) | **PASS (Live)** (filter pill wrap) | **PASS (Live)** (`POST /inspectors/:id/competencies` `201` untuk Inspector & Manager) | Screenshot `superadmin-users-390.png`. |
| `/app/settings` (`DocumentNumberingSection`, `CompanyProfile`, `EquipmentMaster`, `Gateways`, `ReminderTemplates`, `DatabaseBackups`, `SystemInfo`, `IdCardTab`) | **PASS (Live)** (9 viewport + `1440` light & dark) | **PASS (Live)** (6/6 badge `Pola Valid`, `0` warning `{COUNTER}`, tombol Simpan aktif setelah normalisasi `auto_numbering`) | **PASS (BE+UI)** (Stage 5.1 rate limit backups + Stage 6.2 normalisasi legacy `auto_numbering` + backup SQL dump `setval` & SHA-256) | Screenshot `07-settings-numbering-fixed.png`, `superadmin-settings-light-1440.png`, `superadmin-settings-dark-1440.png`. |
| `/app/audit-logs` (`AuditLogPage`) | **PASS (Live)** (`320`, `390`, `1440`) | **PASS (Auto)** (`AuditLogPage.test.jsx`) | **PASS (Auto)** | Kartu mobile `<button>`, `dark:bg-slate-850/*` fixed. |
| `/app/orders`, `/app/lhpp`, `/app/bap` | **PASS (Live)** (9 viewport) | **STATIC** | **PASS (BE)** (`352/352`) | Zero overflow. |

## G. Komponen Global / Cross-Role

| Komponen | `VISUAL` | `INTERACTION` | `BUSINESS FLOW` | Catatan & Bukti |
|---|---|---|---|---|
| `TopHeader` (Profile Dropdown, Brand `<380px`) | **PASS (Live)** (`1366`, `320`) | **PASS (Live)** (`Escape` close, no push link) | N/A | Opaque solid background (`topheader-profile-1366.png`). |
| `GlobalSearchDialog` | **PASS (Live)** | **PASS (Live)** (open & `Escape` close) | **PASS (BE)** (`search-and-workqueue.test.js`) | `createPortal`, `useDialogFocus`, `AbortController`. |
| `ThemeToggle` | **PASS (Live)** | **PASS (Auto/Static)** (`Escape` close) | N/A | True dark mode via `urd_theme_preference`. |
| `MobileBottomNav` | **PASS (Live)** (`320`, `390`) | **PASS (Auto)** (`MobileBottomNav.test.jsx`) | N/A | Sembunyi saat inspeksi aktif. |
| `Badge` | **PASS (Live)** | N/A | **PASS (Auto)** (`Stage6UiUxRemediation.test.jsx`) | Status 5-tahap LHPP + `TERBIT_RESMI` / `FINAL_RESMI`. |

## H. Secara Jujur Masih `NOT TESTED`
- **Perangkat fisik Android/iOS** (notch, safe area nyata, keyboard virtual, gestur native).
- **Kamera & galeri perangkat keras asli** (`capture="environment"`).
- **Pengiriman eksternal nyata** WhatsApp / WABA / Email SMTP.
- **Paritas database produksi PostgreSQL 16** (pengujian lokal berjalan di PostgreSQL 18.3).
