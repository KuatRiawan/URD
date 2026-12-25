# Verifikasi 21 butir UI/UX dan OpenWA

PT Upaya Riksa Daya · 23 dan 25 Desember 2026 WIB · Chrome 159 di macOS · data sintetis lokal

**Layak untuk uji penerimaan internal dengan catatan.** Dari 21 butir terbuka, 18 lulus pada sampel dan tiga menunggu bukti lapangan. [Checklist](checklist.md) kini mencatat 131 PASS dan 3 NOT TESTED dari 134 kriteria. Tidak ada FAIL atau N/A pada cakupan tersebut. Verifikasi produksi dan penerimaan pengguna belum dilakukan.

## Bukti per kelompok

| Butir | Hasil | Bukti dan cakupan |
|---|---|---|
| C2, C3, C5, C10 | PASS | Pemeriksaan visual dasbor, daftar, pengaturan, tombol ikon dan dialog. Keterangan panjang diringkas, tautan Detail terlihat, tombol sandi diberi nama. Pada sampel halaman utama tidak ditemukan lagi judul atau paragraf di atas 150 karakter. Angka ini hanya penyaring pemeriksaan manual. |
| D7, D9 | PASS | Tujuan utama menu desktop dan ponsel unik per peran dan mengarah ke rute yang ada. Dua akun lapangan berhasil membuka jadwal dengan satu klik dari sidebar. |
| E1, E8 | PASS | Form Booking, master alat, pengaturan penyedia dan revisi. Isian Meta hanya muncul untuk WABA. Validasi alasan revisi kurang dari lima karakter tampil dekat kolom dan terhubung dengan pembaca pesan galat. Tidak ada perubahan data wajib. |
| F2 | PASS | Maksimal tujuh kolom termasuk aksi. Sampel BAP, Suket, beban tim dan log menampilkan status serta identitas yang diperlukan. Tampilan ponsel diperiksa terpisah. |
| G8 | PASS | Tidak ada dialog terbuka otomatis pada matriks halaman. Uji pengembalian LHPP, tutup QR, pratinjau foto dan kembali ke dialog induk tanpa konfirmasi berulang. |
| H10 | PASS | Nilai pergeseran terbesar 0,0080 pada 139 pemuatan lebar 375 px dan 0,0744 pada 18 pemuatan lebar 1280 px. Pengukuran menjumlahkan pergeseran sebelum interaksi di jendela pengamatan, tanpa kejadian setelah input pengguna. |
| I.2.7, I.3.9, I.4.4 | PASS | [Catatan QC](bukti/uji-noteqc.png) dan [catatan AK3](bukti/uji-noteak3.png) tampil di atas unggahan. Riwayat mencatat pengembalian Admin versi 1, kiriman ulang versi 2, persetujuan Admin, pengembalian AK3 dan kiriman ulang versi 3. Status akhir laporan uji ini menunggu review Admin. |
| I.6.4 | PASS | Super Admin menambah alat UXQA23, mengubah nama, mencari dan menonaktifkannya pada lebar 375 px. HTTP 201, 200 dan 200. Nama hasil revisi serta status nonaktif cocok dengan [tampilan](bukti/uji-masterend.png) dan database uji. |
| K1, K2, K9 | PASS | Istilah Booking, nomor PO, unit, Inspector, revisi, pengesahan dan distribusi dinilai pada alur utama. Kontras tema terang, label, tautan, tombol dan sasaran sentuh diuji pada dua lebar. Tombol ponsel terukur minimal 44 × 44 piksel. Kotak centang memakai label yang bisa disentuh. |
| I.3.6, I.3.12 | NOT TESTED | Tidak ada HP fisik tersambung. Simulasi layar sentuh 375 px berhasil memilih berkas sintetis melalui input kamera belakang, menyimpan keterangan, memuat ulang dan membuka [foto](bukti/uji-foto-final.png). Izin kamera, fokus dan ergonomi lapangan masih perlu diperiksa langsung. |
| J15 | NOT TESTED | Perubahan status dan perpindahan tanggung jawab diperiksa antar akun. Belum ada responden enam peran yang diminta menentukan tindakan berikutnya tanpa bantuan. |

## Temuan dan perbaikan

Melanjutkan [temuan 1–13 dan simulasi Booking hingga distribusi](audit-lanjutan.md). Temuan 12 diperbarui tanpa dihitung ulang.

| No. | Prioritas | Dampak dan perbaikan |
|---|---|---|
| 12 | P2 | Alamat internal Docker gagal di backend lokal. Status dan pengiriman sekarang memakai penghubung yang sama sesuai lingkungan. Kunci wajib untuk sesi dan pengiriman. Pengelola mendapat pesan khusus bila kunci belum tersedia, berbeda atau layanan mati. |
| 14 | P1 | Inspector berisiko mengirim kembali berkas lama karena catatan berada di bawah unggahan. Catatan tampil di awal, pratinjau ganda dihapus dan konsekuensi kirim tanpa berkas baru dijelaskan. |
| 15 | P2 | Nama tombol, label form, warna teks dan bidang sentuh menyulitkan interaksi. Perbaikan mencakup pengaturan, SKP, jadwal, rekap Manager, navigasi dan komponen bersama. |
| 16 | P2 | Antrean Admin tertinggal ketika ringkasan dimuat ulang dan mendorong grafik. Antrean ikut dimuat ulang, menyediakan ruang saat menunggu dan memiliki tombol coba lagi. Pergeseran pada dasbor Admin berkurang dari 0,107 menjadi 0,032. |
| 17 | P2 | Pemilihan periode bisa mengirim permintaan ganda atau menampilkan hasil lama. Permintaan aktif yang sama dipakai sekali dan respons usang diabaikan. Uji 7D menghasilkan satu ringkasan HTTP 200 dan satu pengecekan antrean HTTP 304 karena datanya tetap sama. |
| 18 | P2 | Konfigurasi penyedia lama bisa terbaca sebagai OpenWA di layar. Pengaturan menampilkan identitas tersimpan dan memisahkan isian rahasia ketika penyedia diganti. |
| 19 | P3 | Jadwal Inspector membutuhkan submenu tunggal. Akses langsung menghilangkan satu klik tanpa mengubah hak akses. |

## OpenWA

**PASS hingga QR asli.** Pengaturan uji tersimpan sebagai OPENWA dan bertahan setelah muat ulang. Kunci layanan tidak disimpan dalam data pengaturan. OpenWA 5.15.2 menghasilkan QR berganti otomatis. Super Admin menerima HTTP 200 dengan no-store. Gambar berukuran 320 piksel tampil selebar 241 piksel di ponsel tanpa meluber. Panel dapat ditutup. Penghubung menolak permintaan tanpa kunci dengan 401 dan API menolak Admin Kantor dengan 403.

**BLOCKED untuk penautan nyata dan NOT RUN untuk pengiriman eksternal.** Pemilik akun kantor harus memindai QR dari menu Gateway Notifikasi. Uji sesi siap, nomor tujuan, format pesan dan pengiriman tunggal memakai layanan tiruan. Tidak ada pesan eksternal, perubahan konfigurasi produksi atau penerapan Docker. [Panduan menjalankan OpenWA](../../deploy/openwa/README.md).

## Pengujian ulang

- [Matriks](hasil-21.json) memuat 139 kombinasi akun dan halaman pada enam lebar, total 834 pemeriksaan. Hasil menggabungkan putaran penuh dengan pemeriksaan ulang halaman terdampak. Tidak ada kelebihan lebar dokumen atau konten utama, label navigasi terpotong, kegagalan HTTP sesudah login, atau galat konsol pada hasil akhir. Pemeriksaan sesi 401 sebelum login dipisahkan.
- axe-core 4.10.3 pada 375 dan 1280 px, 278 tampilan. Pemindaian awal mencatat 2.211 kemunculan masalah kontras, 69 sasaran sentuh dan 68 nama atau label. Komponen berulang ikut terhitung. Hasil akhir nol pelanggaran pada enam aturan yang dipilih. Mode gelap dan pembaca layar belum diuji menyeluruh.
- Frontend 91/91 dan backend 313/313 lulus. Pemeriksaan kode dan build lulus. Peringatan ukuran modul PDF.js sekitar 500 kB masih ada. Kesalahan variabel label penomoran yang ditemukan saat pengembangan sudah diperbaiki dan diuji ulang.
- Distribusi dua tujuan diuji pada laporan berbeda di putaran sebelumnya. Simulasi revisi kali ini berakhir setelah Inspector mengirim ulang ke Admin. Tahap bisnis, izin, validasi dan persyaratan dokumen tetap berlaku.
