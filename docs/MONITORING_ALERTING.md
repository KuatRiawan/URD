# Monitoring, Structured Logging & Alerting — URD

Dokumen ini merinci implementasi observabilitas backend dan frontend pada branch `release/production-hardening`, serta batas verifikasi yang masih menunggu infrastruktur eksternal.

---

## 1. Implementasi Saat Ini di Kode

### A. Structured JSON Logging & PII Redaction (`backend/src/services/logger.js`)
- Semua log request (`http.request`), unhandled error (`http.unhandled_error`), DB pool error (`db.pool_error`), scheduler (`scheduler.*`), dan pengiriman notifikasi (`notification.*`) ditulis sebagai **single-line JSON** dengan field standar:
  `timestamp`, `level`, `service: "urd-api"`, `env`, `event`, `requestId` (`X-Request-Id`), serta metadata operasional.
- **Perlindungan Data & Rahasia:** Fungsi `redactSensitive()` otomatis menyensor key yang mengandung `password`, `pass`, `token`, `secret`, `cookie`, `authorization`, `signature`, `encryptionKey`, dan `apiKey`, serta menyensor token `Bearer ...` dan kredensial pada string koneksi `postgres://user:pass@...`.
- Nomor HP dan email pada log notifikasi disamarkan melalui `maskPhone()` dan `maskEmail()`.

### B. Korelasi Request End-to-End (`X-Request-Id`)
- Middleware pada `backend/src/app.js` menerima header `X-Request-Id` dari reverse proxy/klien (maks 64 karakter) atau membuat `crypto.randomUUID()`, lalu menyertakannya di respons header `X-Request-Id`, JSON log, dan payload error (`backend/src/middleware/error-handler.js`).
- Konfigurasi `deploy/nginx/urd.conf` meneruskan `X-Request-Id` dari edge Nginx ke upstream Express.

### C. Health, Readiness & Runtime Metrics
- `GET /api/v1/health` (Publik): Liveness probe cepat (`status`, `uptimeSec`, `timestamp`).
- `GET /api/v1/ready` (Publik/Probe Orkestrator): Menguji koneksi PostgreSQL (`SELECT 1`) dan izin baca/tulis direktori storage (`env.storageDir`). Mengembalikan `200` (`ready`) atau `503` (`degraded`).
- `GET /api/v1/metrics` (Terproteksi: `ADMIN_SISTEM` saja): Metrik memori (`rss`, `heapUsed`), jumlah request & distribusi `2xx`/`3xx`/`4xx`/`5xx`, kegagalan auth, penolakan upload, jumlah LHPP `.docx`, hasil notifikasi, latensi (`p50`, `p95`, `p99`, `max` dari rolling sample 500 request), dan statistik pool PostgreSQL (`totalCount`, `idleCount`, `waitingCount`, `max`).

### D. Frontend Runtime Error Boundary
- `frontend/src/components/feedback/ErrorBoundary.jsx` membungkus root `<App />` di `frontend/src/main.jsx` untuk menangkap exception rendering React dengan tampilan pemulihan berbahasa Indonesia tanpa membocorkan stack trace ke pengguna.

### E. Operational Alert Hook (`sendOperationalAlert`)
- `ALERT_WEBHOOK_URL` mendukung pengiriman JSON alert otomatis dengan batas cooldown 5 menit per `key` dan timeout 5 detik untuk:
  - HTTP `5xx` API tak tertangani
  - `unhandledRejection` / `uncaughtException`
  - Kegagalan job scheduler / notifikasi produksi / backup skrip (`scripts/backup-urd.sh`).
- `SENTRY_DSN` disiapkan pada `env.js` dan `docker-compose.prod.yml` (integrasi SDK eksternal siap disambungkan setelah DSN produksi/staging tersedia).

---

## 2. Daftar Aturan Alert yang Direkomendasikan untuk Operasional

| Alert | Kondisi | Severity | Tindakan Awal |
|---|---|---|---|
| API Unavailable | `/api/v1/health` gagal 2x berturut-turut | CRITICAL | Cek status container `backend`, log startup, dan reverse proxy |
| Database / Storage Degraded | `/api/v1/ready` mengembalikan HTTP `503` | CRITICAL | Cek service PostgreSQL, disk space, dan mount `urd_uploads` |
| HTTP 5xx Spike | Alert `http_500:*` atau rasio `5xx > 1%` dalam 5 menit | HIGH | Lacak log JSON berdasarkan `requestId` (`X-Request-Id`) |
| Latency Tinggi | `p95 > 1000 ms` secara berkelanjutan | MEDIUM | Periksa `waitingCount` pool DB & proses generate `.docx` |
| Auth Failure Spike | Lonjakan `401`/`403` pada `/api/v1/auth/*` atau `429 RATE_LIMITED` | MEDIUM | Audit alamat IP asal pada log Nginx & `audit_logs` |
| Notification Gateway Gagal | Event `notification.email_failed` / `wa_failed` / `unconfigured_prod` | HIGH | Cek kredensial SMTP/WhatsApp & status kuota gateway |
| Backup Gagal | Webhook error dari `scripts/backup-urd.sh` | CRITICAL | Cek ruang disk backup, `pg_dump`, dan izin direktori |

---

## 3. Status Verifikasi

- Logging JSON terstruktur, redaksi sensitif, `/health`, `/ready`, RBAC `/metrics`, dan `ErrorBoundary`: **PASS** (diverifikasi melalui Vitest & curl lokal).
- Pengiriman alert ke layanan eksternal nyata (Sentry / Slack / PagerDuty / Webhook produksi): **BLOCKED** — `SENTRY_DSN` dan `ALERT_WEBHOOK_URL` eksternal belum tersedia di environment lokal.
