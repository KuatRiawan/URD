# Verifikasi Keamanan Eksternal & Kontrol Produksi — URD

Dokumen ini memisahkan kontrol keamanan yang sudah terverifikasi melalui pengujian otomatis & drill lokal vs verifikasi yang memerlukan lingkungan HTTPS eksternal (`BLK-001`..`BLK-003`).

---

## 1. Hasil Verifikasi Keamanan Terbukti (Lokal & Suite Otomatis)

| Kontrol Keamanan | Metode Uji | Status | Bukti |
|---|---|---|---|
| **Dependensi Produksi (`npm audit --omit=dev`)** | Audit lockfile backend (`183` deps) & frontend (`78` deps) | **PASS** | `0` CVE (Critical/High/Moderate) — [npm_audit_summary.txt](file:///Users/mac/Project/URD/docs/PRODUCTION_EVIDENCE/npm_audit_summary.txt) |
| **Validasi Secret & Konfigurasi Startup Produksi** | Subproses `NODE_ENV=production` + `production-hardening.test.js` | **PASS** | `validateProductionEnv()` menolak JWT lemah/pendek, `DATABASE_URL` dev/kosong, `CORS_ORIGIN=*` atau HTTP, & `SEED_DEFAULT_PASSWORD` |
| **Proteksi Destruktif Migrasi (`--reset`)** | Subproses `NODE_ENV=production` di `production-hardening.test.js` | **PASS** | `runMigrations({ reset: true })` melempar error di `NODE_ENV=production` |
| **IDOR Unduhan Berkas (`DEF-001`) & RBAC 5 Peran** | `qa-security-and-integrity.test.js`, `role-permission-negative.test.js`, `production-hardening.test.js` | **PASS** | Akses lintas peran & lintas kepemilikan ditolak (`401`/`403`); `/api/v1/metrics` terkunci untuk `ADMIN_SISTEM` |
| **Upload Magic Bytes & Limit 25 MB (`DEF-002`)** | `qa-security-and-integrity.test.js` | **PASS** | Konten HTML/skrip berkamuflase MIME ditolak `400 INVALID_FILE_CONTENT` |
| **Penanganan Error UUID (`DEF-003`) & Non-Leak Stack Trace** | `qa-security-and-integrity.test.js` & `error-handler.js` | **PASS** | UUID invalid → `400 INVALID_ID`; HTTP `5xx` menyembunyikan stack trace dengan `requestId` |
| **Sanitasi Log & Alert (`redactSensitive`)** | `production-hardening.test.js` | **PASS** | Token Bearer, URI password DB, `password`, `apiToken`, `signatureDataUrl` disensor `[REDACTED]` |
| **Security Headers Mode Production** | Drill boot loopback `NODE_ENV=production` | **PASS** | `HSTS` (`ENABLE_HSTS=true`), `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy`, tanpa `X-Powered-By` |
| **Imutabilitas Audit Log & Least-Privilege Role DB** | `scripts/init-clean-staging-db.sh` | **PASS** | Trigger `audit_logs_no_update` menolak `UPDATE`/`DELETE`; role read-only diblokir pada `DELETE` |

---

## 2. Pengujian Keamanan yang Memerlukan Lingkungan Staging Eksternal

| Aspek | Status | Keterangan |
|---|---|---|
| Cookie `Secure` + `SameSite` + CSRF melintasi HTTPS reverse proxy nyata | **BLOCKED (`BLK-001`)** | Cookie `Secure` tidak dapat diuji penuh sebelum domain HTTPS staging aktif |
| Rate limit `trust proxy` dengan IP publik multi-hop Nginx nyata | **BLOCKED (`BLK-001`)** | `app.set('trust proxy', env.trustProxy)` & header Nginx siap, tetapi trafik eksternal nyata belum ada |
| Verifikasi HMAC signature callback webhook WhatsApp provider nyata | **BLOCKED (`BLK-002`)** | Helper `verifyWebhookSignature` PASS pada unit test; payload provider nyata belum diuji |
