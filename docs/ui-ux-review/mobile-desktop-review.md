# Ringkasan Perbaikan UI/UX Mobile dan Desktop

[Lihat hasil audit lanjutan dan checklist terbaru](audit-lanjutan.md). Catatan di bawah ini adalah hasil putaran awal.

## Batas audit

Peta source mencakup dashboard/workspace, klien, objek, booking/order, jadwal, inspeksi, BAP, LHPP, distribusi, histori, Suket, pengingat, pengguna, audit log, notifikasi, kendala, pengaturan, login, portal klien, verifikasi, dan halaman akses ditolak. Sebagian besar halaman memakai komponen header, tabel, dialog dan status bersama.

Pada putaran ini perubahan dilakukan pada komponen bersama agar berdampak lintas role tanpa mengubah workflow/permission:

- `AppLayout`: skip link keyboard ke konten utama.
- `TableWrapper`: region tabel bernama dan bisa difokuskan keyboard untuk scroll horizontal.
- `MobileBottomNav`: label tujuan dibesarkan sedikit agar lebih terbaca tanpa menghilangkan label.
- `StateViews`: kurangi padding state loading/error/empty di layar kecil agar pesan dan aksi lebih cepat terlihat.
- `IssuesPage`: kegagalan pemuatan Booking tidak lagi memblokir antrean kendala; pesan tersedia di form pelaporan. Kegagalan antrean tetap menggunakan state error, bukan ditampilkan sebagai daftar kosong.
- `SuketPage.test.jsx`: samakan nama dialog yang dites dengan judul yang ditampilkan komponen.

## Temuan produk dan keputusan

| Temuan | Dampak | Tindakan |
|---|---|---|
| Tabel operasional bisa melebar; wrapper sebelumnya tidak bernama dan tidak dapat difokuskan untuk keyboard scrolling. | Pengguna keyboard dan pembaca layar kurang mendapat konteks area gulir. | Perbaiki wrapper bersama dan tambahkan test aksesibilitas dasar. |
| State error/kosong mengambil padding besar di layar kecil. | Konten operasional dan aksi pemulihan berada lebih jauh dari viewport. | Ringkas padding mobile, pertahankan layout desktop. |
| Navigasi mobile menggunakan empat tujuan berikon plus menu tambahan. | Label yang sangat kecil memperlambat pemindaian. | Besarkan label sedikit, tetap tampilkan teks. Susunan role tidak diubah. |
| Dialog Suket dalam test dicari dengan nama lama. | Test gagal walau modal yang benar terbuka. | Perbarui assertion saja, bukan alur pencatatan. |
| Laporan kendala dan daftar Booking dimuat dalam satu `Promise.all`. | Gangguan endpoint pilihan Booking dapat menyembunyikan antrean kendala yang berhasil dimuat. | Pisahkan hasil kedua request dan jelaskan kegagalan Booking di form. |

## Verifikasi

- Frontend test suite: **79/79 lulus** dalam 22 file. Build: **lulus**, dengan peringatan ukuran chunk PDF.js sekitar 500 kB.
- ESLint file yang disentuh: **lulus**.
- Browser viewport untuk halaman login diuji pada 375, 390, 430, 768, 1280 dan 1440 px. Tidak ditemukan overflow horizontal pada halaman tersebut.
- Pengujian browser terautentikasi untuk seluruh halaman/role dan simulasi end-to-end booking sampai distribusi **belum dijalankan** dalam putaran ini. Karena itu dokumen ini bukan klaim visual acceptance penuh.
- Ponytail dan Anti-Slop tidak ditemukan pada direktori skill proyek maupun katalog lokal. Skill `urd-product-engineering`, `ui-ux-pro-max`, `frontend-developer`, dan `ui-visual-validator` dibaca; saran UI Pro Max yang cocok disaring ke konteks aplikasi operasional URD.

## Belum selesai

Form panjang, hierarki submenu per role, kartu/tabel alternatif mobile tiap modul, serta modal review BAP/LHPP dan pengaturan masih memerlukan pemeriksaan visual satu per satu dalam sesi login per role. Flow bisnis dan permission tidak diubah.
