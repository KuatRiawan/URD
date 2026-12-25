# Audit lanjutan UI/UX URD · 22–23 Desember 2026

**Pembaruan 25 Desember** · [Hasil terbaru 21 butir dan OpenWA](verifikasi-21.md). Angka di bawah adalah hasil putaran sebelumnya.

**Layak untuk uji penerimaan internal dengan catatan.** Satu Booking sintetis mencapai penerimaan LHPP oleh kedua tujuan. BAP unit tersebut masih draf. Penyelesaian distribusi LHPP tidak otomatis menutup Booking.

[Checklist 134 kriteria](checklist.md) · [Matriks hasil per akun dan URL](viewport-results.json) · [Catatan putaran sebelumnya](mobile-desktop-review.md)

## Hasil pengujian

| Pemeriksaan | Hasil | Bukti dan batas |
|---|---|---|
| Checklist pengguna | **113 PASS, 21 NOT TESTED** | Tidak ada FAIL atau N/A yang tercatat pada sampel setelah perbaikan. Butir tanpa cukup bukti tetap terbuka. |
| Chrome 159, enam akun | **834 pemeriksaan tampilan lulus** | 93 kombinasi akun dan halaman utama, 46 tambahan dengan tab atau filter, masing-masing di enam ukuran. Tidak ada kelebihan lebar dokumen dan konten utama, label navigasi terpotong, kegagalan HTTP setelah login atau kesalahan konsol pada pemuatan terakhir. |
| Form dan dialog | **PASS pada sampel** | Booking, unit, draf, galeri, kendala, pratinjau, pengesahan dan distribusi. PDF satu halaman diuji di [390 px](bukti/preview-final.png) dan [1280 px](bukti/preview-office.png). |
| Frontend dan backend | **88/88 dan 312/312 lulus** | Termasuk hak akses, pemisahan unit, foto, revisi, pencarian, log dan proses BAP. Pemeriksaan kode dan build frontend lulus. PDF.js memicu peringatan ukuran 500,10 kB. |
| OpenWA | **BLOCKED** | Permintaan sesi dan percobaan ulang manual mengembalikan HTTP 503 di lingkungan lokal. Pesan pemulihan tampil. Respons QR dan status terhubung diuji dengan simulasi. |

Chrome dijalankan pada ukuran 375×812, 390×844, 430×932, 768×1024, 1280×800 dan 1440×900. Enam akun mewakili Marketing, Admin Kantor, Inspector, Ahli K3 Spesialis yang ditunjuk dengan SKP uji, Manager dan Super Admin. Pengukuran menggabungkan hasil terakhir untuk setiap pasangan akun dan URL dari beberapa putaran. Pemeriksaan otomatis halaman mengukur pemuatan, lebar dan kesalahan. Penilaian visual dan klik dilakukan pada sampel. Respons 401 pemeriksaan sesi sebelum login dipisahkan dari kegagalan sesudah login.

## Simulasi lintas peran

1. **Marketing** membuat Booking ORD/202612/0005 dari layar 375 px, memilih lokasi dan PIC lama, memasukkan satu forklift, menyimpan aktivitas dan menugaskan Inspector. API mengembalikan 201 untuk Booking dan aktivitas, lalu 200 untuk penugasan. Nomor PO pada simulasi pertama terpotong menjadi satu huruf. Setelah koreksi, [Booking uji ulang](bukti/ringkasan.png) menyimpan nomor persis seperti yang diketik. Jumlah lokasi dan PIC tetap satu per jenis.
2. **Inspector** membuka tugas baru dan [form lapangan](bukti/lapangan-final.png), mengunggah foto, mengisi keterangan, memuat ulang, membuka pratinjau dan melaporkan kendala. Database mencatat satu laporan dengan satu bukti. Keterangan tetap ada setelah kembali ke form. Jabatan kosong memicu validasi. Setelah jabatan dan tanda tangan simulasi tersimpan, dokumentasi selesai dengan HTTP 200. Unggah PDF menghasilkan 201 dan pengiriman ke Admin menghasilkan 200.
3. **Admin Kantor** membuka [QC](bukti/qc.png) dan meneruskan laporan ke Spesialis. Status menjadi `MENUNGGU_PENGESAHAN_AK3`. Spesialis membatalkan [konfirmasi](bukti/konfirmasi.png) dengan Escape, detail tetap terbuka. Setelah dikonfirmasi, API mengembalikan `MENUNGGU_DISTRIBUSI_ADMIN`.
4. **Admin Kantor** mencatat penerimaan klien lalu Dinas. Status berpindah dari `DISTRIBUSI_PROSES` ke [distribusi selesai](bukti/distribution-final.png). Database menyimpan `DITERIMA` pada kedua tujuan. Pengiriman sebelum penerimaan diuji terpisah pada laporan kedua. Tidak ada pesan yang dikirim ke klien atau Dinas.
5. **Manager dan Super Admin** membuka dasbor, agenda, pengawasan laporan, rekam aktivitas, pengaturan dan halaman sesuai izin. Halaman kedua log dan filter LHPP diverifikasi. Uji API juga mencakup PO dengan beberapa unit dan penolakan pengesahan oleh pengguna yang tidak ditunjuk.

## Temuan dan perbaikan

| No. | Prioritas | Lokasi dan cara menemukan masalah | Dampak dan hasil perbaikan |
|---|---|---|---|
| 1 | P1 | Marketing, /app/orders. Ketik segera setelah dialog dibuka. | Fokus berpindah saat mengetik dan nomor PO tersimpan sebagian. Dialog menghormati fokus yang sudah dipilih. Uji ulang cocok dengan database. |
| 2 | P1 | Marketing, pilih klien lama lalu isi unit. | Lokasi dan PIC berisiko dibuat ulang. Form memuat profil, meneruskan ID yang dipilih dan mengabaikan respons lama. |
| 3 | P1 | Inspector, buka dasbor tanpa tugas hari ini lalu buka /app/schedule. | Penugasan baru tidak terlihat. Dasbor memilih kelompok berisi tugas dan [Agenda](bukti/agenda.png) membaca aktivitas per unit serta jadwal lama. Nomor seri mengarah ke aktivitas yang tepat. |
| 4 | P1 | Inspector, /app/issues. Gagalkan daftar Booking atau unggah bukti. | Galat tampak seperti daftar kosong atau pengguna dapat membuat laporan ganda. Daftar dan form dimuat terpisah, percobaan ulang mengirim bukti saja. [Riwayat](bukti/issue-detail.png) memakai nama berkas sesuai hasil penyimpanan. |
| 5 | P1 | Marketing, buka rincian kendala. Spesialis, buka LHPP Inspector lain. | Kontrol yang izin servernya ditolak dan permintaan foto 403. Tampilan mengikuti akses server. Tes memastikan dokumen yang diizinkan tetap bisa dibuka dan akses foto lapangan tetap dibatasi. |
| 6 | P1 | Buka monitoring LHPP atau catat tujuan diterima. | Daftar pengesah dapat gagal dimuat dan indikator penerimaan menghilang. Filter monitoring dipisah dari kelayakan pengesah per laporan. Setiap tujuan kini menampilkan status aktual. |
| 7 | P2 | Cari data di halaman lanjutan BAP, LHPP, Suket, Booking atau audit. | Hasil tersaring hanya dari sebagian data atau tertimpa respons lama. Daftar memakai parameter halaman dan total server. Kategori log serta masa berlaku Suket difilter sebelum paginasi. |
| 8 | P2 | Buka tautan pencarian atau notifikasi saat belum login. | Pengguna harus mencari ulang. Setelah masuk, tautan internal mempertahankan parameter dan membuka rincian yang dituju. |
| 9 | P2 | Inspector, buka dokumentasi lalu perbesar foto. | Teks berulang, ruang sempit dan Escape bisa menutup form. Header diringkas, dialog berlapis mengelola fokus dan pratinjau PDF menyesuaikan lebar. |
| 10 | P2 | Buka navigasi tablet, daftar pengguna dan pengaturan sesuai peran. | Judul terpotong dan sebagian submenu tidak relevan. Label menyesuaikan ruang, submenu SKP mengikuti izin dan tabel bersama dapat difokuskan. |
| 11 | P2 | Manager, buka pemantauan dengan beberapa aktivitas dalam Booking. | Baris bisa memiliki identitas tampilan sama. Ringkasan menyertakan ID aktivitas dan pemeriksaan agar baris berbeda dapat ditampilkan dengan benar. |
| 12 | P2 | Super Admin, buka gateway saat OpenWA tidak tersedia. | Permintaan gagal berulang. Status dan QR kini diminta saat dibuka, dengan tombol coba lagi jika gagal. **Koneksi nyata masih terblokir** di lingkungan uji. |
| 13 | P3 | Inspector, lihat ringkasan data umum dan label seluler. | Keterangan asal Booking muncul di banyak kolom. Keterangan diringkas sekali dan tombol pemulihan nilai yang diubah dipertahankan. |

## Batas penggunaan

- Pemeriksaan berlangsung di dua database lokal terpisah dengan data sintetis. Tidak ada perubahan izin server, migrasi baru, pengiriman keluar atau penerapan produksi.
- Nomor PO satu huruf pada beberapa bukti berasal dari simulasi sebelum perbaikan. Tidak dilakukan koreksi otomatis terhadap catatan lama. Perbaikan tampilan riwayat bukti lama juga tidak menulis ulang log.
- Status aktivitas, distribusi LHPP dan penyelesaian Booking merupakan tiga hal berbeda. Aturan lama tetap memerlukan BAP final dan LHPP terbit untuk setiap aktivitas yang relevan. Pada simulasi dengan BAP draf, status mentah unit masih `SIAP_DISTRIBUSI` dan Booking `SEDANG_DIPERIKSA`. Agenda kini menampilkan status aktivitas. Penyelarasan istilah agregat ini perlu keputusan pemilik proses jika status bisnis hendak diubah.
- **NOT TESTED** mencakup kamera HP, kenyamanan di lapangan, Safari dan Android fisik, pengukuran pergeseran tata letak, kontras menyeluruh, serta uji penerimaan manusia. Belum semua tombol atau kombinasi data diuji. Portal dengan token klien nyata dan verifikasi dokumen produksi tidak termasuk simulasi.
- Untuk mengulang pemeriksaan tampilan, jalankan `node scripts/visual-verify.mjs` dengan `APP_BASE_URL` lokal, `SEED_DEFAULT_PASSWORD` akun sintetis dan `CHROME_PATH` bila diperlukan. Gunakan database uji khusus untuk tes backend karena suite menyiapkan ulang data.
