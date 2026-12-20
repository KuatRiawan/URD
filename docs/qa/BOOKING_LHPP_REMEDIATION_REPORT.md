# Laporan Remediasi Booking dan Alur LHPP

## Ringkasan status

**Implementasi source code dan tes workflow terarah: PASS. Migrasi database lokal: PASS. UAT staging/produksi lintas role: NOT TESTED.** Migrasi aditif sudah diterapkan pada database development dan test lokal. Suite integrasi aktivitas Booking, penjadwalan, BAP, serta submit/revisi LHPP lulus 12/12; temuan SQL `UNION` yang menghambat assignment Marketing telah diperbaiki. Tidak ada perubahan pada database produksi dan tidak ada deployment.

Audit awal dan akar masalah tercatat di [BOOKING_WORKFLOW_AUDIT.md](./BOOKING_WORKFLOW_AUDIT.md) dan [LHPP_WORKFLOW_ROOT_CAUSE.md](./LHPP_WORKFLOW_ROOT_CAUSE.md).

## Remediasi yang diterapkan

| Area | Bukti/perubahan | Dampak proses | Status verifikasi |
|---|---|---|---|
| Terminologi Booking | Label UI, pencarian, antrean, notifikasi dan keluaran PDF/DOCX diperbarui; identifier internal tetap kompatibel. | Pengguna melihat Booking; PO/SPK hanya mengidentifikasi sumber dokumen. | PASS source code; PASS build. |
| Form Booking | Pilihan sumber disederhanakan menjadi `Dari PO/SPK` atau `Non PO`; nomor PO/SPK wajib untuk sumber dokumen dan opsional untuk Non PO. Jenis Pemeriksaan (Pertama, Berkala, Khusus) menjadi satu pilihan layanan; `service_type` diturunkan untuk kompatibilitas data. Saluran Permohonan dihapus dari form. | Non PO menyimpan `po_number` sebagai NULL tanpa nomor dummy; data lama PO/SPK tetap terbaca. Tidak perlu mengisi masa berlaku. | PASS: frontend/API tests dan migrasi lokal. |
| Klien dan wilayah | Migrasi menambah 38 provinsi/514 kabupaten-kota; relasi wilayah memiliki foreign key komposit. Dropdown kota bergantung provinsi, dan pergantian provinsi mengosongkan kota lama. | Mengurangi salah pasangan provinsi/kota dan menyimpan ID konsisten sambil mempertahankan teks data historis. | PASS: migrasi lokal; query mengembalikan 38 provinsi/514 kota-kabupaten; tes komponen PASS. |
| Jadwal dan penugasan | Marketing memiliki Kalender Jadwal Inspeksi. Klik event menuju detail Booking dan aktivitas terpilih; di detail, tombol Jadwalkan Inspeksi dan Riwayat Jadwal tersedia tanpa tab terpisah. | Unit/aktivitas berbeda tidak saling menimpa; kalender memuat agenda aktivitas per unit. Admin Kantor hanya memantau; backend menolak perubahan jadwal/penugasan. | PASS: tes UI role 7/7 dan suite backend workflow 12/12. |
| Hak Booking | Tombol dan route create tidak tersedia bagi Admin Kantor; endpoint membuat Booking mengizinkan Marketing dan Admin Sistem. Hak Admin Kantor untuk membaca/mengelola data operasional lain tetap dipertahankan. | Mencegah Admin Kantor membuat Booking melalui API maupun UI. | PASS source code; tes API BLOCKED. |
| Submit LHPP ke Admin | Endpoint mengharuskan tanggal pemeriksaan dan file, kemudian mengubah status ke `MENUNGGU_REVIEW_ADMIN` dan mencatat versi/riwayat. Tes integrasi mencakup file PDF sintetis, pengembalian Admin, koreksi dan submit ulang Inspector. | Menjaga laporan tetap terkait Inspector dan mencegah submit tanpa dokumen; antrean Admin seharusnya menerima status tersebut. Query antrean, preview/download dan notifikasi belum diverifikasi melalui E2E. | PASS: skenario submit/revisi terarah. Penerimaan antrean dan distribusi masih NOT TESTED. |
| QC, revisi dan finalisasi | Catatan revisi Admin/Ahli K3 kembali ke Inspector penyusun dan tersimpan dalam riwayat; keputusan teknis dibatasi ke Ahli K3 berkompeten. Manager/Pimpinan tidak diberi aksi teknis LHPP. Setelah validasi Ahli K3, laporan kembali ke Admin untuk finalisasi/distribusi. | Menjaga pemilik laporan, alasan revisi, aktor dan riwayat tanpa menambah tahap teknis Manager. | PASS source code; E2E BLOCKED. |

## Komponen dan perubahan data

- Migrasi aditif: [052_booking_regions_scheduling.sql](../../backend/migrations/052_booking_regions_scheduling.sql) dan [053_booking_source_inspection_type.sql](../../backend/migrations/053_booking_source_inspection_type.sql).
- Lisensi dataset wilayah: [REGION_DATA_LICENSE.txt](../../backend/migrations/REGION_DATA_LICENSE.txt).
- Form wilayah: [IndonesianRegionFields.jsx](../../frontend/src/features/clients/components/IndonesianRegionFields.jsx).
- Form Booking dan jadwal aktivitas: [OrdersPage.jsx](../../frontend/src/features/orders/OrdersPage.jsx), [InspectionActivitiesSection.jsx](../../frontend/src/features/orders/components/InspectionActivitiesSection.jsx), dan [orders/routes.js](../../backend/src/modules/orders/routes.js).
- Workflow submit/QC LHPP: [lhpp/routes.js](../../backend/src/modules/lhpp/routes.js) dan [LhppDetailModal.jsx](../../frontend/src/features/lhpp/components/LhppDetailModal.jsx).

Skema baru hanya menambah tabel, kolom, indeks dan constraint. Nilai PO, jadwal lama, serta status LHPP historis tidak dihapus atau dimigrasikan massal.

## Sisa pekerjaan dan risiko

1. **BLOCKED:** Jalankan migrasi 052-053 pada staging sebelum deployment; migrasi hanya sudah diterapkan pada database lokal development dan test.
2. **BLOCKED:** Verifikasi upload, penyimpanan, preview, download LHPP, rollback transaksi, notifikasi dan akses IDOR saat runtime.
3. **NOT TESTED:** UAT lintas peran dari Marketing membuat Booking sampai Admin menyelesaikan distribusi.
4. **NOT TESTED:** Validasi operasional nama wilayah terbaru terhadap master referensi resmi dan perilaku data historis produksi.
5. Tidak ada produksi yang diakses, tidak ada pesan klien yang dikirim, dan tidak ada deployment.

## Deploy dan rollback

1. Di staging, backup database, jalankan migrasi 052-053, lalu pastikan jumlah master wilayah 38/514, constraint pasangan wilayah, nilai historis dan query aplikasi valid.
2. Deploy backend dan frontend yang memakai kolom/tabel baru; jalankan tes otomatis dan UAT sintetis yang tercantum di [BOOKING_LHPP_TEST_EVIDENCE.md](./BOOKING_LHPP_TEST_EVIDENCE.md).
3. Promosikan ke produksi hanya setelah staging lulus dan pemilik proses menyetujui. Perubahan ini tidak mengotorisasi deployment atau migrasi produksi.
4. Rollback aplikasi dilakukan dengan kembali ke versi aplikasi sebelumnya sambil mempertahankan skema aditif. Jangan drop tabel/kolom wilayah atau Booking; bila penghapusan skema benar-benar diperlukan, buat migrasi balik terpisah setelah menilai data baru dan dependensi.
