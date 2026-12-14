# Daftar Periksa Go-Live Produksi (Final Acceptance Criteria) — URD

> **Status diperbarui:** snapshot di bawah bertanggal 9 Desember 2026 dan merupakan catatan historis. Untuk keputusan deploy yang lebih baru, gunakan [Audit Pra-Deploy 14 Desember 2026](PRE_DEPLOYMENT_AUDIT_2026-12-14.md), yang memblokir deploy eksternal sampai Docker/host staging serta verifikasi eksternal tersedia.

Status evaluasi terkini pada branch `release/production-hardening` (9 Desember 2026):

- **Staging Readiness (Siap Deploy ke Server Staging Eksternal):** **READY (DENGAN CATATAN BLOCKER EKSTERNAL)**
- **Production Go-Live:** **NO-GO** — 6 syarat infrastruktur/organisasi di bawah berstatus `BLOCKED` atau `NOT TESTED` di lingkungan lokal.

---

| Kriteria Penerimaan Wajib | Status Wajib | Status Terkini | Bukti / Catatan Verifikasi |
|---|---|---|---|
| Temuan keamanan Critical / High | 0 unresolved | **PASS** | `DEF-001`..`DEF-005` terverifikasi PASS; `/metrics` terkunci RBAC; `validateProductionEnv()` aktif |
| Kerentanan dependensi produksi (Critical/High) | 0 unresolved | **PASS** | `npm audit --omit=dev`: Backend **0** (`183` deps), Frontend **0** (`78` deps) |
| Kerentanan dependensi produksi (Moderate) | Diperbaiki atau risk-accepted | **PASS** | `node-cron` dinaikkan ke `^4.6.0` → **0** moderate CVE |
| Production HTTPS / TLS & Reverse Proxy | Verified di staging/prod | **BLOCKED (`BLK-001`)** | Konfigurasi `deploy/nginx/urd.conf`, `ENABLE_HSTS`, `TRUST_PROXY`, fix mixed-content portal siap; verifikasi domain TLS nyata butuh server eksternal |
| Pengiriman SMTP Nyata | Verified | **BLOCKED (`BLK-002`)** | Hardening retry, timeout, idempotency, non-simulasi prod PASS (unit test); delivery SMTP nyata butuh kredensial server |
| Integrasi WhatsApp Nyata | Verified atau dikeluarkan dari rilis | **BLOCKED (`BLK-002`)** | Timeout, retry, idempotency, HMAC helper, non-simulasi prod PASS; delivery WA nyata butuh token gateway / keputusan scope |
| Monitoring Eksternal | Verified | **BLOCKED (`BLK-003`)** | JSON logger, `X-Request-Id`, `/ready`, `/metrics`, `ErrorBoundary`, `ALERT_WEBHOOK_URL` siap; uji terima event di Sentry/APM eksternal butuh DSN/webhook |
| Pengiriman Alert | Verified | **BLOCKED (`BLK-003`)** | Cooldown & payload teruji secara kode; verifikasi terima alert on-call butuh endpoint webhook eksternal |
| Backup Otomatis & Uji Restore Terisolasi | Executed & Verified | **PASS (Clean DB) / CATCH (`DATA-INT-01`)** | `backup-urd.sh` + `restore-verify.sh` AES-256-CBC lulus 100% parity pada `urd_test`; mendeteksi 19 kelompok FK yatim pada `urd_dev` (larangan klon `urd_dev`) |
| Uji Perangkat HP Fisik (Android & iOS) | Executed & Verified | **BLOCKED (`BLK-004`)** | Tidak ada hardware Android/iOS terhubung pada sesi lokal; hanya layout responsif & alur kode yang terverifikasi |
| Load & Stress Testing (10, 25, 50 VU) | Executed & Acceptable | **PASS (Lokal Staging-Eq)** | 10/25/50 VUs (`340` req + `5` concurrent LHPP DOCX) = **0 error (`5xx=0`)**, p95 `<= 282.24ms`; perlu diulang pada infrastruktur staging nyata |
| Kesiapan Privasi UU PDP No. 27/2022 | Notice & SOP tersedia + review legal | **PARTIAL (`BLK-005`)** | Halaman `/privacy` tertaut di Login, Portal, Profil; SOP tersedia di `PRIVACY_READINESS.md`; pengesahan DPO/alamat/retensi oleh Legal URD masih terbuka |
| Regresi Alur Bisnis & Dokumen LHPP/BAP | PASS tanpa regresi | **PASS** | Seluruh suite backend & frontend + Vite build lulus (lihat `test_suite_summary.txt`) |
| UAT Formal Seluruh 5 Peran | Ditandatangani resmi | **NOT TESTED (Human Sign-Off, `BLK-006`)** | Skenario otomatis E2E PASS (`uat-e2e.test.js`, `marketing-workflow.test.js`, `admin-kantor-v2-workflow.test.js`); tanda tangan operasional 5 peran belum dilakukan |
