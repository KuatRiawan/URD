# Analisis Akar Masalah Alur LHPP Inspector → Admin

## Ringkasan

**Akar masalah source code: PASS (teridentifikasi). Reproduksi pada runtime/database: BLOCKED.**

LHPP memiliki dua endpoint submit Inspector yang masih aktif dan menulis status yang berbeda:

- `POST /lhpp/:id/submit-finalization` mengubah status ke `SIAP_PREVIEW`.
- `POST /lhpp/:id/submit-to-admin` mengubah status ke `MENUNGGU_REVIEW_ADMIN`, mencatat waktu/pengirim, membuat riwayat, dan memberi notifikasi Admin.

Alur Admin baru (`admin-review`) hanya menerima `MENUNGGU_REVIEW_ADMIN`. Submenu incoming Admin memfilter status itu secara tepat. Maka laporan yang dikirim melalui endpoint lama tidak masuk ke antrean status baru dan tidak bisa diproses melalui QC baru. Ini menjelaskan tiga gejala sebagai satu ketidaksamaan state machine, bukan tiga bug terpisah.

## Bukti dan rantai dampak

1. Inspector kini mengirim dari tombol “Kirim ke Review Admin” melalui handler frontend `handleSubmitToAdmin` ke `/lhpp/:id/submit-to-admin` ([LhppDetailModal.jsx](../../frontend/src/features/lhpp/components/LhppDetailModal.jsx), [LhppPage.jsx](../../frontend/src/features/lhpp/LhppPage.jsx)).
2. Endpoint lama `/submit-finalization` tetap aktif dan menyimpan `SIAP_PREVIEW` ([routes.js](../../backend/src/modules/lhpp/routes.js)).
3. Endpoint Admin QC mengharuskan `MENUNGGU_REVIEW_ADMIN`, sedangkan menu incoming menggunakan filter `MENUNGGU_REVIEW_ADMIN` ([routes.js](../../backend/src/modules/lhpp/routes.js), [navConfig.js](../../frontend/src/components/layout/navConfig.js)).
4. Kedua endpoint masih tercermin pada tes lama/baru dengan asumsi status yang berbeda ([lhpp-8chapter-workflow.test.js](../../backend/src/tests/lhpp-8chapter-workflow.test.js), [lhpp-workflow-and-monitoring.test.js](../../backend/src/tests/lhpp-workflow-and-monitoring.test.js)).
5. Penyimpanan status dan riwayat pada endpoint baru berada di satu transaksi dengan penguncian baris, sehingga pengiriman duplikat setelah status berubah ditolak. Dokumen upload disimpan lebih dahulu melalui endpoint dokumen; submit memerlukan `source_file_id`. Perlu tes integrasi untuk membuktikan file tersedia saat Admin mengunduh.

## Dampak

- Inspector dapat menerima error / merasa pengiriman selesai tanpa masuk antrean Admin yang sedang dipakai.
- Admin tidak melihat laporan pada filter incoming dan aksi QC menolak status legacy.
- Laporan tetap terhubung melalui `inspections` ke Booking dan unit; penyebab utamanya bukan foreign key yang salah pada query antrean.
- Revisi Admin dan Ahli K3 Spesialis sudah memiliki jalur catatan, aktor, timestamp, histori, dan notifikasi menuju Inspector. Perlu verifikasi integrasi end-to-end.
- `authorizeAk3Approval` saat ini juga memberi role Pimpinan/Manager mutasi teknis LHPP jika ditunjuk. Ini bertentangan dengan kewenangan produk yang meminta Manager monitoring saja dan harus dibatasi.

## Perbaikan yang diterapkan pada source code

1. Kedua endpoint submit Inspector yang masih dipakai mengubah laporan ke `MENUNGGU_REVIEW_ADMIN`; endpoint lama tidak lagi mengirim laporan ke status yang berbeda.
2. Endpoint incoming dan QC Admin menerima status kanonis serta laporan legacy `SIAP_PREVIEW`, sehingga data lama tidak perlu diubah massal.
3. Submit mengunci baris laporan, mewajibkan tanggal pemeriksaan dan `source_file_id`, lalu menyimpan status, versi, aktor, waktu, histori, sinkronisasi unit, notifikasi dan audit dalam satu transaksi. Submit berulang terhadap status yang sudah berubah ditolak.
4. Submit hanya diizinkan untuk `AHLI_K3` / `INSPECTOR` yang merupakan Inspector penyusun. Akses Admin Sistem untuk mengirim laporan milik orang lain dihapus.
5. Catatan revisi Admin maupun Ahli K3 Spesialis dikirim ke Inspector penyusun; histori menyimpan aktor, waktu, catatan dan snapshot. Ahli K3 yang memiliki kompetensi sesuai bidang melakukan validasi teknis; Manager/Pimpinan tidak memperoleh kewenangan teknis.
6. Setelah Ahli K3 menyelesaikan validasi, laporan kembali ke Admin untuk finalisasi dan distribusi.

## Status verifikasi setelah perbaikan

| Pemeriksaan | Status |
|---|---|
| Konsistensi status dua endpoint submit dan filter incoming Admin | PASS, inspeksi source code |
| Validasi kepemilikan Inspector, tanggal pemeriksaan, dan berkas sebelum submit | PASS, inspeksi source code |
| Transaksi, penguncian baris, histori, dan pencegahan submit ulang | PASS, inspeksi source code |
| Jalur revisi Admin/Ahli K3 kembali ke Inspector dan peran teknis | PASS, inspeksi source code |
| Unduh/preview dokumen, pengiriman file, notifikasi aktual, dan hak akses IDOR saat runtime | BLOCKED, PostgreSQL lokal tidak tersedia |
| Tes integrasi lintas status, file dan peran | BLOCKED, PostgreSQL lokal tidak tersedia |
| UAT produksi | NOT TESTED; tidak ada akses atau perubahan produksi |

Perbaikan tidak memigrasikan status legacy secara massal. Laporan `SIAP_PREVIEW` tetap dapat diterima pada antrean/QC Admin, sehingga transisi terjadi saat laporan diproses Admin. Lihat [BOOKING_LHPP_TEST_EVIDENCE.md](./BOOKING_LHPP_TEST_EVIDENCE.md) untuk hasil perintah tes dan skenario yang belum dapat dijalankan.

## Verifikasi awal

| Pemeriksaan | Status |
|---|---|
| Telusuri UI Inspector hingga endpoint | PASS, inspeksi source code |
| Telusuri endpoint submit ke status, relasi dan histori | PASS, inspeksi source code |
| Telusuri filter/menu incoming Admin dan status QC | PASS, inspeksi source code |
| Jalankan tes integrasi terhadap PostgreSQL lokal | BLOCKED, PostgreSQL lokal tidak berjalan pada awal audit |
| Jalankan pengiriman/unduh pada aplikasi produksi | NOT TESTED; tidak mengakses atau mengubah produksi |
