# URD — Master Debugging Tracker

- **Strategi:** Debugging bertahap **satu role per tahap** (selesai + regression test + laporan sebelum berpindah role).
- **Terakhir diperbarui:** 25 Desember 2026
- **Branch aktif:** `debug/admin-kantor-remediation`

## Status Progres Seluruh Role

| Urutan | Role | Status | Temuan | Diperbaiki | Verified | Laporan |
|---:|---|---|---:|---:|---|---|
| 1 | **Marketing** | **COMPLETED** | 18 (+2 pre-flight) | 20 | PASS (BE/FE/Lint/Build, Live E2E 8/8 pre-flight, Responsive) | [MARKETING_DEBUG_REPORT.md](MARKETING_DEBUG_REPORT.md) · [MARKETING_REGRESSION_REPORT.md](MARKETING_REGRESSION_REPORT.md) |
| 2 | **Inspector & Ahli K3** | **COMPLETED lokal** | 28 | 28 | Laporan tahap 2 mencatat 326 BE, 102 FE, 15/15 E2E lokal | [INSPECTOR_DEBUG_REPORT.md](INSPECTOR_DEBUG_REPORT.md) |
| 3 | **Admin Kantor** | **IN REVIEW** | 12 | 12 perubahan lokal | 335 BE, 104 FE, lint, build, alur API dan Chrome. Risiko penugasan lama masih terbuka | [ADMIN_DEBUG_REPORT.md](ADMIN_DEBUG_REPORT.md) |
| 4 | **Manager (`PIMPINAN`/`MANAGER`)** | **COMPLETED lokal** | 16 | 16 | PASS (341/341 BE, 110/110 FE, Lint/Build, Live E2E 10/10, 6-Viewport 42/42; HP fisik `NOT TESTED`) | [MANAGER_DEBUG_REPORT.md](MANAGER_DEBUG_REPORT.md) |
| 5 | **Super Admin / Admin Sistem** | `NOT STARTED` | - | - | Menunggu konfirmasi pengguna | `SUPER_ADMIN_DEBUG_REPORT.md` (belum dibuat) |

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
  - **Tahap 5 (Super Admin / Admin Sistem)** belum dimulai.

## Evaluasi Tahap 3

Regresi akhir mencakup tahap sebelumnya. Jumlah tes tiap tahap tidak dijumlahkan. QR dihapus dari generator LHPP sesuai keputusan pemilik. Pemeriksaan sebelum rilis menemukan nol LHPP produksi. Arti identitas serta waktu penerima masih perlu evaluasi. Tahap 4 dan 5 belum dimulai.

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
