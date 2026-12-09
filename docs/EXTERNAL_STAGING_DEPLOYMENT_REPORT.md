# Laporan Deployment Staging Eksternal — URD (PT Upaya Riksa Daya)

**Versi Aplikasi:** `v1.0.0`  
**Branch:** `release/production-hardening`  
**Commit SHA Saat Evaluasi:** `21bf2820d440ff3f3cb01fc56c78a6daa1cfd4cc` *(beserta perubahan hardening belum ter-commit pada worktree)*  
**URL Staging Eksternal:** **BELUM TERSEDIA / TIDAK TERDEPLOY** (`BLOCKED — BLK-001`)  

---

## 1. Status Akses Infrastruktur & Deployment

Pemeriksaan langsung pada lingkungan kerja lokal menemukan tidak adanya akses ke host staging eksternal maupun perkakas orkestrasi container:

| Komponen / Prasyarat | Status Deteksi | Keterangan |
|---|---|---|
| Host Staging / SSH (`STAGING_HOST`, `DEPLOY_HOST`) | **TIDAK TERSEDIA** | Variabel lingkungan tidak disetel; tidak ada target host/IP staging |
| Domain & Manajemen DNS Eksternal | **TIDAK TERSEDIA** | Belum ada domain staging aktif untuk penerbitan TLS |
| Docker Engine & Docker Compose | **TIDAK TERPASANG** | Perintah `docker` tidak tersedia pada host lokal macOS |
| Certbot / ACME Client & Cloud CLI (`aws`/`gcloud`/`az`/`doctl`) | **TIDAK TERPASANG** | Tidak ada kredensial cloud atau provisioning server |
| Node.js `v22.20.0`, PostgreSQL `16` (`:5433`), `pg_dump`/`psql`, `openssl`, `curl`, `ssh`/`scp`/`rsync` | **TERSEDIA LOKAL** | Digunakan untuk verifikasi skrip, drill DB bersih, dan uji boot mode production lokal |

**Kesimpulan Deployment Eksternal:** Deployment nyata ke server staging eksternal **belum dilaksanakan (`BLOCKED`)** karena server, domain, DNS, dan Docker host eksternal belum disediakan.

---

## 2. Perbaikan Cacat Konfigurasi Deployment yang Ditemukan & Diselesaikan

Meskipun server eksternal belum tersedia, inspeksi kode terhadap konfigurasi deployment menemukan dan memperbaiki 3 masalah nyata:

1. **Perbaikan `deploy/Dockerfile.backend` (`DEF-DEPLOY-01`):**
   - Sebelumnya menyalin folder `backend/templates` yang **tidak ada** di repositori (akan menyebabkan `docker build` gagal) dan **tidak menyalin** folder `backend/migrations`.
   - Diperbaiki menjadi `COPY backend/migrations ./migrations` agar container backend dapat mengeksekusi migrasi SQL.
2. **Proteksi Migrasi Destruktif di Produksi (`backend/src/database/migrate.js`):**
   - Menambahkan penjagaan eksplisit agar `runMigrations({ reset: true })` (`DROP SCHEMA public CASCADE`) melempar error dan gagal pada `NODE_ENV=production`.
3. **Pencegahan Promosi Database Kotor `urd_dev` (`scripts/backup-urd.sh`, `scripts/restore-verify.sh`, `scripts/init-clean-staging-db.sh`):**
   - `backup-urd.sh` kini mencatat `sourceDatabase` di `metadata.json`; `restore-verify.sh` otomatis menolak (`exit 2`) apabila sumber berasal dari `urd_dev` (`DATA-INT-01`) kecuali diizinkan eksplisit (`--allow-dev-source`).
   - Ditambahkan `scripts/init-clean-staging-db.sh` untuk menginisialisasi database staging baru dari `001`–`041`, melakukan audit FK yatim, trigger `audit_logs`, transaksi rollback, role least-privilege, dan uji restore terenkripsi.
   - Ditambahkan `scripts/staging-deploy-verify.sh` untuk verifikasi otomatis pasca-deploy staging HTTPS (redirect HTTP→HTTPS, validitas sertifikat `openssl`, header keamanan, `/api/v1/health`, `/api/v1/ready`, `/privacy`, serta deteksi mixed-content).

---

## 3. Simulasi Boot Mode Production & Graceful Shutdown Lokal (`prod_mode_boot_and_shutdown_drill.txt`)

- Boot `NODE_ENV=production` dengan konfigurasi lemah (`CORS_ORIGIN=*`, `DATABASE_URL` kosong, placeholder `JWT_SECRET`): **ditolak (`exit 1`)** oleh `validateProductionEnv()`.
- Boot `NODE_ENV=production` dengan konfigurasi valid pada PostgreSQL `:5433` (role probe sementara):
  - `GET /api/v1/health` → `200`, `GET /api/v1/ready` → `200` (`status: "ready"`).
  - Header respons terverifikasi: `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Request-Id`, dan `X-Powered-By` terhapus.
  - `channelStatus()` mengembalikan `TIDAK_TERKONFIGURASI` (tidak pernah jatuh diam-diam ke `SIMULASI`).
  - Sinyal `SIGTERM` menghasilkan `exit code 0` dan event JSON `server.shutdown_completed`.

> **Catatan Kejujuran:** Uji boot lokal di atas menggunakan HTTP loopback dengan env `NODE_ENV=production`, **bukan** pengganti verifikasi deployment dan HTTPS domain eksternal (`BLK-001` tetap **BLOCKED**).
