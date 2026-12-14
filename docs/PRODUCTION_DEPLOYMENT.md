# Panduan Deployment Produksi — URD (PT Upaya Riksa Daya)

Dokumen ini menjelaskan konfigurasi environment, topologi reverse proxy HTTPS, urutan migrasi database, dan prosedur deployment yang aman untuk URD.

> **Status Infrastruktur Eksternal:** Konfigurasi di bawah siap digunakan sebagai baseline deployment (`deploy/`), namun deployment ke server staging/produksi nyata dan penerbitan sertifikat TLS domain masih menunggu penyediaan server oleh tim operasional URD.

---

## 1. Pemisahan Environment

| Aspek | Development (`development`) | Testing (`test`) | Staging / Production (`production`) |
|---|---|---|---|
| Env Flag | `NODE_ENV=development` | `NODE_ENV=test` / `VITEST=true` | `NODE_ENV=production` |
| DB | `DATABASE_URL` lokal (`urd_dev`) | `TEST_DATABASE_URL` (`urd_test`) | `DATABASE_URL` eksplisit (kredensial kuat, TLS bila remote) |
| JWT Secret | Acak ephemeral jika kosong | String uji terisolasi | Wajib `>= 32` karakter kriptografis; placeholder ditolak |
| CORS | `localhost` & configured origin | Test runner | Allowlist `https://...` eksplisit (wildcard `*` ditolak saat boot) |
| Notifikasi | Boleh `SIMULASI` bila gateway kosong | Mode uji | Wajib gateway nyata; `SIMULASI` diblokir (`ALLOW_SIMULATION_IN_PROD=false`) |
| Seed Default | `SEED_DEFAULT_PASSWORD` opsional | Fixture uji | `SEED_DEFAULT_PASSWORD` dilarang disetel (`validateProductionEnv` menolak boot) |

Validasi otomatis dijalankan saat `node src/server.js` start melalui `validateProductionEnv(env, { strict: true })` di `backend/src/config/env.js`.

---

## 2. Arsitektur & Berkas Deployment (`deploy/`)

- `deploy/nginx/urd.conf` — Reverse proxy HTTPS (TLSv1.2/TLSv1.3), redirect HTTP `80` → HTTPS `443`, ACME Certbot webroot (`/.well-known/acme-challenge/`), `client_max_body_size 30m` (sinkron dengan `MAX_UPLOAD_SIZE_MB=25`), header keamanan (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, dan opsi `Strict-Transport-Security` yang diaktifkan **hanya setelah** HTTPS terverifikasi aktif), serta penerusan `X-Forwarded-For`, `X-Forwarded-Proto`, dan `X-Request-Id`.
- `deploy/Dockerfile.backend` — Image Node 22 Alpine non-root (`USER node`), `npm ci --omit=dev`, healthcheck bawaan ke `/api/v1/health`.
- `deploy/Dockerfile.frontend` — Multi-stage build Vite React static bundle disajikan oleh Nginx Alpine.
- `deploy/docker-compose.prod.yml` — Orkestrasi `postgres:16-alpine`, `backend`, `frontend`, dan `nginx` dengan persistent volume (`urd_pgdata`, `urd_uploads`) serta readiness check (`/api/v1/ready`).

---

## 3. Urutan Deployment & Migrasi Database Aman

1. **Backup Pra-Deploy:** Jalankan `./scripts/backup-urd.sh` dan pastikan checksum SHA-256 valid sebelum menyentuh skema atau container produksi.
2. **Pull & Build:** Bangun image backend/frontend (`docker compose -f deploy/docker-compose.prod.yml build`).
3. **Jalankan Migrasi Database:**
   - Pastikan database target bersih/terverifikasi (jangan pernah me-restore database `urd_dev` ke staging/produksi).
   - Jalankan `npm --prefix backend run migrate` satu kali sebelum menyalakan container API baru (atau melalui one-off job).
4. **Sertifikat TLS (Pertama Kali / Pembaruan):**
   - Pasang sertifikat Let's Encrypt / Certbot untuk domain aplikasi (`app.upayariksadaya.id`), lalu uji koneksi `https://app.upayariksadaya.id/api/v1/ready`.
   - Setelah HTTPS stabil, setel `ENABLE_HSTS=true` dan aktifkan baris `Strict-Transport-Security` pada `deploy/nginx/urd.conf`.
5. **Verifikasi Startup & Readiness:**
   - Cek `GET https://<domain>/api/v1/health` → `200 OK`.
   - Cek `GET https://<domain>/api/v1/ready` → `200 OK` (`checks.database.status: "ok"`, `checks.storage.status: "ok"`).
   - Cek `GET https://<domain>/privacy` → `200 OK`.

---

## 4. Graceful Shutdown & Ketahanan Koneksi

- `backend/src/server.js` menangani sinyal `SIGTERM` dan `SIGINT` secara idempoten: menghentikan cron `node-cron` (`reminderTask.stop()`), menutup HTTP server (`server.close`), dan menutup koneksi PostgreSQL (`await pool.end()`) dengan batas paksa `10s`.
- `backend/src/database/pool.js` membatasi pool (`DB_POOL_MAX`, default `20`), `connectionTimeoutMillis: 5000`, serta menangani event `pool.on('error')` melalui structured JSON log.
