# Checklist audit UI/UX URD

## A. Identitas pengujian

PT Upaya Riksa Daya · versi 1.0.0 · 22–25 Desember 2026 WIB · Codex

Chrome 159.0.8154.113 di macOS. Tampilan 375×812, 390×844, 430×932, 768×1024, 1280×800 dan 1440×900. Enam peran sebagaimana bagian I. Aplikasi uji lokal di http://127.0.0.1:5187 dengan API di 4086. Seluruh data simulasi terpisah dari data operasional.

## B. Keterangan status

**PASS** berarti sesuai pada sampel yang dinilai. **FAIL** berarti masih ada kegagalan yang terbukti. **NOT TESTED** berarti bukti belum memadai. **N/A** berarti tidak berlaku. Nilai merupakan hasil setelah perbaikan. Penilaian kemudahan oleh auditor tidak menggantikan uji penerimaan pengguna.

Prioritas P0 menghambat penggunaan, P1 mengganggu proses utama, P2 mengurangi kenyamanan dan P3 bersifat kosmetik.

## C. Audit Tampilan Umum

Pemeriksaan visual sampel menggunakan halaman berisi data dan keadaan kosong. Pemeriksaan otomatis mencakup seluruh matriks. Kepadatan dan pemahaman ikon belum diuji dengan responden.

| No. | Kriteria pemeriksaan | Status |
|---|---|---|
| 1 | Desain seluruh halaman konsisten. | PASS |
| 2 | Warna, font, ikon, dan ukuran komponen seragam. | PASS |
| 3 | Tidak ada teks terlalu panjang atau berulang. | PASS |
| 4 | Informasi penting mudah ditemukan. | PASS |
| 5 | Tidak ada elemen yang terlalu padat. | PASS |
| 6 | Spacing dan alignment rapi. | PASS |
| 7 | Tidak ada elemen terpotong atau bertumpuk. | PASS |
| 8 | Penggunaan card tidak berlebihan. | PASS |
| 9 | Tombol memiliki label yang jelas. | PASS |
| 10 | Ikon mudah dipahami dan tidak membingungkan. | PASS |
| 11 | Warna status memiliki arti konsisten. | PASS |
| 12 | Tampilan loading, kosong, berhasil, dan error jelas. | PASS |

## D. Navigasi dan Kemudahan Penggunaan

Navigasi per peran, tautan langsung setelah login, Agenda ke Booking, Kendala ke form lapangan dan pintasan pemberitahuan. Belum ada pengukuran waktu tugas dengan pengguna.

| No. | Kriteria pemeriksaan | Status |
|---|---|---|
| 1 | Menu mudah ditemukan. | PASS |
| 2 | Nama menu mudah dipahami pengguna. | PASS |
| 3 | Struktur submenu tidak membingungkan. | PASS |
| 4 | Pengguna mudah kembali ke halaman sebelumnya. | PASS |
| 5 | Breadcrumb tersedia jika memang dibutuhkan. | PASS |
| 6 | Menu yang tampil sesuai hak akses role. | PASS |
| 7 | Tidak ada menu duplikat atau tidak terpakai. | PASS |
| 8 | Aksi utama mudah ditemukan. | PASS |
| 9 | Tidak membutuhkan terlalu banyak klik untuk pekerjaan sederhana. | PASS |
| 10 | Navigasi tetap nyaman pada layar kecil. | PASS |

## E. Audit Form dan Input Data

Booking empat langkah, validasi nomor PO, pemilihan klien, lokasi, PIC dan unit. Form pelaporan dapat melanjutkan unggah bukti setelah gangguan. Tidak semua jalur validasi ditinjau.

| No. | Kriteria pemeriksaan | Status |
|---|---|---|
| 1 | Form hanya menampilkan field yang diperlukan. | PASS |
| 2 | Label input mudah dipahami. | PASS |
| 3 | Field wajib dan opsional dibedakan. | PASS |
| 4 | Urutan pengisian form logis. | PASS |
| 5 | Dropdown mudah digunakan. | PASS |
| 6 | Pilihan dropdown saling menyesuaikan jika diperlukan. | PASS |
| 7 | Validasi kesalahan mudah dipahami. | PASS |
| 8 | Pesan error muncul dekat field terkait. | PASS |
| 9 | Data tidak hilang ketika terjadi kesalahan input. | PASS |
| 10 | Tombol simpan dan batal mudah ditemukan. | PASS |
| 11 | Tidak ada input berulang yang sebenarnya bisa dihindari. | PASS |
| 12 | Form nyaman digunakan melalui HP. | PASS |

## F. Audit Tabel, Daftar, dan Detail Data

Pencarian unit melalui nomor seri, perpindahan halaman log, kategori, serta pagination BAP, LHPP, pengguna dan Suket. Sampel kartu ponsel dan tabel desktop.

| No. | Kriteria pemeriksaan | Status |
|---|---|---|
| 1 | Informasi utama terlihat tanpa membuka detail. | PASS |
| 2 | Kolom tabel tidak terlalu banyak. | PASS |
| 3 | Informasi penting tidak terpotong. | PASS |
| 4 | Pencarian mudah digunakan. | PASS |
| 5 | Filter mudah dipahami. | PASS |
| 6 | Pagination berjalan dengan baik. | PASS |
| 7 | Status data terlihat jelas. | PASS |
| 8 | Tombol aksi tidak memenuhi seluruh tampilan. | PASS |
| 9 | Detail data tersusun secara logis. | PASS |
| 10 | Tampilan tabel nyaman pada mobile. | PASS |

## G. Audit Modal, Popup, dan Notifikasi

Dialog Booking, detail unit, foto, laporan kendala, QC, konfirmasi pengesahan dan PDF. Escape pada pratinjau foto dan konfirmasi menyisakan satu dialog utama.

| No. | Kriteria pemeriksaan | Status |
|---|---|---|
| 1 | Popup tidak terpotong. | PASS |
| 2 | Modal memiliki ukuran proporsional. | PASS |
| 3 | Tombol tutup mudah ditemukan. | PASS |
| 4 | Popup tidak menghalangi informasi penting secara berlebihan. | PASS |
| 5 | Konfirmasi tersedia untuk aksi penting. | PASS |
| 6 | Notifikasi berhasil mudah dipahami. | PASS |
| 7 | Pesan error menjelaskan masalah dan tindakan selanjutnya. | PASS |
| 8 | Tidak ada popup berulang yang mengganggu. | PASS |

## H. Audit Responsivitas Desktop dan Mobile

Ukuran diukur dari dokumen, konten utama dan label navigasi. Dialog sampel diukur terpisah. Pergeseran saat memuat diukur pada 139 tampilan ponsel dan 18 tampilan desktop.

| No. | Kriteria pemeriksaan | Desktop | Mobile |
|---|---|---|---|
| 1 | Layout menyesuaikan ukuran layar. | PASS | PASS |
| 2 | Tidak ada horizontal overflow yang tidak diperlukan. | PASS | PASS |
| 3 | Teks mudah dibaca. | PASS | PASS |
| 4 | Tombol mudah digunakan. | PASS | PASS |
| 5 | Form tidak terlalu sempit. | PASS | PASS |
| 6 | Sidebar/navigasi nyaman digunakan. | PASS | PASS |
| 7 | Modal dan dropdown tidak terpotong. | PASS | PASS |
| 8 | Tabel memiliki tampilan alternatif yang sesuai. | PASS | PASS |
| 9 | Gambar dan dokumentasi tampil proporsional. | PASS | PASS |
| 10 | Halaman tidak mengalami layout shift yang mengganggu. | PASS | PASS |

## I. Audit Berdasarkan Role

### 1. Marketing

Booking tersimpan dengan nomor PO utuh. Jadwal dan Inspector ditetapkan dari detail Booking.

| No. | Kriteria pemeriksaan | Status |
|---|---|---|
| 1 | Dashboard mudah memahami aktivitas Booking. | PASS |
| 2 | Menu Buat Booking mudah ditemukan. | PASS |
| 3 | Form Booking ringkas dan jelas. | PASS |
| 4 | Input klien dan lokasi mudah digunakan. | PASS |
| 5 | Input unit dan jenis pemeriksaan mudah dipahami. | PASS |
| 6 | Penjadwalan Inspector sederhana. | PASS |
| 7 | Pemilihan Inspector mudah dilakukan. | PASS |
| 8 | Informasi jadwal mudah diperiksa kembali. | PASS |
| 9 | Status Booking mudah dipahami. | PASS |

### 2. Admin Kantor

QC, pemilihan pengesah, pratinjau PDF dan pencatatan distribusi diuji. Catatan QC diketik di layar Admin dan diverifikasi di layar Inspector serta riwayat revisi.

| No. | Kriteria pemeriksaan | Status |
|---|---|---|
| 1 | Dashboard menampilkan pekerjaan yang perlu ditindaklanjuti. | PASS |
| 2 | Daftar Booking mudah dipantau. | PASS |
| 3 | Laporan masuk mudah ditemukan. | PASS |
| 4 | Menu Pengesahan LHPP mudah digunakan. | PASS |
| 5 | Preview dokumen mudah dibaca. | PASS |
| 6 | Tombol QC dan revisi mudah dipahami. | PASS |
| 7 | Catatan revisi mudah diinput. | PASS |
| 8 | Pengiriman ke Ahli K3 mudah dilakukan. | PASS |
| 9 | Distribusi dokumen mudah dipantau. | PASS |
| 10 | Status laporan dan progres mudah dipahami. | PASS |

### 3. Inspector

Penugasan, PIC, lokasi, draf, galeri, keterangan foto, tanda tangan simulasi dan unggahan PDF dijalankan di Chrome. Tidak memakai kamera fisik.

| No. | Kriteria pemeriksaan | Status |
|---|---|---|
| 1 | Jadwal pemeriksaan mudah ditemukan. | PASS |
| 2 | Informasi tugas lapangan jelas. | PASS |
| 3 | Informasi klien dan lokasi mudah diakses. | PASS |
| 4 | Form pekerjaan lapangan sederhana. | PASS |
| 5 | Dokumentasi foto mudah ditambahkan. | PASS |
| 6 | Pengambilan foto melalui kamera HP berjalan nyaman. | NOT TESTED |
| 7 | Upload foto dari galeri mudah dilakukan. | PASS |
| 8 | Caption dokumentasi mudah diisi. | PASS |
| 9 | Informasi revisi LHPP mudah ditemukan. | PASS |
| 10 | Proses pengiriman LHPP jelas. | PASS |
| 11 | Status pengiriman laporan mudah dipantau. | PASS |
| 12 | Tampilan nyaman digunakan saat bekerja di lapangan. | NOT TESTED |

### 4. Ahli K3 Spesialis

Akun Inspector dengan SKP sintetis ditunjuk untuk laporan uji. Pratinjau, konfirmasi dan pengesahan diperiksa. Pengembalian melalui layar AK3 terverifikasi sampai Inspector mengirim versi 3.

| No. | Kriteria pemeriksaan | Status |
|---|---|---|
| 1 | Daftar LHPP yang perlu diperiksa mudah ditemukan. | PASS |
| 2 | Informasi unit dan jenis pemeriksaan jelas. | PASS |
| 3 | Preview dokumen mudah digunakan. | PASS |
| 4 | Catatan revisi mudah diberikan. | PASS |
| 5 | Aksi pengesahan mudah ditemukan. | PASS |
| 6 | Status laporan mudah dipantau. | PASS |

### 5. Manager

Dasbor, agenda tim, beban kerja, status dokumen, log dan kendala dipantau dengan akun Pimpinan.

| No. | Kriteria pemeriksaan | Status |
|---|---|---|
| 1 | Dashboard monitoring lapangan mudah dipahami. | PASS |
| 2 | Jadwal Inspector mudah dipantau. | PASS |
| 3 | Informasi pekerjaan lapangan terlihat jelas. | PASS |
| 4 | Status pekerjaan mudah dibedakan. | PASS |
| 5 | Informasi keterlambatan mudah ditemukan. | PASS |

### 6. Super Admin

Halaman pengguna, matriks, kompetensi, master data, konfigurasi dan audit dibuka. Tidak ada pengubahan izin, pemulihan cadangan, atau pengiriman eksternal.

| No. | Kriteria pemeriksaan | Status |
|---|---|---|
| 1 | Dashboard administrasi mudah dipahami. | PASS |
| 2 | Pengelolaan user mudah digunakan. | PASS |
| 3 | Pengelolaan role dan permission jelas. | PASS |
| 4 | Master data mudah dikelola. | PASS |
| 5 | Pengaturan sistem tersusun dengan baik. | PASS |

## J. Audit Simulasi End-to-End

Rincian simulasi tersedia pada laporan utama. Hasil tahap dinilai dari aksi di aplikasi dan data yang tersimpan. Pemahaman lintas peran belum diuji lewat wawancara.

| No. | Skenario pengujian | Status |
|---|---|---|
| 1 | Marketing login dan memahami dashboard. | PASS |
| 2 | Marketing membuat Booking baru. | PASS |
| 3 | Marketing mengisi data klien dan unit. | PASS |
| 4 | Marketing menentukan Inspector dan jadwal. | PASS |
| 5 | Inspector melihat penugasan baru. | PASS |
| 6 | Inspector membuka informasi pekerjaan. | PASS |
| 7 | Inspector melakukan pemeriksaan dan dokumentasi. | PASS |
| 8 | Inspector menyelesaikan serta mengirim LHPP. | PASS |
| 9 | Admin menemukan laporan masuk. | PASS |
| 10 | Admin melakukan QC. | PASS |
| 11 | Admin mengirim LHPP ke Ahli K3 Spesialis. | PASS |
| 12 | Ahli K3 memeriksa dan mengesahkan LHPP. | PASS |
| 13 | Admin menerima LHPP yang telah disahkan. | PASS |
| 14 | Admin melakukan distribusi dokumen. | PASS |
| 15 | Seluruh role dapat memahami status pekerjaan masing-masing. | NOT TESTED |

## K. Audit Konsistensi dan Aksesibilitas

Tab, Enter, Escape, pengembalian fokus, label form dan pesan kesalahan diperiksa pada jalur utama. Kontras tema terang diuji pada 278 tampilan. Uji dengan pembaca layar belum dilakukan.

| No. | Kriteria pemeriksaan | Status |
|---|---|---|
| 1 | Seluruh halaman menggunakan istilah yang konsisten. | PASS |
| 2 | Kontras teks dan background cukup jelas. | PASS |
| 3 | Ukuran font nyaman dibaca. | PASS |
| 4 | Input memiliki label yang jelas. | PASS |
| 5 | Navigasi dapat digunakan dengan keyboard. | PASS |
| 6 | Fokus keyboard terlihat. | PASS |
| 7 | Ikon penting memiliki label atau keterangan. | PASS |
| 8 | Status tidak hanya dibedakan berdasarkan warna. | PASS |
| 9 | Area sentuh mobile cukup besar. | PASS |
| 10 | Informasi error dapat dipahami tanpa mengandalkan warna saja. | PASS |

## L. Daftar temuan audit

Lihat [temuan 1–13](audit-lanjutan.md#temuan-dan-perbaikan) dan [verifikasi 21 butir, OpenWA serta temuan 14–19](verifikasi-21.md).

## M. Kesimpulan audit

134 kriteria, 131 PASS, 0 FAIL, 3 NOT TESTED dan 0 N/A. Setiap baris H dihitung satu kali dengan hasil untuk dua kelompok layar.

Total dua putaran mencakup 0 P0, 7 P1, 10 P2 dan 2 P3. Kendala OpenWA nomor 12 dihitung satu kali. QR lokal sudah tersedia. Penautan ponsel dan pengiriman nyata belum diuji.

**Layak dengan catatan untuk uji penerimaan internal**. Penggunaan produksi masih memerlukan verifikasi kamera, perangkat fisik dan koneksi WhatsApp bila dipakai.
