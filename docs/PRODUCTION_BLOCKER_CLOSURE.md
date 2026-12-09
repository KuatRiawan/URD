# Matriks Penutupan Blocker Pra-Produksi (BLK-001 s/d BLK-007) — URD

**Tanggal Evaluasi:** 9 Desember 2026  
**Branch:** `release/production-hardening` (`21bf2820d440ff3f3cb01fc56c78a6daa1cfd4cc`)

---

## Ringkasan Matriks

| ID | Blocker | Status Sebelumnya | Pekerjaan Teknis Dilaksanakan | Dependensi Eksternal | Status Akhir | Pemilik / Langkah Lanjut |
|---|---|---|---|---|---|---|
| **BLK-001** | External Staging, HTTPS & TLS | **BLOCKED** | Perbaiki `deploy/Dockerfile.backend` (hapus `backend/templates`, tambah `backend/migrations`), tambah `scripts/staging-deploy-verify.sh`, verifikasi `NODE_ENV=production` boot + HSTS + header keamanan + graceful shutdown `SIGTERM` pada loopback | Server staging/SSH, Docker host, DNS/domain publik, sertifikat TLS Certbot | **BLOCKED** | DevOps/Infra URD: deploy ke host staging, aktifkan Nginx TLS, lalu jalankan `./scripts/staging-deploy-verify.sh https://<staging-domain>` |
| **BLK-002** | SMTP & WhatsApp Gateway | **BLOCKED** | Verifikasi `channelStatus()` pada `NODE_ENV=production` mengembalikan `TIDAK_TERKONFIGURASI` (tidak pernah simulasi diam-diam); verifikasi retry, timeout, idempotency, HMAC signature, dan ketahanan transaksi PO/LHPP saat gateway tidak tersedia | Kredensial SMTP resmi & token WhatsApp gateway produksi (atau persetujuan manajemen mengecualikan WA di rilis v1) | **BLOCKED** | Manajemen/IT URD: isi kredensial SMTP/WA produksi dan uji pengiriman eksternal nyata, atau keluarkan persetujuan tertulis eksklusi WA |
| **BLK-003** | Monitoring & Alerting Eksternal | **BLOCKED** | Verifikasi endpoint `/api/v1/health`, `/api/v1/ready`, `/api/v1/metrics` (`ADMIN_SISTEM`), JSON structured logging + `X-Request-Id` + `redactSensitive()`, dan cooldown webhook alert | Akun Sentry (`SENTRY_DSN`) & tujuan alert (`ALERT_WEBHOOK_URL`) | **BLOCKED** | DevOps URD: pasang DSN/webhook eksternal, kirim 1 event uji non-sensitif, dan verifikasi alert diterima tim on-call |
| **BLK-004** | Uji Perangkat HP Fisik (Android & iOS) | **BLOCKED** | Siapkan protokol 10 skenario lapangan (`docs/MOBILE_DEVICE_TEST_RESULTS.md`) termasuk kamera langsung, izin ditolak/dicabut, retry jaringan terputus, dan isolasi unit | Server staging HTTPS (`BLK-001`) + perangkat HP fisik Android Chrome & iPhone Safari | **BLOCKED** | QA / Inspector: jalankan protokol uji pada perangkat Android & iPhone fisik dan simpan screenshot bukti |
| **BLK-005** | Privasi UU PDP No. 27/2022 & Legal | **BLOCKED** | Halaman `/privacy` tertaut di Login, Portal Klien, & Profil; placeholder legal eksplisit; SOP retensi & pelaporan insiden 3x24 jam terdokumentasi di `docs/PRIVACY_READINESS.md` | Pengesahan resmi alamat kantor, nama/email PPDP/DPO, jadwal retensi dokumen, & adendum vendor | **BLOCKED** | Legal & Manajemen URD: tetapkan data resmi & sahkan `docs/PRIVACY_READINESS.md`, lalu ganti placeholder di `PrivacyNoticePage.jsx` |
| **BLK-006** | UAT Formal 5 Peran | **BLOCKED** | Seluruh alur E2E 5 peran & kasus negatif terverifikasi via suite otomatis (`29/29` backend, `11/11` frontend); dokumen `docs/PRODUCTION_UAT.md` disiapkan dengan lembar tanda tangan resmi kosong | Server staging nyata + perwakilan penguji 5 peran (Marketing, Admin Kantor, Inspector, Manager, Super Admin) | **NOT TESTED** *(Human Staging UAT)* | Lead Peran URD: laksanakan UAT pada URL staging HTTPS dan lengkapi tanda tangan di `docs/PRODUCTION_UAT.md` |
| **BLK-007** | Database Bersih & Integritas Data (`DATA-INT-01`) | **BLOCKED / CATCH** | Tambah proteksi `--reset` di `migrate.js` pada `NODE_ENV=production`; tambah blokir otomatis sumber `urd_dev` di `restore-verify.sh`; buat & jalankan `scripts/init-clean-staging-db.sh` pada PostgreSQL 16 lokal (41 migrasi bersih, 0 orphan FK, trigger `audit_logs` aktif, rollback OK, least-privilege role OK, restore AES-256-CBC 100% parity) | Provisioning database PostgreSQL pada host staging eksternal | **PASS (Lokal & Guardrail) / PENDING (Host Staging)** | DevOps URD: jalankan `./scripts/init-clean-staging-db.sh` pada instance PostgreSQL staging eksternal saat `BLK-001` tersedia |

---

## Catatan Penegakan Larangan Kloning `urd_dev` (`DATA-INT-01`)

1. [scripts/backup-urd.sh](file:///Users/mac/Project/URD/scripts/backup-urd.sh) mencatat `"sourceDatabase"` pada `metadata.json`.
2. [scripts/restore-verify.sh](file:///Users/mac/Project/URD/scripts/restore-verify.sh) memblokir (`exit 2`) apabila `sourceDatabase` adalah `urd_dev` (kecuali flag eksplisit `--allow-dev-source` diberikan).
3. [scripts/init-clean-staging-db.sh](file:///Users/mac/Project/URD/scripts/init-clean-staging-db.sh) menolak nama target `urd_dev` / `postgres` (`exit 2`) dan menginisialisasi database baru dari nol memakai `001`–`041` migrasi SQL resmi.
4. `urd_dev` lokal tidak dimodifikasi dan **tetap dilarang keras** untuk disalin ke staging atau produksi.
