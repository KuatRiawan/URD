# Strategi Pengujian & Penjaminan Mutu (QA Test Strategy)
## PT Upaya Riksa Daya (URD) — ERP Sistem Operasional Riksa Uji K3

**Tanggal Evaluasi:** 9 Desember 2026  
**Versi Aplikasi:** `v1.0.0`  
**Lingkungan Diuji:** Pengembangan Lokal (`http://localhost:5173` Frontend Vite, `http://localhost:4000` API Node.js/Express, PostgreSQL 16 port `5433`, database `urd_dev` dan `urd_test`)

---

## 1. Tujuan & Ruang Lingkup
Penilaian QC/QA ini bertujuan memverifikasi kebenaran fungsional, keamanan (mengacu OWASP Top 10), integritas basis data, kepatuhan alur bisnis PJK3, kualitas dokumen keluaran resmi (Surat Tugas, BAP, LHPP Word `.docx` 8 bab, dan Suket K3), kinerja aplikasi, serta kesiapan operasional sebelum UAT formal dan perilisan produksi.

### Modul dalam Ruang Lingkup (In Scope)
1. **Autentikasi & Sesi:** Login multi-peran, JWT + cookie `HttpOnly`, rotasi refresh token, logout, guard CSRF, profil & tanda tangan digital tersimpan.
2. **Otorisasi (RBAC & IDOR):** Pemisahan akses 5 peran (`ADMIN_SISTEM`, `ADMIN_KANTOR`, `MARKETING`, `AHLI_K3`/`INSPECTOR`, `PIMPINAN`), kontrol akses berkas lampiran (`/api/v1/dashboard/files/:fileId`), isolasi penugasan antar-Inspector, serta aturan Admin hanya-baca dokumen LHPP unggahan Inspector.
3. **Alur Komersial & Penjadwalan:** Klien/PIC, PO multi-unit, impor CSV, penugasan Ahli K3 berbasis SKP, deteksi bentrok jadwal, persetujuan jadwal oleh Pimpinan, pembatalan/reaktivasi aktivitas per unit.
4. **Inspeksi Lapangan (2-Tab) & Generator LHPP Word 8 Bab:** Tab `DATA UMUM` (isolasi snapshot dari PO asli), Tab `DOKUMENTASI` (multi-unggah, kamera, keterangan manual, hapus/ganti/urutkan tanpa kategori), TTD tersimpan, generator 8 bab Forklift & peralatan non-Forklift, unggah & pengisian template `.docx` kustom (`Opsi 1`), serta unggah ulang LHPP oleh Inspector & QC Admin Kantor.
5. **BAP, Suket K3, Distribusi, Pengingat & Verifikasi Publik:** Pembuatan BAP mandiri per unit, QR verifikasi SHA-256 (`/verify/:code`), portal klien bertoken (`/portal/access/:token`), pengingat H-30/H-14/H-7.
6. **Basis Data & Migrasi:** Relasi, constraint, trigger `audit_logs` append-only (`audit_logs_no_update`), integritas transaksi, deteksi *orphan records*.
7. **UI/UX, Aksesibilitas & Responsivitas:** Pengujian Desktop (`1280×800`) dan Mobile (`390×844`) lintas seluruh peran.

### Di Luar Ruang Lingkup / Lingkungan Eksternal (Out of Scope / Blocked)
- Pengiriman email SMTP nyata dan WhatsApp gateway pihak ketiga (diuji dalam mode simulasi lokal tanpa kredensial produksi eksternal).
- Infrastruktur cloud/VPS produksi, reverse proxy TLS/HTTPS, sistem backup terjadwal eksternal, dan pemantauan APM eksternal (Sentry/ELK belum terkonfigurasi di repositori).

---

## 2. Metodologi & Jenis Pengujian

| Kategori Uji | Alat / Metode | Cakupan |
|---|---|---|
| **Static Analysis (Lint)** | ESLint (`backend` & `frontend`) | Kepatuhan sintaks ES Modules, hook React, pencegahan kode mati & variabel tak terpakai. |
| **Backend Integration & E2E API** | Vitest + Supertest terhadap PostgreSQL `urd_test` | 28 file tes (`273` kasus uji): auth, RBAC, IDOR, magic-byte upload, transaksi multi-unit, generator PDF/DOCX, template `.docx` kustom, API contract frontend-backend. |
| **Frontend Component & Routing** | Vitest + Testing Library (`jsdom`) | 10 file tes (`49` kasus uji): guard rute tidak sah (`403`), navigasi responsif, alur role-separation, sinkronisasi offline IndexedDB. |
| **Live Security & API Contract Probe** | Node `fetch` + PostgreSQL query langsung ke `:4000` | Uji langsung header keamanan (`CSP`, `X-Content-Type-Options`, `X-Frame-Options`, `X-Request-Id`), SQLi pada login, CSRF guard, malformed UUID (`22P02`), latensi API, akurasi hitungan dasbor vs DB. |
| **Document Verification (.docx)** | `docx-generator` + `JSZip` XML inspection | Validasi keberadaan BAB I–VIII, substitusi placeholder terpecah XML, penyematan gambar proporsional tanpa duplikasi. |
| **Cross-Role Headless Browser UI/UX** | Puppeteer + Google Chrome (`1280×800` & `390×844`) | Pengujian login & rendering lintas 5 peran + audit khusus 10 rute Inspector (overflow, label kontrol, target sentuh mobile, konsole/page errors). |
| **Dependency Supply-Chain Audit** | `npm audit --json` & `--omit=dev` | Identifikasi CVE pada dependensi produksi dan devDependencies. |

---

## 3. Kriteria Masuk & Keluar (Entry & Exit Criteria)
- **Entry Criteria:** Kode aplikasi dapat dibangun, migrasi database `001` s/d `041` diterapkan, dan data awal (seed) terpasang pada `urd_dev` serta `urd_test`.
- **Exit Criteria untuk Tahap Staging UAT:**
  1. `0` error ESLint pada backend & frontend.
  2. `100%` suite otomatisasi backend dan frontend lulus tanpa tes gagal atau asersi yang dilonggarkan.
  3. Seluruh temuan **Critical** dan **High** yang dapat direproduksi di aplikasi selesai diperbaiki dan diverifikasi ulang melalui tes regresi.
  4. Laporan ketertelusuran kebutuhan (RTM), temuan terbuka, risiko UU PDP/operasional, dan template UAT Sign-Off terdokumentasi secara jujur.
