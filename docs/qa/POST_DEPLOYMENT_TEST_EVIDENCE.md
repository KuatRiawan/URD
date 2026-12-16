# Bukti pengujian URD · 15 Desember 2026 WIB

## Kandidat offline dan nama berkas

- PASS di PostgreSQL staging 16.16. Regresi backend 307 tes dan frontend 63 tes. Lint dan build container lulus. Halaman masuk, kesehatan, dan kesiapan staging merespons 200. LHPP tanpa sesi merespons 401.
- PASS pada uji Chrome dengan IndexedDB dan jaringan diputus, memakai transport API simulasi. Persiapan membaca draf yang ada, akun lain tidak dapat membaca cache melalui aplikasi, dan sinkronisasi mengirim draf serta kategori foto ke ID inspeksi yang sama. Uji integrasi API staging menggunakan dua aktivitas pada satu unit dan memeriksa penyimpanan kategori. Belum ada uji perangkat fisik.
- PASS untuk header nama berkas BAP PDF dan LHPP Word. Format memuat jenis, klien, unit, dan nomor dokumen atau penanda draf. Pratinjau dan unduhan membaca nama dari respons server.
- PASS rilis produksi `992962f` pada 19.39 WIB. Backup terenkripsi dan checksum lulus. Database sudah memiliki 49 migrasi. Backend dan frontend sehat. Halaman masuk dan endpoint kesiapan memberi 200 pada kedua domain.
- PASS verifikasi ulang 10/10 pemetaan melalui resolver dan pratinjau Word melalui HTTPS. Masing-masing memuat Item No, PO, dan nomor LHPP contoh serta tidak menyisakan token placeholder. PASS unduhan LHPP PDF, LHPP Word, BAP PDF, dan BAP Word dengan format nama dari respons server. Pemeriksaan isi Word dilakukan lewat XML dan akun uji dinonaktifkan.

## Paket Word LHPP dan pratinjau · 16 Desember 2026

Delapan template Word diunggah melalui API HTTPS produksi sebagai template nonaktif, diperiksa, lalu diaktifkan pada jenis alat masing-masing. Template sebelumnya tetap tersedia sebagai cadangan. Nilai pratinjau adalah data sintetis. Tidak ada hasil pemeriksaan contoh yang dituliskan sebagai hasil unit baru.

|Jenis alat|Kode pemetaan|Placeholder|Waktu respons pratinjau termasuk unduh (ms)|
|---|---|---:|---:|
|Gantry Crane|CRANE_GANTRY|36|222|
|Air Pressure Tank|BEJANA_TEKAN|33|115|
|Mesin Produksi|MESIN_PRODUKSI|28|86|
|Motor Diesel|MOTOR_DIESEL|26|58|
|Penyalur Petir|PENYALUR_PETIR|32|97|
|Instalasi Listrik|INSTALASI_LISTRIK|28|46|
|Fire Alarm|FIRE_ALARM|27|69|
|Lift Penumpang|PASSENGER_ELEVATOR|28|29|

- PASS. Semua unggahan 201 dan pratinjau 200. XML tidak memuat token tersisa. Renderer Chrome membuka delapan pratinjau produksi. Tujuh menyertakan dua halaman SKP contoh. Mesin Produksi memakai halaman 51–52 dari PDF acuan dan Motor Diesel memakai halaman 13–14. Lift menggunakan pola tabel URD dan belum memiliki acuan maupun SKP.
- PASS. Viewer pada 390 dan 1280 piksel menampilkan lima bagian halaman pratinjau Fire Alarm, gambar SKP berhasil didekode dan lebar halaman aplikasi sama dengan viewport. Pengujian ini menggunakan Chrome pada Mac dengan lebar layar simulasi.
- PASS. Frontend `5681605` memuat paket pratinjau Word sekitar 51,6 kB gzip saat diperlukan dan menampilkan peringatan jika ada placeholder yang tidak dikenali. Lint, build dan 62 tes frontend lulus. Pemeriksaan kedua domain setelah rilis memberi 200 pada halaman masuk dan endpoint kesiapan.
- Template adalah rekonstruksi Word dengan tabel yang bisa diedit. Detail tata letak dan pengelompokan dapat berbeda dari PDF sumber. Checklist dan hasil khusus tanpa data terstruktur disediakan untuk diisi di Word. Lampiran SKP merupakan contoh. Cocokkan dengan penugasan yang berlaku sebelum penerbitan.

## Rilis produksi `6d54d9f` · 16 Desember 2026

- PASS backup terenkripsi sebelum rilis, termasuk checksum database dan arsip unggahan. Skema produksi sudah pada 49 migrasi.
- PASS rilis backend dan frontend di Hostinger pada 14.27 WIB. Nginx menerima konfigurasi VPS yang sudah aktif. Halaman masuk dan endpoint kesiapan merespons 200 pada kedua domain.
- PASS uji lewat HTTPS produksi menggunakan akun Admin Sistem dan template sintetis nonaktif. Login 200, unggah Word 201, lima placeholder dikenali, pratinjau aktual 200. Pemeriksaan XML Word menunjukkan nama pemilik, Item No, nomor PO dan nomor LHPP sesuai data contoh. Kolom teknis kosong pada pratinjau tanpa data ukur. Pengisian contoh 380 V diuji langsung pada generator dalam container produksi.
- PASS pembersihan template, sesi, dan berkas uji. Akun uji dinonaktifkan, dengan histori audit dipertahankan. Template operasional tidak berubah. Uji ini melalui API dan pemeriksaan isi Word, dengan penerimaan tata letak dilakukan untuk setiap template operasional yang diunggah.

## Template Word dengan placeholder

- PASS 20 tes terfokus DOCX dan PDF. Kasus terbaru memeriksa Item No terpisah dari PO, placeholder yang terpecah di beberapa segmen Word, nilai teknis, dan kolom kosong.
- PASS API pada PostgreSQL 16 sintetis. Admin Sistem dapat mengunggah dan membuka pratinjau Word terisi. Admin Kantor mendapatkan 403 saat mengunggah. Template tanpa placeholder yang didukung mendapatkan 400.

## PostgreSQL 16 dan pratinjau LHPP · 16 Desember 2026

|Pemeriksaan|Hasil|
|---|---|
|Docker staging HTTP lokal|PASS pada PostgreSQL 16.16, 49 migrasi. Nginx, frontend dan backend berhasil dibangun. Halaman masuk, kesehatan dan kesiapan 200. LHPP tanpa sesi 401.|
|Regresi backend dengan DB staging PostgreSQL 16.16|PASS 305 dari 305 pada 30 berkas. Suite PDF 17 dari 17 diulang setelah koreksi akhir judul dan susunan.|
|PDF IPP, LIS dan Fire Alarm|PASS 17 dari 17, termasuk tiga uji untuk hasil rekaman, satuan PLN dan paginasi zona. FAIL pada kesamaan visual 1:1.|
|Frontend|PASS 62 dari 62. Lint backend dan frontend lulus.|
|Chrome headless, 54 halaman sintetis|PASS untuk akses ke halaman 54 dengan 1 canvas saat awal dan 1–3 canvas setelah scroll. Pada gulir otomatis 60 langkah, p95 jeda frame 267 ms pada 390 piksel dan 133 ms pada 1280 piksel selama build berjalan. Hasil menunjukkan batas jumlah canvas. Kelancaran gulir pada perangkat fisik belum terverifikasi.|
|Produksi dan layanan luar|Endpoint kesiapan kedua domain 200. Pengiriman nyata WA, SMTP dan Web Push serta pemulihan snapshot VPS belum dijalankan.|

## Tahap 2 · 16 Desember 2026 WIB

|Pemeriksaan|Bukti|
|---|---|
|Regresi backend pada basis `c3e078c` dengan koreksi label Word|PASS 302 dari 302, 30 berkas, 91,79 detik. Skenario pengingat memakai simulasi dengan kredensial gateway kosong.|
|Frontend pada commit `c3e078c`|PASS 62 dari 62, 16 berkas. Build Vite PASS dengan peringatan ukuran paket PDF.js.|
|Migrasi dan pemulihan lokal versi 049|PASS. Upgrade 048 → 049 berhasil. Arsip terenkripsi dipulihkan ke DB terpisah. 49 migrasi, 171 FK, 193 indeks, 0 FK yatim, 8 hitungan tabel cocok dan 11 lampiran aktif tervalidasi.|
|API Web Push lokal|PASS untuk autentikasi, konfigurasi, retry, isolasi kepemilikan dan pencabutan dengan kunci sintetis. Pengiriman ke perangkat belum diuji.|
|Lint|PASS backend dan frontend. Git diff --check PASS.|
|Alur dokumen di API|PASS untuk dua unit, tiga aktivitas aktif, BAP final sebelum semua LHPP, penolakan penutupan dini, BAST, penanda Suket dan dua tujuan distribusi.|
|Browser internal lokal|PASS untuk masuk dan keluar enam peran. Admin menguji penanda Suket pada lebar 1280 dan 390 piksel, filter dan status Terbit. Pemeriksaan visual bukan UAT menyeluruh untuk enam peran.|
|Visual tujuh acuan|PASS untuk ukuran halaman sampul. FAIL untuk kesamaan isi. LE belum punya PDF acuan. Latensi gulir LHPP panjang belum diukur.|
|Produksi sebelum rilis kandidat|PASS untuk cek baca saja halaman masuk dan kesiapan kedua domain. Aplikasi berjalan pada `bb7c655` dengan 46 migrasi saat diperiksa.|
|Staging PostgreSQL 16 dan kanal sungguhan|BLOCKED untuk staging setara produksi. NOT RUN untuk pesan WA/email, push perangkat dan restore backup VPS.|

Bagian di bawah menyimpan bukti audit awal.

## Batas pengujian

PRODUCTION hanya pemeriksaan publik dan agregat baca saja. STAGING BLOCKED karena belum tersedia target staging terverifikasi. LOCAL memakai proses PostgreSQL 18.3 baru, socket Unix privat port 56271, storage sementara terpisah dan data sintetis. Notifikasi simulasi. Tidak ada kredensial, arsip klien maupun dump produksi dalam dokumen ini.

|Pemeriksaan lokal|Hasil terukur|
|---|---|
|Backend npm test, Vitest serial|PASS 301 dari 301, 30 berkas, 57,56 detik pada run terakhir|
|Frontend npm test -- --run|PASS 60 dari 60, 15 berkas, 29,93 detik|
|ESLint backend dan pemeriksaan whitespace Git|PASS|
|ESLint frontend|0 error, 4 peringatan dependency hook pada useInspectionDetailForm, CreateObjectModal, SettingsPage, EquipmentMasterSection|
|Vite produksi, keluaran baru di luar repo|PASS 10,49 detik. Peringatan ukuran chunk PDF.js. Belum ada pengukuran latensi gulir dokumen panjang.|
|npm audit --omit=dev di kedua paket|0 kerentanan dilaporkan saat pemeriksaan. Tidak mencakup devDependencies atau audit independen.|
|Browser internal lokal|Lebar halaman dan viewport sama pada 390 dan 701 px. Klik masuk kosong menampilkan permintaan username. 0 error konsol pada sesi itu. Profil Chrome perusahaan tidak tersedia melalui konektor browser.|
|DB lokal|46 migrasi, 55 tabel publik, 190 indeks, 170 FK, 30 constraint unik, 47 CHECK. Sesudah suite, 0 constraint belum tervalidasi, 0 grup BAP ganda per PO/unit, 0 grup LHPP ganda per inspeksi.|
|Pemulihan lokal|pg_dump format custom dan pg_restore dengan exit-on-error ke database terpisah berhasil. 46 migrasi, 0 constraint belum tervalidasi. Belum membuktikan pemulihan storage dan DB VPS secara terpadu.|

## Skenario dengan hasil teramati

- **E1** marketing-order-multiunit, inspection-activities-workflow, api dan uat-e2e. PO, jadwal berbeda, persetujuan, riwayat jadwal, penugasan, pembatalan dan progres diuji dalam beberapa skenario. Uji tambahan mengatur semua unit sintetis siap distribusi dengan aktivitas terbuka, PATCH status ditolak 400 PO_UNITS_INCOMPLETE dan GET detail tidak mengizinkan selesai. Pada alur positif tiga unit, jumlah selesai tiga dan PO selesai. Skenario lengkap seluruh variasi dalam satu browser belum dijalankan.
- **E2** lhpp-workflow-and-monitoring, approve-lhpp, api. Tanggal 30 Februari ditolak. Simpan Bab I lewat draft, ambil DOCX asli hasil generator, tolak arsip DOCX cacat, unggah, kirim, kembalikan dengan catatan, kirim ulang, pilih spesialis, tolak kompetensi kedaluwarsa, revisi AK3, sahkan, cek histori, SHA-256 dan verifikasi publik. Draf menjadi sumber Suket ditolak 409. Sesudah sah, pengajuan dan histori Suket berhasil. Sebagian role dalam suite memakai token fixture bertanda tangan lokal, bukan login interaktif.
- **E3** independent-bap-and-lhpp-redesign, dynamic-lhpp-engine, lhpp-8chapter-workflow, assignment-letter-pdf. BAP mandiri final dibuka ke REVISI lalu percobaan ulang 409. BAP dengan LHPP sah ditolak 409. Ekstraksi teks PDF memastikan judul dan prefiks seri unit 1, tanpa seri unit 2. XML DOCX delapan bab diperiksa termasuk skenario 20 foto. PDF sah dapat diunduh, permintaan Word untuk sumber PDF sah ditolak 409. Teks Surat Tugas memuat GENERAL MANAGER dan INSPECTOR, tanpa No. SKP. Uji juga memilih Manager aktif pertama dan menolak saat tak tersedia. Tidak ada pembandingan piksel Word/PDF seluruh bidang atau pemeriksaan visual setiap tanda tangan.
- **E4** lhpp-workflow-and-monitoring. Dua PATCH paralel identik sesudah pencatatan pertama menghasilkan 200 dan 200, satu histori tanggal 5 Desember 2026, tujuan Dinas tetap terpisah. Koreksi tanpa alasan ditolak. Tanggal 2099 ditolak pada hari pengujian. Uji durasi memeriksa WIB, tanggal kosong dan ambang Inspector 10/11, 20/21 serta Admin 30/31, 60/61.
- **E5** document-ownership, security-hardening, role-permission-negative, qa-security-and-integrity. Hak objek berbeda pada PO sama diuji di helper. API diuji untuk token tidak sah, Inspector lain, peran nonaktif dan tindakan terlarang Manager/Marketing. Tidak ada pengujian penetrasi produksi.
- **E6** realitas pengoperasian. Kedua domain memberi 200 pada GET /api/v1/ready. DB dan storage siap. Pool teramati 1 total, 1 idle, 0 menunggu, batas 20. Pemeriksaan log backend, frontend dan nginx dua jam dengan pola error atau HTTP 50x menemukan nol kecocokan. Ini bukan pengukuran uptime. Sampel CPU mendekati 0%, RAM tersedia 14 dari 15 GiB, tanpa swap, disk 3% terpakai dengan 189 GB tersedia. RX/TX kumulatif Docker saat diperiksa sekitar FE 39/388 kB, BE 6,94/29,1 MB, nginx 308/322 MB dan PostgreSQL 31,8/26,8 MB.

## Reproduksi aman dan keterbatasan

1. Gunakan salinan kode audit, cluster baru dan direktori unggahan kosong. Verifikasi host, port, socket, database dan storage secara independen. Jangan jalankan suite pada koneksi bersama.
2. Atur NODE_ENV=test. Arahkan DATABASE_URL dan TEST_DATABASE_URL ke instans sementara yang sama. Matikan akses kanal eksternal. Aktifkan simulasi pengingat untuk skenario tersebut. Terapkan migrasi dan seed sintetis dari proyek.
3. Jalankan npm test di backend secara serial, npm test -- --run di frontend, npm run lint dan npm audit --omit=dev pada keduanya, lalu npm run build frontend. Ulangi E1–E5 di staging PostgreSQL 16 dengan browser berperan terpisah.
4. Cocokkan respons, transaksi, kunci baris, riwayat dan isi dokumen. Uji pemulihan salinan terkontrol dan periksa hash contoh berkas. Jangan memulihkan ke DB aktif.

Run awal pengingat gagal karena flag simulasi dimatikan. Selama iterasi, tes kontrak lama mengharapkan finalisasi langsung dan nama audit lama. Setelah penyesuaian, pengujian menemukan 500 saat submit tanpa body dan 42703 saat reopen. Keduanya diperbaiki sebelum run terakhir. Beberapa fixture lama mengabaikan kegagalan cleanup FK, sehingga pengujian harus memakai cluster sekali pakai. Waktu uji terkait kalender menggunakan tanggal audit. Hasil dari run berbeda tidak dijumlahkan.

## Lampiran inventaris lokal

Indeks statis untuk penelusuran. Setiap entri berstatus NOT TESTED secara individual kecuali ada bukti skenario di matriks. Hak akses efektif bergantung pula pada middleware, kepemilikan dan status. Angka baris mengacu pada salinan kerja audit.

### Rute dan komponen React

```text
/ RootRedirect
/login LoginPage
/privacy PrivacyNoticePage
/verifikasi/:code VerificationPage
/portal/:token ClientPortalPage
/app AppLayout
index Navigate to="/app/dashboard"
/app/dashboard DashboardPage
/app/clients ClientsPage ADMIN_SISTEM, MARKETING, ADMIN_KANTOR, AHLI_K3, PIMPINAN
/app/objects ObjectsPage ADMIN_SISTEM, MARKETING, ADMIN_KANTOR, AHLI_K3, PIMPINAN
/app/orders OrdersPage ADMIN_SISTEM, MARKETING, ADMIN_KANTOR, AHLI_K3, PIMPINAN
/app/schedule SchedulePage ADMIN_SISTEM, MARKETING, ADMIN_KANTOR, AHLI_K3, PIMPINAN
/app/scheduling Navigate to="/app/schedule"
/app/inspections Navigate to="/app/bap"
/app/bap BapPage ADMIN_SISTEM, ADMIN_KANTOR, AHLI_K3, PIMPINAN
/app/lhpp LhppPage ADMIN_SISTEM, ADMIN_KANTOR, AHLI_K3, INSPECTOR, PIMPINAN, MANAGER, MARKETING
/app/lhpp-monitoring LhppPage ADMIN_SISTEM, ADMIN_KANTOR, AHLI_K3, INSPECTOR, PIMPINAN, MANAGER, MARKETING
/app/history HistoryPage ADMIN_SISTEM, MARKETING, ADMIN_KANTOR, AHLI_K3, PIMPINAN
/app/distributions DocumentDistributionPage ADMIN_SISTEM, ADMIN_KANTOR, PIMPINAN, MANAGER
/app/suket SuketPage ADMIN_SISTEM, ADMIN_KANTOR, AHLI_K3, INSPECTOR, PIMPINAN, MANAGER, MARKETING
/app/certificate-monitoring SuketPage ADMIN_SISTEM, ADMIN_KANTOR, AHLI_K3, INSPECTOR, PIMPINAN, MANAGER, MARKETING
/app/reminders RemindersPage ADMIN_SISTEM, MARKETING, ADMIN_KANTOR, PIMPINAN
/app/notifications NotificationsPage
/app/issues IssuesPage ADMIN_SISTEM, MARKETING, ADMIN_KANTOR, INSPECTOR, AHLI_K3, PIMPINAN, MANAGER
/app/users UsersPage ADMIN_SISTEM
/app/audit-logs AuditLogPage ADMIN_SISTEM, PIMPINAN
/app/audit-log Navigate to="/app/audit-logs"
/app/settings SettingsPage
* RootRedirect
```

### Menu dan submenu unik dari navConfig.js

```text
/app/audit-logs Log Audit
/app/audit-logs Log Audit Operasional
/app/audit-logs Semua Aktivitas
/app/audit-logs?category=AUTH Autentikasi & Akun
/app/audit-logs?category=INSP Inspeksi & QC
/app/audit-logs?category=LHPP LHPP & Suket K3
/app/audit-logs?category=ORDER PO & Order Riksa
/app/audit-logs?category=SYSTEM Konfigurasi & Master
/app/bap BAP
/app/bap Berita Acara (BAP)
/app/bap Semua BAP
/app/bap?status=DRAF Draf BAP
/app/bap?status=FINAL BAP Final
/app/clients Data Klien
/app/dashboard Dasbor
/app/dashboard Tugas Saya
/app/dashboard?tab=activities Jejak Aktivitas
/app/dashboard?tab=documents Dokumen & Kepatuhan
/app/dashboard?tab=orders Monitoring PO & Unit
/app/dashboard?tab=overview Ringkasan Eksekutif
/app/dashboard?tab=workload Beban Kerja Tim K3
/app/distributions Distribusi & BAST
/app/distributions Distribusi Dokumen
/app/distributions Semua Distribusi
/app/distributions?status=DIKIRIM Dalam Pengiriman
/app/distributions?status=DITERIMA Diterima
/app/distributions?status=SIAP_DIKIRIM Siap Dikirim
/app/history Riwayat
/app/history Riwayat Pekerjaan
/app/history Riwayat Pengujian
/app/history Riwayat Pengujian Klien
/app/issues Kendala
/app/issues Kendala Lapangan
/app/issues Kendala Operasional
/app/issues Semua Kendala
/app/issues?tab=ACTION_NEEDED Perlu Tindak Lanjut
/app/issues?tab=HIGH_PRIORITY Prioritas Tinggi
/app/issues?tab=RESOLVED Selesai
/app/lhpp Daftar LHPP
/app/lhpp Dokumen
/app/lhpp Dokumen LHPP
/app/lhpp QC Dokumen
/app/lhpp?status=MENUNGGU_DISTRIBUSI_ADMIN Menunggu Distribusi Admin
/app/lhpp?status=MENUNGGU_PENGESAHAN_AK3 Menunggu Pengesahan Ahli K3
/app/lhpp?status=MENUNGGU_REVIEW_ADMIN Menunggu Review Admin
/app/lhpp?status=REVISI_INSPECTOR Revisi Inspector
/app/lhpp?status=SELESAI_DISTRIBUSI Distribusi Selesai
/app/lhpp?view=monitoring Monitoring LHPP
/app/notifications Notifikasi
/app/objects Basis Objek Uji K3
/app/objects Objek Uji K3
/app/orders Order PO
/app/orders PO & Order
/app/orders PO & Order Masuk
/app/orders PO Masuk
/app/orders Purchase Order
/app/orders Semua PO
/app/orders?status=MENUNGGU_DOKUMEN Tunggu Dokumen
/app/orders?status=ORDER_BARU PO Baru
/app/orders?status=SEDANG_DIPERIKSA Diperiksa
/app/orders?status=SELESAI Selesai
/app/orders?status=TERJADWAL Terjadwal
/app/reminders Pengingat
/app/reminders Pengingat Masa Berlaku
/app/reminders Pengingat Perpanjangan
/app/reminders?tab=all Semua Data
/app/reminders?tab=expiring Jatuh Tempo Suket
/app/reminders?tab=log Pengiriman Klien
/app/reminders?tab=missing Tanpa Tanggal Berlaku
/app/reminders?tab=skp SKP Ahli K3
/app/schedule Jadwal
/app/schedule Jadwal & Agenda
/app/schedule Jadwal & Penugasan
/app/schedule Jadwal K3
/app/schedule Jadwal Tim
/app/schedule Semua Agenda
/app/schedule?status=ASSIGNED Sudah Ditugaskan
/app/schedule?status=UNASSIGNED Belum Ditugaskan
/app/schedule?tab=skp Lisensi & SKP Ahli K3
/app/settings Pengaturan Akun
/app/settings Pengaturan Akun & SKP
/app/settings Pengaturan Sistem
/app/settings?tab=id_card ID Card
/app/settings?tab=profile Profil
/app/settings?tab=role_specific&subtab=backups Cadangan Database
/app/settings?tab=role_specific&subtab=company_profile Profil Lembaga PJK3
/app/settings?tab=role_specific&subtab=equipment_master Katalog Klasifikasi Alat
/app/settings?tab=role_specific&subtab=equipment_master Master Jenis Unit & Bidang
/app/settings?tab=role_specific&subtab=gateways Gateway WA & SMTP
/app/settings?tab=role_specific&subtab=lhpp_templates Template Dokumen LHPP
/app/settings?tab=role_specific&subtab=numbering Format Nomor Dokumen
/app/settings?tab=role_specific&subtab=reminders Template Pengingat
/app/settings?tab=role_specific&subtab=system_info Integritas Sistem
/app/settings?tab=security Kata Sandi
/app/suket Registri Suket Disnaker
/app/suket Registri Suket K3
/app/suket?status=BERKAS_DISIAPKAN Proses Berkas
/app/suket?status=DIAJUKAN Di Disnaker
/app/suket?status=EXPIRING_SOON Segera Habis
/app/suket?status=TERBIT Suket Terbit
/app/suket?view=monitoring Monitoring Sertifikat
/app/suket?view=register Belum Dicatat
/app/users Pengguna
/app/users?tab=competencies Kredensial Ahli K3 & SKP
/app/users?tab=rbac_matrix Matriks Peran & Hak Akses
/app/users?tab=users Daftar Akun Pengguna
```

### Handler HTTP, peran eksplisit dan validator

Tanda – berarti tidak terbaca di deklarasi lokal. Periksa juga router.use dan pemeriksaan dalam fungsi.

```text

backend/src/app.js
190 GET /api/v1/health – –
199 GET /api/v1/ready – –
230 GET /api/v1/metrics ADMIN_SISTEM –

backend/src/modules/auth/routes.js
69 POST /api/v1/auth/login – loginSchema
139 POST /api/v1/auth/refresh – –
244 POST /api/v1/auth/logout – –
288 GET /api/v1/auth/me – –
349 PUT /api/v1/auth/profile – updateProfileSchema
422 POST /api/v1/auth/avatar – –
459 POST /api/v1/auth/signature – –
551 DELETE /api/v1/auth/signature – –
580 PUT /api/v1/auth/password – changePasswordSchema

backend/src/modules/users/routes.js
59 GET /api/v1/users – –
119 GET /api/v1/users/:id/activity – –
138 POST /api/v1/users – createUserSchema
188 PATCH /api/v1/users/:id – updateUserSchema
298 DELETE /api/v1/users/:id – –

backend/src/modules/clients/routes.js
54 GET /api/v1/clients – –
105 GET /api/v1/clients/:id – –
197 GET /api/v1/clients/:id/equipment-history – –
265 POST /api/v1/clients ADMIN_SISTEM,MARKETING,ADMIN_KANTOR clientSchema
329 PATCH /api/v1/clients/:id ADMIN_SISTEM,MARKETING,ADMIN_KANTOR clientSchema
401 POST /api/v1/clients/:id/locations ADMIN_SISTEM,MARKETING,ADMIN_KANTOR locationSchema
430 POST /api/v1/clients/:id/contacts ADMIN_SISTEM,MARKETING,ADMIN_KANTOR contactSchema
475 PATCH /api/v1/clients/:id/contacts/:contactId ADMIN_SISTEM,MARKETING,ADMIN_KANTOR updateContactSchema
562 DELETE /api/v1/clients/:id/contacts/:contactId ADMIN_SISTEM,MARKETING,ADMIN_KANTOR –

backend/src/modules/objects/routes.js
48 GET /api/v1/objects/categories – –
58 GET /api/v1/objects/history/all – –
165 GET /api/v1/objects – –
241 GET /api/v1/objects/:id – –
351 GET /api/v1/objects/:id/qr – –
370 GET /api/v1/objects/:id/qr-sticker.pdf – –
411 POST /api/v1/objects ADMIN_SISTEM,MARKETING,ADMIN_KANTOR objectSchema
506 PATCH /api/v1/objects/:id ADMIN_SISTEM,MARKETING,ADMIN_KANTOR objectSchema
611 POST /api/v1/objects/import-csv ADMIN_SISTEM,MARKETING,ADMIN_KANTOR csvImportSchema
712 POST /api/v1/objects/:id/attachments ADMIN_SISTEM,MARKETING,ADMIN_KANTOR –

backend/src/modules/equipment-types/routes.js
275 GET /api/v1/equipment-types/groups – –
275 GET /api/v1/equipment-types/types – –
329 GET /api/v1/equipment-types/groups/:id – –
329 GET /api/v1/equipment-types/types/:id – –
374 POST /api/v1/equipment-types/groups ADMIN_SISTEM createEquipmentGroupSchema
374 POST /api/v1/equipment-types/types ADMIN_SISTEM createEquipmentGroupSchema
427 PUT /api/v1/equipment-types/groups/:id ADMIN_SISTEM updateEquipmentGroupSchema
427 PUT /api/v1/equipment-types/types/:id ADMIN_SISTEM updateEquipmentGroupSchema
496 PATCH /api/v1/equipment-types/groups/:id/status ADMIN_SISTEM –
496 PATCH /api/v1/equipment-types/types/:id/status ADMIN_SISTEM –
540 DELETE /api/v1/equipment-types/groups/:id ADMIN_SISTEM –
540 DELETE /api/v1/equipment-types/types/:id ADMIN_SISTEM –
603 GET /api/v1/equipment-types – –
603 GET /api/v1/equipment-types/names – –
682 GET /api/v1/equipment-types/:id – –
682 GET /api/v1/equipment-types/names/:id – –
731 POST /api/v1/equipment-types ADMIN_SISTEM createEquipmentTypeSchema
731 POST /api/v1/equipment-types/names ADMIN_SISTEM createEquipmentTypeSchema
838 PUT /api/v1/equipment-types/:id ADMIN_SISTEM updateEquipmentTypeSchema
838 PUT /api/v1/equipment-types/names/:id ADMIN_SISTEM updateEquipmentTypeSchema
945 PATCH /api/v1/equipment-types/:id/status ADMIN_SISTEM –
945 PATCH /api/v1/equipment-types/names/:id/status ADMIN_SISTEM –
989 DELETE /api/v1/equipment-types/:id ADMIN_SISTEM –
989 DELETE /api/v1/equipment-types/names/:id ADMIN_SISTEM –
96 GET /api/v1/equipment-types/domains – –
120 POST /api/v1/equipment-types/domains ADMIN_SISTEM createDomainSchema
159 PUT /api/v1/equipment-types/domains/:code ADMIN_SISTEM updateDomainSchema
205 PATCH /api/v1/equipment-types/domains/:code/status ADMIN_SISTEM –
241 DELETE /api/v1/equipment-types/domains/:code ADMIN_SISTEM –
262 GET /api/v1/equipment-types/inspection-types – –

backend/src/modules/inspectors/routes.js
67 GET /api/v1/inspectors – –
119 PATCH /api/v1/inspectors/:inspectorId ADMIN_SISTEM,ADMIN_KANTOR updateProfileSchema
179 POST /api/v1/inspectors/:inspectorId/competencies ADMIN_SISTEM –
297 PATCH /api/v1/inspectors/:inspectorId/competencies/:compId ADMIN_SISTEM –
426 GET /api/v1/inspectors/:inspectorId/competencies/:compId/files/:fileType – –
474 DELETE /api/v1/inspectors/:inspectorId/competencies/:compId ADMIN_SISTEM –

backend/src/modules/orders/routes.js
468 GET /api/v1/orders – –
559 GET /api/v1/orders/:id – –
684 POST /api/v1/orders ADMIN_SISTEM,MARKETING,ADMIN_KANTOR createOrderSchema
994 PATCH /api/v1/orders/:id ADMIN_SISTEM,MARKETING,ADMIN_KANTOR updateOrderSchema
1146 POST /api/v1/orders/:id/units ADMIN_SISTEM,MARKETING,ADMIN_KANTOR addUnitsSchema
1206 PATCH /api/v1/orders/:id/units/:objectId ADMIN_SISTEM,MARKETING,ADMIN_KANTOR,AHLI_K3 updateUnitSchema
1328 DELETE /api/v1/orders/:id/units/:objectId ADMIN_SISTEM,MARKETING,ADMIN_KANTOR –
1417 POST /api/v1/orders/:id/po-attachment ADMIN_SISTEM,MARKETING,ADMIN_KANTOR –
1455 POST /api/v1/orders/:id/import-units-csv ADMIN_SISTEM,MARKETING,ADMIN_KANTOR –
1555 POST /api/v1/orders/:id/schedule ADMIN_SISTEM,ADMIN_KANTOR scheduleSchema
1664 POST /api/v1/orders/:id/assignments ADMIN_SISTEM,ADMIN_KANTOR assignSchema
1983 POST /api/v1/orders/:id/assignments/:assignmentId/respond AHLI_K3,INSPECTOR –
1996 PATCH /api/v1/orders/:id/status ADMIN_SISTEM,ADMIN_KANTOR statusUpdateSchema
2083 GET /api/v1/orders/:id/assignment-letter.pdf – –
2222 GET /api/v1/orders/:id/bast.pdf – –
2287 GET /api/v1/orders/:id/activities – –
2307 POST /api/v1/orders/:id/activities ADMIN_SISTEM,MARKETING,ADMIN_KANTOR activityCreateSchema
2468 PATCH /api/v1/orders/:id/activities/:activityId ADMIN_SISTEM,MARKETING,ADMIN_KANTOR activityUpdateSchema
2500 PATCH /api/v1/orders/:id/activities/:activityId/schedule ADMIN_SISTEM,MARKETING,ADMIN_KANTOR activityScheduleSchema
2603 POST /api/v1/orders/:id/activities/:activityId/approval – activityApprovalSchema
2694 POST /api/v1/orders/:id/activities/:activityId/assign ADMIN_SISTEM,ADMIN_KANTOR activityAssignSchema
2863 POST /api/v1/orders/:id/activities/:activityId/cancel ADMIN_SISTEM,ADMIN_KANTOR,MARKETING activityCancelSchema

backend/src/modules/scheduling/routes.js
12 GET /api/v1/schedules/conflicts ADMIN_SISTEM,ADMIN_KANTOR,AHLI_K3,PIMPINAN –
57 GET /api/v1/schedules/approvals PIMPINAN,ADMIN_KANTOR,ADMIN_SISTEM –
89 GET /api/v1/schedules/activities ADMIN_SISTEM,ADMIN_KANTOR,PIMPINAN,AHLI_K3,INSPECTOR –
133 GET /api/v1/schedules – –

backend/src/modules/inspections/routes.js
273 GET /api/v1/inspections/templates/resolve – –
472 GET /api/v1/inspections/templates – –
537 POST /api/v1/inspections/templates ADMIN_SISTEM,PIMPINAN templateCreateSchema
682 GET /api/v1/inspections/templates/:id/versions ADMIN_SISTEM,PIMPINAN,ADMIN_KANTOR –
709 POST /api/v1/inspections/templates/:id/versions ADMIN_SISTEM,PIMPINAN –
789 PATCH /api/v1/inspections/templates/versions/:versionId/validate ADMIN_SISTEM,PIMPINAN –
822 GET /api/v1/inspections – –
957 POST /api/v1/inspections/start AHLI_K3,INSPECTOR startInspectionSchema
1196 GET /api/v1/inspections/:id – –
1345 GET /api/v1/inspections/:id/recommendation-letter.pdf – –
1474 PUT /api/v1/inspections/:id/draft AHLI_K3,INSPECTOR,ADMIN_SISTEM saveDraftSchema
1704 POST /api/v1/inspections/:id/findings AHLI_K3 findingSchema
1725 POST /api/v1/inspections/:id/findings/:findingId/photos AHLI_K3,INSPECTOR,ADMIN_SISTEM –
1775 POST /api/v1/inspections/:id/doc-categories AHLI_K3,INSPECTOR,ADMIN_KANTOR,ADMIN_SISTEM –
1822 PATCH /api/v1/inspections/:id/doc-categories/reorder AHLI_K3,INSPECTOR,ADMIN_KANTOR,ADMIN_SISTEM –
1868 PATCH /api/v1/inspections/:id/doc-categories/:categoryId AHLI_K3,INSPECTOR,ADMIN_KANTOR,ADMIN_SISTEM –
1907 DELETE /api/v1/inspections/:id/doc-categories/:categoryId AHLI_K3,INSPECTOR,ADMIN_KANTOR,ADMIN_SISTEM –
1948 POST /api/v1/inspections/:id/photos AHLI_K3,INSPECTOR,ADMIN_KANTOR,ADMIN_SISTEM –
2037 PATCH /api/v1/inspections/:id/photos/reorder INSPECTOR,AHLI_K3,ADMIN_KANTOR,ADMIN_SISTEM –
2074 PUT /api/v1/inspections/:id/photos/:photoId/replace INSPECTOR,AHLI_K3,ADMIN_KANTOR,ADMIN_SISTEM –
2136 PATCH /api/v1/inspections/:id/photos/:photoId INSPECTOR,AHLI_K3,ADMIN_KANTOR,ADMIN_SISTEM –
2182 DELETE /api/v1/inspections/:id/photos/:photoId INSPECTOR,AHLI_K3,ADMIN_KANTOR,ADMIN_SISTEM –
2212 POST /api/v1/inspections/:id/signatures AHLI_K3,INSPECTOR,ADMIN_SISTEM signatureSchema
2306 POST /api/v1/inspections/:id/submit AHLI_K3,INSPECTOR,ADMIN_SISTEM –
2736 POST /api/v1/inspections/:id/reopen ADMIN_SISTEM,ADMIN_KANTOR,PIMPINAN,AHLI_K3,INSPECTOR reopenSchema
2920 GET /api/v1/inspections/:id/bap/pdf – –
2935 GET /api/v1/inspections/:id/bap/docx – –
3097 GET /api/v1/inspections/:id/lhpp/docx – –
3115 GET /api/v1/inspections/:id/lhpp/pdf – –

backend/src/modules/bap/routes.js
426 GET /api/v1/bap/scopes – –
440 POST /api/v1/bap/prepare AHLI_K3,INSPECTOR,ADMIN_SISTEM,ADMIN_KANTOR prepareBapSchema
628 GET /api/v1/bap – –
724 GET /api/v1/bap/:id – –
746 PUT /api/v1/bap/:id/draft AHLI_K3,INSPECTOR,ADMIN_KANTOR,ADMIN_SISTEM updateBapDraftSchema
854 POST /api/v1/bap/:id/signatures AHLI_K3,INSPECTOR,ADMIN_KANTOR,ADMIN_SISTEM bapSignatureSchema
982 POST /api/v1/bap/:id/finalize ADMIN_KANTOR,ADMIN_SISTEM –
1184 POST /api/v1/bap/:id/reopen ADMIN_SISTEM,ADMIN_KANTOR,AHLI_K3 reopenBapSchema
1282 GET /api/v1/bap/:id/pdf – –
1314 GET /api/v1/bap/:id/docx – –
1337 POST /api/v1/bap/:id/share-log – –
1373 GET /api/v1/bap/order/:orderId/batch-pdf – –

backend/src/modules/lhpp/routes.js
397 GET /api/v1/lhpp – –
509 GET /api/v1/lhpp/eligible-ak3 ADMIN_KANTOR,ADMIN_SISTEM,PIMPINAN,MANAGER,AHLI_K3,INSPECTOR –
559 GET /api/v1/lhpp/monitoring ADMIN_SISTEM,ADMIN_KANTOR,AHLI_K3,INSPECTOR,PIMPINAN,MANAGER,MARKETING –
779 GET /api/v1/lhpp/:id – –
815 POST /api/v1/lhpp/:id/validate ADMIN_KANTOR,ADMIN_SISTEM –
851 PUT /api/v1/lhpp/:id/draft AHLI_K3,INSPECTOR,ADMIN_SISTEM updateDraftSchema
922 POST /api/v1/lhpp/:id/photos AHLI_K3,INSPECTOR,ADMIN_SISTEM –
956 DELETE /api/v1/lhpp/:id/photos/:photoId AHLI_K3,INSPECTOR,ADMIN_SISTEM –
991 PATCH /api/v1/lhpp/:id/photos/:photoId AHLI_K3,INSPECTOR,ADMIN_KANTOR,ADMIN_SISTEM –
1037 POST /api/v1/lhpp/:id/document AHLI_K3,INSPECTOR –
1119 POST /api/v1/lhpp/:id/submit-finalization AHLI_K3,INSPECTOR,ADMIN_SISTEM –
1204 POST /api/v1/lhpp/:id/finalize ADMIN_KANTOR,ADMIN_SISTEM –
1280 POST /api/v1/lhpp/:id/return ADMIN_KANTOR,ADMIN_SISTEM returnLhppSchema
1389 POST /api/v1/lhpp/:id/submit-to-admin AHLI_K3,INSPECTOR,ADMIN_SISTEM submitToAdminSchema
1498 POST /api/v1/lhpp/:id/admin-review ADMIN_KANTOR,ADMIN_SISTEM adminReviewSchema
1670 POST /api/v1/lhpp/:id/ak3-approve AHLI_K3,INSPECTOR ak3ApproveSchema
1830 POST /api/v1/lhpp/:id/ak3-return AHLI_K3,INSPECTOR ak3ReturnSchema
1932 PATCH /api/v1/lhpp/:id/distribution ADMIN_KANTOR,ADMIN_SISTEM distributionUpdateSchema
2128 POST /api/v1/lhpp/:id/review ADMIN_SISTEM,ADMIN_KANTOR –
2131 POST /api/v1/lhpp/:id/submit-review INSPECTOR –
2136 GET /api/v1/lhpp/:id/pdf – –
2186 GET /api/v1/lhpp/:id/uploaded-document – –
2228 GET /api/v1/lhpp/:id/docx – –
2289 POST /api/v1/lhpp/:id/deliveries ADMIN_SISTEM,ADMIN_KANTOR deliverySchema

backend/src/modules/lhpp-templates/routes.js
90 GET /api/v1/lhpp-templates/placeholders – –
98 GET /api/v1/lhpp-templates – –
164 GET /api/v1/lhpp-templates/resolve – –
183 GET /api/v1/lhpp-templates/:id – –
234 POST /api/v1/lhpp-templates ADMIN_SISTEM createTemplateSchema
331 PUT /api/v1/lhpp-templates/:id ADMIN_SISTEM updateTemplateSchema
399 POST /api/v1/lhpp-templates/:id/versions ADMIN_SISTEM createVersionSchema
488 PATCH /api/v1/lhpp-templates/:id/status ADMIN_SISTEM –
528 POST /api/v1/lhpp-templates/:id/preview – –
590 POST /api/v1/lhpp-templates/:id/upload-docx ADMIN_SISTEM –
686 DELETE /api/v1/lhpp-templates/:id/docx ADMIN_SISTEM –
729 GET /api/v1/lhpp-templates/:id/docx-download ADMIN_SISTEM,ADMIN_KANTOR –
757 POST /api/v1/lhpp-templates/:id/preview-docx ADMIN_SISTEM,ADMIN_KANTOR –

backend/src/modules/suket/routes.js
66 GET /api/v1/suket/monitoring ADMIN_SISTEM,ADMIN_KANTOR,PIMPINAN,MANAGER,MARKETING,AHLI_K3,INSPECTOR –
191 GET /api/v1/suket ADMIN_SISTEM,ADMIN_KANTOR,PIMPINAN –
246 GET /api/v1/suket/:id ADMIN_SISTEM,ADMIN_KANTOR,PIMPINAN –
290 POST /api/v1/suket ADMIN_SISTEM,ADMIN_KANTOR createSuketSchema
379 PATCH /api/v1/suket/:id ADMIN_SISTEM,ADMIN_KANTOR updateSuketSchema
457 POST /api/v1/suket/:id/scan ADMIN_SISTEM,ADMIN_KANTOR –
492 GET /api/v1/suket/:id/qr-sticker.pdf – –
529 POST /api/v1/suket/:id/followups ADMIN_SISTEM,ADMIN_KANTOR followupSchema

backend/src/modules/reminders/routes.js
154 GET /api/v1/reminders – –
314 PATCH /api/v1/reminders/units/:objectId/validity ADMIN_SISTEM,MARKETING,ADMIN_KANTOR unitValiditySchema
365 GET /api/v1/reminders/units/:objectId/followups ADMIN_SISTEM,MARKETING,ADMIN_KANTOR,PIMPINAN –
388 POST /api/v1/reminders/units/:objectId/followups ADMIN_SISTEM,MARKETING,ADMIN_KANTOR followupSchema
447 POST /api/v1/reminders/units/:objectId/create-renewal-order ADMIN_SISTEM,MARKETING,ADMIN_KANTOR –
555 POST /api/v1/reminders/run-dispatch ADMIN_SISTEM,ADMIN_KANTOR –
566 GET /api/v1/reminders/client-channels – –
569 GET /api/v1/reminders/client-log – –
590 POST /api/v1/reminders/:suketId/create-renewal-order ADMIN_SISTEM,ADMIN_KANTOR,MARKETING –

backend/src/modules/portal/routes.js
23 POST /api/v1/portal/tokens ADMIN_SISTEM,ADMIN_KANTOR –
55 GET /api/v1/portal/tokens/client/:clientId ADMIN_SISTEM,ADMIN_KANTOR,PIMPINAN –
73 PATCH /api/v1/portal/tokens/:id/revoke ADMIN_SISTEM,ADMIN_KANTOR –
98 GET /api/v1/portal/access/:token – –

backend/src/modules/distributions/routes.js
73 GET /api/v1/distributions – –
174 GET /api/v1/distributions/summary – –
194 POST /api/v1/distributions ADMIN_KANTOR,ADMIN_SISTEM createDistributionSchema
303 PATCH /api/v1/distributions/:id/status ADMIN_KANTOR,ADMIN_SISTEM updateDistributionStatusSchema
413 GET /api/v1/distributions/orders/:orderId/bast/pdf ADMIN_SISTEM,ADMIN_KANTOR,PIMPINAN,MANAGER,MARKETING –
517 GET /api/v1/distributions/:id/bast/pdf ADMIN_SISTEM,ADMIN_KANTOR,PIMPINAN,MANAGER,MARKETING –

backend/src/modules/notifications/routes.js
9 GET /api/v1/notifications – –
39 PATCH /api/v1/notifications/:id/read – –
54 POST /api/v1/notifications/read-all – –

backend/src/modules/operational-issues/routes.js
75 GET /api/v1/issues – –
131 POST /api/v1/issues ADMIN_SISTEM,ADMIN_KANTOR,INSPECTOR createSchema
191 GET /api/v1/issues/:id – –
214 PATCH /api/v1/issues/:id ADMIN_SISTEM,ADMIN_KANTOR updateSchema
264 POST /api/v1/issues/:id/evidence ADMIN_SISTEM,ADMIN_KANTOR,INSPECTOR –

backend/src/modules/audit-log/routes.js
10 GET /api/v1/audit-logs – –

backend/src/modules/dashboard-files.js
218 GET /api/v1/dashboard/summary – –
860 GET /api/v1/dashboard/work-queue – –
1208 GET /api/v1/dashboard/export-recap.csv ADMIN_SISTEM,ADMIN_KANTOR,PIMPINAN –
1334 GET /api/v1/dashboard/files/:fileId – –

backend/src/modules/search/routes.js
9 GET /api/v1/search – –

backend/src/modules/verify/routes.js
9 GET /api/v1/verify/:code – –

backend/src/modules/system-settings/routes.js
367 GET /api/v1/system-settings ADMIN_SISTEM,ADMIN_KANTOR,PIMPINAN –
429 GET /api/v1/system-settings/keys/:key ADMIN_SISTEM,ADMIN_KANTOR –
453 PUT /api/v1/system-settings/keys/:key ADMIN_SISTEM updateSettingSchema
563 GET /api/v1/system-settings/calibration-tools ADMIN_SISTEM,ADMIN_KANTOR,PIMPINAN –
572 POST /api/v1/system-settings/calibration-tools ADMIN_SISTEM calibrationToolSchema
616 PUT /api/v1/system-settings/calibration-tools/:code ADMIN_SISTEM calibrationToolSchema
665 DELETE /api/v1/system-settings/calibration-tools/:code ADMIN_SISTEM –
716 PUT /api/v1/system-settings/categories/:id ADMIN_SISTEM updateCategorySchema
771 GET /api/v1/system-settings/checklists ADMIN_SISTEM,ADMIN_KANTOR –
850 POST /api/v1/system-settings/checklists/versions ADMIN_SISTEM createVersionSchema
939 POST /api/v1/system-settings/checklists/items ADMIN_SISTEM createChecklistItemSchema
1015 PUT /api/v1/system-settings/checklists/items/:id ADMIN_SISTEM updateChecklistItemSchema
1100 DELETE /api/v1/system-settings/checklists/items/:id ADMIN_SISTEM –
1149 POST /api/v1/system-settings/test-email ADMIN_SISTEM –
1163 POST /api/v1/system-settings/test-whatsapp ADMIN_SISTEM –
1177 GET /api/v1/system-settings/backups ADMIN_SISTEM –
1193 POST /api/v1/system-settings/backups ADMIN_SISTEM –
1248 POST /api/v1/system-settings/backups/:id/verify ADMIN_SISTEM –
1289 GET /api/v1/system-settings/backups/:id/download ADMIN_SISTEM –
```

Total deklarasi HTTP 237

**services** audit.js, client-reminders.js, docx-generator.js, docx-helpers.js, docx-template-filler.js, duration-sla.js, inspection-activities.js, lhpp-docx-templates.js, lhpp-equipment-docx-builder.js, lhpp-status.js, lhpp-template-service.js, logger.js, metrics.js, notifier.js, notify.js, order-revisions.js, pdf-generator.js, system-settings-service.js, workflow.js

**middleware** authenticate.js, authorize.js, error-handler.js, not-found.js, validate.js

**jobs** reminder-scheduler.js

**storage** file-storage.js

**utils** http.js

### Tabel dan relasi PostgreSQL lokal

Setiap baris memuat tabel dan FK keluar.

```text
assignments|FOREIGN KEY (assigned_by) REFERENCES users(id) / FOREIGN KEY (inspector_id) REFERENCES inspectors(user_id) / FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
audit_logs|FOREIGN KEY (user_id) REFERENCES users(id)
bap_documents|FOREIGN KEY (client_signature_file_id) REFERENCES file_attachments(id) / FOREIGN KEY (created_by) REFERENCES users(id) / FOREIGN KEY (finalized_by) REFERENCES users(id) / FOREIGN KEY (inspection_id) REFERENCES inspections(id) ON DELETE CASCADE / FOREIGN KEY (inspector_signature_file_id) REFERENCES file_attachments(id) / FOREIGN KEY (lhpp_id) REFERENCES lhpp_documents(id) ON DELETE SET NULL / FOREIGN KEY (object_id) REFERENCES test_objects(id) / FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE / FOREIGN KEY (pdf_file_id) REFERENCES file_attachments(id)
bap_revisions|FOREIGN KEY (actor_id) REFERENCES users(id) / FOREIGN KEY (bap_id) REFERENCES bap_documents(id) ON DELETE CASCADE
client_contacts|FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE / FOREIGN KEY (location_id) REFERENCES client_locations(id) ON DELETE SET NULL
client_locations|FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE
client_portal_tokens|FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE / FOREIGN KEY (created_by) REFERENCES users(id)
client_reminder_log|FOREIGN KEY (object_id) REFERENCES test_objects(id) ON DELETE CASCADE
clients|FOREIGN KEY (created_by) REFERENCES users(id)
database_backups|FOREIGN KEY (created_by) REFERENCES users(id)
delivery_logs|FOREIGN KEY (lhpp_id) REFERENCES lhpp_documents(id) ON DELETE CASCADE / FOREIGN KEY (recorded_by) REFERENCES users(id)
document_distributions|FOREIGN KEY (dispatched_by) REFERENCES users(id) / FOREIGN KEY (object_id) REFERENCES test_objects(id) ON DELETE CASCADE / FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE / FOREIGN KEY (proof_file_id) REFERENCES file_attachments(id)
equipment_groups|FOREIGN KEY (domain_code) REFERENCES inspection_domains(code) ON UPDATE CASCADE
equipment_types|FOREIGN KEY (domain_code) REFERENCES inspection_domains(code) ON UPDATE CASCADE / FOREIGN KEY (group_id) REFERENCES equipment_groups(id) ON DELETE RESTRICT / FOREIGN KEY (parent_id) REFERENCES equipment_types(id) ON DELETE RESTRICT
file_attachments|FOREIGN KEY (activity_id) REFERENCES inspection_activities(id) ON DELETE SET NULL / FOREIGN KEY (doc_category_id) REFERENCES inspection_doc_categories(id) ON DELETE SET NULL / FOREIGN KEY (object_id) REFERENCES test_objects(id) ON DELETE SET NULL / FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE SET NULL / FOREIGN KEY (uploaded_by) REFERENCES users(id)
inspection_activities|FOREIGN KEY (approved_by) REFERENCES users(id) / FOREIGN KEY (created_by) REFERENCES users(id) / FOREIGN KEY (inspection_type_code) REFERENCES inspection_types(code) ON UPDATE CASCADE / FOREIGN KEY (inspector_id) REFERENCES inspectors(user_id) / FOREIGN KEY (object_id) REFERENCES test_objects(id) / FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE / FOREIGN KEY (order_object_id) REFERENCES order_objects(id) ON DELETE CASCADE / FOREIGN KEY (proposed_by) REFERENCES users(id)
inspection_activity_history|FOREIGN KEY (activity_id) REFERENCES inspection_activities(id) ON DELETE CASCADE / FOREIGN KEY (actor_id) REFERENCES users(id)
inspection_doc_categories|FOREIGN KEY (activity_id) REFERENCES inspection_activities(id) ON DELETE SET NULL / FOREIGN KEY (created_by) REFERENCES users(id) / FOREIGN KEY (inspection_id) REFERENCES inspections(id) ON DELETE CASCADE / FOREIGN KEY (object_id) REFERENCES test_objects(id) ON DELETE CASCADE / FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
inspection_domains|FOREIGN KEY (legacy_category_id) REFERENCES object_categories(id)
inspection_findings|FOREIGN KEY (inspection_id) REFERENCES inspections(id) ON DELETE CASCADE / FOREIGN KEY (item_id) REFERENCES inspection_template_items(id) ON DELETE SET NULL
inspection_results|FOREIGN KEY (inspection_id) REFERENCES inspections(id) ON DELETE CASCADE / FOREIGN KEY (item_id) REFERENCES inspection_template_items(id) ON DELETE CASCADE
inspection_revisions|FOREIGN KEY (inspection_id) REFERENCES inspections(id) ON DELETE CASCADE / FOREIGN KEY (opened_by) REFERENCES users(id)
inspection_signatures|FOREIGN KEY (file_id) REFERENCES file_attachments(id) / FOREIGN KEY (inspection_id) REFERENCES inspections(id) ON DELETE CASCADE
inspection_template_items|FOREIGN KEY (version_id) REFERENCES inspection_template_versions(id) ON DELETE CASCADE
inspection_template_versions|FOREIGN KEY (created_by) REFERENCES users(id) / FOREIGN KEY (template_id) REFERENCES inspection_templates(id) ON DELETE CASCADE / FOREIGN KEY (validated_by) REFERENCES users(id)
inspection_templates|FOREIGN KEY (category_id) REFERENCES object_categories(id) / FOREIGN KEY (created_by) REFERENCES users(id) / FOREIGN KEY (domain_code) REFERENCES inspection_domains(code) ON UPDATE CASCADE / FOREIGN KEY (equipment_group_id) REFERENCES equipment_groups(id) ON DELETE SET NULL / FOREIGN KEY (equipment_name_id) REFERENCES equipment_types(id) ON DELETE RESTRICT / FOREIGN KEY (equipment_type_id) REFERENCES equipment_types(id) ON DELETE RESTRICT / FOREIGN KEY (inspection_type_code) REFERENCES inspection_types(code) / FOREIGN KEY (subtype_id) REFERENCES equipment_types(id) ON DELETE RESTRICT
inspection_types|–
inspections|FOREIGN KEY (activity_id) REFERENCES inspection_activities(id) ON DELETE SET NULL / FOREIGN KEY (inspector_id) REFERENCES users(id) / FOREIGN KEY (object_id) REFERENCES test_objects(id) / FOREIGN KEY (order_id) REFERENCES orders(id) / FOREIGN KEY (template_version_id) REFERENCES inspection_template_versions(id) ON DELETE SET NULL
inspector_competencies|FOREIGN KEY (category_id) REFERENCES object_categories(id) / FOREIGN KEY (inspector_id) REFERENCES inspectors(user_id) ON DELETE CASCADE / FOREIGN KEY (license_file_id) REFERENCES file_attachments(id) ON DELETE SET NULL / FOREIGN KEY (skp_file_id) REFERENCES file_attachments(id) ON DELETE SET NULL
inspectors|FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
lhpp_distribution_history|FOREIGN KEY (actor_id) REFERENCES users(id) / FOREIGN KEY (lhpp_id) REFERENCES lhpp_documents(id) ON DELETE CASCADE / FOREIGN KEY (proof_file_id) REFERENCES file_attachments(id)
lhpp_documents|FOREIGN KEY (admin_reviewed_by) REFERENCES users(id) / FOREIGN KEY (ak3_approved_by) REFERENCES users(id) / FOREIGN KEY (approved_by) REFERENCES users(id) / FOREIGN KEY (bap_id) REFERENCES bap_documents(id) / FOREIGN KEY (client_proof_file_id) REFERENCES file_attachments(id) / FOREIGN KEY (client_sent_by) REFERENCES users(id) / FOREIGN KEY (dinas_proof_file_id) REFERENCES file_attachments(id) / FOREIGN KEY (dinas_sent_by) REFERENCES users(id) / FOREIGN KEY (docx_file_id) REFERENCES file_attachments(id) / FOREIGN KEY (equipment_subtype_id) REFERENCES equipment_types(id) / FOREIGN KEY (equipment_type_id) REFERENCES equipment_types(id) / FOREIGN KEY (finalized_by) REFERENCES users(id) / FOREIGN KEY (inspection_id) REFERENCES inspections(id) / FOREIGN KEY (inspection_type_code) REFERENCES inspection_types(code) / FOREIGN KEY (pdf_file_id) REFERENCES file_attachments(id) / FOREIGN KEY (prepared_by) REFERENCES users(id) / FOREIGN KEY (reviewed_by) REFERENCES users(id) / FOREIGN KEY (source_file_id) REFERENCES file_attachments(id) / FOREIGN KEY (specialist_ak3_id) REFERENCES users(id) / FOREIGN KEY (submitted_by) REFERENCES users(id) / FOREIGN KEY (template_version_id) REFERENCES lhpp_template_versions(id)
lhpp_revisions|FOREIGN KEY (actor_id) REFERENCES users(id) / FOREIGN KEY (lhpp_id) REFERENCES lhpp_documents(id) ON DELETE CASCADE
lhpp_template_versions|FOREIGN KEY (created_by) REFERENCES users(id) / FOREIGN KEY (docx_template_file_id) REFERENCES file_attachments(id) ON DELETE SET NULL / FOREIGN KEY (template_id) REFERENCES lhpp_templates(id) ON DELETE CASCADE
lhpp_templates|FOREIGN KEY (active_version_id) REFERENCES lhpp_template_versions(id) ON DELETE SET NULL / FOREIGN KEY (domain_code) REFERENCES inspection_domains(code) / FOREIGN KEY (equipment_group_id) REFERENCES equipment_groups(id) ON DELETE SET NULL / FOREIGN KEY (equipment_name_id) REFERENCES equipment_types(id) ON DELETE SET NULL / FOREIGN KEY (equipment_subtype_id) REFERENCES equipment_types(id) ON DELETE SET NULL / FOREIGN KEY (equipment_type_id) REFERENCES equipment_types(id) ON DELETE SET NULL / FOREIGN KEY (inspection_type_code) REFERENCES inspection_types(code) ON DELETE SET NULL
notifications|FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
object_categories|–
operational_issue_events|FOREIGN KEY (actor_id) REFERENCES users(id) / FOREIGN KEY (issue_id) REFERENCES operational_issues(id)
operational_issue_evidence|FOREIGN KEY (file_id) REFERENCES file_attachments(id) / FOREIGN KEY (issue_id) REFERENCES operational_issues(id) / FOREIGN KEY (uploaded_by) REFERENCES users(id)
operational_issues|FOREIGN KEY (assigned_to) REFERENCES users(id) / FOREIGN KEY (inspection_id) REFERENCES inspections(id) / FOREIGN KEY (object_id) REFERENCES test_objects(id) / FOREIGN KEY (order_id) REFERENCES orders(id) / FOREIGN KEY (reported_by) REFERENCES users(id)
order_objects|FOREIGN KEY (inspector_id) REFERENCES inspectors(user_id) / FOREIGN KEY (object_id) REFERENCES test_objects(id) / FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
order_revisions|FOREIGN KEY (actor_id) REFERENCES users(id) / FOREIGN KEY (order_id) REFERENCES orders(id)
order_status_history|FOREIGN KEY (changed_by) REFERENCES users(id) / FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
orders|FOREIGN KEY (client_id) REFERENCES clients(id) / FOREIGN KEY (contact_id) REFERENCES client_contacts(id) / FOREIGN KEY (created_by) REFERENCES users(id) / FOREIGN KEY (location_id) REFERENCES client_locations(id) / FOREIGN KEY (po_attachment_id) REFERENCES file_attachments(id) / FOREIGN KEY (renewal_of_suket) REFERENCES suket_documents(id)
refresh_sessions|FOREIGN KEY (replaced_by) REFERENCES refresh_sessions(id) / FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
reminder_dispatches|–
renewal_followups|FOREIGN KEY (object_id) REFERENCES test_objects(id) ON DELETE CASCADE / FOREIGN KEY (recorded_by) REFERENCES users(id) / FOREIGN KEY (suket_id) REFERENCES suket_documents(id) ON DELETE CASCADE
schedule_changes|FOREIGN KEY (changed_by) REFERENCES users(id) / FOREIGN KEY (schedule_id) REFERENCES schedules(id) ON DELETE CASCADE
schedules|FOREIGN KEY (created_by) REFERENCES users(id) / FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
schema_migrations|–
suket_documents|FOREIGN KEY (created_by) REFERENCES users(id) / FOREIGN KEY (lhpp_id) REFERENCES lhpp_documents(id) / FOREIGN KEY (object_id) REFERENCES test_objects(id) / FOREIGN KEY (scan_file_id) REFERENCES file_attachments(id)
suket_status_history|FOREIGN KEY (actor_id) REFERENCES users(id) / FOREIGN KEY (suket_id) REFERENCES suket_documents(id) ON DELETE CASCADE
system_settings|FOREIGN KEY (updated_by) REFERENCES users(id)
test_objects|FOREIGN KEY (category_id) REFERENCES object_categories(id) / FOREIGN KEY (client_id) REFERENCES clients(id) / FOREIGN KEY (created_by) REFERENCES users(id) / FOREIGN KEY (equipment_group_id) REFERENCES equipment_groups(id) ON DELETE RESTRICT / FOREIGN KEY (equipment_name_id) REFERENCES equipment_types(id) ON DELETE RESTRICT / FOREIGN KEY (equipment_subtype_id) REFERENCES equipment_types(id) ON DELETE RESTRICT / FOREIGN KEY (equipment_type_id) REFERENCES equipment_types(id) ON DELETE RESTRICT / FOREIGN KEY (inspection_type_code) REFERENCES inspection_types(code) / FOREIGN KEY (location_id) REFERENCES client_locations(id)
users|FOREIGN KEY (signature_file_id) REFERENCES file_attachments(id) ON DELETE SET NULL
```

### Berkas uji yang dijalankan


**backend/src** admin-kantor-v2-workflow.test.js, api.test.js, assignment-letter-pdf.test.js, bap-sharing-and-inspector-signature.test.js, config-env.test.js, document-ownership.test.js, docx-template-filler.test.js, docx-visual-condition.test.js, dynamic-equipment-master.test.js, dynamic-lhpp-engine.test.js, frontend-api-contract.test.js, independent-bap-and-lhpp-redesign.test.js, inspection-activities-workflow.test.js, lhpp-8chapter-workflow.test.js, lhpp-pdf-generator.test.js, lhpp-workflow-and-monitoring.test.js, marketing-order-multiunit.test.js, marketing-workflow.test.js, papa-equipment-taxonomy.test.js, production-hardening.test.js, qa-security-and-integrity.test.js, reality-audit-features.test.js, reengineering-features.test.js, role-permission-negative.test.js, saved-digital-signature.test.js, search-and-workqueue.test.js, security-hardening.test.js, super-admin-v2-workspace.test.js, three-level-equipment-and-checklist.test.js, uat-e2e.test.js

**frontend/src** AdminKantorWorkspaceV2.test.jsx, App.test.jsx, AuditLogPage.test.jsx, CreateSuketModal.test.jsx, DistributionTable.test.jsx, ExecutiveWorkspaceRedesign.test.jsx, LhppMonitoringView.test.jsx, MarketingWorkspaceRedesign.test.jsx, MobileBottomNav.test.jsx, PoSidebarAndModal.test.jsx, PrivacyNoticePage.test.jsx, SuketPage.test.jsx, SuperAdminWorkspace.test.jsx, WorkflowRoleSeparation.test.jsx, offline-sync.test.js
