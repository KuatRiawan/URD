# URD — E2E Testing Guide & Verification Evidence Index

- **Terakhir diperbarui:** 28 Desember 2026 (Stage 6.2)
- **Branch aktif:** `feature/uiux-final-audit` (dari `develop` `c95bbe3`; `main` utuh di `c2e23c8`)
- **Stack Pengujian:** Headless Google Chrome via `puppeteer-core` (`backend/node_modules/puppeteer-core`), Vitest + Supertest (BE), Vitest + React Testing Library (FE), PostgreSQL 18.3 lokal (`urd_dev` / `urd_test`).

## 1. Prasyarat Menjalankan E2E Lokal

1. Pastikan PostgreSQL lokal aktif pada port `5433` (`urd_dev` untuk E2E UI, `urd_test` untuk suite Vitest backend).
2. Jalankan server pengembangan di dua terminal terpisah:
   - Backend (`http://localhost:4000`): `npm run dev:backend`
   - Frontend (`http://localhost:5173`): `npm run dev:frontend`
3. Verifikasi kesehatan server:
   - `GET http://localhost:4000/api/v1/health` → `{"status":"ok"}`
   - `GET http://localhost:5173/` → HTTP `200`

## 2. Protokol Isolasi & Pembersihan Data QA

- **Dilarang** memutasi data klien atau transaksi operasional nyata saat menjalankan E2E.
- **Dilarang** mengirim email/WhatsApp nyata ke nomor atau email klien sungguhan.
- Buat akun sintetis sementara berpola email unik (contoh: `qa.<role>.s62.<hex>@urd-qa.local`).
- Di blok `finally`:
  1. Arsipkan akun QA: `UPDATE users SET is_active = false, archived_at = now() WHERE id = ANY(...)`
  2. Hapus sesi refresh: `DELETE FROM refresh_sessions WHERE user_id IN (SELECT id FROM users WHERE email LIKE 'qa.%.s62.%')`
  3. Verifikasi akhir: `active_qa_users = 0` dan `active_qa_tokens = 0`.
- Jangan mengaktifkan kembali akun QA lama yang sudah diarsipkan.

## 3. Indeks Cakupan E2E Lintas Tahap (Stage 1 – 6.2)

| Tahap | Cakupan E2E Utama | Artefak Bukti | Status |
|---|---|---|---|
| **Stage 1 (Marketing)** | Login → Buat Booking → Klien → Unit & Jenis Pemeriksaan → Inspector & Jadwal → Filter/Search → Detail Modal (`X`, `Escape`, backdrop) | [MARKETING_DEBUG_REPORT.md](MARKETING_DEBUG_REPORT.md), [MARKETING_REGRESSION_REPORT.md](MARKETING_REGRESSION_REPORT.md) | `PASS (Lokal)` |
| **Stage 2 (Inspector)** | Dashboard → Detail Penugasan → Data Umum → Dokumentasi → BAP & TTD → Kirim LHPP → Revisi | [INSPECTOR_DEBUG_REPORT.md](INSPECTOR_DEBUG_REPORT.md) | `PASS (Lokal)` *(Kamera fisik `NOT TESTED`)* |
| **Stage 3 (Admin Kantor)** | Penerimaan LHPP → QC → Revisi → Teruskan ke AK3 → Suket → Monitoring | [ADMIN_DEBUG_REPORT.md](ADMIN_DEBUG_REPORT.md) | `PASS (Lokal)` |
| **Stage 4 (Manager)** | Dashboard monitoring, kalender, SLA, RBAC read-only tanpa tombol mutasi, 6 viewport | [MANAGER_DEBUG_REPORT.md](MANAGER_DEBUG_REPORT.md) | `PASS (Lokal)` |
| **Stage 5 / 5.1 (Super Admin & AK3)** | Kompetensi AK3 direct `users(id)` FK, rate limiter `GET /backups` vs `POST /backups`, audit log, CSV sanitizer | [SUPER_ADMIN_DEBUG_REPORT.md](SUPER_ADMIN_DEBUG_REPORT.md), [STAGE_5_1_FINAL_VERIFICATION_REPORT.md](STAGE_5_1_FINAL_VERIFICATION_REPORT.md), `stage5-1-evidence/` | `PASS (Lokal)` |
| **Stage 6 (Full UI/UX Audit)** | Audit 9 viewport (`320` s.d. `1920`), 300/300 checks zero horizontal overflow, dark/light mode, aksesibilitas | [UIUX_FINAL_AUDIT_REPORT.md](UIUX_FINAL_AUDIT_REPORT.md), `stage6-evidence/` | `PASS (Lokal)` |
| **Stage 6.1 (Gap Closure)** | `InspectionDetailModal`, `StepDocumentation` (`flushPendingCaptions`), `DocxPreviewModal`, `PdfPreviewModal`, Manager WITH vs WITHOUT SKP, `/portal/:token`, `/verifikasi/:code`, `/verify/:code` | [STAGE_6_1_GAP_CLOSURE_REPORT.md](STAGE_6_1_GAP_CLOSURE_REPORT.md), `stage6-1-evidence/` | `PASS (Lokal)` |
| **Stage 6.2 (Operational Readiness)** | Distribusi Dokumen P0 (empty resi, HTTP 500 recovery, synchronous double-click guard `PATCH=1`, reload persist, PostgreSQL & enriched `audit_logs`), Super Admin Penomoran Dokumen (0 `{COUNTER}` warning, 6/6 `Pola Valid`, Simpan enabled) | [STAGE_6_2_OPERATIONAL_READINESS_REPORT.md](STAGE_6_2_OPERATIONAL_READINESS_REPORT.md), `stage6-2-evidence/` | `PASS (Lokal)` |

## 4. Rangkaian Perintah Regresi Otomatis

```bash
npm run test:backend
npm run test:frontend
npm run lint
npm run build
```

Untuk pengujian spesifik Stage 6.2:

```bash
npm run test:backend -- --run src/tests/stage6-2-operational-readiness.test.js
npm run test:frontend -- --run src/features/distributions/UpdateDistributionModal.test.jsx
```

## 5. Checklist Uji Manual Perangkat Fisik

Untuk skenario yang **tidak dapat** digantikan headless Chrome desktop (kamera HP `capture="environment"`, orientasi EXIF fisik, HEIC iOS, notch/home indicator safe area, keyboard virtual, Share Sheet native), jalankan [INSPECTOR_DEVICE_UAT_CHECKLIST.md](INSPECTOR_DEVICE_UAT_CHECKLIST.md) pada perangkat Android & iOS nyata di lingkungan Staging.
