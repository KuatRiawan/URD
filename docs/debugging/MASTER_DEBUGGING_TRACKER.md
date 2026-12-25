# URD — Master Debugging Tracker

- **Strategi:** Debugging bertahap **satu role per tahap** (selesai + regression test + laporan sebelum berpindah role).
- **Terakhir diperbarui:** 25 Desember 2026
- **Branch aktif:** `debug/marketing-remediation`

## Status Progres Seluruh Role

| Urutan | Role | Status | Temuan | Diperbaiki | Verified | Laporan |
|---:|---|---|---:|---:|---|---|
| 1 | **Marketing** | **COMPLETED** | 18 | 18 | PASS (31/31 BE, 27/27 FE, Lint/Build, Live E2E, Responsive) | [MARKETING_DEBUG_REPORT.md](MARKETING_DEBUG_REPORT.md) |
| 2 | **Inspector** | `NOT STARTED` | - | - | Menunggu konfirmasi pengguna | `INSPECTOR_DEBUG_REPORT.md` (belum dibuat) |
| 3 | **Admin Kantor** | `NOT STARTED` | - | - | - | `ADMIN_DEBUG_REPORT.md` (belum dibuat) |
| 4 | **Manager** | `NOT STARTED` | - | - | - | `MANAGER_DEBUG_REPORT.md` (belum dibuat) |
| 5 | **Super Admin / Admin Sistem** | `NOT STARTED` | - | - | - | `SUPER_ADMIN_DEBUG_REPORT.md` (belum dibuat) |

## Ringkasan Tahap 1 — Marketing

- **Perubahan DB:** Migrasi aditif `backend/migrations/054_client_internal_notes.sql` (`clients.internal_notes`), backup tersimpan di `.local/backups/pre_054_marketing_debug.sql`.
- **Jumlah file diubah:** 17 file sumber (+1 migrasi, +2 file test regresi baru).
- **Bug utama yang dituntaskan:** `BUG-MKT-01` s.d. `BUG-MKT-18` (notifikasi `"Booking undefined"`, link `/app/schedules` rusak, timezone shift `planned_date`, agregasi aktivitas di `GET /orders`, validasi wilayah/PO/serial/RBAC unit, sinkronisasi & pembatalan penugasan Inspector, konflik jadwal untuk Marketing, unduh lampiran PO terautentikasi, `internalNotes` & pencarian wilayah klien, metrik/audit dashboard, wizard Booking dari Dashboard, CSV impor 9 kolom, form edit Booking `Sumber Booking` & `PEMERIKSAAN_KHUSUS`, refresh langsung `OrderTable`, overlap pill mobile `/app/schedule`, error alert inline di `OrderDetailModal` & isolasi error `CsvImportModal`, clipping tombol `Detail` di desktop `1440×900`).
- **Verifikasi:**
  - `npm run test:backend`: **31/31 file, 319/319 test PASS**
  - `npm run test:frontend`: **27/27 file, 95/95 test PASS**
  - `npm run lint && npm run build`: **PASS (0 error)**
  - Live E2E & visual responsive (`1440×900`, `768×1024`, `390×844`): **PASS** (menggunakan headless Google Chrome via `puppeteer-core`; subagent `browser` DevTools `BLOCKED` karena `DevToolsActivePort` tidak aktif).

## Catatan Dampak Lintas Role untuk Tahap Berikutnya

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
