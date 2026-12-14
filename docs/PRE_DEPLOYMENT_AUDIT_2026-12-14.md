# Audit Pra-Deploy URD — 14 Desember 2026

## Ringkasan keputusan

**Status: BLOCKED untuk deploy ke staging/produksi eksternal.** Kode pada branch audit lulus seluruh test otomatis dan build frontend. Deploy masih memerlukan host staging/produksi dan Docker untuk validasi container, verifikasi HTTPS, konfigurasi integrasi/monitoring, serta persetujuan UAT manusia. Karena syarat eksternal itu belum tersedia, status lokal tidak dianggap sebagai bukti bahwa aplikasi sudah siap produksi.

Perbaikan audit ini menutup satu masalah konfigurasi yang dapat menghasilkan tautan QR ke `localhost`, serta mencegah header `Origin` permintaan menentukan tujuan QR objek.

## Hasil audit

| Area | Status | Bukti / catatan |
|---|---|---|
| Frontend | PASS dengan catatan | 60 test lulus, build produksi lulus. Lint memiliki 4 warning React Hook; tidak ada error. Bundle `pdfjs` sekitar 500 KB minified dan Vite memberi peringatan ukuran chunk. |
| Backend dan alur bisnis | PASS | 296 test lulus; suite mencakup auth/RBAC lima peran, multi-unit PO, pemeriksaan, LHPP/BAP, distribusi, QR, dan dokumen. |
| Kontrak frontend-backend | PASS | Test kontrak API di backend lulus. |
| Keamanan semua dependensi | PASS | Audit awal menemukan 8 advisory di dependency pengembangan. Versi transitif yang bisa diperbaiki tanpa major diperbarui; Vitest dinaikkan ke 4.1.12 dan peer `@testing-library/dom` dicatat langsung. Audit akhir backend dan frontend: masing-masing 0 kerentanan. |
| Versi dependency runtime terbaru | REVIEW | `npm audit fix` memperbarui paket yang kompatibel di dalam rentang manifest. Beberapa versi terbaru masih tersedia; tidak dilakukan upgrade major manual. |
| Database/migrasi | PASS (terisolasi) | 46 migrasi tersimpan di repository; bukti audit lokal sebelumnya menerapkan 46/46 migrasi pada database temporer kosong. Migrasi database kerja tidak diubah pada audit ini. |
| Startup backend lokal | PASS | `NODE_ENV=test npm --prefix backend start` lalu `GET /api/v1/ready` menghasilkan HTTP 200; database test dan storage dilaporkan `ok`. Server dihentikan dengan normal. Ini bukan validasi startup production/staging. |
| Startup frontend lokal | PASS | `npm --prefix frontend run dev -- --host 127.0.0.1` siap dan halaman `/` memberi HTTP 200. Server dihentikan dengan normal. |
| CI/CD | NOT CONFIGURED | Tidak ditemukan workflow GitHub Actions; deployment belum otomatis dijalankan oleh push. |
| Integritas data aktif | NOT RUN ulang | Audit database lokal sebelumnya menemukan nol FK yatim pada `urd_test`; database dev lama memiliki residu dan tidak boleh dipromosikan. Tidak ada operasi pembersihan database dalam audit ini. |
| Docker/Compose | BLOCKED | Docker tidak terpasang pada mesin audit; validasi Compose dan build image belum dijalankan. |
| HTTPS, domain, notifikasi, monitoring eksternal | BLOCKED | Memerlukan host, TLS, kredensial SMTP/WhatsApp, dan endpoint monitoring yang dikelola URD. |
| Backup/restore terbaru | NOT RUN ulang | Tersedia bukti audit sebelumnya di `docs/PRODUCTION_EVIDENCE/`; tidak menjalankan backup/restore baru pada task ini. |
| UAT manusia dan perangkat fisik | NOT TESTED | Test otomatis bukan pengganti tanda tangan UAT tiap peran atau pengujian Android/iOS fisik. |

## Perbaikan yang dilakukan

### Tautan QR dan konfigurasi URL aplikasi

- `backend/src/config/env.js`: menambahkan `APP_BASE_URL`. Pengaturan ini wajib berupa URL HTTP(S) valid di production dan harus HTTPS kecuali untuk staging internal yang secara eksplisit mengaktifkan `ALLOW_INSECURE_ORIGIN_IN_PROD`.
- `backend/src/modules/objects/routes.js`: QR objek sekarang memakai URL aplikasi terkonfigurasi, bukan header `Origin` dari request.
- `backend/src/services/pdf-generator.js`: tidak perlu diubah; generator stiker yang sudah membaca `env.appBaseUrl` kini memperoleh nilai konfigurasi yang sebelumnya tidak tersedia.
- `.env.example`, `deploy/docker-compose.prod.yml`, `deploy/docker-compose.staging-http.yml`: menambahkan konfigurasi URL aplikasi dan mewajibkan nilainya pada konfigurasi Compose.
- Test ditambahkan untuk validasi HTTPS production/staging internal dan tujuan QR.

**Verifikasi:** test backend terkait `api.test.js` dan `production-hardening.test.js` lulus (45 test). Suite backend/frontend keseluruhan juga lulus setelah perubahan.

### Advisory dependency pengembangan

- **Masalah:** audit awal menemukan 8 advisory, termasuk advisory critical pada Tinypool, advisory high pada `ws`, serta advisory pada `cross-spawn` dan `minimatch`.
- **Perubahan:** update paket yang kompatibel di lockfile, naikkan Vitest dari 3.2.7 ke 4.1.12, dan nyatakan `@testing-library/dom` sebagai dependency pengembangan frontend agar dependency peer tersedia pada instalasi bersih.
- **Verifikasi:** seluruh test, lint, dan build dijalankan lagi sesudah perubahan. Audit penuh akhir backend dan frontend masing-masing melaporkan 0 vulnerability.

## Cleanup aman

- Tidak ada file atau dependensi dihapus. Pemeriksaan penggunaan tidak memberikan bukti aman untuk menghapus modul atau aset tanpa risiko ke rute dinamis, template, migrasi, atau alur operasional.
- Tidak ada migrasi, tabel, data, template dokumen, maupun mock/fixture yang dihapus.
- `docs/QA_RELEASE_READINESS.md` diperbarui agar checklist mengikutkan `APP_BASE_URL` dan tidak berhenti pada migrasi `041`; snapshot audit ini mencatat migrasi repository saat ini sampai `046`.
- `docs/GO_LIVE_CHECKLIST.md` diberi penanda bahwa status 9 Desember adalah historis dan keputusan terbaru ada pada laporan audit ini.

## Test dan pemeriksaan

| Pemeriksaan | Hasil |
|---|---|
| `npm test` | PASS — Vitest 4.1.12; backend 30 file / 296 test; frontend 15 file / 60 test. Total 356 test. |
| `npm run lint` | PASS — 0 error, 4 warning React Hook frontend. |
| `npm run build` | PASS — Vite produksi selesai; ada warning chunk PDF.js sekitar 500 KB. |
| Test terarah QR dan konfigurasi produksi | PASS — 2 file / 45 test. |
| `npm --prefix backend audit` | PASS — 0 kerentanan pada seluruh dependency. |
| `npm --prefix frontend audit` | PASS — 0 kerentanan pada seluruh dependency. |
| `git diff --check` | PASS. |
| Migrasi DB kosong | PASS pada audit lokal sebelumnya: semua 46 migrasi; perubahan task ini hanya konfigurasi/rute/test dan tidak mengubah SQL. |
| Docker Compose dan image build | BLOCKED — Docker tidak tersedia. |
| Startup pada host staging, TLS/domain, integrasi eksternal | BLOCKED — host dan akses eksternal belum tersedia. |

Beberapa test sengaja menghasilkan log error atau warning React `act`; suite tetap lulus karena memverifikasi respons gagal atau state test. Lint warning frontend yang belum diubah ada di:

- `frontend/src/features/inspections/hooks/useInspectionDetailForm.js`
- `frontend/src/features/objects/components/CreateObjectModal.jsx`
- `frontend/src/features/settings/SettingsPage.jsx`
- `frontend/src/features/settings/components/EquipmentMasterSection.jsx`

## Checklist deploy

- [x] Test otomatis dan build frontend lokal.
- [x] Smoke check startup backend lokal dan endpoint `/ready` pada database test.
- [x] Smoke check startup frontend lokal.
- [x] Audit kerentanan dependensi runtime.
- [x] Migrasi tervalidasi pada database temporer kosong (bukti audit sebelumnya; 46 migrasi).
- [ ] Jalankan Compose dan build Docker image — **BLOCKED: Docker tidak tersedia**.
- [ ] Jalankan aplikasi pada staging eksternal dan verifikasi `/ready`.
- [ ] Verifikasi domain, TLS, redirect HTTPS, cookie aman, serta QR dari domain staging.
- [ ] Konfigurasikan atau keluarkan secara formal SMTP dan WhatsApp dari rilis.
- [ ] Konfigurasikan monitoring dan uji penerimaan alert eksternal.
- [ ] Jalankan backup dan restore terbaru pada lingkungan terisolasi staging.
- [ ] Dapatkan persetujuan UAT manusia dari seluruh peran operasional.
- [ ] Jalankan uji perangkat Android/iOS fisik.
- [ ] Dapatkan persetujuan privasi/retensi data dan pemilik operasional.

## Git

- Branch: `release/pre-deployment-audit`
- Commit dasar: `440b3953f22268f43474a3c6e9708e6098e52647`
- File berubah: `.env.example`; manifest/lockfile backend dan frontend; konfigurasi URL backend, route QR, dan dua test backend; dua file Compose; dua dokumen checklist; dan laporan ini.
- File dihapus: tidak ada.
- Audit ini mencatat kondisi branch saat pemeriksaan; status publikasi rilis ditentukan oleh commit dan remote branch yang aktif.

## Rekomendasi

**Apakah URD siap deploy? Belum untuk deployment eksternal.** Kode siap untuk diteruskan ke validasi staging; status keseluruhan tetap BLOCKED sampai Docker/host staging tersedia, konfigurasi URL aplikasi dan HTTPS diverifikasi di domain nyata, serta blocker integrasi dan persetujuan UAT diselesaikan. Jangan tandai produksi siap hanya dari hasil lokal pada laporan ini.
