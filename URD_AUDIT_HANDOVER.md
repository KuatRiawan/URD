# Handover audit URD

Branch kerja `audit/independent-urd-20261230-1223` dari `cdd3c56`. Seluruh perubahan sebelum audit, perbaikan A1–A7, dan tes tambahan **belum di-commit, belum di-push, dan belum di-deploy**. Jangan reset, push atau deploy tanpa persetujuan.

## Sudah selesai & terverifikasi pada putaran lanjutan
1. Perbaikan regresi P0 **A7** pada `.dockerignore` (`**/storage` -> `storage` + `backend/storage`) beserta asersi negatif di `backend/src/tests/independent-controls.test.js`.
2. Stack Docker staging lokal (`deploy/docker-compose.staging-http.yml`) dengan **PostgreSQL 16.16** (65 migrasi + seed + `check-foreign-keys.sql` = `0` yatim), `nginx -t` lulus pada 3 konfigurasi (`urd-staging-http.conf`, `Dockerfile.frontend`, `deploy/nginx/urd.conf` dengan sertifikat TLS sementara), dan privasi log runtime **A1** (`0` kebocoran token/query/referer di log `urd-nginx`, `urd-frontend`, `urd-backend`).
3. Backup terenkripsi (`scripts/backup-urd.sh` AES-256-CBC PBKDF2) + restore terisolasi PG 16.16 (`62` tabel, `65` migrasi, `180` FK, `206` indeks, `0` yatim, `row_parity=MATCH`, `74` berkas aktif, `5` hash SHA-256 LHPP sah cocok).
4. E2E browser Chrome multi-unit terhadap stack Docker Nginx (**20/20 PASS**, `0` pageerror, `0` HTTP `>=500`): Marketing 2 unit (`PO / Booking` + dark mode), Inspector mobile (`390×844`) + offline nyata IndexedDB (`queuedDrafts=1`) -> reconnect auto-sync (`remainingDrafts=0`, `serverSn=SN-OFFLINE-7556`), foto + retry idempoten, TTD, BAP final, unggah LHPP, SSE melalui Nginx, QC + revisi + AK3 ganda (Inspector PAA + Manager PTP, Manager tanpa SKP `403`), Suket -> `unit_status=SELESAI`, `SuketDetailModal`, BAST PDF, dan halaman Super Admin. Rate limiter login juga terbukti mengembalikan `429` saat login berulang cepat.
5. Integrasi HTTP bridge OpenWA (`backend/src/tests/openwa-bridge.test.js` **4/4 PASS**) & sintaks `scripts/openwa-local`. Probe lokal CLI `@open-wa/wa-automate@5.15.2` merespons `HTTP 200` pada `/health`, namun `PuppeteerDriver` gagal meluncurkan browser headless lokal (`Code: null`). Stack `urd-audit-staging` & berkas `/tmp/urd-audit-*` sudah dibersihkan (`urd-readiness` tidak disentuh).
6. Regresi lokal penuh lulus: `npm run lint` PASS, `npm --prefix backend test` **48/48 berkas, 451/451 tes PASS**, `npm run test:frontend` **53/53 berkas, 195/195 tes PASS**, `npm run build` PASS (`9,69 dtk`).

## Masih terbuka / belum diuji
1. Uji perangkat fisik Android/iOS (kamera, galeri, rotasi, keyboard virtual, dan jaringan lapangan).
2. Pengiriman eksternal nyata WhatsApp (OpenWA/WABA), SMTP, dan Web Push ke penerima uji resmi (plus investigasi kegagalan `PuppeteerDriver` headless lokal bila ingin menjalankan sesi OpenWA di macOS lokal).
3. Verifikasi server staging/produksi nyata (TLS/DNS, cookie secure, firewall, rotasi rahasia, tinjauan dependensi transitif/provenance image, retensi log lama, dan salinan cadangan off-site). Jangan promosikan `urd_dev` (orphan FK historis).
4. Analisis lanjutan modul besar (`pdf-generator.js`, `orders/routes.js`), kode mati lintas modul, ukuran chunk `pdfjs` (`556,88 kB`), uji beban volume representatif, serta keputusan bisnis (`DECISION REQUIRED`: arti selesai tingkat PO & nasib rute jadwal lama).
