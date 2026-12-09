# Laporan Penguatan Pra-Produksi (Production Hardening) — URD

**Baseline Sebelumnya:** `v1.0.0` (`Staging UAT = GO | Production Go-Live = NO-GO`)  
**Branch Pengerjaan:** `release/production-hardening`  
**Tanggal:** 9 Desember 2026  

Dokumen ini merangkum seluruh perbaikan teknis yang dijalankan untuk menutup blocker yang memungkinkan diselesaikan secara lokal/repositori, sekaligus memisahkan secara jujur blocker eksternal yang membutuhkan infrastruktur, kredensial, perangkat fisik, atau pengesahan resmi PT Upaya Riksa Daya.

---

## Ringkasan Pelaksanaan 12 Prioritas

| Prioritas | Ruang Lingkup | Perubahan Nyata di Kode / Konfigurasi | Verifikasi | Status |
|---|---|---|---|---|
| **P1** | Dependensi Produksi | Upgrade `node-cron` `^3.0.3` → `^4.6.0` (hapus CVE `uuid <11.1.1`) | `npm audit --omit=dev` backend (`0`) & frontend (`0`) | **PASS** |
| **P2** | HTTPS, TLS & Reverse Proxy | `deploy/nginx/urd.conf`, `trust proxy`, HSTS opt-in, `Referrer-Policy`, hapus hardcoded `http://localhost:4000` & fix `/portal/access` di `ClientPortalPage.jsx` | Config & unit check **PASS**; HTTPS domain nyata menunggu server | **PARTIAL (`BLK-001`)** |
| **P3** | SMTP & WhatsApp Gateway | `notifier.js`: cache transporter via hash SHA-256, timeout 8s/10s, retry backoff, cache idempotency, blokir `SIMULASI` diam-diam saat `NODE_ENV=production`, helper HMAC webhook | Unit test retry, dedupe & prod-block **PASS**; delivery nyata menunggu kredensial | **PARTIAL (`BLK-002`)** |
| **P4** | Monitoring, Logging & Alert | `logger.js` (JSON log + redaksi PII/secret + cooldown webhook alert), `metrics.js`, `/api/v1/health`, `/api/v1/ready`, `/api/v1/metrics` (`ADMIN_SISTEM`), `ErrorBoundary.jsx` | Probe HTTP & unit test **PASS**; pengiriman ke Sentry/webhook eksternal menunggu DSN | **PARTIAL (`BLK-003`)** |
| **P5** | Backup, Restore & DR | `scripts/backup-urd.sh` (AES-256-CBC + SHA-256 + retensi) & `scripts/restore-verify.sh` (isolasi DB + FK/paritas check) | Restore `urd_test` **PASS (100% parity)**; audit `urd_dev` menangkap **19 kelompok FK yatim historis (`DATA-INT-01`)** | **PASS (Clean DB) / CATCH (`DATA-INT-01`)** |
| **P6** | Uji Perangkat HP Fisik | Kamera Android Chrome & iOS Safari, izin dicabut, jaringan seluler | Tidak ada hardware HP terhubung pada sesi ini | **BLOCKED (`BLK-004`)** |
| **P7** | Load & Stress Test | `scripts/load-test-urd.mjs` (10, 25, 50 VUs + 5 concurrent LHPP DOCX) | **0** error (`5xx=0`), 50 VUs p95=`282.24ms`, DOCX p95=`83.42ms`, DB pool bebas antrean | **PASS (Lokal)** |
| **P8** | Privasi UU PDP 27/2022 | `PrivacyNoticePage.jsx` (`/privacy`) ditautkan di Login, Portal Klien, Profil + `docs/PRIVACY_READINESS.md` | Unit test & build **PASS**; placeholder DPO/alamat/retensi menunggu legal | **PARTIAL (`BLK-005`)** |
| **P9** | Audit Keamanan & RBAC | Re-verifikasi `DEF-001`..`DEF-005`, proteksi `/metrics`, redaksi secret, validasi `NODE_ENV=production` | Suite `qa-security-and-integrity`, `role-permission-negative`, `production-hardening` **PASS** | **PASS** |
| **P10** | Regresi Alur Bisnis & Dokumen | PO multi-unit, Form Lapangan 2-Tab, BAP, LHPP 8 bab `.docx` + template kustom, QC Admin | Seluruh 29 suite backend & 11 suite frontend **PASS** | **PASS** |
| **P11** | Konfigurasi & Deployment | `validateProductionEnv()`, `.env.example`, `deploy/Dockerfile.*`, `docker-compose.prod.yml`, graceful shutdown `SIGTERM`/`SIGINT` | Unit test validasi & build **PASS** | **PASS (Kode & Template)** |
| **P12** | Regresi Final & UAT | Suite penuh + lint + Vite build + dokumen UAT (`docs/PRODUCTION_UAT.md`) | Automated suites **PASS**; tanda tangan UAT 5 peran belum ada | **PARTIAL (`BLK-006`)** |
