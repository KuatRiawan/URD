# Audit lokal URD — status unit dan referensi Booking

**Ruang lingkup** — Branch `main`, 22 berkas pada perubahan `050b42f..cdd3c56`. Saat pemeriksaan dimulai, Git tidak menunjukkan perubahan tambahan. Perbaikan audit tersimpan di direktori kerja. Tidak ada commit, push, deploy, akses produksi, atau perubahan pada basis data kerja pengguna.

## Temuan dan perbaikan

| Risiko | Bukti sebelum perbaikan dan dampak | Perbaikan lokal |
| --- | --- | --- |
| Tinggi | POST Suket terbit dan terkirim tanpa LHPP mengubah unit TERJADWAL menjadi SELESAI. Seleksi berdasarkan waktu pembaruan alat bisa menutup Booking perpanjangan. | Hapus pemilihan Booking terbaru. Suket mandiri tetap dapat dicatat. Hanya relasi LHPP → inspeksi → Booking dan alat yang sesuai boleh menyelesaikan unit. |
| Tinggi | Migrasi 065 menutup unit pada tiga percobaan terpisah dengan Booking batal, aktivitas batal, atau aktivitas kedua tanpa LHPP. Jalur aplikasi juga belum memeriksa kelengkapan seluruh aktivitas. | Satukan pemeriksaan distribusi LHPP dan Suket di `delivered-unit.js`. Kunci unit dan Booking dalam transaksi, lewati pembatalan dan unit selesai, pastikan BAP final dan seluruh aktivitas aktif memiliki LHPP terbit. Setiap LHPP terbit aktif harus selesai distribusi atau memiliki Suket terbit yang dikirim atau diterima klien. Terapkan pemeriksaan serupa pada 065 untuk status yang memang menjadi sasaran migrasi. |
| Sedang | PO 120 karakter membuat teks BAP melampaui kotak sebesar 630 piksel pada layar 360 piksel. Referensi di beberapa ringkasan juga dipotong. | Nomor dapat turun baris di Booking, BAP, inspeksi, monitoring LHPP, Suket dan sertifikat. Ringkasan detail Booking menampilkan PO dan nomor internal secara lengkap. |
| Sedang | Dalam PDF BAST, koordinat nomor Booking terakhir melewati awal paragraf pembuka saat PO panjang. | Hitung tinggi area referensi dan baris bundel kosong dengan ukuran teks aktual. Tes membaca koordinat dari PDF hasil generator. |
| Rendah | Tes nomor BAP mengharuskan XI walaupun pola migrasi 020 memakai MM. Pembersihan data uji kedua juga memakai ID Booking pertama. | Bandingkan nomor lengkap dengan pola tersimpan, termasuk token bulan. Perbaiki ID serta urutan pembersihan data sintetis. Format resmi penomoran tetap. |

## Cakupan teknis

- Backend mencakup migrasi 065, antrean dashboard, rute Suket, sinkronisasi distribusi, generator surat tugas dan BAST, utilitas referensi serta tes regresi. Pemeriksaan memakai otorisasi rute dan koneksi transaksi yang ada. Tidak ada perubahan skema, kontrak API, hak akses, nomor historis, atau perhitungan kemajuan tingkat PO.
- Frontend mencakup halaman BAP, detail, tabel, pemilihan dan tanda tangan massal, inspeksi, monitoring LHPP, tabel dan detail Booking, monitoring sertifikat, modal dan tabel Suket serta utilitas dan tes format.
- Uji integrasi memakai Supertest dan PostgreSQL sementara dengan data sintetis. Kasus migrasi memakai transaksi yang dibatalkan setelah setiap kasus. Pengujian membandingkan hasil layanan dengan migrasi dari kondisi awal yang sama dan menjalankan SQL dua kali.
- Status unit dan ringkasan PO memiliki arti berbeda. Ringkasan PO tetap memakai aturan kelengkapan dokumen yang sudah ada. Suket tanpa relasi LHPP membutuhkan pencocokan manual jika hendak dipakai untuk menutup pekerjaan.

## Verifikasi

| Pemeriksaan | Hasil |
| --- | --- |
| Backend lengkap | PASS 441 dari 441 tes dalam 45 berkas pada basis data baru setelah perbaikan. Putaran awal gagal satu tes karena pola BAP numerik. |
| Frontend lengkap | PASS 194 dari 194 tes dalam 52 berkas. |
| Lint FE dan BE serta git diff --check | PASS. |
| Regresi terarah backend | PASS 47 tes dalam 3 berkas. Termasuk 14 kasus distribusi, migrasi, Suket, penolakan akses dan bukti penerimaan. Angka tes terarah tidak dijumlahkan dengan suite penuh. |
| Format FE dan BE | PASS 64 pasangan masukan. Mencakup nilai kosong, spasi, perbedaan kapitalisasi, nomor internal dan PO 120 karakter. |
| Chrome melalui Playwright | PASS untuk lebar halaman dan referensi pada tabel Booking, BAP, alur Suket, monitoring LHPP dan sertifikat dengan data sintetis. Enam ukuran 360×800, 390×844, 430×932, 768×1024, 1366×768 dan 1440×900 dalam mode terang dan gelap. Selisih lebar sesudah perbaikan 0 piksel. Uji komponen terisolasi dengan respons monitoring simulasi. |
| Build frontend | PASS. Vite memperingatkan ukuran aset di atas 500 kB, termasuk PDF.js. |
| Pemeriksaan historis | PASS untuk eksekusi SQL dengan transaksi hanya-baca pada basis data sintetis. Data produksi NOT RUN. |
| Uji browser menyeluruh lintas peran, seluruh dialog, konkurensi pengiriman nyata dan pemulihan cadangan produksi | NOT RUN. |

## Perlindungan data lama

Migrasi mencatat nama berkas di `schema_migrations`. Jika 065 sudah pernah diterapkan, versi yang direvisi tidak berjalan ulang otomatis. Jangan menghapus catatan migrasi atau membuka kembali unit secara massal. Sebelum rilis, periksa riwayat migrasi dan cadangan, lalu jalankan [pemeriksaan hanya-baca](CHECK_065_READ_ONLY.sql) pada salinan data yang berwenang. Cocokkan setiap kandidat dengan riwayat distribusi dan arsip fisik. Hasil kueri hanya menunjukkan ketidaksesuaian dengan kriteria saat ini, bukan bukti bahwa migrasi penyebabnya. Status lama yang benar tidak dapat disimpulkan dari tanggal pembaruan.

## Kesimpulan

Perbaikan lolos pengujian lokal di atas. Kesiapan produksi belum dinilai. Periksa riwayat migrasi dan lakukan simulasi lintas peran dari Booking sampai distribusi di lingkungan uji sebelum rilis.
