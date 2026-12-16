# Audit operasional pascadeploy URD

## Rilis produksi · 16 Desember 2026

Aplikasi `6d54d9f` telah dirilis ke VPS dengan persetujuan pengguna. Kedua domain sehat dalam pemeriksaan pascarilis. Alur unggah dan pengisian placeholder Word oleh Admin Sistem lulus uji melalui HTTPS produksi. Bagian historis di bawah mencatat status sebelum rilis. Layanan pengiriman eksternal dan penerimaan template operasional per bidang memiliki bukti terpisah.

## Strategi template LHPP yang disepakati

Admin Sistem mengunggah Word per bidang atau jenis alat. Template Word menentukan layout draf. Sistem mengisi placeholder identitas, data teknis yang tercatat, dan media yang didukung. Admin dapat menyertakan halaman SKP yang relevan di file Word. Jika hasil akhir diperlukan dalam PDF, ekspor dari Word dan unggah berkas tersebut untuk ditinjau sebelum pengesahan. Generator PDF bawaan tetap tersedia sebagai jalur terpisah.

Penerimaan dilakukan pada setiap template yang akan digunakan. Bukti 1:1 generator PDF bawaan pada bagian historis di bawah tidak menjadi sasaran implementasi template Word. Tata letak setiap berkas yang diunggah tetap perlu diperiksa di Word.

## Verifikasi staging lokal · 16 Desember 2026

Docker dengan PostgreSQL 16.16 dan Nginx berjalan pada loopback Mac. Basis data sintetis menerima 49 migrasi. Halaman masuk dan endpoint kesehatan merespons 200. Akses LHPP tanpa sesi ditolak 401. Ini menutup kendala ketersediaan staging lokal. Pemeriksaan HTTPS dan pengiriman melalui penyedia sungguhan memerlukan lingkungan yang terhubung ke penyedia.

- IPP menampilkan identitas dan bagian alat ukur. Hasil serta jarak pembumian memakai data rekaman.
- Instalasi Listrik menyatukan Data Umum dan Data Teknis seperti acuan. Daya PLN dan tegangan berada pada kolom yang sesuai. Pengukuran pembumian muncul jika titik ukur diisi.
- Fire Alarm memiliki blok pemeriksa, dokumen dan peralatan. Matriks zona mengulang header saat pindah halaman dan mengosongkan status yang belum dicatat.
- Chrome memuat PDF sintetis 54 halaman sampai akhir pada lebar 390 dan 1280 piksel. Canvas terdapat pada halaman di sekitar area tampilan. Pengukuran singkat masih menunjukkan jeda dan belum mewakili ponsel fisik.
- Status penerimaan visual tetap terbuka. Perbandingan masih menunjukkan perbedaan jarak, ketebalan garis, susunan isi dan kelengkapan data per bidang. Kolom baru dengan sumber kosong tidak boleh diisi memakai angka atau hasil dari laporan contoh.

Rilis produksi tetap menunggu persetujuan, hasil penerimaan dokumen per bidang, keputusan waktu penomoran, dan verifikasi kanal yang wajib untuk operasional.

## Pembaruan Tahap 2 · 16 Desember 2026

**PRODUCTION AT RISK.** Kandidat mencakup migrasi 047–049. Produksi terakhir diperiksa pada commit `bb7c655` dengan 46 migrasi. Kedua domain merespons 200 untuk halaman masuk dan endpoint kesiapan saat pemeriksaan baca saja. Hasil tersebut berlaku untuk versi yang sedang berjalan.

- PO selesai setelah setiap aktivitas aktif memiliki LHPP sah dan setiap unit aktif memiliki BAP final. Distribusi dipantau per tujuan, sehingga dokumen yang belum dikirim tetap muncul setelah PO selesai.
- Admin dapat menandai dan menyelesaikan pemeriksaan ulang Suket. Penanda `perlu_dicek` dapat difilter dan dicatat dalam riwayat. Status pengajuan tetap mengikuti alurnya sendiri.
- **DECISION REQUIRED** untuk waktu alokasi nomor LHPP. Alokasi saat pengesahan AK3 masih berlaku. Pastikan nomor pada isi berkas cocok dengan nomor registri sebelum distribusi.
- Persetujuan visual LHPP masih terbuka. Sampul memiliki ukuran halaman yang cocok untuk tujuh acuan. Perbedaan isi IPP, LIS dan Fire Alarm masih terlihat. Referensi LE dan lampiran SKP resmi yang sesuai dengan penugasan perlu dikonfirmasi.
- Rilis produksi memerlukan persetujuan sesuai mandat audit. UAT staging PostgreSQL 16, pengiriman WA/email dan Web Push sungguhan, serta pemulihan backup produksi belum dibuktikan.

Bagian A dan seterusnya menyimpan hasil audit awal. Gunakan pembaruan ini dan bukti Tahap 2 untuk status terkini.

15 Desember 2026 · PT Upaya Riksa Daya · **PRODUCTION AT RISK**

[Register temuan](POST_DEPLOYMENT_DEFECT_REGISTER.md) · [Log perbaikan dan rollback](POST_DEPLOYMENT_REMEDIATION_LOG.md) · [Bukti dan inventaris](POST_DEPLOYMENT_TEST_EVIDENCE.md)

## A. Ringkasan eksekutif

Tunda perluasan operasional dan penerbitan dokumen tanpa pemeriksaan manual. Kedua domain merespons, tetapi kode dasar memungkinkan Admin melakukan finalisasi langsung. Selain itu, penerbitan melalui AK3 belum dikenali secara konsisten oleh verifikasi, Suket dan distribusi. BAP dibuat per unit sementara aktivitas bisa lebih dari satu. Perbedaan tingkat pencatatan ini memengaruhi izin akses dan penutupan PO.

Regresi lokal terakhir lulus 301 tes backend dan 60 tes frontend. Perubahan masih lokal. Belum ada bukti seluruh alur berjalan di staging dan belum ada rilis perbaikan ke VPS. Tidak ada bukti dari pemeriksaan terbatas ini bahwa klien benar-benar menerima dokumen yang salah.

Sampai rilis terverifikasi, Admin perlu mencocokkan penugasan spesialis, persetujuan, nomor pada berkas, semua aktivitas dan bukti kirim per tujuan sebelum menyerahkan dokumen atau menutup PO.

## B. Lingkungan dan baseline

|Lingkungan|Bukti dan batas|
|---|---|
|PRODUCTION|[myurd.tech](https://myurd.tech) dan [app.upayariksadaya.id](https://app.upayariksadaya.id) HTTPS, ready 200. Basis URL aplikasi mengarah ke subdomain. CORS memuat kedua origin. Frontend memakai /api/v1 relatif. Perpindahan sesi antarorigin belum diuji.|
|Rilis|HEAD VPS bb7c6552a1e47bf56aed3a19df5c43f755ca10bb sama dengan referensi origin/main lokal. Nama branch aktif VPS belum dijadikan bukti. FE dan BE versi paket 1.0.0, Node 22.24, PostgreSQL 16.16. Aset login myurd.tech index-UKRiwdFx.js cocok dengan nama aset build awal lokal. Ini belum membuktikan identitas seluruh image.|
|Runtime|SHA-256 routes LHPP 979da62f79eb4cb804b5fc0dc1788b943e81fb6126a86d0998d11ec3c5cf5773 dan duration-sla c882b050bd3b946aa10ea7b4919a87bb687c8d4bd7144fa75381e52d5a12a945 cocok dengan baseline lokal. Docker backend dan DB healthy, FE dan nginx berjalan. nginx 1.30.9, HSTS aktif dan berulang di API. Storage /app/storage/uploads. Pengingat klien otomatis nonaktif.|
|LOCAL|Node 22.20, PostgreSQL 18.3, basis 9b4d3b6102d48b1c7576b5744394d4cdf304f36f. Ada 32 berkas berbeda dari referensi rilis sebelum patch. Cabang codex/urd-operational-audit. Proses lokal dihentikan setelah uji.|
|STAGING|BLOCKED. Belum ada target staging terverifikasi. Tidak dilakukan transaksi uji pada produksi.|

## C. Matriks fitur

Status berikut untuk lingkup LOCAL kecuali E6. PASS hanya berlaku pada tindakan dan hasil yang disebutkan. Singkatan AK3 mengacu pada spesialis yang ditunjuk. Hak aktual dilihat dari middleware dan objek. Inventaris pada lampiran E memuat rute, menu, 237 kombinasi metode dan jalur HTTP termasuk alias, sumber handler, validator, service, tabel dan FK.

|Modul dan pelaku|Masukan, proses dan hasil yang diharapkan|Hasil teramati|Status|Bukti|
|---|---|---|---|---|
|Autentikasi, semua akun|Login, refresh, pembatasan akun dan sesi|Validasi kosong dan sejumlah kasus token/akun lulus. Login ulang lintas domain belum diuji|PARTIAL|E5, browser|
|Dashboard dan pencarian, seluruh peran|Ringkasan unit, tugas dan dokumen sesuai peran|Suite antrean serta monitoring lulus. Kesetaraan semua penghitung saat aktivitas ganda belum terbukti|PARTIAL|search-and-workqueue, E1|
|Klien dan objek, Marketing/Admin|Simpan identitas serta nomor seri, kaitkan ke order|Pembuatan dan pengambilan data lewat PO berhasil. Semua varian edit dan arsip belum dicoba|PARTIAL|E1|
|Master alat, Admin Sistem|Pilih bidang, kelompok, nama dan tipe inspeksi|Skenario struktur tiga tingkat dan master dinamis lulus|PASS|dynamic-equipment-master, three-level-equipment-and-checklist|
|PO, Marketing|Buat satu PO berisi beberapa unit, jadwal dan jenis inspeksi|Aktivitas terpisah, riwayat tersimpan dan penutupan manual dini ditolak|PASS|E1|
|Penyelesaian aktivitas kedua, Admin|Selesaikan setiap aktivitas tanpa mengubah saudara|Relasi akhir BAP tunggal belum menjelaskan aktivitas kedua|PARTIAL|URD-11|
|Jadwal, Admin dan Manager|Usulan, keputusan, penugasan dan deteksi benturan|Penugasan setelah persetujuan dan penolakan di luar periode diuji. Seluruh kombinasi jadwal bentrok belum diuji|PARTIAL|inspection-activities-workflow|
|Lapangan, Inspector|Data Umum dan Dokumentasi terpisah dari master, kategori dan keterangan tersimpan|Draf dan DOCX dengan 20 foto diuji. Dashboard membuka modal, rute inspections mengarah ke BAP. Kamera perangkat fisik belum diuji|PARTIAL|E2/E3|
|BAP, Inspector/PIC/Admin|BAP mandiri, tanda tangan, PDF dan revisi sesuai unit|Uji tanda tangan dan isi PDF lulus. Generator tidak menggambar QR pada bagian BAP yang ditinjau. Kesamaan visual preview dan hasil cetak belum diuji menyeluruh|PARTIAL|E3, bap-sharing-and-inspector-signature|
|LHPP, Inspector/Admin/AK3|Unggah, review, revisi, pengesahan dan kembali ke Admin|Jalur API dan audit lulus termasuk penolakan langsung, status akhir MENUNGGU_DISTRIBUSI_ADMIN|PASS|E2|
|Template dan lampiran, Admin Sistem/Inspector|Word I–VIII, Bab II–VII dapat disunting, foto dan caption di VIII|Struktur XML dan generator diuji. Belum dibandingkan seluruh halaman cetak dan kecocokan SKP tiap petugas|PARTIAL|E3|
|Surat Tugas, Admin/Inspector|Manager aktif pertama, jabatan INSPECTOR, tanpa nomor SKP dalam kolom|Teks PDF dan kasus tanpa Manager diperiksa|PASS|E3|
|Manager|Pantau jadwal dan progres tanpa penerbitan atau distribusi|Telemetry lapangan dan kasus negatif hak tulis lulus|PASS|E2/E5|
|Distribusi, Admin|Tanggal aktual, klien dan dinas terpisah, bukti, BAST dan histori|Retry PATCH lulus. Sinkronisasi dua modul belum dibuktikan|PARTIAL|E4, URD-10|
|Durasi, Admin dan Manager|Batas warna per hari WIB dan tanggal kosong|Uji fungsi dan monitoring lulus untuk ambang yang dicatat|PASS|E4|
|Suket, Admin|Registrasi, histori, terbit, masa berlaku, cek pengajuan|Validasi dan histori lulus. Penanda perlu_dicek tidak ditemukan|FAIL|E2, URD-12|
|Verifikasi dan portal, publik/klien|Kode dokumen cocok, token portal membatasi pelanggan|Kode dan hash diuji. Seluruh skenario akses portal, penarikan token dan arsip belum diuji|PARTIAL|E2/E5|
|Pengingat dan notifikasi, Admin|Pekerjaan harian, log per kanal dan anti duplikasi|Simulasi lulus. Scheduler pukul 07 waktu proses. Zona runtime dan pengiriman nyata belum dibuktikan|PARTIAL|api, reminder-scheduler|
|Email dan WhatsApp nyata|Pesan uji dengan tujuan terkendali|Tidak dikirim ke pelanggan|NOT TESTED|E6|
|Riwayat, audit, Admin Sistem|Aksi per pengguna, objek dan dokumen dapat ditelusuri|UAT memeriksa audit PO, jadwal, AK3, BAP dan distribusi|PASS|uat-e2e|
|Pengguna, kompetensi dan pengaturan|Peran, akun aktif, konfigurasi dan tanda tangan tersimpan|Uji RBAC, spesialis, profil dan tanda tangan lulus. Rotasi kredensial eksternal tidak dilakukan|PARTIAL|E5, saved-digital-signature|
|Kendala operasional, petugas|Lapor, tanggapi dan tutup sesuai peran|Inventaris tersedia, siklus lintas peran belum diuji terpisah|NOT TESTED|operational-issues|
|Responsif dan offline|Navigasi mobile, pemulihan saat jaringan putus|Login sempit, komponen dan offline-sync diuji, sesi kerja lapangan penuh belum diuji|PARTIAL|E, MobileBottomNav|
|Operasi, Admin Sistem|Service tersedia dan backup dapat dipulihkan|Kesiapan produksi dan restore lokal teramati. Restore produksi terisolasi belum dijalankan|PARTIAL|E6|

## D. Register cacat

[Register lengkap](POST_DEPLOYMENT_DEFECT_REGISTER.md) memuat peran, dampak, langkah reproduksi, akar masalah, risiko regresi dan status setiap ID. URD-01 hingga 09 mendapat koreksi lokal pada lingkup yang diuji. URD-10 hingga 14 tetap terbuka atau memerlukan keputusan. Tidak semua baris merupakan insiden produksi terkonfirmasi.

## E. Database

Daftar 46 migrasi sama berdasarkan digest nama terurut 11cd3461f131686542a314dc4372be88. Isi setiap migrasi belum dibandingkan. Pemeriksaan agregat produksi menemukan nol constraint belum tervalidasi, nol grup LHPP atau BAP ganda per inspection_id non-null, nol pada sampel status final/terbit/proses distribusi/selesai tanpa waktu persetujuan dan nol tanggal pengiriman mendatang yang diperiksa. Cakupan ini tidak membuktikan konsistensi seluruh transaksi.

Satu order_objects dapat memiliki beberapa inspection_activities. Ringkasan harus menghitung unit unik. BAP mengacu ke pasangan PO dan alat, LHPP ke inspeksi, Suket ke LHPP. Pengujian konkurensi hanya mencakup sebagian transaksi. EXPLAIN ANALYZE lokal pada sampel dua baris LHPP sekitar 0,064 ms tidak mewakili volume produksi. Tidak ada DDL baru. Timer backup dan certbot aktif, dua berkas kandidat backup terdeteksi. Retensi, salinan luar VPS dan waktu pemulihan masih perlu dibuktikan.

## F. Keamanan

Risiko utama ada pada otorisasi POST finalize, penugasan spesialis, akses unit dalam PO yang sama dan integritas dokumen yang didistribusikan. API memeriksa hak dan status tanpa bergantung pada tombol FE. Middleware menyetarakan INSPECTOR dengan AHLI_K3 serta MANAGER dengan PIMPINAN. Marketing dan Admin Kantor tetap terpisah. Penunjukan spesialis menggunakan kompetensi kategori dan masa berlaku. Kebijakan pemisahan orang penyusun dan pengesah serta kecocokan subjenis memerlukan konfirmasi pemilik teknis.

Pemeriksaan struktur unggahan terbatas. Dokumen yang dapat dibuka belum tentu benar isinya. Uji storage setelah restart, file berukuran besar, akses semua jalur unduh, pencabutan sesi serta pengujian dua operator masih diperlukan di staging. Tidak dilakukan pemindaian ofensif atau uji beban produksi.

## G. Validasi proses bisnis

E1 sampai E5 menghubungkan PO, usulan jadwal, penugasan, inspeksi, BAP, unggah LHPP, review, revisi, AK3, distribusi dan Suket dalam beberapa skenario terpisah. Instruksi audit terbaru digunakan untuk pengesahan teknis oleh AK3 saat PRD awal menyebut kewenangan Manager. Manager tetap menangani keputusan jadwal. Surat Tugas memilih akun Manager aktif pertama menurut created_at lalu id.

Generator Word memakai konfigurasi PAA_CRANE, PUBT, PTP, IPP, LIS, IPK dan LE serta jalur Forklift. Pengisian template, foto, SKP dan generator PDF mempunyai sumber terpisah. File yang disahkan dipertahankan sebagai sumber asli. Nomor resmi baru dialokasikan ketika AK3 menyetujui sehingga teks dalam unggahan bisa masih menyebut draf. **DECISION REQUIRED** untuk proses penomoran sebelum pengesahan atau validasi berkas akhir oleh peninjau. Jangan mengedarkan berkas jika nomornya berbeda. Uji kedua jenis PTP dan setiap contoh resmi secara visual sebelum penerimaan.

## H. Hasil remediasi

[Log perubahan](POST_DEPLOYMENT_REMEDIATION_LOG.md) merinci 22 berkas kode dan tes, alasan dan dampaknya. [Bukti pengujian](POST_DEPLOYMENT_TEST_EVIDENCE.md) memuat angka terakhir dan inventaris. UI selain alur LHPP tidak didesain ulang. Belum ada bukti penyelesaian seluruh tombol, filter, halaman, perangkat, pesan nyata atau kasus pemulihan jaringan.

## I. Keputusan rilis

**PRODUCTION AT RISK.** Jangan merilis kandidat tanpa tinjauan perubahan terhadap versi VPS, keputusan URD-10/11/12 dan nomor dokumen, simulasi lengkap dua aktivitas pada alat yang sama, pemeriksaan arsip, UAT setiap peran pada staging PostgreSQL 16 dan uji pemulihan DB beserta storage. Pemilik proses memvalidasi hasil dokumen dan operator mengesahkan rilis. Rencana rilis, pembatalan dan verifikasi baca saja tercantum pada log remediasi. Tidak ada persetujuan produksi yang diasumsikan.
