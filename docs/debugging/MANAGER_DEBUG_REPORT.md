# URD — Laporan Debugging Tahap 4: Role Manager (`PIMPINAN` / `MANAGER`)

- **Tanggal:** 25 Desember 2026
- **Branch Git:** `debug/admin-kantor-remediation`
- **Role Diaudit:** `MANAGER` / `PIMPINAN` (Tahap 4 dari 5)
- **Prinsip Kewenangan:** *Read-only operational monitoring* (memantau Booking, jadwal/kalender, progres Inspector, perjalanan LHPP, SLA durasi, BAP, distribusi, sertifikat/Suket, pengingat, kendala, notifikasi, dan log audit — **tanpa** kewenangan membuat/mengubah/menugaskan/QC/mengesahkan/memfinalisasi/mendistribusikan).
- **Status Akhir Tahap:** **PASS** (siap tinjau sebelum masuk Tahap 5: Super Admin / Admin Sistem).
- **Pre-flight Marketing:** Kedua bug regresi Marketing selesai & **PASS** — lihat [MARKETING_REGRESSION_REPORT.md](MARKETING_REGRESSION_REPORT.md).

> Catatan keamanan: Tidak ada kata sandi, token, atau data pribadi klien nyata dalam laporan ini. Pengujian live menggunakan akun QA sementara (`qa.manager.debug@upayariksadaya.com`, dinonaktifkan `is_active = false` selesai uji) tanpa memutasi data operasional.

---

## 1. Checklist Audit 18 Area & Fitur Manager

| # | Area / Fitur Manager | Status | Catatan Bukti |
|---|---|---|---|
| 1 | Dashboard Manager (`ExecutiveDashboardView`) | **PASS** | 5 tab (`overview`, `orders`, `workload`, `documents`, `activities`) aktif dengan angka nyata dari PostgreSQL; `LIMIT 80` truncating dihapus; `Proses BAP` dipetakan ke `bapDraft`; `systemInfo`/backup disembunyikan dari Manager. |
| 2 | Ringkasan Booking | **PASS** | `totalOrders`, `newOrders`, `scheduledOrders`, `inspectingOrders`, `activeOrders`, `completedOrders`, `cancelledOrders` tersedia dan akurat dari DB. |
| 3 | Monitoring jadwal pemeriksaan | **PASS** | Read-only pada `/app/schedule`; tombol `Atur Petugas` / `Tambah SKP` tersembunyi; query `GET /schedules/` menyaring order `DIBATALKAN`. |
| 4 | Kalender operasional | **PASS** | Toggle Daftar/Kalender, navigasi bulan, klik tanggal, buka & tutup Detail Booking bekerja normal tanpa mutasi jadwal. |
| 5 | Monitoring penugasan Inspector | **PASS** | Tab `Beban Kerja Tim K3` & `Progres Lapangan & Durasi Inspector` menampilkan unit ditugaskan, status, dan rata-rata durasi per Inspector. |
| 6 | Monitoring aktivitas lapangan | **PASS** | `fieldOperations` membaca `COALESCE(act.status, oo.unit_status)` dan mencakup unit `SEDANG_DIPERIKSA`/`CHECKLIST_BELUM_LENGKAP` meski `inspectedAt` masih null. |
| 7 | Monitoring progres pemeriksaan | **PASS** | `unitStatusRes` mencakup seluruh status (`LHPP_MENUNGGU_REVIEW_ADMIN`, `LHPP_MENUNGGU_PENGESAHAN_AK3`, `LHPP_MENUNGGU_DISTRIBUSI`, `MENUNGGU_PERSETUJUAN`), bebas double-count terhadap `completed_units`, dan mengecualikan order `DIBATALKAN`. |
| 8 | Monitoring pengiriman LHPP | **PASS** | `lhppDraft`, `lhppWaitingAdminReview`, `lhppWaitingAk3`, `lhppWaitingDistribution`, `lhppDistInProgress`, `lhppPublished`, `lhppReturned` selaras dengan DB & Admin Kantor. |
| 9 | Monitoring status review Admin | **PASS** | Manager melihat antrean & detail review Admin secara read-only tanpa tombol QC/Kembalikan/Teruskan. |
| 10 | Monitoring proses Ahli K3 | **PASS** | `LHPP_AK3_APPROVAL` ditambahkan ke `GET /dashboard/work-queue` untuk Manager & Admin Kantor (dengan badge `Pengesahan AK3`), tanpa tombol pengesahan teknis. |
| 11 | Monitoring distribusi dokumen | **PASS** | Read-only pada `/app/distributions`; `PERLU_KIRIM_ULANG` masuk work-queue; timer SLA distribusi berhenti otomatis saat status `DITERIMA`. |
| 12 | Monitoring pengajuan sertifikat (Suket) | **PASS** | Read-only pada `/app/suket` & `/app/suket?view=monitoring`; link work-queue Manager diarahkan ke `/app/suket?lhppId=...` (bukan `?view=register`); `SUKET_EXPIRING` tampil & terhitung di `WorkQueueWidget`. |
| 13 | Detail Booking | **PASS** | Read-only: tidak ada tombol `Buat Booking`, `Impor CSV`, `Aksi Booking`, `Tambah Unit`, `Ubah Status`, atau `Jadwalkan`. |
| 14 | Detail unit & pemeriksaan | **PASS** | Read-only; `InspectionHeaderSection` menghapus `PIMPINAN` dari guard `Minta Revisi`; 4 endpoint mutasi `inspections/routes.js` menghapus `PIMPINAN`. |
| 15 | Detail Inspector | **PASS** | Read-only melalui `GET /inspectors` & tab `Beban Kerja Tim K3`; tidak ada tombol mutasi SKP/profil Inspector. |
| 16 | Notifikasi | **PASS** | `notifyRoles()` kini mengekspansi alias `PIMPINAN` ↔ `MANAGER` sehingga akun dengan peran alias tetap menerima notifikasi. |
| 17 | Riwayat aktivitas & Log Audit | **PASS** | `/app/audit-logs` & tab `Jejak Aktivitas` konsisten (`Semua ({recentActivities.length})`); validasi format tanggal `from`/`to` mengembalikan `400 INVALID_DATE` (bukan 500). |
| 18 | Filter, pencarian, dan pagination | **PASS** | Filter status, pencarian, dan pagination pada seluruh halaman monitoring Manager berjalan konsisten di desktop, tablet, dan mobile. |

---

## 2. Daftar Temuan & Perbaikan Stage 4 (16 Temuan)

| ID | Risiko | Lokasi / File | Root Cause | Perbaikan | Verifikasi |
|---|---|---|---|---|---|
| `BUG-MGR-01` | **High (P1)** | `backend/src/modules/inspections/routes.js:540,712,792,2794` | 4 endpoint mutasi (`POST /templates`, `POST /templates/:id/versions`, `PATCH /templates/versions/:versionId/validate`, `POST /:id/reopen`) masih mencantumkan `'PIMPINAN'` di `authorize(...)` (hanya tertahan guard global). | Menghapus `'PIMPINAN'` dari keempat daftar `authorize(...)` (*defense-in-depth*). | **PASS** (`manager-remediation.test.js` tes #2: 403 untuk `MANAGER` & `PIMPINAN`) |
| `BUG-MGR-02` | **High (P1)** | `backend/src/services/duration-sla.js:136-171`, `backend/src/modules/lhpp/routes.js:739-760` | Timer durasi distribusi Dinas & Klien terus menghitung hingga `now` meskipun status sudah `DITERIMA`, membuat dokumen selesai permanen merah (`TERLAMBAT`) dan menggelembungkan `summary.delayed`. | Menambahkan `completedAt` di `computeDistributionDurationWithThresholds`; menghentikan timer (`stopped: true`, `stoppedAt`) saat `status === 'DITERIMA'` memakai timestamp penerimaan dari `lhpp_distribution_history` / `distribution_completed_at`. | **PASS** (`manager-remediation.test.js` tes #3) |
| `BUG-MGR-03` | **High (P1)** | `backend/src/modules/dashboard-files.js:763-832` | Query `fieldOpsRes` memakai `LIMIT 80` sebelum menghitung `fieldSummary` dan `inspectorDurationSummary`, menyebabkan angka terpotong saat >80 unit aktif; unit `SEDANG_DIPERIKSA` tanpa `inspectedAt` tidak masuk `inProgress`. | Menghapus `LIMIT 80` dari agregasi (hanya slice 40 untuk tabel pratinjau), memakai `COALESCE(act.status, oo.unit_status)`, dan memasukkan status `SEDANG_DIPERIKSA`/`CHECKLIST_BELUM_LENGKAP` ke `inProgress`. | **PASS** (BE suite 341/341 + live dashboard) |
| `BUG-MGR-04` | **High (P1)** | `backend/src/modules/dashboard-files.js:684-705` | `unitStatusRes` tidak mengecualikan order `DIBATALKAN`, melewatkan 4 status unit LHPP/persetujuan, dan bisa menghitung ganda unit yang sudah `completed_units`. | `JOIN orders o` dengan `WHERE o.status <> 'DIBATALKAN'`, menambahkan 4 status yang hilang, dan menjaga bucket non-selesai dengan `AND ${incompleteDocumentsSql}`. | **PASS** (BE suite 341/341) |
| `BUG-MGR-05` | **High (P1)** | `backend/src/modules/dashboard-files.js:644-656` | `overdueUnits` hanya mengecek tabel legacy `schedules.end_at` dan mengabaikan `inspection_activities.planned_date` serta order `DIBATALKAN`. | Menghitung keterlambatan berbasis `COALESCE(act.planned_end_at, act.planned_date::timestamptz + interval '1 day', s.end_at) < now()` dengan filter `o.status <> 'DIBATALKAN'` & `${incompleteDocumentsSql}`. | **PASS** (BE suite 341/341 + live dashboard `17 Unit Melewati Jadwal`) |
| `BUG-MGR-06` | Medium (P2) | `backend/src/services/notify.js:106-125` | `notifyRoles()` tidak mengekspansi alias `PIMPINAN` ↔ `MANAGER` / `INSPECTOR` ↔ `AHLI_K3`. | Menambahkan ekspansi `NOTIFY_ROLE_ALIASES` sebelum query `users`. | **PASS** (`manager-remediation.test.js` tes #5) |
| `BUG-MGR-07` | Medium (P2) | `backend/src/modules/lhpp-templates/routes.js:528` | `POST /api/v1/lhpp-templates/:id/preview` tidak memiliki `authorize(...)` sehingga dapat dipanggil peran non-admin termasuk Manager. | Menambahkan `authorize('ADMIN_SISTEM', 'ADMIN_KANTOR')`. | **PASS** (`manager-remediation.test.js` tes #2: 403) |
| `BUG-MGR-08` | Medium (P2) | `backend/src/modules/dashboard-files.js` | `suketExpiring30d/90d` menghitung Suket yang sudah lewat hari (`< 0`), `unassignedSchedules` masih memakai tabel legacy, `work-queue` tidak memuat `LHPP_AK3_APPROVAL` untuk Manager/Admin, kehilangan `PERLU_KIRIM_ULANG` & status kendala aktif, serta tautan `SUKET_RECORDING` Manager mengarah ke `?view=register`. | Memperbaiki batas `BETWEEN 0 AND 30/90` + `suketExpired`, menyelaraskan `unassignedSchedules` ke `inspection_activities`, menambah `lhppDraft`/`lhppDistInProgress`/`scheduledOrders`/`inspectingOrders`/`cancelledOrders`, melengkapi item work-queue, dan mengarahkan tautan Manager ke `/app/suket?lhppId=...`. | **PASS** (BE suite 341/341 + FE `ManagerRemediation.test.jsx`) |
| `BUG-MGR-09` | Low (P3) | `backend/src/modules/dashboard-files.js`, `system-settings/routes.js`, `audit-log/routes.js`, `scheduling/routes.js` | Telemetri DB/backup (`systemInfo`, `totalBackups`) terekspos ke Manager; tanggal tidak valid di `/audit-logs` mengembalikan 500; `GET /schedules/` tidak menyaring order `DIBATALKAN`. | Membatasi `systemInfo`/`totalBackups` khusus `ADMIN_SISTEM`, validasi tanggal `400 INVALID_DATE` di `/audit-logs`, menambahkan filter `o.status <> 'DIBATALKAN'` di `GET /schedules/`. | **PASS** (`manager-remediation.test.js` tes #1 & #5) |
| `BUG-MGR-10` | **High (P1)** | `frontend/src/features/bap/BapPage.jsx:544,588,599` | Tombol `Bagikan BAP` (yang membuka `ShareBapModal` & memanggil `POST /bap/:id/share-log`) tampil untuk Manager karena `handleOpenShare` diteruskan tanpa guard `canManage`. | Mengunci `onShareBap={canManage ? handleOpenShare : undefined}` dan `onShare={canManage && previewingBap ? ... : undefined}` pada `BapTable`, `BapDetailModal`, dan `PdfPreviewModal`. | **PASS** (Live QA #5: `hasShare: false`) |
| `BUG-MGR-11` | **High (P1)** | `frontend/src/features/inspections/components/InspectionHeaderSection.jsx:23` | `isAdminKantor` memasukkan `'PIMPINAN'` sehingga menampilkan tombol mutasi `Minta Revisi`. | Menghapus `'PIMPINAN'` dari `isAdminKantor`. | **PASS** (`ManagerRemediation.test.jsx` tes #1) |
| `BUG-MGR-12` | Medium (P2) | `frontend/src/features/dashboard/WorkQueueWidget.jsx` | Frontend mengecek `'SUKET_EXPIRATION'` sementara backend mengirim `'SUKET_EXPIRING'`, sehingga Suket jatuh tempo tidak terhitung di tab *Suket & Distribusi* dan tanpa badge; badge `LHPP_AK3_APPROVAL` belum ada. | Menangani `'SUKET_EXPIRING'` & `'SUKET_EXPIRATION'` serta menambahkan badge `Pengesahan AK3` untuk `'LHPP_AK3_APPROVAL'`. | **PASS** (`ManagerRemediation.test.jsx` tes #2) |
| `BUG-MGR-13` | Medium (P2) | `frontend/src/features/dashboard/components/ExecutiveDashboardView.jsx:489-492` | Kartu `3. Proses BAP` memakai `m.inspectingUnits` alih-alih `bapDraft`, dan `6. LHPP Terbit` menautkan ke `?status=SELESAI_DISTRIBUSI` saja. | Memetakan `Proses BAP` ke `m.bapDraft ?? m.documentPipeline?.bap_draft ?? 0` (tautan `/app/bap?status=DRAF`) dan `LHPP Terbit` ke `/app/lhpp?view=monitoring`. | **PASS** (`ManagerRemediation.test.jsx` tes #3 + screenshot desktop) |
| `BUG-MGR-14` | Medium (P2) | `frontend/src/features/dashboard/components/ExecutiveDashboardView.jsx:573,947,1338` | Bar filter tab Orders, segmented filter lapangan, dan header tab Activities belum memiliki `flex-wrap`, berisiko meluber di `360px`. | Menambahkan `flex-wrap` dan `flex-1 sm:flex-initial min-w-0` pada `<select>` filter status. | **PASS** (42/42 responsive check zero overflow) |
| `BUG-MGR-15` | Low (P3) | `frontend/src/features/dashboard/components/ExecutiveDashboardView.jsx:883` | Angka pada tautan `Semua (...)` di kartu Aktivitas Terkini (`recentOps.length`) tidak cocok dengan jumlah entri pada tab `ACTIVITIES` (`data?.recentActivities`). | Menyamakan angka pada tautan menjadi `(data?.recentActivities || []).length`. | **PASS** (`ExecutiveWorkspaceRedesign.test.jsx` 6/6) |
| `BUG-MGR-16` | Low (P3) | `frontend/src/features/lhpp/components/LhppDetailModal.jsx:721` | Manager melihat 2 tombol pratinjau LHPP duplikat karena pengecualian hanya mengecek `canManage` tanpa `isPimpinan`. | Menambahkan `isPimpinan` pada guard penghilangan tombol pratinjau ganda. | **PASS** (`ManagerRemediation.test.jsx` tes #4) |

---

## 3. Hasil Pengujian Otomatis, Keamanan, E2E & Responsif

| Jenis Pengujian | Status | Rincian Bukti |
|---|---|---|
| Backend Full Regression (`npm run test:backend`) | **PASS** | **33/33 file, 341/341 test lulus** (`92.12s`), termasuk `manager-remediation.test.js` (5/5), `lhpp-workflow-and-monitoring.test.js` (25/25), `admin-kantor-v2-workflow.test.js`, `inspector-remediation.test.js` (7/7), `marketing-remediation.test.js` (6/6). |
| Frontend Full Regression (`npm run test:frontend`) | **PASS** | **29/29 file, 110/110 test lulus** (`41.23s`), termasuk `ManagerRemediation.test.jsx` (4/4), `ExecutiveWorkspaceRedesign.test.jsx` (6/6), dan `MarketingRemediation.test.jsx` (6/6). |
| Lint & Production Build (`npm run lint && npm run build`) | **PASS** | ESLint BE & FE `0` error / `0` warning; `vite build` sukses (`23.79s`). |
| Security & Negative RBAC API (Direct Request) | **PASS** | 14 endpoint mutasi/admin diuji langsung untuk `MANAGER` & `PIMPINAN` → seluruhnya ditolak **403** (`MANAGER_READ_ONLY` / `FORBIDDEN`). |
| Paritas SLA Durasi Inspector & Dinas | **PASS** | Inspector `1–10` hijau, `11–20` kuning, `>20` merah; Dinas `1–30` hijau, `31–60` kuning, `>60` merah; berhenti saat `DITERIMA`; `GET /lhpp/monitoring` identik antara `MANAGER` dan `ADMIN_KANTOR`. |
| Live E2E Headless Chrome (`manager_live_qa.mjs`) | **PASS** | **10/10 skenario lulus**, `0` console error, `0` `pageerror`, `0` HTTP >= 400 tak terduga. |
| Responsive 6 Viewport × 7 Rute Manager | **PASS** | `360×800`, `390×844`, `430×932`, `768×1024`, `1366×768`, `1440×900` × (`/app/dashboard`, `/app/orders`, `/app/schedule`, `/app/lhpp?view=monitoring`, `/app/bap`, `/app/distributions`, `/app/audit-logs`) → **42/42 zero horizontal overflow** + 6 screenshot terverifikasi visual. |
| Pengujian Perangkat HP Fisik | **`NOT TESTED`** | Pengujian dilakukan di headless Google Chrome dengan emulasi viewport; perangkat fisik Android/iOS tidak tersedia. |

---

## 4. Keputusan Bisnis Terbuka & Risiko Tersisa

| Item | Status | Keterangan |
|---|---|---|
| Helper legacy `authorizeScheduleApproval` (`backend/src/middleware/authorize.js:65-67`) | **`DECISION REQUIRED`** | Tidak dipakai di route mana pun saat ini; jika dipastikan Manager tidak akan pernah menyetujui/menolak jadwal di masa depan, helper ini dapat dihapus pada pembersihan Stage 5. |
| Durasi revisi Inspector terbuka terhadap flag `isDelayed` (`duration-sla.js`) | **`DECISION REQUIRED`** | Saat ini `inspectorDuration.days` terkunci di `firstSubmittedAt` sehingga revisi terbuka >20 hari tetap tercatat di `revisionPeriods` tetapi belum menaikkan `isDelayed`. Perlu konfirmasi apakah revisi terbuka >20 hari harus menandai keterlambatan. |
| Ekspor CSV multi-aktivitas (`GET /dashboard/export-recap.csv`) | Risiko rendah (P3) | Multiple `LEFT JOIN` tanpa korelasi `activity_id` berpotensi menggandakan baris CSV untuk unit multi-aktivitas dan belum menerapkan sanitasi formula spreadsheet (`=`, `+`, `-`, `@`); disarankan diselesaikan pada Stage 5 (Super Admin / hardening ekspor). |
| Peran kanonik DB `users_role_check` | Catatan arsitektur | Tabel `users` hanya mengizinkan `'PIMPINAN'` (bukan `'MANAGER'`), sementara middleware `authorize.js` & `notify.js` serta frontend `navConfig.js`/`router.jsx` menerima keduanya secara identik. |

**Tahap 4 (Manager) dan Pre-flight Marketing dinyatakan selesai; pekerjaan berhenti di sini dan belum masuk ke Tahap 5 (Super Admin / Admin Sistem).**
