# Penilaian Kesiapan Rilis & Keputusan Go / No-Go (Release Readiness)
## PT Upaya Riksa Daya (URD) — ERP Sistem Operasional Riksa Uji K3 (`v1.0.0`)

**Tanggal Penilaian:** 9 Desember 2026  
**Keputusan Akhir:**
- **Untuk Staging UAT Internal:** **GO (LAYAK UJI PENERIMAAN PENGGUNA / UAT)**
- **Untuk Peluncuran Langsung ke Produksi (Go-Live Publik):** **NO-GO (BELUM SIAP — BERSYARAT)** hingga seluruh prasyarat pada Bagian 3 dipenuhi.

---

## 1. Dasar Keputusan Objektif (Ringkasan Bukti Terukur)

| Aspek Penilaian | Hasil Terverifikasi | Status |
|---|---|---|
| **Static Analysis (`ESLint`)** | Backend `0` error; Frontend `0` error (`4` warning hook non-blocking). | **PASS** |
| **Regresi Otomatis Backend** | **28/28** file suite, **273/273** pengujian **PASS** (termasuk `qa-security-and-integrity.test.js` & `docx-template-filler.test.js`). | **PASS** |
| **Regresi Otomatis Frontend** | **10/10** file suite, **49/49** pengujian **PASS**; `vite build` produksi berhasil. | **PASS** |
| **Temuan Aplikasi (`DEF-001`..`DEF-005`)** | `1 Critical` (IDOR file attachment), `1 High` (MIME upload spoofing), `3 Medium` (UUID 500 error, preview template & XSS vector, `X-Request-Id`/rate limit/env) — **100% diperbaiki & diverifikasi ulang**. | **PASS** |
| **Kualitas Dokumen (`.docx` & PDF)** | LHPP 8 bab terstruktur lengkap, isolasi snapshot PO, BAB VIII 2 kolom tanpa kategori, template Word kustom (`Opsi 1`), dan BAP per unit terverifikasi. | **PASS** |
| **Integritas Basis Data (`PostgreSQL 16`)** | `56` tabel, `158` FK, `186` index, `0` record yatim, `0` duplikat, timezone `Asia/Jakarta`, trigger `audit_logs_no_update` aktif (`411` log). | **PASS** |
| **UI/UX Lintas 5 Peran & Mobile Inspector** | `0` horizontal overflow pada `1280×800` & `390×844`; `0` page error; `0` target sentuh kecil di 10 halaman Inspector. | **PASS** |
| **Kerentanan Dependensi Produksi** | Frontend produksi `0` CVE; Backend produksi `2` moderate (`node-cron`, `uuid`), `0` high/critical. | **PASS (Tracked)** |
| **Lingkungan & Integrasi Eksternal Nyata** | Baru diuji di lingkungan lokal `http://localhost` (mode simulasi SMTP/WA, belum ada server HTTPS, monitoring eksternal, atau uji perangkat HP fisik). | **BLOCKED (Pre-Prod)** |

---

## 2. Daftar Prasyarat Wajib Sebelum Go-Live Produksi (Release Blockers)

Aplikasi **tidak boleh** langsung dinyatakan siap produksi penuh sebelum seluruh item berikut diselesaikan dan diverifikasi pada server Staging/Produksi nyata:

1. **Infrastruktur & Keamanan Transportasi (`RISK-002`):**
   - Pasang reverse proxy (Nginx/Cloudflare) dengan sertifikat SSL/TLS valid (HTTPS wajib agar cookie `Secure` aktif).
   - Setel `NODE_ENV=production`, `JWT_SECRET` acak unik minimal 32–64 karakter, `CORS_ORIGIN` domain resmi URD, dan `SEED_DEFAULT_PASSWORD` dikosongkan/dihapus.
   - Uji *rate limiting* login, refresh, dan portal publik di lingkungan produksi.
2. **Integrasi Gateway Eksternal Nyata (`TC-047`, `TC-048`):**
   - Isi kredensial `SMTP_*` dan `WA_API_TOKEN` produksi pada `.env` server staging (bukan akun klien nyata saat uji), lalu uji pengiriman email & WhatsApp end-to-end.
3. **Observabilitas, Backup Otomatis & Stress Test (`TC-049`, `TC-050`):**
   - Tambahkan pengumpulan log terpusat / alerting error (misalnya Sentry atau log collector untuk `X-Request-Id` dan stderr backend).
   - Jadwalkan backup otomatis harian PostgreSQL (`pg_dump`) + direktori unggahan `backend/storage/uploads/` ke penyimpanan eksternal (*off-site*) dan uji prosedur restore.
   - Lakukan uji kamera HP fisik (Android Chrome & iOS Safari) pada domain HTTPS nyata (`TC-028`) serta uji beban (*stress testing*).
4. **Kepatuhan UU PDP No. 27 Tahun 2022 (`RISK-003`):**
   - Publikasikan Pemberitahuan Privasi (*Privacy Notice*) pada halaman Login dan Portal Klien (`/portal/access/:token`).
   - Tetapkan SOP retensi berkas, penghapusan/koreksi data PIC klien, dan penunjukan penanggung jawab pelindungan data di PT Upaya Riksa Daya.
5. **UAT Operasional Formal:**
   - Dapatkan tanda tangan persetujuan UAT dari perwakilan Marketing, Admin Kantor, Inspector/Ahli K3, Pimpinan/Manager, dan Super Admin (menggunakan template pada Bagian 5).

---

## 3. Daftar Periksa Deployment & Rencana Rollback

### A. Deployment Checklist
- [ ] Tarik kode rilis dari branch `main` terverifikasi dan jalankan `npm run setup`.
- [ ] Siapkan environment produksi (`NODE_ENV=production`, `MAX_UPLOAD_SIZE_MB=25`, `JWT_SECRET`, `DATABASE_URL`, `APP_BASE_URL`, `CORS_ORIGIN`, `STORAGE_DIR`).
- [ ] Ambil backup penuh database produksi sebelum migrasi (`pg_dump -Fc ...`).
- [ ] Jalankan `npm --prefix backend run migrate` dan pastikan seluruh migrasi yang tersedia pada rilis sukses diterapkan (saat audit 14 Desember 2026: sampai `046_user_username_and_employee_id.sql`).
- [ ] Jalankan `npm --prefix frontend run build` dan arahkan root statis Nginx ke `frontend/dist`.
- [ ] Nyalakan backend via process manager (PM2/systemd) dan verifikasi `GET /api/v1/health` mengembalikan `{"status":"ok"}` dengan header `X-Request-Id`.

### B. Rencana Rollback
1. Hentikan proses backend versi baru dan arahkan kembali ke rilis kode sebelumnya.
2. Bila ada perubahan skema yang berdampak, pulihkan dump PostgreSQL pre-deployment (`pg_restore`) ke database target (ingat backup `storage/uploads` tetap disinkronkan agar `file_attachments` tidak kehilangan berkas fisik).
3. Verifikasi layanan kembali sehat lewat Smoke Test di bawah.

---

## 4. Rencana Smoke Test Pasca-Deploy Staging/Produksi
1. Login kelima peran dan cek `GET /api/v1/auth/me`.
2. Marketing membuat PO uji dengan 2 unit alat berbeda -> verifikasi progres `0/2`.
3. Admin Kantor menjadwalkan unit -> Pimpinan menyetujui jadwal -> Inspector mengunduh PDF Surat Tugas.
4. Inspector membuka Form Lapangan (2 Tab), ubah `DATA UMUM`, unggah minimal 2 foto lewat kamera HP & galeri, lalu selesaikan Form Lapangan.
5. Inspector mengunduh LHPP `.docx`, memverifikasi 8 bab, lalu mengunggahnya kembali melalui menu `Dokumen LHPP`.
6. Admin Kantor melihat/mengunduh file unggahan Inspector, melakukan QC/Finalisasi, memverifikasi kode QR di `/verify/:code`, serta memastikan `POST /lhpp/:id/document` oleh Admin ditolak `403`.

---

## 5. Template Berita Acara Persetujuan UAT (UAT Sign-Off)

| Peran Uji | Nama Penguji (PT Upaya Riksa Daya) | Tanggal Uji | Hasil (Lulus / Catatan) | Tanda Tangan |
|---|---|---|---|---|
| **Marketing** | _________________________ | ___ / ___ / 2026 | ☐ Lulus  ☐ Perlu Revisi | _____________ |
| **Admin Kantor** | _________________________ | ___ / ___ / 2026 | ☐ Lulus  ☐ Perlu Revisi | _____________ |
| **Inspector / Ahli K3** | _________________________ | ___ / ___ / 2026 | ☐ Lulus  ☐ Perlu Revisi | _____________ |
| **Manager / Pimpinan** | _________________________ | ___ / ___ / 2026 | ☐ Lulus  ☐ Perlu Revisi | _____________ |
| **Super Admin / IT** | _________________________ | ___ / ___ / 2026 | ☐ Lulus  ☐ Perlu Revisi | _____________ |

**Persetujuan Go-Live Manajemen PT Upaya Riksa Daya:**  
Nama / Jabatan: _______________________________  | Tanggal: ___ / ___ / 2026  | Status: ☐ Disetujui Staging  ☐ Disetujui Produksi
