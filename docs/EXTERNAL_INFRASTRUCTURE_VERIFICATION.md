# Verifikasi Infrastruktur Eksternal — URD (PT Upaya Riksa Daya)

Dokumen ini mencatat hasil verifikasi tiap komponen infrastruktur secara terpisah antara **hal yang sudah teruji secara nyata di lokal** dan **hal yang berstatus `BLOCKED` di lingkungan eksternal**.

---

| Komponen Infrastruktur | Target | Status Verifikasi | Bukti / Catatan Teknis |
|---|---|---|---|
| **Server Staging OS & Docker Runtime** | Server staging + Docker Engine + Compose | **BLOCKED (`BLK-001`)** | `docker` tidak terpasang di host lokal dan host SSH staging belum tersedia |
| **DNS, Domain & Port 80/443** | Domain resmi staging + firewall | **BLOCKED (`BLK-001`)** | Belum ada domain staging publik maupun record DNS |
| **Sertifikat TLS & HTTP→HTTPS Redirect** | Nginx `deploy/nginx/urd.conf` + Certbot | **BLOCKED (`BLK-001`)** | Skrip uji siap (`scripts/staging-deploy-verify.sh`), tetapi endpoint HTTPS eksternal belum ada |
| **HSTS, Mixed Content & Cookie `Secure`** | Browser HTTPS & header API | **BLOCKED (`BLK-001`)** | Di kode/lokal: fallback `http://localhost:4000` di `ClientPortalPage.jsx` sudah diperbaiki ke `/api/v1`; header `ENABLE_HSTS=true` terverifikasi di drill loopback. Verifikasi HTTPS domain nyata tetap `BLOCKED` |
| **PostgreSQL Bersih & Integritas Skema** | Inisialisasi DB baru + 41 migrasi SQL | **PASS (Lokal PostgreSQL 16) / PENDING (Host Staging)** | `scripts/init-clean-staging-db.sh` lulus pada `urd_staging_clean`: 55 tabel, 41 migrasi, 155 FK, 0 orphan FK, `audit_logs_no_update` aktif, rollback OK, least-privilege OK, AES-256-CBC restore 100% parity |
| **Penyimpanan Persisten (`uploads`)** | Volume `urd_uploads` & batas 25 MB | **PASS (Konfigurasi) / NOT TESTED (Host Staging)** | Cek baca/tulis diverifikasi via `/api/v1/ready`; konfigurasi `client_max_body_size 30m` di Nginx & `MAX_UPLOAD_SIZE_MB=25` di backend |
| **Gateway SMTP Nyata** | Provider email operasional URD | **BLOCKED (`BLK-002`)** | `SMTP_HOST`/`SMTP_USER`/`SMTP_PASS` kosong; proteksi non-simulasi & retry teruji via unit test |
| **Gateway WhatsApp Nyata** | Provider WA (Fonnte / setara) | **BLOCKED (`BLK-002`)** | `WA_API_TOKEN` kosong; belum ada otorisasi pengiriman nyata atau keputusan eksklusi manajemen |
| **Monitoring & Alerting Eksternal** | Sentry (`SENTRY_DSN`) + Webhook (`ALERT_WEBHOOK_URL`) | **BLOCKED (`BLK-003`)** | Endpoint `/health`, `/ready`, `/metrics`, JSON log `X-Request-Id`, & hook alert tersedia di kode, tetapi DSN & webhook eksternal kosong |
