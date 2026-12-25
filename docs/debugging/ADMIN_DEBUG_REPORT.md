# URD · Tahap 3 — Admin Kantor

**25 Desember 2026 · Verifikasi lokal, menunggu evaluasi.** Hasil berikut mencatat pengujian lokal sebelum rilis. Tidak ada pengiriman ke penerima nyata. Tahap 4 belum dimulai.

## Kondisi awal dan cakupan

Branch `debug/admin-kantor-remediation` berawal di `7728f19`. Commit tersebut memuat 62 berkas, termasuk laporan [Marketing](MARKETING_DEBUG_REPORT.md), [Inspector](INSPECTOR_DEBUG_REPORT.md), tes regresi, perubahan Booking, tanda tangan, dokumentasi dan migrasi 054. Dua perubahan lokal di routes LHPP dan duration-sla untuk peran dan batas hari dipertahankan dan dilengkapi. Tracker lama belum mencatat Tahap 2. README menggambarkan arsitektur yang sesuai, tetapi jumlah migrasinya sudah tertinggal. Database lokal sebelum migrasi 055 memiliki 54 migrasi dan 58 tabel publik.

React dan Axios di `frontend/src` mengakses Express lewat `/api/v1`. Router memakai autentikasi sesi/JWT, otorisasi peran dan pemeriksaan pemilik atau penugasan. Validasi Joi dan pengecekan status dijalankan sebelum penyimpanan. PostgreSQL mengunci LHPP untuk perubahan yang bersaing. Relasi harus ditelusuri per unit dan aktivitas, bukan hanya nomor PO.

| Halaman atau pekerjaan | API utama setelah /api/v1 | Data dan pemeriksaan |
|---|---|---|
| Dasbor operasional dan antrean | dashboard/summary, dashboard/work-queue | orders, order_objects, inspections, lhpp_documents, suket_documents, document_distributions |
| Booking, agenda, klien, objek dan riwayat | orders, schedules, clients, objects | clients, client_contacts, client_locations, test_objects, assignments, inspection_activities, inspection_activity_history. Marketing tetap penjadwal |
| QC, detail, monitoring, pilihan AK3 | lhpp, lhpp/:id, lhpp/monitoring, lhpp/eligible-ak3 | inspections, lhpp_documents, object_categories, users, inspector_competencies, lhpp_revisions |
| Unggah, pratinjau, unduh | lhpp/:id/document, uploaded-document, pdf, docx, dashboard/files/:fileId | file_attachments, inspection_findings, inspection_doc_categories, lhpp_template_versions. Unduhan mencatat audit tanpa mengubah status |
| BAP dan pemeriksaan | bap, inspections | bap_documents, bap_revisions, inspection_signatures. Tanda tangan PIC terpisah. Tidak ada penambahan QR BAP |
| Distribusi dan BAST | lhpp/:id/distribution, lhpp/:id/deliveries, distributions, distributions/:id/status, distributions/orders/:orderId/bast/pdf | document_distributions, tracked_distributions (view), delivery_logs, lhpp_distribution_history |
| Registri, monitoring sertifikat, pengingat | suket, suket/monitoring, reminders | suket_documents, suket_status_history, reminder_dispatches. Penyelesaian distribusi bukan penerbitan Suket |
| Kendala, notifikasi, pengaturan dan audit | issues, notifications, auth, audit-logs | operational_issues, operational_issue_events, notifications, refresh_sessions, audit_logs. Audit diperiksa di DB tanpa membuka hak global untuk Admin Kantor |

## Transisi LHPP

| Dari | Pelaku dan tindakan | Hasil |
|---|---|---|
| DRAF atau SIAP_PREVIEW | Inspector pemilik mengunggah berkas lalu submit-to-admin dengan tanggal pemeriksaan | MENUNGGU_REVIEW_ADMIN, waktu masuk Admin dan pengirim tercatat |
| MENUNGGU_REVIEW_ADMIN | Admin mengembalikan lewat admin-review dengan alasan minimal 5 karakter | REVISI_INSPECTOR, catatan, riwayat dan notifikasi |
| MENUNGGU_REVIEW_ADMIN | Admin meloloskan QC dengan berkas dan pengesah aktif sesuai kategori | MENUNGGU_PENGESAHAN_AK3 |
| MENUNGGU_PENGESAHAN_AK3 | Pengesah yang ditunjuk memilih ak3-return dengan catatan | REVISI_INSPECTOR |
| REVISI_INSPECTOR, DIKEMBALIKAN atau PERLU_REVISI | Inspector mengirim ulang | MENUNGGU_REVIEW_ADMIN, ID tetap, versi naik, waktu pertama tetap |
| MENUNGGU_PENGESAHAN_AK3 | Pengesah yang ditunjuk dan masih kompeten melakukan ak3-approve | MENUNGGU_DISTRIBUSI_ADMIN, arsip final dikunci dan waktu kembali ke Admin tercatat |
| MENUNGGU_DISTRIBUSI_ADMIN, FINAL atau TERBIT | Admin mencatat pengiriman per tujuan | DISTRIBUSI_PROSES saat ada progres, termasuk jika dua tujuan baru DIKIRIM |
| DISTRIBUSI_PROSES | Admin mengonfirmasi DITERIMA untuk seluruh tujuan wajib | SELESAI_DISTRIBUSI. Status satu LHPP tidak menutup unit lain |

Kompatibilitas lama tetap memakai `reviewStatusSql`. SIAP_PREVIEW yang punya bukti submit versi terkait tampil sebagai antrean Admin. Jalur lama /return untuk SIAP_PREVIEW menghasilkan DIKEMBALIKAN. /finalize tidak memberi Admin kewenangan teknis. /review dan /submit-review lama mengembalikan 410. Antrean distribusi memakai DISNAKER untuk tujuan DINAS.

## Temuan dan tindakan

| ID | Risiko | Bukti, dampak dan perbaikan | Verifikasi |
|---|---|---|---|
| A01 | High | Daftar pengesah, dialog dan pengecualian middleware masih menawarkan Manager ber-SKP. Samakan kandidat dan otorisasi dengan Inspector/Ahli K3, cek SKP dan kategori dari LHPP. Hapus tugas teknis Manager dari antrean. | Tes penolakan Manager dengan dan tanpa SKP, Admin dan pengesah lain |
| A02 | High | Detail distribusi dapat melewati tahap kirim, kehilangan bukti atau membuka kembali penerimaan. Validasi status, tujuan aktif, tanggal dan bukti di layanan bersama serta batasi pilihan UI. | Tes 400/409, perubahan tanggal dengan alasan, kedua jalur pengiriman |
| A03 | High | Riwayat tidak menyimpan penerima dan UI membaca change_reason alih-alih reason. Simpan nama tujuan dari antrean saat konfirmasi beserta aktor dan waktu catat, perlihatkan alasan. | Dua tujuan terisi pada unit baru, riwayat lama tetap utuh |
| A04 | High | Pengulangan delivery_logs bisa membuat record ganda. Cek permintaan identik di bawah kunci LHPP, kunci juga /return lama dan cegah audit ulang untuk update antrean identik. | Dua POST paralel mengembalikan satu ID. PATCH paralel menghasilkan satu histori |
| A05 | High | Push dan WhatsApp dijadwalkan sebelum commit. Tunda efek eksternal yang lewat withTransaction sampai COMMIT dan buang saat rollback. | Kegagalan SQL terkendali membatalkan tulisan dan callback, commit menjalankan callback. Pengiriman eksternal nyata NOT TESTED |
| A06 | Medium | Jam Inspector menghitung masa revisi dan sumber tanggal berbeda. Pakai tanggal pemeriksaan Bab I dengan cadangan inspected_at, hentikan pada kirim pertama, ukur revisi terpisah. | Batas 1/10/11/20/21, tanggal WIB, revisi dan filter tanggal |
| A07 | Medium | Dinas memakai ambang Klien. Pisahkan perhitungan daftar, detail dan monitoring dari dinas_sent_at. | Batas 1/30/31/60/61 dan respons distribusi |
| A08 | Medium | Filter memakai tanggal pembuatan saat tanggal pemeriksaan kosong. Validasi rentang FE/BE, tanggal kalender dan ID Booking. | Tes tanggal terbalik dan tanggal tidak valid |
| A09 | Medium | Kartu gabungan QC/AK3 mengarah ke satu status, label tahap bertumpuk di HP. Samakan angka dengan aksi QC, pisahkan label distribusi selesai dan bungkus tombol dengan tinggi minimal 44 piksel. | Chrome enam ukuran, pemeriksaan kotak tombol dan gambar |
| A10 | Medium | Respons filter lambat dapat menimpa hasil terbaru. Pilihan kategori terbatas pada halaman aktif dan kegagalan pilihan disamarkan. Abaikan respons lama, hitung opsi sebelum paginasi dan tampilkan peringatan. | Tes API limit 1, komponen saat opsi gagal |
| A11 | Medium | Tautan distribusi menggunakan tab yang tidak dibaca FE. Arahkan ke ID laporan. Antrean QC memakai waktu pembuatan dan label Ahli K3 untuk penyusun. Gunakan waktu kirim dan label Inspector. | Tautan notifikasi di DB, API antrean dan buka detail |
| A12 | Low | Tes akses berkas mengambil laporan sisa dari suite lain dan tanda tangan lama. Buat fixture tersendiri dan pilih tanda tangan aktif. | Tes akses terpisah 6/6 |

## Berkas dan migrasi

- FE di `frontend/src/features` meliputi `lhpp/LhppPage.jsx`, `lhpp/components/LhppDetailModal.jsx`, `lhpp/components/LhppMonitoringView.jsx`, `distributions/components/UpdateDistributionModal.jsx` dan `lhpp/LhppMonitoringView.test.jsx`.
- BE di `backend/src` meliputi `modules/lhpp/routes.js`, `modules/distributions/routes.js`, `modules/dashboard-files.js`, `middleware/authorize.js`, `database/pool.js`, `services/notify.js`, `services/distribution-sync.js`, `services/duration-sla.js` dan tiga tes di `tests` untuk workflow LHPP, Admin V2 dan integritas akses.
- `backend/migrations/055_lhpp_receipt_recipient.sql` menambah satu kolom nullable dengan IF NOT EXISTS. Terapkan sebelum memakai BE baru. Tidak ada backfill atau penghapusan data historis. Uji pada database lokal berisi data dan database test. Downgrade aplikasi dapat membiarkan kolom ini.

## Pengujian dan bukti

Node 22.20, PostgreSQL 18.3 lokal port 56478, dua database dan direktori penyimpanan terpisah. Chrome headless dan Puppeteer menggunakan Vite lokal 5193, Express 4413. Suite otomatis memakai URL pengujian 5173 dan pengingat simulasi. Dua kegagalan awal konfigurasi URL dan pengingat diperbaiki pada lingkungan uji. Konflik tes lama terkait Manager dan batas SLA diperbarui sesuai keputusan Tahap 3.

- BE **PASS** 335/335, 32 file. Tes akses berkas lulus 6/6 secara terpisah dan dalam regresi akhir.
- FE **PASS** 104/104, 28 file. Build Vite **PASS**, peringatan chunk di atas 500 kB. Lint FE dan BE **PASS**.
- **PASS** rangkaian API lintas peran. Booking beberapa unit, Marketing menjadwalkan dan menugaskan, pemeriksaan, foto, revisi administratif, pengembalian teknis, QC ulang, pengesahan, distribusi, pratinjau/unduhan DOCX dan PDF, BAP, BAST, Suket, histori dan verifikasi publik. Tes relevan mencakup admin-kantor-v2-workflow, lhpp-workflow-and-monitoring, uat-e2e, inspection-activities-workflow, marketing-remediation, inspector-remediation dan qa-security-and-integrity.
- **PASS** batas peran dan kepemilikan yang diuji, berkas palsu/format salah, status terkunci, revisi tanpa alasan cukup, SKP kedaluwarsa, Admin tidak bisa mengesahkan, akses dokumen bukan miliknya, permintaan berulang, kegagalan SQL dan rollback. Tidak ada klaim keamanan menyeluruh.
- **PASS** Chrome lokal untuk unit kedua dari pemeriksaan terkirim. Unduh DOCX 200, unggah dokumen sintetis 201, submit 200, Admin kembalikan, Inspector kirim ulang v2, Admin teruskan, AK3 sahkan, Admin catat kirim Klien dan Dinas lalu penerimaan terpisah. Saat hanya Klien diterima status masih DISTRIBUSI_PROSES. Tahap awal dan revisi teknis diuji via API. Satu putaran seluruhnya melalui UI dari Booking baru **NOT TESTED**.
- **PASS** 17 tampilan × 6 viewport = 102 pengukuran lebar halaman dan batas dialog detail. Dasbor, Booking, jadwal, daftar/detail/monitoring LHPP, BAP, distribusi, registri/monitoring Suket, riwayat, kendala, klien, objek, notifikasi, pengaturan dan pengingat. Ukuran 360×800, 390×844, 430×932, 768×1024, 1366×768, 1440×900. Tidak ada overflow halaman, error console atau API tak terduga pada lintasan itu. Pemeriksaan visual menemukan label filter bertumpuk meski lebar halaman normal. Setelah koreksi, 18 pengukuran tambahan lulus untuk monitoring, detail dan distribusi termasuk lebar internal tombol tahap. Tidak mencakup setiap popup atau perangkat fisik.

### Perbandingan monitoring

| Ukuran | Sebelum | Sesudah |
|---|---|---|
| 390 × 844 | [Sebelum](admin-evidence/before-390.png) | [Sesudah](admin-evidence/after-390.png) |
| 1366 × 768 | [Sebelum](admin-evidence/before-1366.png) | [Sesudah](admin-evidence/after-1366.png) |

Tangkapan layar halaman penuh menampilkan navigasi bawah tetap. Jumlah dokumen selesai berubah dari satu menjadi dua karena unit kedua selesai di antara kedua pengambilan.

### PostgreSQL setelah simulasi

| LHPP | Versi | Tujuan diterima | Baris antrean | Riwayat distribusi | Entri penerima baru | Entri revisi/aktivitas LHPP |
|---|---:|---:|---:|---:|---:|---:|
| A sebelum 055 | 3 | 2 | 2 | 4 | 0 | 11 |
| B setelah 055 | 2 | 2 | 2 | 4 | 2 | 6 |

Keduanya SELESAI_DISTRIBUSI dengan admin_received_at, admin_reviewed_by dan admin_final_received_at terisi. Nol grup duplikat untuk inspection_id pada LHPP, pasangan order_id/object_id pada BAP dan pasangan document_id/target_destination pada antrean LHPP. Audit unit B berisi dua submit, satu pengembalian Admin, satu persetujuan Admin, satu pengesahan AK3 dan masing-masing dua pembaruan Klien/Dinas. Notifikasi pengembalian, penugasan, pengesahan dan distribusi ditemukan dengan ID laporan terkait. Riwayat lama tidak diisi dengan identitas rekaan.

## Batasan dan keputusan

- **Keputusan QR LHPP** — Sesuai arahan pemilik, PDF LHPP tidak lagi membuat QR sebagai pengganti tanda tangan Inspector. Word tidak menyisipkan QR. Tes regresi memeriksa kedua format tanpa tanda tangan. Dokumen lama dan unggahan manual tetap utuh. Stiker unit dan verifikasi publik /api/v1/verify/:code tetap tersedia.
- **DECISION REQUIRED — bukti terima**. Saat ini identitas adalah nama tujuan dari antrean, dapat berupa organisasi. Waktu adalah waktu pencatatan di server. Nama individu penerima aktual, waktu fisik serah terima dan petugas Admin yang pertama membaca dokumen tidak bisa disimpulkan dari data itu. Konfirmasi bila ketiganya harus menjadi data tersendiri. Tidak ada pengisian historis otomatis.
- **Penugasan lama** — Pemeriksaan baca saja sebelum rilis menemukan nol baris di lhpp_documents produksi. Tidak ada penugasan Manager yang perlu dialihkan.
- Pemeriksaan autentikasi, MIME dan hak akses terbatas pada regresi defensif. Pengujian menyeluruh XSS, SQL injection, seluruh endpoint dan kombinasi peran, HP fisik, kegagalan proses sesudah commit sebelum notifikasi, staging dengan PostgreSQL 16 dan beban produksi **NOT TESTED**. Callback sesudah commit bukan antrean pengiriman tahan gangguan. Monitoring masih mengambil semua hasil yang cocok sebelum paginasi. Uji volume besar masih diperlukan.

**Kesimpulan** — Tahap 3 tetap terbuka untuk evaluasi dan verifikasi tambahan. Jangan menyimpulkan siap produksi. Tidak ada pekerjaan Tahap 4 atau 5.
