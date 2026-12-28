# Audit teks antarmuka URD

28 Desember 2026 · develop · lanjutan bae3819 · acuan produksi 0fb6784

## Cakupan

Pemindaian sintaks JavaScript dan JSX mencakup 184 berkas sumber di frontend/src di luar tes. Inventaris akhir memuat 12.619 kandidat berupa teks JSX, literal, dan bagian teks dinamis setelah penyaringan. Angka ini mencakup nilai internal dan pengulangan, bukan jumlah teks unik yang dilihat pengguna. Pemeriksaan manual memprioritaskan label, peran, validasi, notifikasi, status, filter, teks kosong dan kegagalan. Pemeriksaan statis tidak menjamin seluruh kombinasi data dan hak akses sudah terlihat di browser.

Pekerjaan sebelumnya sudah memuat pedoman, bukti awal dan perbaikan lintas modul. Saat dilanjutkan, sintaks properti subtitle di ManagementDashboardView salah sehingga dua berkas tes tidak dapat dimuat. Sebanyak 16 tes lainnya gagal, terutama karena nama kontrol berubah. Sintaks dan pencarian berdasar label diperbaiki. Tes tetap memeriksa perilaku serta nilai permintaan API.

## Contoh perubahan gabungan

| Area | Sebelum | Sesudah | Alasan |
|---|---|---|---|
| Login, privasi | Masuk ke Sistem Internal, Kembali ke Login | Masuk, Kembali ke Halaman Masuk | Tindakan singkat dan konsisten |
| Marketing | Order Baru, 7D, PIC & Site | Booking Baru, 7 hari, PIC dan Lokasi | Memisahkan Booking dari dokumen klien |
| Jadwal dan pengingat | Kalender Inspeksi, Monitoring Masa Berlaku Suket | Jadwal Pemeriksaan, Masa Berlaku Suket | Menjelaskan isi menu |
| Inspector | Data Umum (BAB I), Dokumentasi (BAB VIII) | Data Umum, Dokumentasi Pemeriksaan | Nama bagian dapat dibaca tanpa nomor dan turun baris di ponsel |
| QC Admin | Review Admin, Teruskan ke AK3 | Pemeriksaan Admin, Teruskan ke Ahli K3 | Memperjelas pelaku dan penerima |
| Pengesahan | Pengesahan LHPP (AK3 Spesialis) | Pengesahan Ahli K3 Spesialis | Konsisten dengan pemantauan dan notifikasi |
| LHPP | Booking diikuti nomor PO | Booking dan PO/SPK dengan nomor masing-masing | Mencegah salah rujuk |
| BAP | Status REVISI ditampilkan sebagai Draf | Revisi | Pemetaan status bersama pada kartu, tabel, detail dan aktivitas |
| Distribusi, sertifikat, riwayat | Reset, Monitoring Sertifikat | Hapus Filter, Pemantauan Sertifikat | Membedakan filter dari penghapusan data |
| Manager | Jalur Siklus Operasional Unit & Dokumen | Alur Operasional Unit & Dokumen | Judul lebih singkat |
| Pengguna dan pengaturan | Admin melakukan QC teknis dan penjadwalan | Admin memeriksa kelengkapan dan meneruskan ke Ahli K3 | Deskripsi peran bersama pada tambah, edit, detail, dan informasi sistem |
| Cadangan | Buat Snapshot Cadangan Sekarang | Buat Cadangan | Nama tindakan lebih pendek, peringatan pemulihan tetap tersedia |

[Pedoman lengkap dan delapan nama bagian LHPP](URD_TERMINOLOGY_GUIDELINE.md). Tidak ada perubahan templat resmi, kode status, migrasi, izin, atau alur. Perubahan backend dari bae3819 terbatas pada teks validasi di lhpp-template-service.js. Berkas lama dan unggahan pengguna tidak diubah.

## Pengujian

- Frontend **PASS** 133 tes di 32 berkas, termasuk regresi status Revisi BAP untuk kartu dan tabel. Lint FE dan BE **PASS**. Build **PASS** dengan peringatan ukuran bundel di atas 500 kB.
- Backend **PASS bersyarat** 374 tes di 37 berkas pada PostgreSQL sintetis dengan URL localhost:5173 dan DEFAULT_AUTO_NUMBERING. Percobaan awal 372/374. Tes QR unit mengharapkan port 5173 sementara pengujian awal memakai 5198. Tes penomoran mengharapkan PAA dan bulan Romawi, tetapi konfigurasi awal migrasi 020 menghasilkan LHPP-URD/2026/XI/0007. Konfigurasi hanya diubah pada database uji baru. **Belum selesai** untuk basis data dengan pola lama. Jangan mengubah format resmi tanpa keputusan pemilik.
- Chrome lokal dengan akun sintetis, 11 halaman atau konteks peran × 4 kombinasi (1366 × 800 terang dan gelap, 390 × 844 terang, 360 × 844 gelap). [44 hasil](copywriting-evidence/after/summary.json). Tidak terdeteksi luapan halaman, label BAB bernomor atau pemotongan kontrol yang diperiksa. Halaman Admin diulang setelah pemuatan ulang server lokal.
- Komponen terisolasi dengan data sintetis untuk tab Inspector, QC Admin serta pengesahan Ahli K3. Masing-masing pada 360 dan 1366 piksel, terang dan gelap. Tidak terdeteksi luapan pada 12 tampilan. Pilihan Ahli K3 diringkas dan bidang serta masa berlaku tetap terlihat di bawahnya.
- **NOT TESTED** seluruh kombinasi dialog, nama ekstrem, pesan dinamis dari server, perangkat fisik, pembaca layar, selektor E2E eksternal, dan transaksi produksi dari Booking hingga distribusi. Bukti komponen tidak membuktikan transaksi nyata. Perubahan akhir label nomor dan status juga diperiksa melalui tes komponen, tanpa mengulang seluruh tur browser.

## Bukti visual

| Halaman | Sebelum | Sesudah |
|---|---|---|
| admin-distributions-desktop-light | [Sebelum](copywriting-evidence/before/admin-distributions-desktop-light.png) | [Sesudah](copywriting-evidence/after/admin-distributions-desktop-light.png) |
| admin-lhpp-desktop-light | [Sebelum](copywriting-evidence/before/admin-lhpp-desktop-light.png) | [Sesudah](copywriting-evidence/after/admin-lhpp-desktop-light.png) |
| admin-suket-desktop-light | [Sebelum](copywriting-evidence/before/admin-suket-desktop-light.png) | [Sesudah](copywriting-evidence/after/admin-suket-desktop-light.png) |
| inspector-dashboard-desktop-light | [Sebelum](copywriting-evidence/before/inspector-dashboard-desktop-light.png) | [Sesudah](copywriting-evidence/after/inspector-dashboard-desktop-light.png) |
| login-desktop-light | [Sebelum](copywriting-evidence/before/login-desktop-light.png) | [Sesudah](copywriting-evidence/after/login-desktop-light.png) |
| manager-dashboard-desktop-light | [Sebelum](copywriting-evidence/before/manager-dashboard-desktop-light.png) | [Sesudah](copywriting-evidence/after/manager-dashboard-desktop-light.png) |
| marketing-dashboard-desktop-light | [Sebelum](copywriting-evidence/before/marketing-dashboard-desktop-light.png) | [Sesudah](copywriting-evidence/after/marketing-dashboard-desktop-light.png) |
| superadmin-dashboard-desktop-dark | [Sebelum](copywriting-evidence/before/superadmin-dashboard-desktop-dark.png) | [Sesudah](copywriting-evidence/after/superadmin-dashboard-desktop-dark.png) |
| superadmin-settings-desktop-light | [Sebelum](copywriting-evidence/before/superadmin-settings-desktop-light.png) | [Sesudah](copywriting-evidence/after/superadmin-settings-desktop-light.png) |

Bukti tambahan setelah perbaikan. Tidak ada gambar pembanding awal untuk dialog terisolasi ini.

- Pemeriksaan Admin [ponsel](copywriting-evidence/after/qc-360.png) dan [desktop](copywriting-evidence/after/qc-1366.png)
- Pengesahan Ahli K3 [ponsel](copywriting-evidence/after/ak3-360.png) dan [desktop](copywriting-evidence/after/ak3-1366.png)
- Navigasi Inspector [ponsel](copywriting-evidence/after/tabs-360.png) dan [desktop](copywriting-evidence/after/tabs-1366.png)
