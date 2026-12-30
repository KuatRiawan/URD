# Audit independen URD · 30 Desember 2026

**Cakupan** — Branch `audit/independent-urd-20261230-1223`, HEAD `cdd3c56` beserta perubahan lokal yang sudah ada saat mulai. Pemeriksaan baru memakai kode, konfigurasi, PostgreSQL sementara dan aplikasi yang dijalankan lokal. Tidak memakai hasil laporan lain. Tidak ada operasi ke produksi.

Inventaris pola berkas menemukan 200 sumber JS/JSX frontend dan 69 backend di luar berkas tes, serta 240 deklarasi handler Express. Ini inventaris statis, bukan hitungan endpoint yang masing-masing sudah diuji. Panduan berasal dari skill proyek, koleksi lokal dan panduan React dari Antigravity Awesome Skills revisi 450a8a9. Anti-Slop tidak ditemukan.

## Temuan terverifikasi

| ID dan risiko | Bukti, dampak dan tindakan | Verifikasi |
| --- | --- | --- |
| A1 High | Pada error 500, URL lengkap dari portal termasuk token dan kueri diteruskan ke logger dan detail peringatan. Akses proxy dan server frontend juga memakai format standar. Path aplikasi sekarang disaring, format akses Nginx hanya menyimpan waktu, metode, status, ukuran dan durasi. | Reproduksi gagal sebelum perbaikan lalu lulus. Konfigurasi Nginx baru diperiksa secara statis. Perlu verifikasi runtime dan retensi log lama. |
| A2 High | Empat suite mengeksekusi TRUNCATE. Tidak ada pemeriksaan nama basis data di awal Vitest. Pengaman baru menolak nama di luar pola khusus tes sebelum suite dimuat. | Database contoh tanpa akhiran tes ditolak. Suite lulus di basis data berakhiran _test. Tetap pisahkan akun dan server. |
| A3 High | Skrip pemulihan mencocokkan semua kombinasi kolom FK. Dua pasangan provinsi dan kabupaten sah dilaporkan sebagai empat referensi yatim sehingga pemulihan dapat ditolak secara keliru. | SQL memeriksa pasangan berdasarkan posisi. Uji pasangan silang mendeteksi satu pelanggaran. Dua pemulihan ulang menghasilkan nol. |
| A4 Medium | Mode pengembangan menerima semua nama host Vite dan origin yang sekadar mengandung teks ngrok. | Origin sintetis yang tidak terdaftar semula diterima, sekarang 403. Loopback masih 200. Akses jarak jauh harus diizinkan secara eksplisit. |
| A5 Medium | Konteks Docker dari root tidak menyaring data lokal. COPY frontend dapat menimpa dependensi hasil npm ci dengan berkas mesin pengembang. | Tambah pengecualian dan tes konfigurasi. Image staging berhasil dibuat dan higienis (tanpa `.git`, `.local`, `.env`). |
| A6 Low | Tes metrik mengandalkan kata sandi seed tetap. Tes QR objek mengharuskan port 5173. | Gunakan dua akun uji sementara dengan login nyata dan cek alamat QR terhadap konfigurasi. Tidak mengubah format QR. |
| A7 High (P0 Build) | Regresi dari A5: `.dockerignore` memakai pola `**/storage` yang ikut membuang `backend/src/storage/file-storage.js` dari konteks build Docker, menyebabkan `urd-backend` crash-loop dengan `ERR_MODULE_NOT_FOUND`. | Ganti `**/storage` menjadi `storage` dan `backend/storage` di `.dockerignore`, tambah asersi negatif di `backend/src/tests/independent-controls.test.js`, lalu rebuild & verifikasi seluruh stack Docker sehat. |

## Alur dan kewenangan

- Marketing membuat Booking, membuat aktivitas per unit dan menugaskan Inspector. Tes API memeriksa akses pekerjaan, foto, tanda tangan, BAP dan LHPP, pengembalian revisi, QC, pengesahan dan distribusi. Jalur aktivitas Marketing diuji terpisah dari rute jadwal lama yang dibatasi untuk Admin Sistem.
- Pengesahan memerlukan penugasan, QC disetujui, kategori yang sesuai, akun aktif dan SKP berlaku menurut kalender Jakarta. Inspector dan Manager yang memenuhi syarat dapat mengesahkan. Tidak ada persetujuan Manager kedua. Tes negatif mencakup SKP tidak aktif, kedaluwarsa, salah kategori, tidak ditugaskan, versi usang dan pengesahan ganda.
- BAP per unit dan struktur LHPP delapan bab dipertahankan. Tidak ada perubahan isi dokumen resmi atau status basis data pada batch audit ini.
- **DECISION REQUIRED** — Ringkasan PO menghitung kelengkapan dokumen, sedangkan penutupan unit memperhitungkan distribusi. Konfirmasi apakah label selesai tingkat PO harus menunggu distribusi seluruh unit. Pertahankan aturan sekarang sampai diputuskan. Konfirmasi juga kebutuhan rute jadwal lama sebelum menonaktifkannya.

## Batas bukti

Pengujian mendukung UAT lokal terisolasi. Tidak membuktikan seluruh akses per objek, seluruh dialog, semua kondisi offline, ketahanan beban produksi atau keamanan komponen eksternal. Belum ada bukti penyalahgunaan token. Jangan menganggap perubahan log membersihkan riwayat lama. Risiko rilis dan pengujian tersisa tercantum di checklist.
