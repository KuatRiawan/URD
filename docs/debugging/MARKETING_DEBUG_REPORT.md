# URD — Laporan Debugging Tahap 1: Role Marketing

- **Tanggal:** 25 Desember 2026
- **Branch Git:** `debug/marketing-remediation`
- **Role Diaudit:** `MARKETING` (Tahap 1 dari 5)
- **Status Akhir Tahap:** **SELESAI & TERVERIFIKASI** (siap tinjau sebelum masuk Tahap 2: Inspector)
- **Backup Database Sebelum Migrasi:** `.local/backups/pre_054_marketing_debug.sql`
- **Migrasi Database Ditambahkan:** `backend/migrations/054_client_internal_notes.sql` (idempotent)
  - Isi: `ALTER TABLE clients ADD COLUMN IF NOT EXISTS internal_notes text;`
  - Rollback SQL: `ALTER TABLE clients DROP COLUMN IF EXISTS internal_notes;`
  - Status aplikasi: diterapkan ke `urd_dev` dan `urd_test`.

> Catatan keamanan: Tidak ada kata sandi, token, atau data pribadi klien nyata yang dicantumkan pada laporan ini. Pengujian live menggunakan data sintetis (`PT QA Marketing 2026`, `PO-QA-MKT-001`) dan akun QA sementara (`qa.marketing.debug@upayariksadaya.com`, dinonaktifkan setelah pengujian selesai).

---

## 1. Checklist Audit Fitur Marketing

Alur bisnis yang diverifikasi:
**Login → Buat Booking → Isi Data Klien → Input Unit dan Jenis Pemeriksaan → Tentukan Inspector → Atur Jadwal → Simpan Booking → Pantau Status.**

| # | Area / Fitur Marketing | Status | Catatan Bukti |
|---|---|---|---|
| 1 | Dashboard dan ringkasan aktivitas | FIXED | Pemetaan kode aksi audit (`ORDER_CREATE`, `ORDER_UPDATE`, `ORDER_ACTIVITY_*`, `CLIENT_*`) diperbaiki; metrik `unassignedSchedules`, `openIssues`, `highPriorityIssues`, `suketExpiring30d`, `pendingFollowups` ditambahkan; filter periode 7D/30D/90D/1Y lulus live QA. |
| 2 | Navigasi dan seluruh submenu | PASS | Seluruh 7 submenu (`/app/objects`, `/app/reminders`, `/app/lhpp-monitoring`, `/app/certificate-monitoring`, `/app/history`, `/app/issues`, `/app/notifications`) memuat konten tanpa error JS/pageerror. |
| 3 | Daftar Booking | FIXED | Agregasi jadwal & Inspector dari `inspection_activities` ditambahkan di `GET /orders`; `OrderTable` diperbaiki agar tidak basi setelah edit jadwal (`BUG-MKT-14`) dan tidak terpotong di desktop `1440×900` (`BUG-MKT-18`). |
| 4 | Pembuatan Booking (Dashboard & halaman Booking) | FIXED | `DashboardPoCreator` meneruskan `user?.role`, menutup modal dengan toast sukses, dan mengarahkan ke `/app/orders?orderId=...`. Live QA `2. Dashboard -> Create Booking Wizard` lulus. |
| 5 | Form data klien & catatan internal | FIXED | `internalNotes` disimpan ke kolom `clients.internal_notes` (migrasi `054`); pencarian `?q=` mencakup kota/kabupaten/provinsi; edit klien menampilkan toast dan me-refresh modal detail. |
| 6 | Data lokasi, provinsi, kota/kabupaten | FIXED | Validasi pasangan `(provinceId, regencyId)` terhadap `indonesia_regencies` (`400 INVALID_REGION`), auto-fill `city`, normalisasi `province_name`, dropdown lokasi di tab PIC menampilkan `regency_name || city`, dan tautan peta regional Dashboard bekerja. |
| 7 | Sumber Booking PO/SPK dan nomor dokumen | FIXED | `bookingDocumentType` ditambahkan ke `PATCH /orders/:id` & form ubah Booking; penolakan `poNumber` kosong ketika bukan `NON_PO` (`400 BOOKING_DOCUMENT_REQUIRED`); penolakan PO duplikat terverifikasi live (`5a`). |
| 8 | Jenis pemeriksaan | FIXED | `ULANG` diterima saat pembuatan Booking; `PEMERIKSAAN_KHUSUS` tersedia pada form edit Booking; sinkronisasi `inspection_type_code` saat `serviceType` berubah. |
| 9 | Input unit dan jenis riksa uji (termasuk CSV) | FIXED | Validasi duplikat serial number (`409`), batas minimal 1 unit saat hapus (`400 MIN_ONE_UNIT_REQUIRED`), pembersihan draft BAP yatim, perbaikan impor CSV 9 kolom (`handleImportCsv` + inline error modal tanpa banner latar belakang `BUG-MKT-17`). |
| 10 | Penjadwalan Inspector (konflik & jadwal) | FIXED | `GET /scheduling/conflicts` membuka akses `MARKETING` dan memeriksa konflik di `inspection_activities` & `schedules`; kewajiban jadwal saat menetapkan Inspector (`409 SCHEDULE_REQUIRED`). |
| 11 | Pemilihan Inspector | FIXED | `POST /orders/:id/activities` & `POST /orders/:id/activities/:activityId/assign` menyinkronkan `assignments`, `order_objects.inspector_id`, dan notifikasi ke `/app/schedule`. |
| 12 | Pengelolaan dan perubahan jadwal (reschedule & batal) | FIXED | Cast `planned_date::text` menghilangkan pergeseran zona waktu UTC & input tanggal kosong; form Ubah Jadwal terisi `2026-12-28` secara akurat; Riwayat Jadwal mencatat alasan perubahan (`Penyesuaian jadwal QA`); pembatalan membersihkan `assignments` & `order_objects.inspector_id` yatim. |
| 13 | Detail Booking & lampiran PO | FIXED | Unduh lampiran memakai blob terautentikasi `/dashboard/files/:id` (bukan link `/api/v1/files/:id` rusak). Live QA `3e` upload (`201`) + download (`200`) lulus. Reset state edit saat berganti Booking. |
| 14 | Perubahan data Booking | FIXED | Live QA `3a` memverifikasi `Sumber Booking`, `Pemeriksaan Khusus`, dan simpan catatan (`PATCH 200`, `Catatan QA Updated`). |
| 15 | Status dan progres pekerjaan | PASS | Ringkasan progres unit & status `Ditugaskan` tampil konsisten antara modal detail dan tabel daftar Booking tanpa badge merah keliru. |
| 16 | Pencarian, filter, dan pagination | FIXED | Pencarian klien berdasarkan wilayah (`?q=Bekasi`) lulus live QA; mobile filter pills pada `/app/schedule` diperbaiki (`shrink-0`, `BUG-MKT-15`) tanpa tumpang tindih. |
| 17 | Notifikasi | FIXED | `ACTIVITY_SELECT` menyertakan `o.order_no, o.po_number` (menghilangkan teks `"Booking undefined"`); tautan notifikasi diperbaiki dari `/app/schedules` menjadi `/app/schedule`. |
| 18 | Seluruh tombol, modal, dropdown, dan form | FIXED | Sel kalender bisa diklik penuh di mobile; pesan error mutasi di `OrderDetailModal` diganti inline alert yang tepat (`BUG-MKT-16`); `CsvImportModal` tidak memicu `ErrorBanner` latar belakang (`BUG-MKT-17`). |
| 19 | Hak akses dan pembatasan tindakan Marketing | PASS | `MARKETING` diblokir mengubah `unitStatus` / `inspectorId` langsung via `PATCH /orders/:id/units/:objectId` (`403 FORBIDDEN`); 4 rute terlarang (`/app/users`, `/app/bap`, `/app/distributions`, `/app/audit-logs`) menampilkan `403 • Pembatasan Otorisasi Peran / Akses Ditolak`. |

---

## 2. Rincian Temuan & Perbaikan (18 Temuan)

### BUG-MKT-01 — Notifikasi aktivitas menampilkan `"Booking undefined"` & tautan `/app/schedules` rusak
1. **Lokasi:** Backend order activities & notifikasi penugasan Inspector.
2. **Langkah reproduksi:** Jadwalkan aktivitas dan tugaskan Inspector melalui `POST /orders/:id/activities/:activityId/assign`, lalu periksa isi dan `link` notifikasi.
3. **Hasil aktual:** Teks notifikasi menampilkan nomor Booking `undefined` dan mengarah ke `/app/schedules` (rute tidak valid).
4. **Hasil yang seharusnya:** Teks menampilkan `order_no` / `po_number` aktual dan tautan mengarah ke `/app/schedule`.
5. **Root cause:** Query `ACTIVITY_SELECT` tidak melakukan `JOIN orders o`, dan tautan notifikasi memakai bentuk jamak `/app/schedules`.
6. **File terdampak:** `backend/src/modules/orders/routes.js`.
7. **Perbaikan:** Menambahkan `JOIN orders o` (`o.order_no, o.po_number`) pada `ACTIVITY_SELECT`, mengganti link notifikasi ke `'/app/schedule'`, dan mengembalikan `loadActivityContext`.
8. **Hasil pengujian ulang:** PASS (`marketing-remediation.test.js` & live QA `3b`).

### BUG-MKT-02 — Tanggal jadwal aktivitas bergeser zona waktu UTC & input tanggal kosong saat reschedule
1. **Lokasi:** Form Ubah Jadwal di `InspectionActivitiesSection.jsx` & API `orders`.
2. **Langkah reproduksi:** Simpan aktivitas tanggal `2026-12-28`, lalu buka modal/form `Ubah Jadwal`.
3. **Hasil aktual:** Nilai `planned_date` dikirim sebagai objek timestamp/UTC sehingga `<input type="date">` kosong atau bergeser hari.
4. **Hasil yang seharusnya:** Field `planned_date` berbentuk string `YYYY-MM-DD` dan form terisi `2026-12-28`.
5. **Root cause:** Kolom `DATE` PostgreSQL tidak di-cast ke `::text` dan frontend belum menormalisasi format `YYYY-MM-DD`.
6. **File terdampak:** `backend/src/modules/orders/routes.js`, `frontend/src/features/orders/components/InspectionActivitiesSection.jsx`.
7. **Perbaikan:** Cast `ia.planned_date::text AS planned_date` di query `ACTIVITY_SELECT` dan `PATCH /:id/activities/:activityId/schedule`, serta normalisasi `YYYY-MM-DD` di frontend.
8. **Hasil pengujian ulang:** PASS (live QA `3c`: `prePopulated=2026-12-28`, `historyOk=true`).

### BUG-MKT-03 — Daftar Booking (`GET /orders`) tidak menyertakan jadwal & Inspector dari `inspection_activities`
1. **Lokasi:** Tabel & status perhatian (`OrderTable.jsx`) serta endpoint `GET /orders`.
2. **Langkah reproduksi:** Buat Booking dengan jadwal/penugasan per unit (`inspection_activities`), lalu buka `/app/orders`.
3. **Hasil aktual:** Baris Booking masih menampilkan `"Belum dijadwalkan"` / badge merah `"Perlu dijadwalkan"` meski aktivitas sudah ada.
4. **Hasil yang seharusnya:** Tabel menampilkan tanggal, jam, nama Inspector, dan tidak menampilkan badge belum dijadwalkan.
5. **Root cause:** `GET /orders` hanya membaca tabel legacy `schedules`/`assignments` dan belum mengagregasi `inspection_activities`.
6. **File terdampak:** `backend/src/modules/orders/routes.js`, `frontend/src/features/orders/components/OrderTable.jsx`, `frontend/src/features/orders/hooks/useOrderManagement.js`.
7. **Perbaikan:** Menambahkan `LEFT JOIN LATERAL` untuk agregasi aktivitas aktif (`start_at`, `end_at`, `planned_date`, `planned_start_time`, `activity_count`) dan coalescing deduplikasi `assignments`; memperbarui `getOrderAttention` & `formatOrderSchedule`; memperbaiki `openOrderDetail` agar membaca `res.data.schedule`.
8. **Hasil pengujian ulang:** PASS (live QA `3d`: baris menampilkan `29 Des 2026 · 10:00 WIB`, `Ir. Budi Santoso`, tanpa badge merah).

### BUG-MKT-04 — Validasi jenis pemeriksaan, wilayah, sumber Booking, dan mutasi unit belum lengkap
1. **Lokasi:** `POST /orders`, `PATCH /orders/:id`, `PATCH/DELETE /orders/:id/units/:objectId`.
2. **Langkah reproduksi:** Kirim Booking dengan `inspectionTypeCode: 'ULANG'`, pasangan `provinceId`/`regencyId` tidak cocok, `poNumber` kosong untuk `PO_SP`, serial ganda, hapus unit terakhir, atau upaya Marketing mengubah `unitStatus`/`inspectorId`.
3. **Hasil aktual:** `ULANG` tertolak, pasangan wilayah tidak divalidasi, `bookingDocumentType` tidak bisa diubah, duplikat serial/hapus unit terakhir tidak terjaga, dan guard `MARKETING` pada unit belum ketat.
4. **Hasil yang seharusnya:** `ULANG` diterima; wilayah tidak valid → `400 INVALID_REGION`; `poNumber` kosong (non `NON_PO`) → `400 BOOKING_DOCUMENT_REQUIRED`; duplikat serial → `409 DUPLICATE_SERIAL_NUMBER`; hapus unit terakhir → `400 MIN_ONE_UNIT_REQUIRED`; Marketing ubah `unitStatus`/`inspectorId` → `403 FORBIDDEN`; audit tercatat.
5. **Root cause:** Schema Joi, pemeriksaan otorisasi peran, dan pembersihan dependensi BAP/status belum lengkap pada route `orders`.
6. **File terdampak:** `backend/src/modules/orders/routes.js`.
7. **Perbaikan:** Menambahkan seluruh validasi, sinkronisasi `inspection_type_code` & `syncOrderUnitStatus`, pembersihan draft BAP yatim, pembatasan peran `403`, batas panjang `locName` (120 karakter), serta pencatatan audit `ORDER_UNIT_UPDATE`.
8. **Hasil pengujian ulang:** PASS (`backend/src/tests/marketing-remediation.test.js` 6/6 lulus).

### BUG-MKT-05 — Sinkronisasi `assignments` & pembatalan aktivitas tidak konsisten
1. **Lokasi:** `POST /orders/:id/activities` & `POST /orders/:id/activities/:activityId/cancel`.
2. **Langkah reproduksi:** Buat aktivitas dengan `inspectorId` tanpa jadwal, atau buat dengan jadwal lalu batalkan aktivitas.
3. **Hasil aktual:** Penugasan tanpa jadwal bisa lolos; saat aktivitas dibatalkan, `assignments` atau `order_objects.inspector_id` tertinggal aktif.
4. **Hasil yang seharusnya:** Menugaskan Inspector tanpa jadwal ditolak (`409 SCHEDULE_REQUIRED`); pembatalan aktivitas mencabut penugasan yatim dan mencatat `ORDER_ACTIVITY_CANCEL`.
5. **Root cause:** Logika sinkronisasi dua arah antara `inspection_activities`, `assignments`, dan `order_objects` belum diterapkan.
6. **File terdampak:** `backend/src/modules/orders/routes.js`.
7. **Perbaikan:** Mewajibkan jadwal saat `inspectorId` diisi, upsert `assignments` & `order_objects.inspector_id` beserta notifikasi, serta membersihkan data yatim dan menulis audit log saat cancel.
8. **Hasil pengujian ulang:** PASS (`marketing-remediation.test.js` & `marketing-order-multiunit.test.js`).

### BUG-MKT-06 — `GET /scheduling/conflicts` memblokir `MARKETING` & `/inspection-types` tidak konsisten
1. **Lokasi:** Endpoint konflik jadwal dan daftar jenis inspeksi.
2. **Langkah reproduksi:** Panggil `GET /scheduling/conflicts` sebagai `MARKETING`; baca daftar jenis inspeksi di `InspectionActivitiesSection.jsx`.
3. **Hasil aktual:** `MARKETING` tidak diizinkan cek konflik jadwal dan respons `GET /inspection-types` tidak konsisten dengan field yang dibaca komponen.
4. **Hasil yang seharusnya:** `MARKETING` dapat mengecek konflik jadwal lintas `inspection_activities` & `schedules`; respons jenis inspeksi dapat dibaca stabil (`inspectionTypes` & `items`).
5. **Root cause:** `authorize(...)` belum memasukkan `'MARKETING'`, belum mendukung `plannedDate`/`plannedStartTime`/`excludeActivityId`, dan kontrak key JSON berbeda.
6. **File terdampak:** `backend/src/modules/scheduling/routes.js`, `backend/src/modules/equipment-types/routes.js`, `frontend/src/features/orders/components/InspectionActivitiesSection.jsx`.
7. **Perbaikan:** Menambahkan `'MARKETING'` dan helper `findInspectorScheduleConflicts` di `scheduling/routes.js`; mengembalikan `{ inspectionTypes: rows, items: rows }` di `equipment-types/routes.js` dan fallback pembacaan di frontend.
8. **Hasil pengujian ulang:** PASS (`marketing-remediation.test.js` & live QA `3b`).

### BUG-MKT-07 — Tautan unduh lampiran PO mengarah ke URL `/api/v1/files/:id` yang rusak
1. **Lokasi:** `OrderDetailModal.jsx` (tombol `Unduh Berkas`).
2. **Langkah reproduksi:** Unggah lampiran dokumen Booking lalu klik `Unduh Berkas`.
3. **Hasil aktual:** Mengakses `/api/v1/files/:id` tanpa autentikasi header/blob sehingga gagal.
4. **Hasil yang seharusnya:** Berkas diunduh/dibuka melalui endpoint terautentikasi `/api/v1/dashboard/files/:id` sebagai blob.
5. **Root cause:** Komponen memakai anchor langsung ke endpoint lama tanpa token autentikasi.
6. **File terdampak:** `frontend/src/features/orders/components/OrderDetailModal.jsx`.
7. **Perbaikan:** Mengganti dengan `api.get('/dashboard/files/' + fileId, { responseType: 'blob' })` dan penanganan error inline.
8. **Hasil pengujian ulang:** PASS (live QA `3e`: upload HTTP `201`, tombol `Unduh Berkas` muncul, download HTTP `200`).

### BUG-MKT-08 — Catatan internal klien (`internalNotes`) hilang & wilayah klien/PIC tidak konsisten
1. **Lokasi:** Modul Klien (`clients/routes.js`, `ClientsPage.jsx`, `ClientDetailModal.jsx`) dan skema DB `clients`.
2. **Langkah reproduksi:** Edit klien dan isi catatan internal, cari klien berdasarkan nama kota/kabupaten (`?q=Bekasi`), buka tab PIC, atau tambah lokasi baru dengan wilayah tidak valid.
3. **Hasil aktual:** Catatan internal tidak tersimpan di database; pencarian tidak mencakup wilayah lokasi; `province_name` tidak ternormalisasi; lokasi pada dropdown PIC tidak menampilkan `regency_name`; submit lokasi gagal secara diam-diam.
4. **Hasil yang seharusnya:** `internalNotes` tersimpan persisten; `?q=` menemukan klien berdasarkan regency/province/city; `(provinceId, regencyId)` divalidasi (`400 INVALID_REGION`) dan `city` terisi otomatis; error lokasi tampil jelas; state modal di-reset saat berganti klien.
5. **Root cause:** Kolom `clients.internal_notes` belum ada; query pencarian/detail klien belum join/normalisasi wilayah dengan benar; feedback toast/error frontend kurang.
6. **File terdampak:** `backend/migrations/054_client_internal_notes.sql`, `backend/src/modules/clients/routes.js`, `frontend/src/features/clients/ClientsPage.jsx`, `frontend/src/features/clients/components/ClientDetailModal.jsx`.
7. **Perbaikan:** Migrasi idempotent `054_client_internal_notes.sql`, persistensi `internal_notes`, validasi klien (`404`) & wilayah (`400`), perluasan query pencarian, toast sukses + refresh `detailData`, tampilan `loc.regency_name || loc.city`, reset state modal.
8. **Hasil pengujian ulang:** PASS (live QA `6`: `foundClientByRegion: true`, `notesPersisted: true`, `hasRegencyText: true`, `optHasRegency: true`).

### BUG-MKT-09 — Dashboard Marketing: ringkasan aktivitas menampilkan kode mentah & metrik/peta regional belum lengkap
1. **Lokasi:** `backend/src/modules/dashboard-files.js` & `MarketingDashboardView.jsx`.
2. **Langkah reproduksi:** Buka `/app/dashboard` sebagai `MARKETING` dan periksa KPI, peta wilayah, serta daftar aktivitas terbaru.
3. **Hasil aktual:** Peta wilayah belum join `indonesia_regencies`, sejumlah metrik ringkasan Marketing tidak tersedia, dan `formatActivitySummary` tidak memetakan kode audit backend aktual.
4. **Hasil yang seharusnya:** Wilayah terpetakan akurat, metrik lengkap (`unassignedSchedules`, `openIssues`, `highPriorityIssues`, `suketExpiring30d`, `pendingFollowups`), dan aktivitas terbaca dalam bahasa operasional.
5. **Root cause:** Ketidakcocokan query `regionalMappingRes` serta daftar action code di frontend.
6. **File terdampak:** `backend/src/modules/dashboard-files.js`, `frontend/src/features/dashboard/components/MarketingDashboardView.jsx`.
7. **Perbaikan:** Join `indonesia_regencies`, menambahkan 5 metrik Marketing, dan memetakan seluruh kode audit `ORDER_*` / `CLIENT_*` di `formatActivitySummary`.
8. **Hasil pengujian ulang:** PASS (live QA `1`, `1b`, `1c`).

### BUG-MKT-10 — Wizard Booking dari Dashboard tidak menutup/navigasi setelah simpan
1. **Lokasi:** `DashboardPoCreator.jsx` & `useOrderManagement.js`.
2. **Langkah reproduksi:** Klik `Buat Booking` dari Dashboard Marketing, lengkapi 4 langkah, lalu klik `Simpan Booking`.
3. **Hasil aktual:** Prop `user?.role` tidak diteruskan dan modal tidak otomatis menutup/navigasi ke detail Booking yang baru dibuat.
4. **Hasil yang seharusnya:** Setelah Booking tersimpan, tampil toast sukses, modal tertutup (Dashboard ter-refresh), dan pengguna diarahkan ke `/app/orders?orderId=...`.
5. **Root cause:** `DashboardPoCreator` tidak menerima/meneruskan `user?.role` maupun callback `onOrderCreated`.
6. **File terdampak:** `frontend/src/features/dashboard/components/DashboardPoCreator.jsx`, `frontend/src/features/orders/hooks/useOrderManagement.js`.
7. **Perbaikan:** Meneruskan `user?.role` dan menambahkan opsi `{ onOrderCreated }` di `useOrderManagement` untuk toast, `onClose()`, dan navigasi.
8. **Hasil pengujian ulang:** PASS (live QA `2`: redirect ke `/app/orders?orderId=...`).

### BUG-MKT-11 — Impor CSV unit gagal membuka wizard & tidak menampilkan error baris di modal
1. **Lokasi:** `useOrderManagement.js`, `CsvImportModal.jsx`, `OrdersPage.jsx`.
2. **Langkah reproduksi:** Klik `Impor CSV` dari header `/app/orders`, masukkan data CSV invalid lalu valid 9 kolom.
3. **Hasil aktual:** Form sempat memicu reload/error tidak tampil di modal dan CSV valid dari header tidak otomatis membuka wizard Booking.
4. **Hasil yang seharusnya:** CSV invalid menampilkan pesan error baris yang jelas di dalam modal tanpa reload; CSV valid 9 kolom langsung mengisi unit dan membuka wizard Booking.
5. **Root cause:** Penanganan `e?.preventDefault?.()`, parser/template 9 kolom, auto-open wizard, dan alert inline di `CsvImportModal` belum lengkap.
6. **File terdampak:** `frontend/src/features/orders/hooks/useOrderManagement.js`, `frontend/src/features/orders/components/CsvImportModal.jsx`, `frontend/src/features/orders/OrdersPage.jsx`.
7. **Perbaikan:** Memperbaiki parser & validasi CSV 9 kolom, auto-open wizard saat impor dari header, dan menampilkan error inline di dalam `CsvImportModal`.
8. **Hasil pengujian ulang:** PASS (live QA `5b`, `5c`, dan `MarketingRemediation.test.jsx`).

### BUG-MKT-12 — Form Edit Booking tidak menyertakan `Sumber Booking` & `PEMERIKSAAN_KHUSUS`, serta state edit tidak reset
1. **Lokasi:** `OrderDetailModal.jsx`.
2. **Langkah reproduksi:** Buat Booking `Pemeriksaan Khusus`, buka detail lalu klik `Ubah Data Booking`, atau pindah dari satu Booking ke Booking lain.
3. **Hasil aktual:** Field `Sumber Booking` tidak ada, opsi `PEMERIKSAAN_KHUSUS` tidak tersedia, dan state form edit bisa terbawa saat berganti Booking.
4. **Hasil yang seharusnya:** `Sumber Booking` dan `PEMERIKSAAN_KHUSUS` tampil/terpilih sesuai DB, dan seluruh state sementara di-reset saat `activeOrder?.id` berubah.
5. **Root cause:** Input belum ditambahkan di form edit dan `useEffect` reset state tidak lengkap.
6. **File terdampak:** `frontend/src/features/orders/components/OrderDetailModal.jsx`, `frontend/src/features/orders/components/InspectionActivitiesSection.jsx`.
7. **Perbaikan:** Menambahkan dropdown `bookingDocumentType`, opsi `PEMERIKSAAN_KHUSUS`, serta reset state edit/tambah unit/riwayat saat berganti `activeOrder?.id`.
8. **Hasil pengujian ulang:** PASS (live QA `3a`: `hasSumber: true`, `hasKhusus: true`, `patchStatus: 200`, `savedNotesMatch: true`).

### BUG-MKT-13 — Area sentuh sel kalender kecil pada perangkat mobile
1. **Lokasi:** `ScheduleCalendarView.jsx`.
2. **Langkah reproduksi:** Buka `/app/schedule` pada layar mobile dan ketuk tanggal di kalender.
3. **Hasil aktual:** Area tap hanya terbatas pada elemen tombol kecil di dalam sel.
4. **Hasil yang seharusnya:** Seluruh sel tanggal bisa diketuk dengan nyaman (`stopPropagation` pada tombol bersarang).
5. **Root cause:** Event handler hanya menempel pada child button, bukan sel tanggal.
6. **File terdampak:** `frontend/src/features/scheduling/components/ScheduleCalendarView.jsx`.
7. **Perbaikan:** Membuat seluruh sel hari interaktif dengan `stopPropagation` pada tombol bersarang dan peningkatan area sentuh mobile.
8. **Hasil pengujian ulang:** PASS (inspeksi visual `mobile_schedule.png` & `test:frontend`).

### BUG-MKT-14 — Tabel Daftar Booking menampilkan data lama (stale) setelah jadwal/Inspector diubah
1. **Lokasi:** `OrderDetailModal.jsx` & `OrdersPage.jsx`.
2. **Langkah reproduksi:** Buka detail Booking, jadwalkan/tugaskan/ubah jadwal Inspector, tutup modal, lalu langsung lihat baris di `OrderTable`.
3. **Hasil aktual:** `OrderTable` masih menampilkan status jadwal lama sampai polling otomatis 6 detik berikutnya berjalan.
4. **Hasil yang seharusnya:** Begitu aktivitas diubah dan modal ditutup, `OrderTable` langsung memuat jadwal dan Inspector terbaru.
5. **Root cause:** `InspectionActivitiesSection` hanya memanggil `openOrderDetail(activeOrder.id)` tanpa memanggil `loadOrders(true)`.
6. **File terdampak:** `frontend/src/features/orders/OrdersPage.jsx`, `frontend/src/features/orders/components/OrderDetailModal.jsx`.
7. **Perbaikan:** Meneruskan prop `onRefreshList={() => loadOrders(true)}` ke `OrderDetailModal` dan membuat `handleReloadOrder` yang menjalankan `openOrderDetail` + `onRefreshList` (serta menyegarkan riwayat jadwal jika sedang terbuka) pada kedua instance `InspectionActivitiesSection`.
8. **Hasil pengujian ulang:** PASS (live QA `3d` segera setelah modal tertutup tanpa tunggu 6s: `hasDate: true`, `hasTime: true`, `hasInspector: true`, `hasUnscheduledBadge: false`).

### BUG-MKT-15 — Pill filter pada Kalender Jadwal Inspeksi bertumpuk/tumpang tindih di mobile (`390×844`)
1. **Lokasi:** `ScheduleAgendaSection.jsx`.
2. **Langkah reproduksi:** Buka `/app/schedule` pada viewport `390×844`.
3. **Hasil aktual:** Pill `Semua`, `Sudah Ditugaskan`, dan `Belum Ditugaskan` menyusut dan saling bertabrakan secara horizontal.
4. **Hasil yang seharusnya:** Pill mempertahankan lebar aslinya (`shrink-0`) dan dapat digulir horizontal dengan rapi tanpa overlap.
5. **Root cause:** Tombol pill di dalam container `flex overflow-x-auto` tidak memiliki class `shrink-0`.
6. **File terdampak:** `frontend/src/features/scheduling/components/ScheduleAgendaSection.jsx`.
7. **Perbaikan:** Menambahkan `shrink-0` pada tombol filter pill.
8. **Hasil pengujian ulang:** PASS (pengukuran DOM & inspeksi visual `mobile_schedule.png`: `overlap: false`, jarak antar pill 6px, `scrollWidth: 390 === innerWidth: 390`).

### BUG-MKT-16 — Heading `"Gagal Memuat Data"` + tombol `"Coba Lagi"` menyesatkan untuk error mutasi di `OrderDetailModal`
1. **Lokasi:** `OrderDetailModal.jsx`.
2. **Langkah reproduksi:** Picu error validasi/mutasi di dalam `OrderDetailModal`.
3. **Hasil aktual:** Muncul `<ErrorBanner>` dengan judul `"Gagal Memuat Data"` dan tombol `"Coba Lagi"`.
4. **Hasil yang seharusnya:** Error validasi/mutasi tampil sebagai inline alert ringkas dengan tombol tutup (`X`).
5. **Root cause:** Penggunaan komponen `ErrorBanner` (alias `ErrorState`) untuk error aksi form.
6. **File terdampak:** `frontend/src/features/orders/components/OrderDetailModal.jsx`.
7. **Perbaikan:** Mengganti `<ErrorBanner>` dengan inline `role="alert"` ber-ikon `Warning` dan tombol tutup `aria-label="Tutup pesan kesalahan"`, serta menghapus import `ErrorBanner` yang tidak terpakai.
8. **Hasil pengujian ulang:** PASS (`lint`, `build`, dan `test:frontend` lulus 100%).

### BUG-MKT-17 — `<ErrorBanner>` latar belakang muncul di belakang `CsvImportModal` saat CSV invalid
1. **Lokasi:** `OrdersPage.jsx`.
2. **Langkah reproduksi:** Buka `Impor CSV` dari header `/app/orders`, lalu kirim baris dengan kode kategori `INVALID`.
3. **Hasil aktual:** Selain error inline di `CsvImportModal`, halaman di belakang modal juga merender `"Gagal Memuat Data... Coba Lagi"`.
4. **Hasil yang seharusnya:** Error validasi CSV hanya muncul di dalam `CsvImportModal` dan dibersihkan saat modal ditutup.
5. **Root cause:** Kondisi render `ErrorBanner` di `OrdersPage.jsx` hanya memeriksa `error && !createOpen && !detailOpen` tanpa `!csvModalOpen`, dan `onClose` modal tidak membersihkan `error`.
6. **File terdampak:** `frontend/src/features/orders/OrdersPage.jsx`.
7. **Perbaikan:** Mengubah kondisi menjadi `error && !createOpen && !detailOpen && !csvModalOpen` dan memanggil `setError('')` saat `CsvImportModal` ditutup.
8. **Hasil pengujian ulang:** PASS (live check `5b`: `alertCount: 1`, `bodyHasGagalMemuat: false`).

### BUG-MKT-18 — Tombol `"Detail"` pada `OrderTable` terpotong di tepi kanan pada Desktop `1440×900`
1. **Lokasi:** `OrderTable.jsx`.
2. **Langkah reproduksi:** Buka `/app/orders` pada viewport desktop `1440×900` dengan sidebar terbuka.
3. **Hasil aktual:** Lebar gabungan kolom + padding default `px-4` melebihi lebar area konten (~1130px), sehingga tombol `"Detail"` terpotong di tepi kanan (`[👁 De`).
4. **Hasil yang seharusnya:** Seluruh kolom termasuk tombol `"Detail"` tampil utuh tanpa scroll horizontal pada `1440×900`.
5. **Root cause:** Lebar `min-w`/`w` antar kolom terlalu besar untuk container saat sidebar terbuka.
6. **File terdampak:** `frontend/src/features/orders/components/OrderTable.jsx`.
7. **Perbaikan:** Menyesuaikan padding sel desktop menjadi `!px-3` dan merampingkan `min-w`/`w`/`max-w` tiap kolom (`160px / 165px / 145px / 120px / 125px / 90px`).
8. **Hasil pengujian ulang:** PASS (live check & inspeksi visual `desktop_orders.png`: `tableScrollWidth: 1129`, `regionClientWidth: 1130`, `btnRight: 1399 <= regionRight: 1411`, tombol `Detail` utuh 100%).

---

## 3. Bukti Pengujian

### 3.1 Pengujian Otomatis
- **Backend Vitest (`npm run test:backend`):** **PASS — 31/31 file test, 319/319 test lulus** (`87.80s`), termasuk suite baru `backend/src/tests/marketing-remediation.test.js` (6/6 lulus).
- **Frontend Vitest (`npm run test:frontend`):** **PASS — 27/27 file test, 95/95 test lulus** (`40.29s`), termasuk suite baru `frontend/src/features/orders/MarketingRemediation.test.jsx` (4/4 lulus).
- **Lint & Production Build (`npm run lint && npm run build`):** **PASS — 0 error** (`vite build` selesai `22.90s`).

### 3.2 Pengujian Live E2E (Headless Google Chrome via `puppeteer-core`)
> **Catatan keterbatasan alat:** Subagent `browser` (Chrome DevTools MCP) **BLOCKED** karena Chrome remote debugging (`DevToolsActivePort`) tidak aktif pada environment ini. Pengujian browser live dijalankan menggunakan headless Google Chrome (`/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`) melalui `backend/node_modules/puppeteer-core` terhadap server dev lokal (`localhost:5173` & `localhost:4000`).

- **Happy path end-to-end (`marketing_live_qa.mjs`):**
  - `1`, `1b`, `1c` Dashboard load, filter 7D/30D/90D/1Y, link peta regional → **PASS**
  - `2` Wizard Create Booking dari Dashboard → redirect `/app/orders?orderId=...` → **PASS**
  - `3a` Edit Booking (`Sumber Booking`, `Pemeriksaan Khusus`, `Catatan QA Updated`, HTTP `200`) → **PASS**
  - `3b` Jadwalkan aktivitas & tugaskan Inspector (`Ir. Budi Santoso`) → **PASS**
  - `3c` Reschedule pre-population (`2026-12-28`) & Riwayat Jadwal (`Penyesuaian jadwal QA`) → **PASS**
  - `3e` Unggah lampiran PO (`201`) & unduh terautentikasi `/api/v1/dashboard/files/:id` (`200`) → **PASS**
  - `3d` `OrderTable` langsung ter-refresh tanpa tunggu polling 6s (`29 Des 2026 · 10:00 WIB`, `Ir. Budi Santoso`, tanpa badge merah) → **PASS**
  - `4` Klik event di Kalender membuka detail Booking terkait → **PASS**
  - `5a` Duplikat PO ditolak dengan alert jelas → **PASS**
  - `5b` CSV invalid menampilkan error strictly di dalam modal (`alertCount: 1`, `bodyHasGagalMemuat: false`) → **PASS**
  - `5c` CSV valid 9 kolom membuka wizard Booking → **PASS**
  - `6` Pencarian klien by region (`?q=Bekasi`), persistensi `internalNotes`, dan dropdown regency PIC → **PASS**
  - `7a` Seluruh 7 submenu Marketing terbuka normal → **PASS**
  - `7b` Seluruh 4 rute terlarang (`/app/users`, `/app/bap`, `/app/distributions`, `/app/audit-logs`) menampilkan `403 • Pembatasan Otorisasi Peran / Akses Ditolak` → **PASS**
- **Responsive & Visual Check:**
  - Desktop `1440×900` (`/app/dashboard`, `/app/orders`): `scrollWidth === innerWidth`, `OrderTable` **tidak terpotong** (`1129 <= 1130`), diverifikasi visual.
  - Tablet `768×1024` (`/app/dashboard`, `/app/orders`, `/app/schedule`): `scrollWidth === innerWidth`.
  - Mobile `390×844` (`/app/dashboard`, `/app/orders`, `/app/schedule`, `/app/clients`): `scrollWidth === innerWidth`, pill filter `/app/schedule` **tidak overlap** (`overlap: false`, gap 6px), diverifikasi visual.
- **Catatan rate limit saat QA berulang:** Pada satu eksekusi ulang yang melakukan banyak `page.goto()` berturut-turut, limiter `POST /api/v1/auth/refresh` (40 req/15 menit) memicu `429` — ini adalah perilaku keamanan yang bekerja sesuai desain. Setelah backend di-restart untuk mereset memori rate limiter, verifikasi terarah (`marketing_verify_final.mjs`) lulus dengan `PAGE_ERRORS: 0`.

### 3.3 Pembersihan Environment Development
- Server dev backend dan frontend telah dihentikan.
- Seluruh data sintetis QA (`PT QA Marketing 2026`, `PO-QA-MKT-001`, lokasi, PIC, unit, aktivitas, lampiran fisik & row DB) telah dihapus dari `urd_dev`.
- Hasil cek jumlah data baseline `urd_dev`:
  - `orders_count: 14` (baseline utuh)
  - `clients_count: 11` (baseline utuh)
  - `qa_orders: 0`, `qa_clients: 0`
  - `marketing_user_intact: 1`
  - `qa_users_active: 0` (akun QA sementara dinonaktifkan `is_active = false`, tidak dihapus paksa karena direferensikan oleh tabel `audit_logs` yang bersifat *append-only* via trigger `audit_logs_block_mutation()` — integritas audit tetap terjaga).
- Direktori screenshot sementara `.local/qa-marketing/` telah dihapus.

---

## 4. Dampak Lintas Role

- `ACTIVITY_SELECT` (`JOIN orders` + `planned_date::text`) di `backend/src/modules/orders/routes.js` ikut memperbaiki tampilan nomor Booking & tanggal aktivitas bagi **Inspector**, **Admin Kantor**, dan **Manager**.
- Agregasi `LEFT JOIN LATERAL` pada `GET /orders` dan `findInspectorScheduleConflicts` pada `GET /scheduling/conflicts` mempertahankan kompatibilitas mundur penuh untuk seluruh role lainnya (terbukti 31/31 backend suite lulus tanpa regresi).
- Migrasi `054_client_internal_notes.sql` bersifat aditif & aman (`IF NOT EXISTS`).
