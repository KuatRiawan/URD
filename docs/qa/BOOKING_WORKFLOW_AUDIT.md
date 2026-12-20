# Audit Alur Booking dan Penjadwalan

## Status audit awal

**Audit source code: PASS. Verifikasi alur database: BLOCKED.** Audit membaca implementasi lokal tanpa menyambungkan atau mengubah database produksi. PostgreSQL development lokal sedang berhenti (`npm run db:status`); karena itu data runtime, migrasi terhadap snapshot, dan UAT berbasis database belum diverifikasi.

Worktree memiliki sejumlah artefak UAT tidak terlacak. Artefak tersebut bukan bagian dari perubahan dan harus dipertahankan.

## Temuan baseline source code sebelum perbaikan

| Area | Bukti saat audit | Dampak pengguna/operasional | Keputusan |
|---|---|---|---|
| Istilah | Sidebar, judul dan wizard masih memakai PO; menu berasal dari `navConfig.js` dan form dari `OrdersPage.jsx` / `CreatePoWizardModal.jsx`. | Marketing melihat istilah lama alih-alih Booking. | Ubah label yang dilihat pengguna; pertahankan nama tabel, API, dan kolom internal. |
| Hak buat Booking | `POST /orders` mengizinkan `ADMIN_KANTOR`; tombol Buat PO juga ditampilkan berdasarkan `canManage`. | Admin Kantor dapat membuat Booking meskipun Marketing adalah pemilik proses. | Marketing dan Admin Sistem saja yang boleh membuat; pertahankan akses proses/lihat Admin Kantor. |
| Dokumen Booking | `orders.po_number` menyimpan nomor referensi; `orders.source` adalah kanal masuk (telepon/email), bukan jenis PO/SPK. Tidak ada jenis dokumen terpisah. | PO dan SPK tidak dapat dibedakan tanpa mengacaukan kanal sumber. | Tambah jenis dokumen PO/SPK; gunakan kolom nomor lama agar tidak menggandakan nomor. |
| Masa berlaku | Form mengisi `validFrom` dan `validUntil` dengan default satu tahun; backend juga membuat periode satu tahun jika kosong. | Pengguna tidak dapat menyimpan Booking tanpa periode buatan; jadwal kemudian tampak dibatasi masa PO yang tidak dimasukkan pengguna. | Hapus input dan default masa berlaku baru; pertahankan nilai historis dan validasi untuk data legacy. |
| Jenis pemeriksaan | `order_objects` dan `inspection_activities` sudah menyimpan kode jenis pemeriksaan per unit/aktivitas; pilihan aktivitas memakai master `inspection_types`. | Data tersedia di jadwal, tetapi form unit awal tidak meminta jenis pemeriksaan secara eksplisit. | Tampilkan pilihan pemeriksaan di input unit/aktivitas; jangan mengubah kategori K3 atau spesialisasi. |
| Site dan wilayah | `client_locations` hanya memiliki `city` teks; wizard meminta nama site, alamat pemeriksaan, dan input kota teks. Tidak ditemukan master wilayah Indonesia. | Kota bisa salah eja atau tidak konsisten; tidak ada provinsi/ketergantungan kota. | Tambah master administrasi wilayah terpelihara dan ID relasional; pertahankan teks kota legacy. |
| Unit dan aktivitas | Migrasi 027 membuat `inspection_activities` mandiri per unit, tipe, jadwal dan Inspector; detail Booking sudah memiliki `InspectionActivitiesSection`. | Fondasi multi-unit/aktivitas sudah ada. | Pertahankan model ini dan uji agar perubahan satu aktivitas tidak menimpa aktivitas lain. |
| Pemilik jadwal | Baseline mengizinkan Admin Kantor mengubah jadwal/penugasan dan masih mewajibkan rentang waktu. Setelah perubahan backend, halaman Booking belum memberi kontrol masuk yang jelas untuk Marketing; dashboard Admin Kantor masih menyebut “Kelola Jadwal”. | Marketing kesulitan menemukan alur penjadwalan, sementara label UI memberi kesan jadwal masih milik Admin Kantor. | Marketing mengelola jadwal per aktivitas dan penugasan dari detail Booking; Admin Kantor hanya memantau; tanggal wajib, jam mulai opsional, tanpa waktu selesai wajib. |
| Konflik jadwal | `findInspectorScheduleConflicts` membandingkan rentang kegiatan yang memiliki start dan end; aktivitas tanpa end tidak dapat dibandingkan sebagai rentang. | Konflik jadwal tidak dapat divalidasi konsisten ketika durasi belum diketahui. | Pertahankan pemeriksaan rentang untuk jadwal lama; untuk jadwal baru tanpa durasi, tolak benturan yang dapat dibuktikan tanpa menganggap durasi tertentu. |
| Kelengkapan regresi | Tes Marketing multi-unit/aktivitas dan pemisahan role tersedia. Tes integrasi menggunakan PostgreSQL dan belum dapat dijalankan pada kondisi database saat audit. | PASS build/lint tidak cukup membuktikan alur operasional. | Tambah/perbarui tes kontrak dan jalankan tes database pada lingkungan lokal sintetis bila tersedia. |

## Komponen terdampak yang diaudit

- Frontend: [navConfig.js](../../frontend/src/components/layout/navConfig.js), [OrdersPage.jsx](../../frontend/src/features/orders/OrdersPage.jsx), [useOrderManagement.js](../../frontend/src/features/orders/hooks/useOrderManagement.js), [StepPoIdentity.jsx](../../frontend/src/features/orders/components/StepPoIdentity.jsx), [StepPoClient.jsx](../../frontend/src/features/orders/components/StepPoClient.jsx), [StepPoUnits.jsx](../../frontend/src/features/orders/components/StepPoUnits.jsx), [InspectionActivitiesSection.jsx](../../frontend/src/features/orders/components/InspectionActivitiesSection.jsx), [SchedulePage.jsx](../../frontend/src/features/scheduling/SchedulePage.jsx).
- Backend: [orders/routes.js](../../backend/src/modules/orders/routes.js), [clients/routes.js](../../backend/src/modules/clients/routes.js), [scheduling/routes.js](../../backend/src/modules/scheduling/routes.js), [inspection-activities.js](../../backend/src/services/inspection-activities.js), [authorize.js](../../backend/src/middleware/authorize.js).
- Database: [002_clients_objects.sql](../../backend/migrations/002_clients_objects.sql), [003_orders_scheduling.sql](../../backend/migrations/003_orders_scheduling.sql), [027_inspection_activities_and_schedule_approval.sql](../../backend/migrations/027_inspection_activities_and_schedule_approval.sql), and current migrations through 051. No province/regency master table was found.

## Rencana implementasi

1. Tambah jenis dokumen Booking yang kompatibel dengan `po_number`, hapus tanggal masa berlaku dari form Marketing dan hilangkan masa berlaku otomatis untuk Booking baru.
2. Sediakan data provinsi serta kabupaten/kota lengkap dengan ID; validasi pasangan pada API dan database; ubah form agar pilihan kota bergantung provinsi.
3. Izinkan Marketing mengelola jadwal dan Inspector per aktivitas. Simpan tanggal secara eksplisit, jadikan waktu mulai opsional, dan hilangkan ketergantungan pada end time.
4. Batasi pembuatan Booking Admin Kantor pada frontend dan backend tanpa menghapus hak proses yang lain.
5. Perbarui istilah yang tampil kepada pengguna, tes terarah, serta laporan hasil dan rollback. Tidak mengubah tabel/kolom API yang sudah dipakai bila tidak diperlukan.

## Batas audit

Tidak ada koneksi ke produksi, pengiriman notifikasi nyata, perubahan data historis, atau deployment. Laporan ini adalah temuan source code dan bukan bukti bahwa database produksi menjalankan versi yang sama.

## Status setelah implementasi

| Area | Status | Perubahan pada source code |
|---|---|---|
| Istilah | PASS | Label navigasi, halaman Booking, dashboard, notifikasi, pencarian, BAP/LHPP, dan beberapa PDF/DOCX memakai Booking. PO/SPK tetap dipakai hanya sebagai jenis dokumen. |
| Form Booking | PASS | Form Marketing hanya menawarkan sumber `Dari PO/SPK` atau `Non PO`; nomor PO/SPK wajib untuk sumber dokumen dan opsional untuk Non PO. Jenis Pemeriksaan menjadi satu-satunya pilihan layanan: Pertama, Berkala, atau Khusus. Masa berlaku tidak diminta. |
| Masa berlaku | PASS | Pembuatan Booking tidak lagi mengisi tanggal berlaku otomatis. Kolom dan nilai historis tetap dipertahankan; form operasional Marketing tidak menampilkan pengeditan masa berlaku. |
| Wilayah klien | PASS lokal | Migrasi aditif menambahkan master 38 provinsi/514 kabupaten-kota, ID wilayah dan foreign key komposit. Migrasi 052/053 telah diterapkan pada database lokal dan test; query master mengembalikan seluruh wilayah. Dropdown kota bergantung provinsi dan mengosongkan kota saat provinsi berubah. |
| Jadwal | PASS: source code dan tes integrasi lokal | Marketing memiliki kalender bulanan berbasis jadwal aktivitas; memilih event membuka detail Booking langsung ke aktivitas terkait. Detail Booking menyediakan aksi jadwal dan riwayat pada halaman Unit & Dokumen, tanpa berpindah tab. Marketing mengisi tanggal wajib dan jam mulai opsional; Admin Kantor hanya memantau. Tes integrasi API lulus dan tes UI menguji klik kalender serta aksi detail. |
| Otorisasi Booking | PASS source code | Frontend tidak menampilkan Buat Booking kepada Admin Kantor; `POST /orders` mengizinkan Admin Sistem dan Marketing, bukan Admin Kantor. Hak Admin Kantor lainnya tetap tersedia. |
| Konflik jadwal | PASS source code | Pemeriksaan konflik mempertahankan perbandingan waktu untuk jadwal yang memiliki rentang; jadwal baru tanpa durasi divalidasi berdasarkan tanggal/waktu yang tersedia, tanpa menyimpulkan durasi buatan. |
| Database dan operasi | PASS lokal; NOT TESTED produksi | Migrasi 049-053 diterapkan pada database lokal development dan test. Tidak ada perubahan data produksi atau deployment. |
| UAT end-to-end lintas role | NOT TESTED | Tes integrasi lokal memakai data sintetis lulus untuk alur terarah; verifikasi manual/browser serta Admin queue, preview/download, spesialis, dan distribusi tetap diperlukan pada staging. |

### Komponen implementasi utama

- Migrasi aditif dan data wilayah: [052_booking_regions_scheduling.sql](../../backend/migrations/052_booking_regions_scheduling.sql), [053_booking_source_inspection_type.sql](../../backend/migrations/053_booking_source_inspection_type.sql), serta [REGION_DATA_LICENSE.txt](../../backend/migrations/REGION_DATA_LICENSE.txt).
- Form wilayah: [IndonesianRegionFields.jsx](../../frontend/src/features/clients/components/IndonesianRegionFields.jsx).
- Form dan otorisasi Booking: [OrdersPage.jsx](../../frontend/src/features/orders/OrdersPage.jsx), [useOrderManagement.js](../../frontend/src/features/orders/hooks/useOrderManagement.js), [routes.js](../../backend/src/modules/orders/routes.js).
- Penjadwalan per unit/aktivitas: [InspectionActivitiesSection.jsx](../../frontend/src/features/orders/components/InspectionActivitiesSection.jsx) dan [inspection-activities.js](../../backend/src/services/inspection-activities.js).

### Deploy dan rollback aman

1. Ambil backup/snapshot sesuai prosedur operasional dan jalankan migrasi 052-053 pada staging yang memiliki salinan data terkontrol.
2. Verifikasi jumlah 38 provinsi/514 kabupaten-kota, foreign key wilayah, nilai historis Booking, dan akses region API sebelum deploy aplikasi.
3. Deploy backend dan frontend yang kompatibel dengan skema baru; jalankan tes smoke untuk pembuatan Booking, wilayah, jadwal aktivitas, serta akses Admin Kantor.
4. Promosikan ke produksi hanya setelah staging/UAT lulus dan mendapat persetujuan operasional. Laporan ini tidak mengotorisasi perubahan produksi.
5. Untuk rollback aplikasi, kembalikan versi aplikasi sebelumnya dan biarkan kolom/tabel aditif tetap ada. Jangan menghapus tabel/kolom/data wilayah setelah ada penulisan; penghapusan skema memerlukan migrasi balik terpisah yang ditinjau dan backup terverifikasi.
