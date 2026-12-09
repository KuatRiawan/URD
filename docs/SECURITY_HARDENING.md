# Penguatan Keamanan & Audit Ulang (Security Hardening) — URD

Dokumen ini mencatat verifikasi ulang seluruh kontrol keamanan OWASP, perbaikan `DEF-001` s/d `DEF-005`, pengurangan kerentanan dependensi produksi, dan penguatan autentikasi/otorisasi pada branch `release/production-hardening`.

---

## 1. Pengurangan Kerentanan Dependensi Produksi

| Target | Sebelum Hardening | Sesudah Hardening | Tindakan |
|---|---|---|---|
| **Backend (`npm --prefix backend audit --omit=dev`)** | `2 moderate` (`node-cron ^3.0.3` → `uuid <11.1.1`, `GHSA-w5hq-g745-h8pq`) | **0 kerentanan** (`183` dependensi produksi) | Upgrade `node-cron` ke `^4.6.0` + verifikasi API `.schedule()` & `.stop()` di `reminder-scheduler.js` |
| **Frontend (`npm --prefix frontend audit --omit=dev`)** | **0 kerentanan** | **0 kerentanan** (`78` dependensi produksi) | Dipertahankan bersih |

> Catatan: Kerentanan pada `devDependencies` (alat uji/build seperti `vitest`/`esbuild`/`puppeteer-core`) tidak terpasang pada image produksi (`npm ci --omit=dev` di `deploy/Dockerfile.backend`).

---

## 2. Verifikasi Ulang 5 Defek Sebelumnya (`DEF-001` s/d `DEF-005`)

| ID | Pengendalian Keamanan | Lokasi Kode | Status Uji Regresi |
|---|---|---|---|
| **DEF-001** | IDOR Guard `canRoleAccessAttachment()` & `inspectorCanAccessAttachment()` pada `/api/v1/dashboard/files/:fileId`, sanitasi `Content-Disposition`, `X-Content-Type-Options: nosniff` | `backend/src/modules/dashboard-files.js` | **PASS** (`qa-security-and-integrity.test.js`) |
| **DEF-002** | Validasi *magic bytes* (`JPEG`, `PNG`, `WEBP`, `PDF`, `DOCX`, `DOC`) pada unggahan berkas + batas ukuran dinamis `MAX_UPLOAD_SIZE_MB=25` | `backend/src/storage/file-storage.js` | **PASS** (`qa-security-and-integrity.test.js`) |
| **DEF-003** | Penanganan error PostgreSQL `22P02` (UUID tidak valid) → HTTP `400 INVALID_ID` alih-alih `500` | `backend/src/middleware/error-handler.js` | **PASS** (`qa-security-and-integrity.test.js`) |
| **DEF-004** | Pratinjau `Sampel` Template LHPP memakai `POST /lhpp-templates/:id/preview-docx` + `DocxPreviewModal`; `0` penggunaan `dangerouslySetInnerHTML` | `frontend/src/features/settings/components/LhppTemplatesSection.jsx` | **PASS** (ESLint + audit grep) |
| **DEF-005** | Korelasi `X-Request-Id` end-to-end + Rate Limiter `/auth/login`, `/auth/refresh`, `/auth/change-password`, `/verify`, `/portal/access` | `backend/src/app.js` | **PASS** (`qa-security-and-integrity.test.js`, `production-hardening.test.js`) |

---

## 3. Kontrol Keamanan Tambahan pada `release/production-hardening`

1. **Validasi Konfigurasi Produksi Ketat (`validateProductionEnv` di `backend/src/config/env.js`):**
   - Server production (`NODE_ENV=production`) **gagal start secara aman** jika `JWT_SECRET < 32 karakter` atau memakai string placeholder, jika `DATABASE_URL` kosong/memakai kredensial dev, jika `CORS_ORIGIN` mengandung wildcard `*` atau `http://` non-HTTPS, atau jika `SEED_DEFAULT_PASSWORD` masih disetel.
2. **Reverse Proxy & HTTP Security Headers (`backend/src/app.js`, `deploy/nginx/urd.conf`):**
   - `app.set('trust proxy', env.trustProxy)` agar `req.ip` dan `express-rate-limit` membaca IP klien asli di belakang Nginx.
   - `app.disable('x-powered-by')`.
   - `helmet` dengan `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, `Cross-Origin-Resource-Policy: same-site`, dan HSTS (`ENABLE_HSTS=true` hanya setelah HTTPS aktif).
   - Menutup fallback URL HTTP hardcoded (`http://localhost:4000/api/v1`) di `ClientPortalPage.jsx` yang dapat memicu mixed-content pada produksi HTTPS.
3. **Autentikasi, Sesi, CSRF & RBAC 5 Peran:**
   - Access token disimpan di memori frontend + cookie `HttpOnly`/`SameSite`, refresh token disimpan dalam hash SHA-256 dengan rotasi & revokasi saat logout/ganti sandi.
   - Perlindungan CSRF pada mutasi berbasis cookie (`X-Requested-With: XMLHttpRequest` wajib bila tanpa `Authorization: Bearer`).
   - Pemisahan ketat 5 peran (`MARKETING`, `ADMIN_KANTOR`, `INSPECTOR`/`AHLI_K3`, `PIMPINAN`/`MANAGER`, `ADMIN_SISTEM`) diverifikasi di server (`role-permission-negative.test.js`, `production-hardening.test.js`).
   - Endpoint `/api/v1/metrics` dikunci khusus `ADMIN_SISTEM` (`401` anonim, `403` peran lain).
4. **Sanitasi Log & Peringatan (`backend/src/services/logger.js`):**
   - `redactSensitive()` otomatis menyensor password, token, cookie, secret, tanda tangan digital, token `Bearer`, serta kredensial PostgreSQL sebelum menulis log JSON atau alert webhook.
5. **Verifikasi Tanda Tangan Webhook HMAC SHA-256 (`verifyWebhookSignature`):**
   - Tersedia helper `crypto.timingSafeEqual` di `backend/src/services/notifier.js` siap digunakan ketika integrasi callback gateway WhatsApp diaktifkan.
