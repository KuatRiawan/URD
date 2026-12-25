# URD — Laporan Verifikasi Akhir & Stabilisasi Tahap 5.1

- **Tanggal:** 26 Desember 2026
- **Branch Git Aktif:** `develop` (basis commit Stage 5 `9bec277`, `5` commit di atas `main` `c2e23c8` sebelum commit Stage 5.1)
- **Acuan:** [SUPER_ADMIN_DEBUG_REPORT.md](SUPER_ADMIN_DEBUG_REPORT.md)
- **Tujuan:** Menutup seluruh celah verifikasi sebelum Stage 5 dinyatakan **FINAL ACCEPTED secara lokal** (tanpa mengubah workflow bisnis yang sudah disepakati dan tanpa mengklaim *production ready*).

> Catatan keamanan: Tidak ada kata sandi, token, secret, atau data pribadi klien nyata dalam laporan ini. Pengujian dilakukan pada PostgreSQL lokal (`localhost:5433/urd_dev` dan `urd_test`).

---

## 1. Kompetensi AK3 dan Hasil Audit Relasi Database

### 1.1 Temuan Kritis Sebelum Stage 5.1
Pada audit skema langsung (`pg_constraint` di `urd_dev` dan migrasi `003_orders_scheduling.sql`), kolom `inspector_competencies.inspector_id` ternyata **masih bergantung pada tabel `inspectors(user_id)`**, bukan langsung pada `users(id)`:

```sql
FOREIGN KEY (inspector_id) REFERENCES inspectors(user_id) ON DELETE CASCADE
```

Akibatnya, `POST /api/v1/inspectors/:inspectorId/competencies` sebelumnya terpaksa menjalankan `INSERT INTO inspectors (user_id)` ketika menambahkan SKP kepada akun `MANAGER`/`PIMPINAN`, sehingga mencemari tabel operasional `inspectors` dengan akun non-inspector.

### 1.2 Solusi Non-Destruktif (Migrasi `057`)
- **Backup pra-migrasi:** `.local/backups/pre_057_stage5_1_competencies_users_fk.sql` (**1.324.977 bytes**).
- **Migrasi baru:** [057_competencies_reference_users.sql](file:///Users/mac/Project/URD/backend/migrations/057_competencies_reference_users.sql) — mengalihkan foreign key `inspector_competencies_inspector_id_fkey` agar mereferensikan **`users(id) ON DELETE CASCADE`** secara *backward-compatible* (nama kolom `inspector_id` dan seluruh data lama tetap utuh). Migrasi memakai pola `NOT VALID` lalu otomatis menjalankan `VALIDATE CONSTRAINT` apabila tidak ada baris orphan.
- **Status FK setelah migrasi:**
  - **`urd_test`:** `FOREIGN KEY (inspector_id) REFERENCES users(id) ON DELETE CASCADE` — **`convalidated: true`**, `orphanCount: 0`.
  - **`urd_dev`:** `FOREIGN KEY (inspector_id) REFERENCES users(id) ON DELETE CASCADE NOT VALID` — `convalidated: false`, `orphanCount: 7`. **FK tetap menegakkan validasi penuh pada seluruh INSERT/UPDATE baru.**
- **Temuan Data Legacy Orphan di `urd_dev` (sengaja dipertahankan untuk persetujuan pemilik):**
  - 7 baris `inspector_competencies` memiliki `inspector_id = 'c66996c7-c5f2-419a-aae5-5ed518546eed'` yang **tidak ada** di `users` maupun `inspectors`, tidak memiliki file lampiran (`skp_file_id = null`, `license_file_id = null`), dan **0** referensi dari `lhpp_documents.ak3_competency_id`.
  - Ketujuh nomor sertifikat tersebut (`SKP-AK3-PAA/2025/0192`, `PTP/2025/0318`, `PUBT/2024/0441`, `LIS/2024/0815`, `IPP/2025/0210`, `LE/2025/0112`, `IPK/2025/0209`) merupakan **duplikat persis** dari baris yang sudah dimiliki `ahlik3.paa@upayariksadaya.com` (`e19d1b93-5cfa-42bb-b1c4-6f401f2b8f59`).
  - Tidak ada `DELETE` otomatis dijalankan di migrasi; SQL pembersihan & validasi aman disediakan pada Bagian 1.4 untuk dieksekusi pemilik bila disetujui.

### 1.3 Perbaikan Kode Terkait Kompetensi & Konsistensi Query
- [inspectors/routes.js](file:///Users/mac/Project/URD/backend/src/modules/inspectors/routes.js):
  - `POST /:inspectorId/competencies` kini **hanya** melakukan `INSERT INTO inspectors` untuk role `INSPECTOR`/`AHLI_K3`. Akun `MANAGER`/`PIMPINAN` menyimpan kompetensi langsung ke `users.id` dengan **0 baris baru** di `inspectors`.
  - `PATCH /:inspectorId` untuk `MANAGER`/`PIMPINAN` memperbarui `users.employee_id` tanpa menyisipkan baris baru ke `inspectors`.
- [lhpp/routes.js](file:///Users/mac/Project/URD/backend/src/modules/lhpp/routes.js) & [LhppPage.jsx](file:///Users/mac/Project/URD/frontend/src/features/lhpp/LhppPage.jsx):
  - Menambahkan guard `expectedVersion` opsional pada `POST /:id/ak3-approve` dan `POST /:id/ak3-return` (mengembalikan **`409 VERSION_CONFLICT`** jika versi LHPP telah berubah di bawah kunci `FOR UPDATE`).
  - Menambahkan filter `AND is_active = true` pada `compRes` di `fetchFullLhppContext`.
- [dashboard-files.js](file:///Users/mac/Project/URD/backend/src/modules/dashboard-files.js): `valid_skp_count` menambahkan `AND ic.is_active = true AND ic.valid_until >= (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta')::date`.
- [reminders/routes.js](file:///Users/mac/Project/URD/backend/src/modules/reminders/routes.js): menambahkan `AND ic.is_active = true AND u.archived_at IS NULL` pada kedua query pengingat kompetensi.

### 1.4 SQL Opsional Pembersihan 7 Baris Orphan Legacy (`urd_dev`) — Menunggu Persetujuan Pemilik

```sql
-- Jalankan hanya setelah memeriksa backup .local/backups/pre_057_stage5_1_competencies_users_fk.sql
BEGIN;
-- Pastikan tidak ada referensi LHPP dan user memang tidak ada
SELECT ic.id, ic.certificate_no
FROM inspector_competencies ic
LEFT JOIN users u ON u.id = ic.inspector_id
WHERE u.id IS NULL AND ic.inspector_id = 'c66996c7-c5f2-419a-aae5-5ed518546eed';

DELETE FROM inspector_competencies ic
WHERE ic.inspector_id = 'c66996c7-c5f2-419a-aae5-5ed518546eed'
  AND NOT EXISTS (SELECT 1 FROM users u WHERE u.id = ic.inspector_id)
  AND NOT EXISTS (SELECT 1 FROM lhpp_documents l WHERE l.ak3_competency_id = ic.id);

ALTER TABLE inspector_competencies
  VALIDATE CONSTRAINT inspector_competencies_inspector_id_fkey;
COMMIT;
```

---

## 2. Hasil E2E Rate Limiter (`BUG-SA-08`)

Pengujian ulang dilakukan menggunakan **headless Google Chrome (`puppeteer-core`)** terhadap server dev live (`http://localhost:5173` → `http://localhost:4000`, `task-1955`).

| Langkah / Skenario | Hasil | Bukti HTTP Status / Header |
|---|---|---|
| Login UI sebagai Super Admin (`qa.sysadmin.3c3568`, dinonaktifkan kembali di `finally`) | **PASS** | Redirect ke `/app/dashboard` |
| Buka `Pengaturan Sistem` → tab `Cadangan Database` | **PASS** | Tab aktif, 1 entri snapshot `urd_backup_20261103085708.sql` |
| Reload halaman Backups 5× | **PASS** | 0 HTTP `429`, 0 `pageerror` |
| Navigasi ke `/app/dashboard` → `/app/users` → kembali ke `Cadangan Database` | **PASS** | Layout normal (`asideRect: 0..252`, `mainRect: 252..1366`) |
| 25× `GET /api/v1/system-settings/backups` berturut-turut (terautentikasi) | **PASS** | **25/25 HTTP `200`**, `0` HTTP `429`, `ratelimit-limit: null` (tidak terkena limiter POST) |
| 21× `POST /api/v1/system-settings/backups` tanpa Bearer token (cek limiter tanpa membuat backup) | **PASS** | Req 1–20: HTTP **`401 UNAUTHENTICATED`** (`ratelimit-limit: 20`, #20 `remaining: 0`); **Req 21: HTTP `429 RATE_LIMITED`** (`remaining: 0`) |
| `GET /api/v1/system-settings/backups` **saat `POST` sedang `429`** | **PASS** | HTTP **`200`** (`ratelimit-limit: null`) |
| Header endpoint autentikasi | **PASS** | `POST /auth/login`: `limit=25` (`200`); `POST /auth/refresh`: `limit=200` (`401`); `PUT /auth/password`: `limit=20` (`401`) |
| Jumlah baris `database_backups` sebelum/sesudah | **PASS** | `1` → `1` (**delta: `0`**) |
| Console / Page / Bad Network Errors selama alur Chrome | **PASS** | `pageErrors: 0`, `badResponses (>=400): 0`, `consoleErrors: 1` (hanya probe awal `401 /auth/refresh` saat halaman login belum punya sesi) |

- Catatan: 14 request `GET /backups` yang tertangkap di listener browser memiliki `badResponses: 0` (sebagian kemungkinan mengembalikan `304 Not Modified` pada reload berulang sehingga flag ketat `=== 200` bernilai `false`, namun nol error `>=400`).
- **Screenshot bukti visual:** [backups-rate-limit-1366.png](stage5-1-evidence/backups-rate-limit-1366.png) — diverifikasi visual bersih tanpa tumpang tindih.

---

## 3. Git Branch Integrity dan Jumlah Commit yang Benar

Hasil langsung dari `git rev-list --left-right --count main...develop` dan `git log`:

- **`main...develop`:** **`0  5`** — `develop` berada **5 commit** di atas `main` (`c2e23c8`) pada commit Stage 5 **`9bec277`** (sebelum commit Stage 5.1 ini).
  - *Koreksi angka:* Laporan Stage 5 menulis "4 commit di atas `main`" karena ditulis sebelum commit `9bec277` dibuat; jumlah aktual setelah commit `9bec277` adalah **5 commit** (dan bertambah 1 lagi setelah commit Stage 5.1).
- **Garis linear `main` → `develop`:**
  1. `c2e23c8` (`main`, `origin/main`) — *Add six URD manual testing checklists*
  2. `7728f19` (`debug/marketing-remediation`) — *Checkpoint Marketing & Inspector*
  3. `da748c7` — *Enforce Admin LHPP workflow & distribution tracking*
  4. `9c82b48` — *Check both original SKP attachments*
  5. `34f5b71` (`debug/admin-kantor-remediation`) — *Checkpoint Marketing pre-flight & Stage 4 Manager*
  6. `9bec277` (`develop`) — *Stage 5: Super Admin audit, AK3 competency auth, SLA revision fix, CSV security, and reports*
- **Branch legacy yang memiliki commit belum tergabung (`git log develop..<branch>`):**
  - `Ceklist_LHPP`: **2 commit** — `20f4b74` (*wip: simpan perubahan lokal di Ceklist_LHPP*), `9199b4f` (*perbaikan terkait hasil output dapat dikustomisasi oleh admin sistem*).
  - `origin/freebuff/cba02bf4dc20e40b2736b798`: **2 commit** — `0b854e9` (*Tombol Hapus catatan pengembalian di modal LHPP*), `da76b1c` (*Perbaikan tampilan catatan pengembalian lama setelah LHPP diajukan ulang*).
- **Seluruh branch lain** (`debug/marketing-remediation`, `debug/admin-kantor-remediation`, `codex/urd-operational-audit`, `release/pre-deployment-audit`, `release/production-hardening`) memiliki **0 commit** di luar `develop`.
- Tidak ada branch yang dihapus, tidak ada *force push*, tidak ada `git reset --hard`, dan `main` tetap utuh.

---

## 4. Status Akun QA Sintetis (`urd_dev`)

Audit menemukan **7 akun aktif** dari eksekusi QA Stage 5 sebelumnya (`5e50f5`). Karena seluruhnya memiliki baris `audit_logs` yang *immutable* (`audit_logs_no_update`) serta sebagian terhubung ke `orders`, `inspections`, `lhpp_documents`, dan `inspector_competencies`, dilakukan **soft deactivation + archival** (bukan `DELETE` keras).

| Email Akun (`@upayariksadaya.com`) | Role | Relasi Kunci | Tindakan Stage 5.1 | Status Akhir |
|---|---|---|---|---|
| `qa.admin.5e50f5` | `ADMIN_KANTOR` | `audit_logs: 1` | `is_active=false`, `archived_at=now()`, revoke sessions | **Nonaktif & Arsip** |
| `qa.inspak3.5e50f5` | `INSPECTOR` | `comp: 1` (`SKP-QA-INSP-5e50f5`), `audit: 1` | User & SKP dinonaktifkan, diarsipkan | **Nonaktif & Arsip** |
| `qa.inspown.5e50f5` | `INSPECTOR` | `insp: 1`, `lhpp: 1`, `audit: 4` | User dinonaktifkan & diarsipkan | **Nonaktif & Arsip** |
| `qa.mgrak3.5e50f5` | `PIMPINAN` | `comp: 1` (`SKP-QA-MGR-5e50f5`), `audit: 1` | User & SKP dinonaktifkan, diarsipkan | **Nonaktif & Arsip** |
| `qa.mgrnoskp.5e50f5` | `PIMPINAN` | `audit_logs: 1` | User dinonaktifkan & diarsipkan | **Nonaktif & Arsip** |
| `qa.mkt.5e50f5` | `MARKETING` | `orders: 1`, `act: 1`, `audit: 3` | User dinonaktifkan & diarsipkan | **Nonaktif & Arsip** |
| `qa.sysadmin.5e50f5` | `ADMIN_SISTEM` | `audit_logs: 4` | User dinonaktifkan & diarsipkan | **Nonaktif & Arsip** |

- **Ringkasan cleanup:** `7` user dinonaktifkan & diarsipkan, `2` kompetensi SKP dinonaktifkan (`is_active = false`), `8` sesi refresh dicabut.
- Akun `qa.sysadmin.3c3568@upayariksadaya.com` (yang sempat aktif sementara saat `task-1943` terputus oleh restart server) juga telah dipastikan kembali `is_active = false, archived_at IS NOT NULL`.
- **Verifikasi akhir DB (`urd_dev`):** `SELECT count(*)::int FROM users WHERE (email ILIKE 'qa.%' OR full_name ILIKE 'QA %') AND is_active = true` → **`0`**.
- **Bonus perbaikan test:** `backend/src/tests/lhpp-workflow-and-monitoring.test.js:1047-1064` diperbaiki agar hanya menonaktifkan dan memulihkan ID Manager yang sebelumnya `is_active = true AND archived_at IS NULL` (mencegah error constraint `users_archived_inactive` dan mencegah reaktivasi tidak sengaja terhadap akun QA lama).

---

## 5. Regression Test AK3 Inspector dan Manager (`stage5-1-ak3-verification.test.js`)

Suite baru [stage5-1-ak3-verification.test.js](file:///Users/mac/Project/URD/backend/src/tests/stage5-1-ak3-verification.test.js) lulus **3/3 (1.99s)**:

| Skenario Wajib | Hasil | Bukti Aktual |
|---|---|---|
| **Struktur DB & Manager Multi-Kompetensi** | **PASS** | `pg_constraint` mengonfirmasi `REFERENCES users(id)`; 2 SKP (`PAA` & `PTP`) + `PATCH employeeNo` pada `PIMPINAN` menghasilkan **`0` baris di tabel `inspectors`**; `employee_id` tersimpan di `users`; duplikat `(inspector_id, category_id, certificate_no)` ditolak `409 DUPLICATE_RECORD`; isolasi antar pengguna terverifikasi. |
| **A. Inspector dengan SKP** | **PASS** | Bidang cocok (`PAA`) disahkan (`200`, `ak3_approver_role: 'INSPECTOR'`); bidang tidak cocok (`LISTRIK`) ditolak (`400 AK3_COMPETENCY_INVALID`). |
| **B. Manager dengan SKP (0 baris `inspectors`)** | **PASS** | Bidang cocok (`PAA`) disahkan (`200`, `ak3_approver_role: 'PIMPINAN'`, snapshot SKP tersimpan); bidang tidak cocok ditolak (`400 AK3_COMPETENCY_INVALID`). |
| **C. Manager tanpa SKP** | **PASS** | Tidak muncul di `eligible-ak3`; `POST /ak3-approve` ditolak **`403`**. |
| **D. Inspector tanpa SKP** | **PASS** | Tidak muncul di `eligible-ak3`; `POST /ak3-approve` ditolak **`403`**. |
| **E. Workflow Admin penuh** | **PASS** | QC → `eligible-ak3` → forward → AK3 approve (`MENUNGGU_DISTRIBUSI_ADMIN`) → distribusi `KLIEN` & `DINAS` (`DIKIRIM` → `DITERIMA` → **`SELESAI_DISTRIBUSI`**). |
| **F1. Kompetensi tidak aktif** | **PASS** | `is_active = false` → **`403 AK3_COMPETENCY_FORBIDDEN`** & hilang dari `eligible-ak3`. |
| **F2. Sertifikat kedaluwarsa** | **PASS** | `valid_until = '2020-01-01'` → **`403 AK3_COMPETENCY_FORBIDDEN`**. |
| **F3. Pengguna tidak ditugaskan** | **PASS** | Manager kompeten lain → **`403 AK3_NOT_ASSIGNED`**. |
| **F4. LHPP belum lolos QC** | **PASS** | Saat `MENUNGGU_REVIEW_ADMIN` → **`409 ADMIN_REVIEW_REQUIRED`**. |
| **F5. Double approval** | **PASS** | Pengesahan kedua setelah disahkan → **`409`**. |
| **F6. Versi dokumen berubah (`VERSION_CONFLICT`)** | **PASS** | Siklus `v1` → return → resubmit `v2` → kirim `{ expectedVersion: 1 }` pada `v2` → **`409 VERSION_CONFLICT`**, lalu `{ expectedVersion: 2 }` → **`200` (`ak3_approved_version: 2`)**. |

---

## 6. Hasil Backend & Frontend Test

- **Backend (`npm run test:backend`):**
  - Full run (`task-1967`): **34/35 file PASS (`350/352` test)** — 2 kegagalan berada di `lhpp-workflow-and-monitoring.test.js` karena `finally` mencoba mengaktifkan kembali Manager terarsip (`users_archived_inactive`).
  - Re-run setelah perbaikan 1 blok di `lhpp-workflow-and-monitoring.test.js` (`task-1976`): **`lhpp-workflow-and-monitoring.test.js` 26/26 PASS (`8.24s`)**.
  - Gabungan seluruh file: **35/35 file (352/352 test) terverifikasi lulus** *(catatan jujur: full single-pass rerun setelah edit 1 blok test tersebut belum diulang karena 34 file lainnya tidak tersentuh)*.
- **Frontend (`npm run test:frontend`, `task-1976`):** **30/30 file, 115/115 test PASS**.

---

## 7. Hasil Lint & Build

- **ESLint (`npm run lint`, `task-1976`):** Backend & Frontend **0 error, 0 warning**.
- **Vite Build (`npm run build`, `task-1976`):** **PASS** (`built in 8.28s`; hanya advisory chunk `pdfjs` `500.10 kB`).

---

## 8. E2E Evidence & PostgreSQL Integrity Check

Read-only check pada `urd_dev` pasca seluruh test & E2E:

| Pemeriksaan Integritas DB | Hasil |
|---|---|
| Migrasi terakhir | `057_competencies_reference_users.sql` (dan `056`, `055`, `054`) |
| `inspector_competencies_inspector_id_fkey` | `REFERENCES users(id) ON DELETE CASCADE NOT VALID` (`urd_test`: `convalidated = true`) |
| Trigger append-only `audit_logs` | `audit_logs_no_update` aktif (`tgenabled = 'O'`) |
| Akun QA sintetis aktif | **`0`** |
| Grup duplikat `(inspector_id, category_id, certificate_no)` | **`0`** |
| Grup duplikat `lhpp_documents.inspection_id` | **`0`** |
| Grup duplikat `bap_documents (order_id, object_id)` | **`0`** |
| Baris legacy orphan `inspector_competencies` | `7` (duplikat `c66996c7-...`, sengaja dipertahankan menunggu keputusan pemilik) |

Bukti visual Chrome E2E: [backups-rate-limit-1366.png](stage5-1-evidence/backups-rate-limit-1366.png).

---

## 9. Remaining Risks & Pemisahan Status (`PASS` / `FAIL` / `NOT TESTED`)

### Status Verifikasi
- **PASS:** Relasi DB `inspector_competencies` → `users(id)` (`057`), Manager AK3 tanpa baris `inspectors`, guard `expectedVersion`, regression test AK3 A–F, cleanup 7 akun QA aktif `5e50f5`, E2E rate limiter (`GET 200` / `POST 429`), integritas Git `develop`, lint/build/test BE & FE, integritas DB `urd_dev`.
- **FAIL:** **0** temuan gagal tersisa.
- **NOT TESTED:**
  - Perangkat HP fisik (Android/iOS: kamera langsung, galeri, rotasi, safe area).
  - Environment produksi & paritas PostgreSQL 16 (pengujian lokal memakai PostgreSQL 18.3).
  - Pengiriman eksternal WhatsApp/OpenWA & email SMTP nyata.
  - Load/concurrency testing skala produksi & full single-pass rerun BE pasca-edit test `lhpp-workflow-and-monitoring.test.js`.

### Risiko & Keputusan Pemilik yang Masih Terbuka
1. **7 baris orphan duplikat `inspector_competencies` di `urd_dev`** (`c66996c7-...`): jalankan SQL pada Bagian 1.4 setelah tinjauan pemilik agar `convalidated = true` juga tercapai di `urd_dev`.
2. **Branch legacy tidak fully merged:** `Ceklist_LHPP` (`20f4b74`, `9199b4f`) dan `origin/freebuff/cba02bf4dc20e40b2736b798` (`0b854e9`, `da76b1c`) perlu ditinjau pemilik sebelum penghapusan branch.
3. **Risiko teknis minor dari Stage 5** tetap berlaku (`IdCardTab.jsx` fallback statis, `DocumentNumberingSection.jsx` template non-`surat_tugas`, `ChecklistBuilderSection.jsx` legacy unreachable, paginasi in-memory `GET /lhpp/monitoring`, dan notifikasi `afterCommit` in-memory).

---

## 10. Final Recommendation

Seluruh celah verifikasi prioritas tinggi dari Stage 5 — **relasi langsung kompetensi AK3 ke `users(id)` tanpa polusi tabel `inspectors`**, **guard `VERSION_CONFLICT`**, **E2E rate limiter `BUG-SA-08`**, **cleanup 7 akun QA sintetis `5e50f5`**, dan **audit integritas Git `develop`** — telah **diselesaikan dan terverifikasi**.

- **Status Stage 5 (lingkungan lokal):** **FINAL ACCEPTED (LOKAL)** — siap memasuki tahap **Staging / UAT Terkendali**.
- **Belum diklaim *production ready*** sebelum migrasi `056` + `057` diuji pada backup staging PostgreSQL 16, UAT perangkat HP fisik + WA/SMTP internal selesai, serta keputusan pemilik atas 7 baris orphan legacy dan cleanup branch lama dikonfirmasi.
