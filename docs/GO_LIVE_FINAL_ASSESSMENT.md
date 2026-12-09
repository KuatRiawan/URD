# Penilaian Akhir Kesiapan Go-Live (Final Go/No-Go Gate) — URD

**Proyek:** URD — PT Upaya Riksa Daya  
**Versi:** `v1.0.0` (`release/production-hardening`, `21bf2820d440ff3f3cb01fc56c78a6daa1cfd4cc`)  
**Tanggal Evaluasi:** 9 Desember 2026  

---

## Keputusan Final

### **PRODUCTION GO-LIVE: NO-GO**

Sesuai kriteria Bagian 17, status **GO-LIVE READY** **tidak boleh diberikan** apabila masih ada syarat wajib yang berstatus **BLOCKED**, **NOT TESTED**, belum terverifikasi di lingkungan eksternal nyata, atau belum disetujui pejabat berwenang.

---

## Checklist Kriteria Wajib Bagian 17

| Kriteria Wajib | Syarat Mutlak | Status Aktual | Dasar Bukti |
|---|---|---|---|
| **Temuan Keamanan Critical / High** | 0 unresolved | **PASS (Lokal/Kode)** | `DEF-001`..`DEF-005` fixed & regression-tested; `migrate.js` & `validateProductionEnv()` aktif |
| **Dependensi Produksi (Critical/High/Moderate)** | 0 Critical/High; Moderate selesai/risk-accepted | **PASS** | `npm audit --omit=dev`: Backend **0 CVE**, Frontend **0 CVE** (`npm_audit_summary.txt`) |
| **HTTPS / TLS Eksternal Terverifikasi** | Verified pada domain staging/prod | **BLOCKED (`BLK-001`)** | Tidak ada server eksternal/Docker/domain/Certbot; perbaikan `Dockerfile.backend` & skrip siap |
| **Integrasi Notifikasi SMTP / WhatsApp** | Verified nyata atau dikecualikan resmi | **BLOCKED (`BLK-002`)** | Kredensial SMTP/WA produksi belum tersedia; simulasi produksi sudah diblokir |
| **Monitoring & Alerting Eksternal** | Event & alert eksternal terverifikasi | **BLOCKED (`BLK-003`)** | DSN Sentry & webhook alert eksternal belum diisi; telemetry lokal `/ready` & `/metrics` PASS |
| **Backup Otomatis & Restore Nyata** | Executed & Verified | **PASS (Lokal)** | `init-clean-staging-db.sh` + `backup-urd.sh` + `restore-verify.sh` AES-256-CBC lulus 100% parity pada DB bersih |
| **Integritas Database Staging** | Database bersih, 0 orphan FK | **PASS (Lokal PostgreSQL 16) / PENDING Staging Host (`BLK-007`)** | `urd_staging_clean` & `urd_test` = `0` orphan FK; proteksi larangan `urd_dev` aktif di skrip |
| **Uji Perangkat HP Fisik (Android & iOS)** | Executed & Verified | **BLOCKED (`BLK-004`)** | Tidak ada HP fisik & URL HTTPS staging belum ada |
| **Performa Staging Eksternal Acceptable** | Diuji di staging eksternal | **BLOCKED (`BLK-001`)** *(Baseline Lokal PASS)* | Baseline lokal 50 VU = `370.61 RPS`, p95 `282.24ms`, `0` error; staging eksternal belum terdeploy |
| **Dokumentasi Privasi & Persetujuan Legal** | Disetujui otoritas legal | **BLOCKED (`BLK-005`)** | UI `/privacy` & `PRIVACY_READINESS.md` siap; konfirmasi resmi DPO/alamat/retensi belum lengkap |
| **UAT Formal 5 Peran** | Ditandatangani resmi | **NOT TESTED (`BLK-006`)** | Suite API/UI E2E otomatis PASS; pengujian manusia & tanda tangan resmi belum dijalankan |
| **Regresi Otomatis & Build Penuh** | PASS | **PASS** | Backend lint/tests (`29/29` file), Frontend lint/tests (`11/11` file), Vite build PASS |
| **Prosedur Deployment & Rollback** | Verified | **PARTIAL (`BLK-001`)** | Rollback lokal/DB teruji via restore drill; eksekusi deployment container staging nyata belum berjalan |
