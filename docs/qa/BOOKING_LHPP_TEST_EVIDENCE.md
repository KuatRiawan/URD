# Bukti Pengujian Booking dan LHPP

## Ringkasan hasil

| Pemeriksaan | Hasil | Bukti |
|---|---|---|
| Tes frontend lengkap | PASS: 19 file, 72 tes. | `cd frontend && npm test` |
| Kalender dan detail jadwal Marketing | PASS: 7 tes; kalender membuka event, navigasi Marketing mencakup kalender (desktop/mobile), detail Booking menampilkan aksi jadwal dan riwayat inline, Admin Kantor tetap hanya memantau. Tidak ada error asinkron JSDOM setelah request antrean dashboard dimock di tes Admin Kantor. | `cd frontend && npm test -- --run src/features/orders/WorkflowRoleSeparation.test.jsx` |
| Navigasi mobile | PASS: 4 tes; menu Marketing menempatkan Kalender sebagai destinasi utama. | `cd frontend && npm test -- --run src/components/layout/MobileBottomNav.test.jsx` |
| Tes dropdown wilayah | PASS: 1 tes komponen; memuat daftar provinsi/kota, hanya menampilkan kota provinsi terpilih, dan reset kota saat provinsi berubah. | `npm --prefix frontend test -- src/features/clients/components/IndonesianRegionFields.test.jsx` |
| Lint frontend | PASS (rerun setelah tes terakhir). | `npm --prefix frontend run lint` |
| Build frontend | PASS; Vite menampilkan peringatan chunk besar yang sudah ada pada bundel PDF/vendor. | `npm --prefix frontend run build` |
| Lint backend | PASS (rerun setelah tes terakhir). | `npm --prefix backend run lint` |
| Pemeriksaan whitespace/diff | PASS (rerun setelah perubahan tes terakhir; laporan bukti ini kemudian diperbarui). | `git diff --check` |
| Tes backend alur Booking terarah | PASS: 3 tes untuk pembuatan Booking, nomor PO/SPK wajib, dan Non PO tanpa nomor. | `npm --prefix backend test -- --run src/tests/inspection-activities-workflow.test.js -t 'membuat satu Booking|SPK dan jenis pemeriksaan|Booking Non PO'` |
| Suite workflow backend | PASS: 12/12 tes. Mencakup jadwal/penugasan Marketing, Admin Kantor dan Manager ditolak mengubah jadwal, aktivitas multi-unit, BAP awal, serta return/revisi/submit ulang LHPP dengan file sintetis. Query konflik yang sebelumnya gagal dengan PostgreSQL `42601` kini lulus. | `npm --prefix backend test -- --run src/tests/inspection-activities-workflow.test.js` |
| Runner tes gabungan dari root | FAIL: `npm test -- --run ...` menjalankan seluruh suite backend sebelum frontend; suite backend luas berhenti dengan kegagalan pada file API/workflow lain (termasuk ekspektasi 400 vs 201), sehingga tahap frontend tidak dijalankan oleh perintah tersebut. Suite backend jadwal terarah 12/12 dan tes frontend lengkap 72/72 lulus secara terpisah. | `npm test -- --run src/features/orders/WorkflowRoleSeparation.test.jsx src/components/layout/MobileBottomNav.test.jsx` |
| Migrasi lokal | PASS: 049-053 pada database development; 051-053 pada database test. Query master development: 38 provinsi dan 514 kota/kabupaten. Produksi tidak diakses. | `npm --prefix backend run migrate`; `NODE_ENV=test npm --prefix backend run migrate` |
| UAT/manual E2E produksi | NOT TESTED; tidak ada akses atau perubahan database produksi. | — |

## Bukti perilaku terarah

| Skenario | Status | Batas bukti |
|---|---|---|
| Perubahan provinsi memuat kota/kabupaten terkait dan menghapus pilihan lama | PASS | Tes komponen frontend; belum membuktikan query PostgreSQL atau constraint FK. |
| PO/SPK wajib nomor; Non PO boleh kosong; Jenis Pemeriksaan tunggal; masa berlaku tidak wajib | PASS | Tes frontend dan 3 tes API terarah lulus pada database test lokal; migrasi 053 menambah jenis Non PO/khusus. |
| Dropdown provinsi dan pasangan kota/provinsi | PASS lokal | Data lokal berisi 38 provinsi/514 kota-kabupaten; tes komponen membuktikan kota bergantung provinsi dan reset saat provinsi berubah. Deployment/produksi tetap NOT TESTED. |
| Penjadwalan Marketing per unit/aktivitas, tanggal wajib dan waktu mulai opsional tanpa waktu selesai | PASS lokal | Test integrasi API dan test role UI lulus; belum merupakan UAT manual lintas browser. |
| Kalender Marketing memuat aktivitas menurut bulan dan event membuka detail Booking pada aktivitas yang dipilih | PASS lokal | Endpoint kalender dan pengambilan tanggal diuji di API; aksi event dan URL/role diuji komponen. Navigasi browser E2E belum dijalankan. |
| Riwayat jadwal Marketing dapat dibuka dari halaman detail Booking | PASS lokal | API mengembalikan actor, waktu, catatan dan aktivitas; tes menolak Inspector yang tidak ditugaskan. UI diuji memakai respons terkontrol; bukan browser E2E. |
| Admin Kantor ditolak mengubah jadwal/penugasan; menu dan dashboard menegaskan mode pemantauan | PASS lokal | Tes backend menolak operasi jadwal/penugasan dan tes UI memastikan kontrol edit tidak tampil. Pembatasan create Booking tetap memerlukan tes role khusus bila mengubah konfigurasi role. |
| Inspector submit LHPP, Admin mengembalikan, Inspector koreksi dan submit ulang dengan berkas | PASS lokal, parsial | Test mengunggah PDF sintetis dan memverifikasi status `MENUNGGU_REVIEW_ADMIN` serta histori revisi. Query antrean Admin, buka/preview/download dokumen belum diuji dalam skenario ini. |
| Ahli K3 meminta revisi atau memfinalisasi; Admin mendistribusikan dokumen | NOT TESTED | Jalur dan role telah diperiksa pada source code; belum diuji sebagai skenario end-to-end pada batch ini. |
| Admin menerima laporan final dan mencatat distribusi | NOT TESTED | Butuh skenario E2E runtime dan data sintetis. |
| Login, RBAC, notifikasi, BAP, dokumen dan dashboard regresi luas | NOT TESTED | Batch ini menjalankan workflow terarah saja; suite regresi menyeluruh belum dijalankan. |

## Catatan eksekusi dan keselamatan

- Tidak ada pengujian terhadap produksi, tidak ada mutasi data produksi, dan tidak ada pesan/notifikasi nyata ke klien.
- Jangan menafsirkan inspeksi source code, lint, atau build sebagai bukti E2E.
- Untuk menutup verifikasi deployment, sediakan staging terisolasi, jalankan migrasi 052-053 pada snapshot/data sintetis, lalu lakukan UAT lintas role termasuk antrean Admin, preview/download LHPP, Ahli K3 dan distribusi. Simpan log, versi migrasi, serta hasil kasus sukses/gagal sebelum deploy.
