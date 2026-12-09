# Matriks Ketertelusuran Kebutuhan (Requirements Traceability Matrix / RTM)
## PT Upaya Riksa Daya (URD) — Versi `v1.0.0`

| ID Kebutuhan | Kebutuhan Bisnis / Keamanan URD | Modul Aplikasi | Kasus Uji Terkait | Status | Bukti Utama | Defect Terkait |
|---|---|---|---|---|---|---|
| **REQ-BIZ-01** | Registrasi Klien, Lokasi, PIC & PO Multi-Unit Independen oleh Marketing | `orders`, `clients`, `objects` | TC-016, TC-017, TC-020, TC-043 | **PASS** | `api.test.js`, `marketing-order-multiunit.test.js`, `role_marketing_desktop.png` | - |
| **REQ-BIZ-02** | Penjadwalan Ahli K3 berbasis SKP, Deteksi Bentrok & Approval Jadwal Pimpinan | `scheduling`, `inspectors` | TC-018, TC-019, TC-021 | **PASS** | `api.test.js`, `inspection-activities-workflow.test.js` | - |
| **REQ-BIZ-03** | Form Lapangan Inspector 2-Tab (`DATA UMUM` + `DOKUMENTASI`), Isolasi Snapshot PO & TTD Tersimpan | `inspections`, `auth` | TC-022, TC-023, TC-024, TC-033 | **PASS** | `lhpp-8chapter-workflow.test.js`, `saved-digital-signature.test.js` | - |
| **REQ-BIZ-04** | LHPP Word 8 Bab Lengkap, BAB VIII 2 Kolom Tanpa Kategori & Unggah Template `.docx` Kustom (`Opsi 1`) | `lhpp`, `lhpp-templates`, `services/docx-*` | TC-029, TC-030, TC-031, TC-032 | **PASS** | `docx-template-filler.test.js`, `live_qa_probe.json`, `superadmin-template-docx-modal.png` | DEF-004 |
| **REQ-BIZ-05** | Siklus QC Admin Kantor: Admin Hanya Baca/Unduh Unggahan Inspector, Revisi Tercatat & Finalisasi Terkunci | `lhpp` | TC-010, TC-011, TC-035, TC-037 | **PASS** | `qa-security-and-integrity.test.js`, `admin-lhpp-detail.png` | - |
| **REQ-BIZ-06** | BAP Mandiri per Unit, Suket K3, Distribusi Dokumen, & Pengingat Perpanjangan (H-30/14/7) | `bap`, `suket`, `distributions`, `reminders` | TC-034, TC-035, TC-047, TC-048 | **PASS (Lokal) / BLOCKED (Gateway Nyata)** | `api.test.js`, `admin-kantor-v2-workflow.test.js` | RISK-002 |
| **REQ-BIZ-07** | Verifikasi Publik QR SHA-256 & Portal Akses Klien Bertoken | `verify`, `portal` | TC-015 | **PASS** | `api.test.js`, `verify/routes.js`, `portal/routes.js` | - |
| **REQ-SEC-01** | Autentikasi JWT + HttpOnly Cookie + Rotasi Refresh Token + Guard CSRF | `auth`, `app.js` | TC-001, TC-002, TC-003, TC-004 | **PASS** | `api.test.js`, `live_qa_probe.json` | DEF-005 |
| **REQ-SEC-02** | Otorisasi Server-Side Ketat (RBAC 5 Peran) & Pencegahan IDOR File Attachment | `middleware/authorize`, `dashboard-files.js` | TC-008 s/d TC-014 | **PASS** | `qa-security-and-integrity.test.js`, `document-ownership.test.js` | DEF-001 |
| **REQ-SEC-03** | Validasi Input, Pencegahan SQL Injection, Upload Magic-Byte, & Penanganan Error Aman | `validate`, `file-storage.js`, `error-handler.js` | TC-005, TC-006, TC-007, TC-025 | **PASS** | `qa-security-and-integrity.test.js`, `security-hardening.test.js` | DEF-002, DEF-003 |
| **REQ-DAT-01** | Integritas Skema Relasional, Transaksi Atomik, & Audit Trail Append-Only | `database/pool.js`, PostgreSQL 16 | TC-036, TC-037, TC-038, TC-039 | **PASS** | Audit query PostgreSQL (`56` tabel, `0` orphan, trigger aktif) | - |
| **REQ-UIX-01** | Responsivitas Desktop & Mobile, Aksesibilitas Sentuh (`≥ 40–44px`), & Zero Overflow | Seluruh modul `frontend/src/features` | TC-041, TC-042 | **PASS** | `report_final.json`, 10 screenshot di `docs/QA_EVIDENCE/` | - |
| **REQ-OPS-01** | Kesiapan Produksi (HTTPS, Gateway Nyata, Observabilitas Eksternal, Stress Test, Kepatuhan UU PDP) | Infrastruktur, `.env`, `server.js` | TC-044 s/d TC-050 | **OPEN / BLOCKED FOR PROD** | `live_qa_probe.json`, audit konfigurasi | RISK-001, RISK-002, RISK-003 |
