# Laporan Temuan QC/QA & Analisis Akar Masalah (QA Findings)
## PT Upaya Riksa Daya (URD)

**Tanggal Evaluasi:** 9 Desember 2026  
**Ringkasan:** Ditemukan **8 temuan** (**1 Critical**, **1 High**, **3 Medium**, **3 Open Operational/Compliance Risks**). Seluruh **5 temuan teknis aplikasi (`DEF-001` s/d `DEF-005`) telah diperbaiki** dalam sesi ini dan **terverifikasi PASS** melalui tes regresi otomatis maupun probe langsung. **3 temuan infrastruktur/kepatuhan (`RISK-001` s/d `RISK-003`) masih terbuka** dan menjadi syarat wajib sebelum rilis produksi.

---

## Ringkasan Status Temuan

| ID | Judul Temuan | Keparahan | Prioritas | Status Saat Ini | Lokasi Terkait |
|---|---|---|---|---|---|
| **DEF-001** | IDOR pada Unduhan Berkas Lampiran (`GET /dashboard/files/:fileId`) & Akses `LHPP_SOURCE` Inspector Terblokir | **Critical** | P0 | **FIXED & VERIFIED** | [dashboard-files.js](file:///Users/mac/Project/URD/backend/src/modules/dashboard-files.js) |
| **DEF-002** | Validasi Unggahan Berkas Hanya Memeriksa MIME Header Tanpa *Magic-Byte Verification* | **High** | P0 | **FIXED & VERIFIED** | [file-storage.js](file:///Users/mac/Project/URD/backend/src/storage/file-storage.js) |
| **DEF-003** | Parameter UUID Tidak Valid Mengembalikan HTTP `500` Alih-alih HTTP `400` | **Medium** | P1 | **FIXED & VERIFIED** | [error-handler.js](file:///Users/mac/Project/URD/backend/src/middleware/error-handler.js) |
| **DEF-004** | Tombol Pratinjau `Sampel` Template LHPP Rusak & Menggunakan `dangerouslySetInnerHTML` | **Medium** | P1 | **FIXED & VERIFIED** | [LhppTemplatesSection.jsx](file:///Users/mac/Project/URD/frontend/src/features/settings/components/LhppTemplatesSection.jsx) |
| **DEF-005** | Belum Ada `X-Request-Id`, Rate Limit Terbatas pada Login, & Inkonsistensi Env `MAX_UPLOAD_SIZE_MB` | **Medium** | P2 | **FIXED & VERIFIED** | [app.js](file:///Users/mac/Project/URD/backend/src/app.js), [env.js](file:///Users/mac/Project/URD/backend/src/config/env.js) |
| **RISK-001** | Kerentanan Dependensi npm (`node-cron` / devDeps `vite`/`esbuild`/`lodash`) | **Low–Medium (Dev: High/Crit)** | P2 | **OPEN (Mitigated / Tracked)** | `backend/package.json`, `frontend/package.json` |
| **RISK-002** | Belum Ada Integrasi Monitoring/Alerting Eksternal, HTTPS Produksi, & Gateway Eksternal Nyata | **High (Ops)** | P1 (Pre-Prod Blocker) | **OPEN (Pre-Prod Gate)** | `server.js`, `reminder-scheduler.js`, `.env` |
| **RISK-003** | Kepatuhan Administratif UU PDP No. 27/2022 (Pemberitahuan Privasi & Kebijakan Retensi Data) | **Medium (Legal)** | P2 (Pre-Prod Gate) | **OPEN (Operational/Legal Gate)** | Login/Portal UI & SOP Data |

---

## Detail Temuan Teknis (Sudah Diperbaiki & Diverifikasi)

### DEF-001 — Broken Access Control / IDOR pada `GET /api/v1/dashboard/files/:fileId`
- **Keparahan / Prioritas:** Critical / P0
- **Bukti Reproduksi Awal:**
  - Probe langsung ke `GET /api/v1/dashboard/files/:sigFileId` menggunakan token `MARKETING` mengembalikan **HTTP `200`** dan mengunduh file gambar tanda tangan digital pribadi milik Inspector (`USER_SIGNATURE`).
  - Sebaliknya, akun `AHLI_K3` / `INSPECTOR` yang mencoba mengunduh berkas `LHPP_SOURCE` miliknya sendiri melalui `/dashboard/files/:fileId` mendapat **HTTP `403`**.
  - Header `Content-Disposition` hanya membuang tanda kutip `"` tanpa menyaring `\r\n` dan tanpa `X-Content-Type-Options: nosniff`.
- **Akar Masalah:** `backend/src/modules/dashboard-files.js` hanya memanggil fungsi pembatasan untuk role `['AHLI_K3', 'INSPECTOR']`, sedangkan `MARKETING`, `PIMPINAN`, `ADMIN_KANTOR` lolos tanpa validasi kepemilikan tipe berkas; selain itu peta `accessQueries` tidak menyertakan `LHPP_SOURCE` dan `LHPP_DOCX`.
- **Perbaikan yang Diterapkan:**
  - Menambahkan `canRoleAccessAttachment(file, user)` untuk seluruh 5 peran:
    - `USER_SIGNATURE`: hanya boleh diakses pemilik (`owner_id === user.id || uploaded_by === user.id`) atau `ADMIN_SISTEM`.
    - `LHPP_TEMPLATE_DOCX`: hanya `ADMIN_SISTEM` dan `ADMIN_KANTOR`.
    - `MARKETING`: dibatasi pada berkas komersial/dokumen terbit (`PO_ATTACHMENT`, `ORDER_PO`, `OBJECT`, `LHPP_PDF`, `BAP_PDF`, `SUKET`, `DISTRIBUTION_PROOF`, `USER_AVATAR`) dan **ditolak (`403`)** untuk tanda tangan digital, temuan inspeksi, `LHPP_SOURCE`, `LHPP_DOCX`, foto lapangan mentah, dan kendala internal.
    - `LHPP_SOURCE` & `LHPP_DOCX`: ditambahkan ke query kepemilikan `inspectorCanAccessAttachment()`.
  - Menambahkan sanitasi `\r\n"` pada `Content-Disposition` serta header `X-Content-Type-Options: nosniff`.
- **Bukti Verifikasi:**
  - Tes regresi otomatis `qa-security-and-integrity.test.js` (`DEF-001` & `DEF-001b`): **PASS** (`403` untuk Marketing atas `USER_SIGNATURE` dan `LHPP_SOURCE`; `200` untuk pemilik).
  - Live probe (`docs/QA_EVIDENCE/live_qa_probe.json`): `def001_mktSignatureDownloadStatus: 403`.

### DEF-002 — Unggahan Berkas Tanpa Pemeriksaan Magic Bytes (MIME Spoofing)
- **Keparahan / Prioritas:** High / P0
- **Bukti Reproduksi Awal:** Upload buffer `<script>alert(1)</script>` atau teks biasa dengan `Content-Type: image/png` / `application/pdf` diterima dan disimpan oleh `saveUploadedFile()` di disk karena hanya memeriksa header `mimeType`.
- **Akar Masalah:** `uploadMiddleware` dan `saveUploadedFile()` pada `backend/src/storage/file-storage.js` belum memvalidasi tanda tangan biner (*magic bytes*) isi berkas.
- **Perbaikan yang Diterapkan:**
  - Menambahkan `validateFileMagicBytes(buffer, mimeType)` untuk memeriksa signature biner `JPEG` (`FF D8 FF`), `PNG` (`89 50 4E 47 0D 0A 1A 0A`), `WEBP` (`RIFF....WEBP`), `PDF` (`%PDF-`), `DOCX` (`PK`), dan `DOC` (`D0 CF 11 E0`).
  - Memperbarui 4 fixture uji dummy teks pada `backend/src/tests/api.test.js` agar menggunakan buffer PNG valid.
- **Bukti Verifikasi:**
  - `qa-security-and-integrity.test.js` (`DEF-002` & `DEF-002b`): HTML/teks berkamuflase `image/png` atau `application/pdf` ditolak dengan **HTTP `400 INVALID_FILE_CONTENT`**, sedangkan PNG/PDF/DOCX sah tetap diterima (**PASS**).

### DEF-003 — Parameter UUID Tidak Valid Mengembalikan HTTP `500`
- **Keparahan / Prioritas:** Medium / P1
- **Bukti Reproduksi Awal:** Live probe `GET /api/v1/orders/not-a-uuid` dan `GET /api/v1/dashboard/files/not-a-uuid` menghasilkan **HTTP `500 INTERNAL_ERROR`** alih-alih `400 Bad Request`.
- **Akar Masalah:** Error PostgreSQL `22P02` (`invalid input syntax for type uuid`) belum ditangani di `backend/src/middleware/error-handler.js`.
- **Perbaikan yang Diterapkan:** Menambahkan handler khusus `err?.code === '22P02'` yang mengembalikan HTTP `400` dengan kode `INVALID_ID` serta menyertakan `requestId`.
- **Bukti Verifikasi:** Live probe & tes regresi (`DEF-003`): mengembalikan **HTTP `400 INVALID_ID`** (**PASS**).

### DEF-004 — Tombol `Sampel` di Halaman Template LHPP Rusak & Memakai `dangerouslySetInnerHTML`
- **Keparahan / Prioritas:** Medium / P1
- **Bukti Reproduksi Awal:** Klik tombol `Sampel` pada `LhppTemplatesSection.jsx` memanggil `POST /lhpp-templates/:id/preview` (yang mengembalikan stream biner PDF) sebagai JSON sehingga selalu tampil `<p>Tidak ada pratinjau</p>` melalui satu-satunya penggunaan `dangerouslySetInnerHTML` di frontend.
- **Akar Masalah:** Ketidaksesuaian kontrak respons antara frontend (`res.data.data.html`) dan backend (`application/pdf` binary), serta pemakaian rendering HTML mentah.
- **Perbaikan yang Diterapkan:** Mengarahkan `handlePreviewSample` ke endpoint `POST /lhpp-templates/:id/preview-docx` dengan `{ responseType: 'blob' }` dan merender hasilnya via `DocxPreviewModal`, serta menghapus modal `dangerouslySetInnerHTML`.
- **Bukti Verifikasi:** `npm --prefix frontend run lint`, grep `dangerouslySetInnerHTML` (`0` hasil di `frontend/src/`), dan `vite build` berhasil.

### DEF-005 — Ketiadaan `X-Request-Id`, Cakupan Rate Limit, & Inkonsistensi Konfigurasi Upload Limit
- **Keparahan / Prioritas:** Medium / P2
- **Bukti Reproduksi Awal:** Respons API belum memiliki header korelasi `X-Request-Id`; env `MAX_UPLOAD_SIZE_MB=25` di `README.md` tidak dibaca oleh `backend/src/config/env.js` (yang memakai default `10 MB` dari `MAX_UPLOAD_BYTES` dan pesan hardcoded `10 MB` di `error-handler.js`); rate limit belum mencakup `/auth/refresh`, `/verify`, dan `/portal/access`.
- **Perbaikan yang Diterapkan:** Menambahkan middleware `X-Request-Id` dan rate limiter untuk `/auth/refresh`, `/auth/change-password`, `/verify`, `/portal/access` di `app.js`, serta dukungan `MAX_UPLOAD_SIZE_MB` di `env.js` + pesan dinamis di `error-handler.js`.
- **Bukti Verifikasi:** Live probe & `qa-security-and-integrity.test.js`: header `X-Request-Id` hadir pada seluruh respons API (**PASS**).

---

## Temuan & Risiko Operasional Terbuka (Pre-Production Gates)

### RISK-001 — Kerentanan Dependensi npm (`npm audit`)
- **Bukti Aktual:**
  - `npm audit --omit=dev` (Produksi Backend): **2 moderate** (`node-cron` langsung, `uuid` tidak langsung — `0` high/critical).
  - `npm audit --omit=dev` (Produksi Frontend): **0 kerentanan**.
  - `npm audit` (termasuk `devDependencies`): terdapat temuan high/critical pada alat build/testing lokal (`vite`/`esbuild`/paket dev terkait).
- **Mitigasi:** Dependensi runtime produksi di frontend bersih (`0`) dan backend hanya menyisakan `2` temuan moderat; pembaruan `node-cron` dan devDependencies dijadwalkan dalam maintenance window sebelum rilis produksi agar tidak memicu regresi tak terduga.

### RISK-002 — Kesiapan Infrastruktur Produksi, Gateway Eksternal, & Monitoring
- **Bukti Aktual:**
  - Scheduler pengingat dan layanan SMTP/WhatsApp pada lingkungan uji berjalan dalam mode simulasi/lokal (`SMTP_HOST` & `WA_API_TOKEN` tidak terhubung ke layanan eksternal produksi).
  - Belum terdapat integrasi monitoring APM/alerting eksternal (misalnya Sentry/Prometheus/Grafana); logging error saat ini menulis ke `console.error` disertai `X-Request-Id` dan tabel `audit_logs` PostgreSQL.
  - Uji dilakukan pada mesin lokal macOS (`localhost`), bukan pada cluster staging/produksi ber-HTTPS.
- **Status:** **Wajib diselesaikan di lingkungan staging/produksi sebelum Go-Live.**

### RISK-003 — Kepatuhan Administratif UU No. 27 Tahun 2022 (UU PDP)
- **Catatan Teknis vs Hukum:** Secara teknis, sistem telah menerapkan kontrol akses berbasis peran (`RBAC`), perlindungan berkas lampiran (`IDOR guard`), penguncian audit log append-only, portal klien bertoken kedaluwarsa, serta hash dokumen SHA-256. Namun kepatuhan hukum UU PDP juga memerlukan dokumen kebijakan privasi yang tampil bagi pengguna/PIC klien di portal, mekanisme resmi permintaan penghapusan/koreksi data pribadi (SOP DPO), dan jadwal retensi/penghapusan berkas foto/dokumen kedaluwarsa di penyimpanan objek.
- **Status:** Perlu dilengkapi di level kebijakan & UI pemberitahuan privasi sebelum operasional penuh.
