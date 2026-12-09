# PT Upaya Riksa Daya (URD) — ERP Sistem Operasional Terpadu Riksa Uji K3

> Sistem ERP operasional terpadu berbasis web untuk Perusahaan Jasa Keselamatan dan Kesehatan Kerja (PJK3) PT Upaya Riksa Daya yang mengotomatisasi siklus bisnis riksa uji teknik: mulai dari Purchase Order (PO) multi-unit, penjadwalan inspektur, form lapangan ringkas (*Data Umum & Dokumentasi*) serta generator Word 8 bab berbasis template kustom, kendali mutu dokumen Admin Kantor, penerbitan dokumen resmi ber-QR verifikasi (LHPP, BAP, Suket K3, BAST), hingga pengingat masa berlaku alat.

---

## 📌 Daftar Isi
1. [Tentang Proyek & Modul](#-tentang-proyek--modul)
2. [Teknologi & Arsitektur](#-teknologi--arsitektur)
3. [Persyaratan Sistem (Prerequisites)](#-persyaratan-sistem-prerequisites)
4. [Langkah Instalasi & Pengaturan](#-langkah-instalasi--pengaturan)
5. [Struktur Folder](#-struktur-folder)
6. [Manajemen Database & Migrasi](#-manajemen-database--migrasi)
7. [Panduan Pengujian (Testing)](#-panduan-pengujian-testing)
8. [Deployment & DevOps](#-deployment--devops)
9. [Keamanan & Audit Trail](#-keamanan--audit-trail)
10. [Panduan Kontribusi (Git Workflow)](#-panduan-kontribusi-git-workflow)
11. [Lisensi & Kontak](#-lisensi--kontak)

---

## 🏢 Tentang Proyek & Modul

*   **Status Proyek:** `Staging Ready (Hardened Local Verified) — Production Go-Live: NO-GO menunggu server HTTPS, kredensial SMTP/WA, monitoring eksternal, uji HP fisik, legal UU PDP, dan UAT 5 peran`
*   **Versi Saat Ini:** `v1.0.0` (Branch hardening: `release/production-hardening`)
*   **Daftar Modul Inti:**
    *   *Modul Komersial & Klien (Marketing):* Pengelolaan database klien, multi-PIC per lokasi cabang, registrasi Purchase Order (PO) dengan multi-unit alat K3 mandiri, unggah berkas kontrak, dan pelacakan riwayat pemeriksaan.
    *   *Modul Penjadwalan & Penugasan (Admin Kantor):* Alokasi tanggal riksa uji, pemilihan Ahli K3/Inspector berbasis kesesuaian lisensi SKP Disnaker, deteksi otomatis bentrok jam kerja (*schedule conflict detection*), serta penerbitan PDF Surat Tugas (dengan pratinjau sebelum unduh).
    *   *Modul Inspeksi Lapangan & Dokumentasi (Inspector / Ahli K3):* Alur kerja lapangan *mobile-first* dengan **2 tab utama**: (1) **`DATA UMUM` (BAB I)** yang memuat kolom identitas sesuai template resmi LHPP secara otomatis dari PO & master unit (`Dari PO` vs `Diubah Inspector`) tanpa mengubah data PO atau master unit asli, dan (2) **`DOKUMENTASI` (BAB VIII)** tanpa pengelompokan kategori—mendukung pengambilan foto kamera langsung maupun multi-unggah dari galeri, keterangan manual per foto (tanpa *auto-caption*), antrean unggah paralel (konkurensi 3), pratinjau *lightbox*, *retry* gagal unggah, ganti foto di tempat, hapus, serta ubah urutan foto. Tanda tangan Inspector otomatis memakai tanda tangan tersimpan pada Pengaturan Profil (`/app/settings?tab=profile`). Batas teknis unggahan foto: maksimum **25 MB** per berkas (`MAX_UPLOAD_SIZE_MB`) dengan kompresi otomatis sisi klien (resolusi maks `1600px` JPEG untuk berkas di atas `350 KB`) dan validasi *magic bytes* di sisi server. Setelah dokumentasi lapangan selesai, sistem membuat draf LHPP dan menghasilkan dokumen Microsoft Word (`.docx`) 8 bab lengkap (`I. DATA UMUM` s/d `VIII. DOKUMENTASI`) dengan tabel 2 kolom BAB VIII langsung dan tabel BAB II–VII siap dilengkapi manual di Microsoft Word di kantor, lalu diunggah Inspector melalui menu **Dokumen LHPP** (`Unggah` / `Ganti`).
    *   *Modul Kendali Mutu & Dokumen Resmi (Admin Kantor):* Admin Kantor melihat dan mengunduh dokumen LHPP yang telah diunggah Inspector (`GET /api/v1/lhpp/:id/uploaded-document`, **hanya-baca**, tanpa akses unggah ulang oleh Admin), melakukan QC (`SIAP_PREVIEW`), pengembalian revisi tercatat (`DIKEMBALIKAN`) tanpa merusak histori atau dokumentasi foto, finalisasi LHPP (`FINAL` / `TERBIT`), registri Suket K3 Disnaker, pembuatan stiker QR kelaikan alat, dan penerbitan BAST.
    *   *Modul Pelacakan Distribusi Dokumen:* Monitoring pengiriman dokumen fisik maupun digital ke Klien dan Disnaker beserta kurir, nomor resi, tanda terima, dan riwayat ekspedisi.
    *   *Modul Pengingat Siklus Perpanjangan (Renewal & Reminders):* Notifikasi otomatis kedaluwarsa Suket K3 (H-30, H-14, H-7), log simulasi pengiriman pesan (WhatsApp/Email), dan konversi instan menjadi order baru (*repeat order*).
    *   *Modul Pemantauan Eksekutif (Pimpinan / Manager):* Persetujuan jadwal penugasan tim K3, monitoring metrik performa operasional, utilisasi inspektur, progres PO per unit, antrean dokumen, dan unduh berkas resmi ber-QR secara *read-only* tanpa wewenang finalisasi teknis LHPP.
    *   *Modul Administrasi Sistem & Keamanan (Super Admin):* Manajemen pengguna (RBAC), pengaturan lisensi SKP Ahli K3, Katalog Klasifikasi Alat (PAA, PTP, PUBT, ILPP/Listrik, IPK, Elevator, Anchor), **Unggah Template Word (`.docx`) Kustom per Jenis Alat** lengkap dengan deteksi placeholder otomatis dan pratinjau `.docx`, kalibrasi alat ukur, format penomoran dokumen otomatis, konfigurasi gateway notifikasi, dan pemantauan telemetri database. *(Menu legacy Checklist Pemeriksaan disembunyikan dari sidebar karena BAB II–VII kini dikelola melalui template `.docx`).*
    *   *Modul Verifikasi Publik, Portal Klien & Pemberitahuan Privasi:* Endpoint publik `/verifikasi/:code` untuk validasi hash SHA-256 dokumen tanpa login, `/portal/:token` (`/api/v1/portal/access/:token`) bagi klien memantau status order dengan token berbatas waktu, serta `/privacy` untuk Pemberitahuan Privasi UU PDP No. 27 Tahun 2022.
    *   *Observabilitas & Kesiapan Operasional:* Structured JSON logging dengan korelasi `X-Request-Id` dan penyaringan PII/secret (`backend/src/services/logger.js`), probe `/api/v1/health` & `/api/v1/ready` (DB + storage), metrik runtime terproteksi `/api/v1/metrics` (`ADMIN_SISTEM`), skrip backup terenkripsi & verifikasi restore terisolasi (`scripts/backup-urd.sh`, `scripts/restore-verify.sh`), serta template deployment produksi (`deploy/`).

---

## 🛠️ Teknologi & Arsitektur

*   **Backend:** Node.js (v22.x LTS) dengan Express.js 5.1 (ES Modules), Joi 17 untuk validasi skema request, JWT + HttpOnly Cookie + CSRF Header Guard untuk manajemen sesi aman, `jszip` untuk pengisian template `.docx` kustom, serta `docx` & `PDFKit` untuk generator dokumen formal.
*   **Frontend:** React 19.1 SPA didukung Vite 6.4, Tailwind CSS v4.1, Phosphor Icons, Axios, `docx-preview` untuk pratinjau dokumen Word 1:1 di browser, `pdfjs-dist`, dan React Router v7. Tipografi menggunakan Plus Jakarta Sans.
*   **Database & Caching:** PostgreSQL 16 dengan connection pool (`pg`), skema relasional **56 tabel** (termasuk **43 file migrasi** `001` s/d `041`), 158 foreign key, 186 index, dan trigger PostgreSQL *append-only* (`audit_logs_no_update`) untuk audit trail. Client-side caching & offline store menggunakan browser IndexedDB + LocalStorage.
*   **Message Broker / Gateway:** Integrasi WhatsApp Gateway & SMTP Email Service (dengan mode simulasi bawaan untuk pengujian aman tanpa kredensial pihak ketiga), serta Node-Cron untuk background job pengingat berkala.
*   **Pola Arsitektur:** **Modular Monolith** dengan pemisahan tegas antara layer presentasi frontend (`frontend/src/features/`), service layer backend (`backend/src/modules/` & `backend/src/services/`), dan layer persistensi data PostgreSQL.

---

## 💻 Persyaratan Sistem (Prerequisites)

*   **Spesifikasi Perangkat Lunak:**
    *   Node.js versi `>= 20.0.0` (Direkomendasikan Node.js v22.x LTS)
    *   NPM versi `>= 10.0.0`
    *   PostgreSQL versi `16.x`
    *   Google Chrome / Chromium (Opsional, untuk otomatisasi visual testing berbasis Puppeteer)
    *   Git versi `>= 2.30.0`
*   **Spesifikasi Perangkat Keras Minimum:**
    *   CPU: 2 Core (Rekomendasi 4 Core untuk build & runner pengujian paralel)
    *   RAM: 4 GB (Rekomendasi 8 GB)
    *   Penyimpanan Bebas: 5 GB SSD (untuk dependensi node_modules, data upload PDF/foto, dan basis data lokal)

---

## 🚀 Langkah Instalasi & Pengaturan

### 1. Kloning Repositori
```bash
git clone <URL_REPOSITORI_URD>
cd URD
```

### 2. Konfigurasi Environment Variables (.env)

#### A. Backend Environment (`backend/.env`):
```ini
PORT=4000
NODE_ENV=development
DATABASE_URL=postgresql://urd:urd_local_dev_pw@localhost:5433/urd_dev
JWT_SECRET=super_secret_jwt_key_urd_production_change_in_real_env_2026
JWT_EXPIRES_IN=15m
REFRESH_TOKEN_SECRET=super_secret_refresh_key_urd_production_2026
REFRESH_TOKEN_EXPIRES_IN=7d
CLIENT_URL=http://localhost:5173
STORAGE_DRIVER=local
LOCAL_STORAGE_PATH=./uploads
MAX_UPLOAD_SIZE_MB=25
```

#### B. Frontend Environment (`frontend/.env`):
```ini
VITE_API_URL=http://localhost:4000/api/v1
```

### 3. Instalasi Berbasis Docker (Containerized)
Jika menggunakan container Docker untuk infrastruktur basis data:
```bash
# Menjalankan PostgreSQL 16 di container Docker port 5433
docker run -d \
  --name urd-postgres \
  -e POSTGRES_USER=urd \
  -e POSTGRES_PASSWORD=urd_local_dev_pw \
  -e POSTGRES_DB=urd_dev \
  -p 5433:5432 \
  -v urd_pgdata:/var/lib/postgresql/data \
  postgres:16-alpine
```

### 4. Instalasi Manual (Lokal)
```bash
# 1. Instalasi seluruh dependensi workspace (root, backend, dan frontend)
npm run setup

# 2. Start PostgreSQL cluster lokal (jika memakai cluster portabel di .local/pgdata)
npm run db:start

# 3. Jalankan migrasi tabel basis data
npm run migrate

# 4. Masukkan data awal (seeding)
npm run seed

# 5. Jalankan server pengembangan (Backend :4000 & Frontend :5173)
npm run dev
```

Aplikasi dapat diakses melalui peramban di: **`http://localhost:5173`**

---

## 📁 Struktur Folder

```text
URD/
├── backend/                        # Layanan Backend Express.js & Database
│   ├── migrations/                 # Skrip migrasi SQL PostgreSQL (001 s/d 041)
│   ├── seeds/                      # Script seed basis data realistis (pengguna, klien, PO, template)
│   ├── src/
│   │   ├── database/               # Koneksi pg pool & runner migrasi (migrate.js)
│   │   ├── middleware/             # Authenticate JWT, Authorize RBAC, Joi Validate, Error Handler
│   │   ├── modules/                # Domain controller & routes (auth, orders, inspections, lhpp, lhpp-templates, bap, suket, dll.)
│   │   ├── services/               # Generator DOCX 8 Bab (docx-generator, docx-template-filler, docx-helpers, lhpp-docx-templates, lhpp-equipment-docx-builder), PDF, audit, reminders
│   │   ├── storage/                # Handler penyimpanan berkas lokal + validasi magic bytes
│   │   ├── tests/                  # 28 test suite Vitest (API E2E, RBAC, IDOR/Security, DOCX Filler, Workflow)
│   │   ├── app.js                  # Konfigurasi Express app, middleware, & routes
│   │   └── server.js               # Entrypoint HTTP server backend port 4000
│   ├── uploads/                    # Folder penyimpanan berkas lokal
│   └── package.json
│
├── frontend/                       # Aplikasi Web Frontend React 19 + Vite 6
│   ├── src/
│   │   ├── app/                    # Entrypoint aplikasi (App.jsx, router.jsx, navConfig.js)
│   │   ├── components/             # Reusable UI primitives (Button, Badge, Card, Modal, PageHeader, Tables)
│   │   ├── features/               # Modul fitur per peran (dashboard, orders, inspections, lhpp, bap, users, dll.)
│   │   └── lib/                    # HTTP client Axios, utilitas formatting bahasa Indonesia, offline-sync
│   ├── dist/                       # Output build produksi web
│   └── package.json
│
├── docs/                           # Dokumentasi Bisnis, QA & Rekayasa Sistem
│   ├── PRD v0.1/                   # PRD standar operasional PJK3
│   ├── QA_TEST_STRATEGY.md         # Strategi & metodologi QA/QC komprehensif
│   ├── QA_TEST_CASES.md            # Skenario & hasil uji fungsional, keamanan, dokumen, UI
│   ├── QA_FINDINGS.md              # Temuan defect, akar masalah, perbaikan & status verifikasi
│   ├── QA_REQUIREMENTS_TRACEABILITY.md # Matriks ketertelusuran kebutuhan (RTM)
│   ├── QA_RELEASE_READINESS.md     # Penilaian Go/No-Go rilis QA awal
│   ├── PRODUCTION_HARDENING.md     # Laporan penguatan pra-produksi & verifikasi 12 prioritas
│   ├── PRODUCTION_DEPLOYMENT.md    # Panduan deployment HTTPS, Docker, Nginx, & urutan migrasi
│   ├── SECURITY_HARDENING.md       # Audit ulang OWASP, DEF-001..DEF-005, & dependensi produksi
│   ├── BACKUP_RESTORE_DR.md        # Strategi RPO/RTO, enkripsi backup, & hasil uji restore terisolasi
│   ├── MONITORING_ALERTING.md      # Logging JSON, X-Request-Id, /ready, /metrics, & aturan alert
│   ├── PRIVACY_READINESS.md        # Kesiapan UU PDP No. 27/2022, retensi, & butir review legal
│   ├── PRODUCTION_UAT.md           # Skenario UAT 5 peran & lembar pengesahan resmi (blank)
│   ├── GO_LIVE_CHECKLIST.md        # Matriks kriteria wajib Go-Live produksi
│   ├── ROLLBACK_RUNBOOK.md         # Prosedur pemulihan aplikasi & database pasca-insiden
│   ├── PRODUCTION_BLOCKERS.md      # Daftar blocker eksternal & pemilik penyelesaian
│   ├── EXTERNAL_STAGING_DEPLOYMENT_REPORT.md # Status akses deployment, perbaikan Dockerfile, & drill boot prod
│   ├── EXTERNAL_INFRASTRUCTURE_VERIFICATION.md # Matriks infrastruktur lokal vs staging eksternal
│   ├── PRODUCTION_BLOCKER_CLOSURE.md # Matriks penutupan BLK-001 s/d BLK-007 & pelacakan bukti
│   ├── EXTERNAL_SECURITY_VERIFICATION.md # Verifikasi kontrol keamanan lokal vs staging eksternal
│   ├── EXTERNAL_PERFORMANCE_RESULTS.md # Baseline beban lokal vs status uji beban staging eksternal
│   ├── MOBILE_DEVICE_TEST_RESULTS.md # Protokol & status uji HP fisik Android/iOS (BLK-004)
│   ├── GO_LIVE_FINAL_ASSESSMENT.md # Keputusan akhir Go/No-Go berbasis bukti Bagian 17
│   ├── PRODUCTION_EVIDENCE/        # Bukti ter-sanitasi (audit npm, restore DB, load test, uji suite)
│   ├── QA_EVIDENCE/                # Bukti screenshot multi-peran & log uji langsung
│   └── system-improvement/         # Arsip audit awal, glossary istilah, & screenshot visual
│
├── deploy/                         # Konfigurasi kontainer & Nginx reverse proxy HTTPS produksi
│   ├── nginx/urd.conf
│   ├── Dockerfile.backend
│   ├── Dockerfile.frontend
│   └── docker-compose.prod.yml
│
├── scripts/                        # Skrip shell & utilitas operasional
│   ├── dev                         # Skrip runner backend & frontend bersamaan
│   ├── db-reset                    # Skrip reset database & re-seed otomatis
│   ├── init-clean-staging-db.sh    # Inisialisasi & audit integritas DB staging bersih (blokir urd_dev)
│   ├── staging-deploy-verify.sh    # Verifikasi HTTPS/TLS, header keamanan, /ready & /privacy pasca-deploy
│   ├── backup-urd.sh               # Backup terenkripsi AES-256-CBC PostgreSQL + storage + SHA-256
│   ├── restore-verify.sh           # Uji restore terisolasi & validasi FK/paritas data (blokir urd_dev)
│   ├── load-test-urd.mjs           # Benchmark beban terkontrol (10/25/50 VU & DOCX)
│   └── tunnel                      # Utilitas ekspos lokal via ngrok
│
├── package.json                    # Konfigurasi npm workspace root
└── README.md                       # Dokumentasi teknis & operasional utama proyek
```

---

## 🗄️ Manajemen Database & Migrasi

*   **Menjalankan Migrasi:**
    ```bash
    npm run migrate
    # atau langsung di backend:
    npm --prefix backend run migrate
    ```
    *Menjalankan seluruh file SQL di `backend/migrations/` yang belum tercatat pada tabel `schema_migrations`.*
*   **Membuat Migrasi Baru:**
    Buat file SQL baru di folder `backend/migrations/` dengan format penamaan berurutan:
    `042_nama_fitur_atau_perubahan.sql`
*   **Rollback / Revert / Reset:**
    ```bash
    ./scripts/db-reset
    # Menjalankan reset database urd_dev, migrasi ulang dari 001, dan re-seeding otomatis
    ```
*   **Menjalankan Seeders (Data Awal):**
    ```bash
    npm run seed
    # Mengisi akun default kelima peran, kategori alat K3, template ceklis, data klien simulasi, dan nomor urut dokumen
    ```

---

## 🧪 Panduan Pengujian (Testing)

Sistem mengadopsi standar pengujian komprehensif tanpa kompromi (*100% passing rate*):

*   **Menjalankan Seluruh Pengujian (Backend & Frontend):**
    ```bash
    npm test
    ```
*   **Backend API, Security & Document Testing (29 Test Files, 281 Tests):**
    ```bash
    npm --prefix backend test
    # Menjalankan 29 file test suite secara sekuensial (--fileParallelism=false):
    # otentikasi JWT, rotasi refresh token, RBAC & IDOR berkas, validasi magic-byte upload,
    # PO multi-unit, jadwal & konflik SKP, Form Lapangan 2-Tab, generator DOCX 8 bab & template kustom,
    # revisi & finalisasi LHPP, penerbitan BAP, verifikasi SHA-256 publik, portal klien,
    # serta kontrol production-hardening (env prod guard, notifier retry/idempotency, logger PII redaction, /ready & /metrics).
    ```
*   **Frontend Component & Guard Testing (11 Test Files, 50 Tests):**
    ```bash
    npm --prefix frontend test
    # Menguji rendering halaman lintas peran, proteksi routing, validasi form, navigasi responsif, offline sync, dan /privacy (UU PDP).
    ```
*   **Laporan QA/QC & Penilaian Kesiapan Rilis:**
    Lihat dokumen resmi di [`docs/QA_RELEASE_READINESS.md`](docs/QA_RELEASE_READINESS.md), [`docs/QA_FINDINGS.md`](docs/QA_FINDINGS.md), [`docs/QA_TEST_CASES.md`](docs/QA_TEST_CASES.md), dan [`docs/QA_REQUIREMENTS_TRACEABILITY.md`](docs/QA_REQUIREMENTS_TRACEABILITY.md).
*   **Pemeriksaan Linting (Static Analysis):**
    ```bash
    npm run lint
    ```
*   **Uji Build Produksi Frontend:**
    ```bash
    npm run build
    ```

---

## 🌐 Deployment & DevOps

*   **Alur CI/CD:**
    Pipeline pengujian otomatis terintegrasi menjalankan langkah berikut pada setiap push atau pull request:
    1. `npm run lint` (Memastikan kode bersih dari pelanggaran ESLint)
    2. `npm --prefix backend test` (Verifikasi integritas API dan RBAC backend)
    3. `npm --prefix frontend test` (Verifikasi integritas komponen dan routing frontend)
    4. `npm --prefix frontend run build` (Memastikan tidak ada error saat bundling aset produksi)
*   **Lingkungan Staging:**
    - Aplikasi dikonfigurasi dengan `NODE_ENV=production` atau staging khusus beserta database PostgreSQL bersih (jangan klon `urd_dev`).
    - Mode simulasi notifikasi diblokir otomatis pada `NODE_ENV=production` kecuali `ALLOW_SIMULATION_IN_PROD=true` disetel eksplisit.
*   **Lingkungan Produksi:**
    - Gunakan konfigurasi di [`deploy/`](deploy/docker-compose.prod.yml) dan panduan [`docs/PRODUCTION_DEPLOYMENT.md`](docs/PRODUCTION_DEPLOYMENT.md) (Nginx TLS + HTTPS redirect, `TRUST_PROXY=1`, `validateProductionEnv()`, graceful shutdown `SIGTERM`/`SIGINT`, serta backup/restore otomatis di `scripts/backup-urd.sh` & `scripts/restore-verify.sh`).
    - Endpoint observabilitas: `/api/v1/health` (liveness), `/api/v1/ready` (readiness DB + storage), dan `/api/v1/metrics` (khusus `ADMIN_SISTEM`).

---

## 🔒 Keamanan & Audit Trail

*   **Metode Autentikasi:**
    - **Dual Token Architecture**: Menggunakan Access Token JWT berumur pendek (15 menit) dan Refresh Token berumur panjang (7 hari).
    - **HttpOnly Cookies & CSRF Guard**: Refresh dan access token dapat dikirim melalui cookie `HttpOnly, SameSite=Lax` (flag `Secure` aktif otomatis saat `NODE_ENV=production`) serta dilindungi validasi header `X-Requested-With: XMLHttpRequest` pada permintaan mutasi berbasis cookie.
    - **Request Correlation ID (`X-Request-Id`)**: Setiap respons API menyertakan header `X-Request-Id` untuk penelusuran log error tanpa membocorkan *stack trace* internal.
    - **Token Rotation & Session Revocation**: Setiap pertukaran token melakukan rotasi token lama. Jika token yang sudah kedaluwarsa dicoba digunakan kembali, seluruh keluarga sesi dicabut secara otomatis (*anti-token replay attack*).
    - **Upload Magic-Byte Verification**: `saveUploadedFile()` memeriksa *magic bytes* biner JPEG, PNG, WEBP, PDF, DOC, dan DOCX sehingga berkas skrip/HTML berkamuflase ekstensi ditolak (`400 INVALID_FILE_CONTENT`).
*   **Sistem Otorisasi (Akses):**
    - **Strict Server-Side RBAC & Attachment ACL**: Pengecekan otorisasi diterapkan pada middleware Express (`authorize(...)`) dan pengendali unduhan `/api/v1/dashboard/files/:fileId` (`canRoleAccessAttachment`) untuk seluruh 5 peran.
    - **Prinsip Least Privilege**: Pimpinan / Manager dibatasi pada hak pantau eksekutif (*read-only monitoring*) dan persetujuan jadwal, serta dicegah memfinalisasi LHPP. Admin Kantor dibatasi hanya melihat/mengunduh berkas LHPP unggahan Inspector (`GET /api/v1/lhpp/:id/uploaded-document`). Inspector hanya memiliki hak akses pada order dan unit yang ditugaskan resmi kepadanya.
*   **Pencatatan Log Aktivitas (Audit Trail):**
    - **Trigger PostgreSQL Append-Only**: Tabel `audit_logs` dilindungi trigger basis data `audit_logs_no_update` yang menolak `UPDATE` maupun `DELETE`.
    - Setiap transaksi penting (Login, Perubahan Status PO, Penugasan, Submit Hasil Lapangan, Finalisasi LHPP/BAP, Pengiriman Dokumen, dan Konfigurasi Sistem) secara otomatis merekam timestamp presisi, user ID, nama pengguna, peran, aksi, alamat IP, dan ringkasan payload perubahan.
*   **Integritas Dokumen Kriptografis:**
    - Dokumen resmi LHPP dan BAP dihitung nilai hash SHA-256 pada buffer PDF resminya saat finalisasi. Hash disimpan di database dan dicetak pada dokumen fisik/digital dalam bentuk QR Code untuk verifikasi anti-pemalsuan.

---

## 🤝 Panduan Kontribusi (Git Workflow)

*   **Standar Branching:**
    - `main` : Kode produksi yang stabil dan siap rilis.
    - `staging` : Lingkungan integrasi untuk pengujian bersama sebelum naik ke produksi.
    - `feat/<nama-fitur>` : Branch pengembangan fitur baru (contoh: `feat/multiunit-csv-import`).
    - `fix/<nama-bug>` : Branch perbaikan bug atau regresi (contoh: `fix/bap-signature-layout`).
*   **Standar Commit Message (Conventional Commits):**
    Gunakan format deskriptif dalam Bahasa Indonesia atau Bahasa Inggris baku:
    - `feat: tambah validasi deteksi konflik jadwal inspektur`
    - `fix: selaraskan rute suket dengan backend RBAC`
    - `refactor: standardisasi istilah tombol ubah dan status badge`
    - `test: tambahkan pengujian e2e alur po multi-unit`
    - `docs: perbarui panduan instalasi dan dokumentasi erp`
*   **Prosedur Code Review / Pull Request:**
    1. Pastikan seluruh pengujian lokal lulus (`npm test`) dan build berhasil (`npm run build`).
    2. Buka Pull Request ke branch target (`staging`).
    3. Pastikan minimal 1 reviewer dari tim arsitektur/senior engineer menyetujui perubahan.
    4. Dilarang melakukan force push (`git push --force`) pada branch bersama (`main` atau `staging`).

---

## 📄 Lisensi & Kontak

*   **Jenis Lisensi:** Hak Cipta Perusahaan Tertutup (*Proprietary License*) © 2026 **PT Upaya Riksa Daya (URD)**. Seluruh hak cipta dilindungi undang-undang. Dilarang menggandakan, mendistribusikan, atau memodifikasi kode sumber ini tanpa izin tertulis dari manajemen PT Upaya Riksa Daya.
*   **Kontak Tim Pengembang:** Tim Engineering PT Upaya Riksa Daya (URD) — `dev@upayariksadaya.com`
*   **Saluran Bantuan Internal:** Helpdesk IT Operasional URD / Slack `#urd-engineering`
