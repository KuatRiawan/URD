# Log remediasi lokal · 15 Desember 2026

## Kandidat Tahap 2 · 16 Desember 2026

- Migrasi 047 menambah penanda pemeriksaan Suket dan memungkinkan antrean memiliki tanggal kirim kosong. Migrasi 048 menambah view antrean aktif. Commit lanjutan membawa migrasi 049 untuk langganan Web Push.
- Penyelesaian PO memakai kelengkapan dokumen pada semua aktivitas aktif per unit. Dashboard, daftar PO dan validasi penutupan manual memakai kriteria tersebut. BAST menggabungkan seluruh LHPP sah per unit.
- Word dan PDF bawaan memakai sumber lampiran SKP contoh per bidang. Nomor PO, Item No dan nomor LHPP dipisahkan. Berkas yang telah disahkan diunduh dari sumber aslinya dengan pemeriksaan hash.
- Simulasi backup terenkripsi membuktikan pemulihan DB dan storage bersama. Siapkan backup versi produksi yang telah diverifikasi sebelum rilis. Jika ada kegagalan setelah migrasi, hentikan penulisan dan nilai kompatibilitas skema sebelum rollback aplikasi. Pemulihan penuh ke snapshot dapat menghilangkan transaksi setelah waktu backup.
- Persetujuan rilis tetap mengikuti mandat audit. Validasi kandidat di staging dengan Docker dan PostgreSQL 16, periksa konfigurasi gateway, jalankan uji penerimaan dokumen, lalu bandingkan kedua domain dan endpoint kesiapan setelah rilis.

Catatan berikut menyimpan lingkup perbaikan audit awal.

Cabang codex/urd-operational-audit, dasar 9b4d3b6102d48b1c7576b5744394d4cdf304f36f. Cabang dibuat selama audit setelah koreksi awal lokal, mempertahankan perubahan working tree. Tidak ada push, deploy, migrasi atau perubahan layanan produksi.

## SAFE · perubahan lokal

|Berkas relatif terhadap backend/src|Perubahan dan alasan|Verifikasi|
|---|---|---|
|services/lhpp-status.js, modules/lhpp/routes.js|Status disahkan mencakup antrean dan proses distribusi serta arsip FINAL/TERBIT. Hentikan finalisasi langsung, cek penugasan dan masa kompetensi, kunci transaksi, simpan sumber, hash, snapshot, nomor dan histori. Validasi format, akses edit, tanggal kirim dan retry per tujuan.|E2–E5|
|modules/verify/routes.js, modules/suket/routes.js|Dokumen AK3 dapat diverifikasi. Tolak Suket yang mereferensikan draf.|E2|
|modules/dashboard-files.js, modules/distributions/routes.js|Samakan hitungan terbit dan pilihan dokumen. Serialisasi akses dokumen pada pembuatan distribusi. Uji konkurensi khusus antrean generik masih diperlukan.|E2/E4, PARTIAL|
|modules/inspections/routes.js|Satu fungsi menulis Data Umum dan tanggal WIB. Perluas penguncian foto, perubahan kategori dan pembukaan ulang. Cegah penurunan status sah saat upsert.|E2/E3|
|modules/bap/routes.js|Batasi akses unit, cek seluruh inspeksi untuk pasangan PO dan objek, hubungkan Suket lewat LHPP. Tolak reopen berulang dan sinkronkan PO sesudah aktivitas BAP berubah.|E1/E3/E5|
|modules/orders/routes.js, services/workflow.js|Pakai status sah untuk BAST dan pembatalan. Periksa aktivitas aktif pada daftar, detail serta penutupan manual/otomatis. Kunci PO saat agregasi, kosongkan completed_at saat status otomatis keluar dari selesai.|E1. Uji paralel lintas unit belum tuntas.|
|tests/approve-lhpp.js, tests/api.test.js, tests/uat-e2e.test.js, tests/admin-kantor-v2-workflow.test.js, tests/dynamic-lhpp-engine.test.js|Ganti asumsi finalisasi Admin dengan skenario unggah, review dan pengesahan melalui API. Periksa audit LHPP_AK3_APPROVE, BAP tunggal dan snapshot. Tambahkan validasi tanggal.|E1–E3|
|tests/document-ownership.test.js, tests/lhpp-workflow-and-monitoring.test.js|Kasus lintas Inspector, file rusak, dokumen Word aktual, Suket prematur, perubahan pascapengesahan, isi BAP, hash dan pengiriman paralel.|E2–E5|
|tests/inspection-activities-workflow.test.js, tests/independent-bap-and-lhpp-redesign.test.js|Cegah penutupan PO prematur dan pastikan BAP mandiri masih bisa dibuka untuk revisi.|E1/E3|

Di frontend/src/features/lhpp, LhppPage.jsx menghapus handler finalisasi lama. components/LhppDetailModal.jsx membatasi unggah ke penyusun, menerima DOCX/PDF dan mengarahkan peninjau ke sumber unggahan. components/LhppTable.jsx menyesuaikan akses berkas. Build dan tes komponen lulus. Uji klik lengkap lintas peran masih diperlukan.

## REVIEW REQUIRED

1. Tinjau perubahan terhadap commit produksi, khususnya perbedaan sebelum patch pada rute, service worker dan backup. Buat kandidat dari basis rilis yang disetujui. Jangan mengirim seluruh branch secara otomatis.
2. Pemilik proses menyelesaikan URD-10 sampai URD-12. Periksa juga kesesuaian nomor LHPP di file yang sudah disunting sebelum kode resmi dialokasikan. Revisi ditandatangani tidak boleh dimodifikasi diam-diam.
3. QA menjalankan E1–E5 di staging dengan PostgreSQL 16, perangkat lapangan dan profil bersih. Sertakan dokumen lama, dashboard, pembukaan ulang, antrean distribusi, kegagalan jaringan, upload besar, pergantian Inspector dan dua aktivitas per unit. Catat selisih dan lakukan uji ulang.
4. Tidak ada migrasi dalam patch. Sebelum aktivasi, hitung arsip tanpa hash, tanggal aktual kosong, BAP terkait inspeksi lain, duplikasi antrean dan PO selesai dengan aktivitas aktif. Tindakan perbaikan data memerlukan rancangan tersendiri.

## PRODUCTION APPROVAL REQUIRED

Persetujuan pemilik proses dan operator VPS diperlukan sebelum rilis. Simpan manifest, tag dan image FE/BE yang aktif. Buat backup DB serta storage yang konsisten dan uji restore terisolasi. Hentikan rilis jika backup gagal, data menyimpang atau UAT kritis gagal. Rilis FE/BE sebagai pasangan melalui proses resmi. Jalankan GET health, ready, login dan aset di kedua domain tanpa membuat transaksi. Periksa versi cache, log 5xx, penolakan akses, pool dan pekerjaan terjadwal setelah rilis.

Jika muncul dokumen salah, akses lintas unit, perubahan status tak sah atau kegagalan API, hentikan pemakaian alur terdampak melalui operator. Catat waktu dan transaksi terakhir. Kembalikan pasangan image sebelumnya hanya setelah memastikan kompatibilitas status dan data baru. Versi lama memiliki risiko finalisasi langsung sehingga akses tersebut harus tetap dibatasi secara operasional. Jangan timpa DB atau storage dengan backup. Rekonsiliasi transaksi pascarilis sebelum membuka kembali layanan.
