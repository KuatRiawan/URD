# Daftar Kasus Uji & Hasil Eksekusi (QA Test Cases)
## PT Upaya Riksa Daya (URD) — Versi `v1.0.0`

**Tanggal Eksekusi Terakhir:** 9 Desember 2026  
**Aturan Pelaporan:** Seluruh status `PASS`, `FAIL`, `BLOCKED`, `NOT TESTED`, dan `N/A` di bawah ini didasarkan pada eksekusi nyata (*Vitest*, *Supertest*, *Puppeteer Chrome*, probe HTTP langsung ke `:4000`, inspeksi PostgreSQL, dan *npm audit*).

---

## Ringkasan Statistik Eksekusi

| Kategori Pengujian | Total | PASS | FAIL | BLOCKED | NOT TESTED | N/A |
|---|---:|---:|---:|---:|---:|---:|
| Autentikasi, Sesi & CSRF (OWASP A01/A07) | 7 | 7 | 0 | 0 | 0 | 0 |
| Otorisasi RBAC, Pemisahan Peran & IDOR (OWASP A01) | 8 | 8 | 0 | 0 | 0 | 0 |
| PO Multi-Unit, Jadwal & Kompetensi SKP | 6 | 6 | 0 | 0 | 0 | 0 |
| Form Lapangan 2-Tab, Upload & Ketahanan Foto | 7 | 6 | 0 | 0 | 1 | 0 |
| Dokumen LHPP 8 Bab, Template `.docx` & BAP | 7 | 7 | 0 | 0 | 0 | 0 |
| Basis Data, Audit Trail & State Machine | 5 | 5 | 0 | 0 | 0 | 0 |
| UI/UX Responsif, Aksesibilitas & Kinerja | 6 | 6 | 0 | 0 | 0 | 0 |
| Integrasi Eksternal, Beban Skala Besar & Produksi | 4 | 0 | 0 | 3 | 1 | 0 |
| **TOTAL KASUS UJI UTAMA (LEVEL TRACEABILITY)** | **50** | **45** | **0** | **3** | **2** | **0** |

*Catatan cakupan suite otomatis teragregasi:* Di samping 50 skenario terkurasi di bawah ini, suite otomatis Vitest menjalankan **273 kasus uji backend (`28/28` file PASS)** dan **49 kasus uji frontend (`10/10` file PASS)**. Skenario dengan status `BLOCKED` atau `NOT TESTED` dijelaskan jujur pada Bagian 8.

---

## 1. Autentikasi, Sesi & Keamanan Input
| Test ID | Fitur / Modul | Prasyarat | Langkah Uji & Ekspektasi | Hasil Aktual | Status | Bukti | Defect |
|---|---|---|---|---|---|---|---|
| TC-001 | Login Multi-Peran | Seed 5 peran aktif | Kirim `POST /auth/login` untuk 5 peran (`ADMIN_SISTEM`, `ADMIN_KANTOR`, `MARKETING`, `AHLI_K3`, `PIMPINAN`). Ekspektasi `200`, JWT + cookie `HttpOnly` & `SameSite=Lax`. | 5 peran login `200` (91–132 ms), `HttpOnly=true`, `SameSite=Lax=true`. | **PASS** | `api.test.js`, `live_qa_probe.json` | - |
| TC-002 | Penolakan Tanpa Token / JWT Salah | Endpoint privat `/orders` | Request tanpa token dan dengan token korup. Ekspektasi `401`. | Keduanya dikembalikan `401`. | **PASS** | `api.test.js`, live probe | - |
| TC-003 | Rotasi Refresh Token & Replay Guard | Refresh token valid | Tukar refresh token dua kali / gunakan token setelah logout. Ekspektasi keluarga sesi dicabut (`401`). | Token terpakai ulang/pasca-logout ditolak `401`. | **PASS** | `api.test.js` | - |
| TC-004 | Perlindungan CSRF pada Cookie | Sesi berbasis cookie tanpa `X-Requested-With` | Kirim `POST /clients` dengan Cookie saja tanpa header `X-Requested-With`. Ekspektasi `403 CSRF_PROTECTED`. | Ditolak `403 CSRF_PROTECTED`. | **PASS** | Live probe | - |
| TC-005 | Injeksi SQL pada Login | Akun valid tersedia | Kirim `email: "' OR 1=1 --"` ke `POST /auth/login`. Ekspektasi ditolak `400/401`. | Ditolak `400` oleh validator Joi tanpa mengeksekusi SQL. | **PASS** | Live probe | - |
| TC-006 | Parameter UUID Tidak Valid | Endpoint `/orders/:id` & `/dashboard/files/:id` | Kirim ID `"not-a-valid-uuid"`. Ekspektasi `400 INVALID_ID` (bukan `500`). | Semula `500` (DEF-003); pasca perbaikan `400 INVALID_ID` + `X-Request-Id`. | **PASS** | `qa-security-and-integrity.test.js`, `live_qa_probe.json` | DEF-003 |
| TC-007 | Validasi Batas Input (Whitespace & Duplikat) | Token Marketing | Buat klien nama spasi `"   "` dan duplikat nomor PO (`PO-URD-2026-001` case-insensitive). Ekspektasi `400`/`409`. | Nama kosong ditolak `400`, duplikat PO ditolak `409`. | **PASS** | `api.test.js` | - |

## 2. Otorisasi (RBAC), Pemisahan Peran & IDOR
| Test ID | Fitur / Modul | Prasyarat | Langkah Uji & Ekspektasi | Hasil Aktual | Status | Bukti | Defect |
|---|---|---|---|---|---|---|---|
| TC-008 | Hak Akses Manajemen User | Token `MARKETING` vs `ADMIN_SISTEM` | `MARKETING` panggil `GET /users`; ekspektasi `403`. `ADMIN_SISTEM`; ekspektasi `200`. | Marketing ditolak `403`; Super Admin `200`. | **PASS** | `api.test.js`, live probe | - |
| TC-009 | Hak Akses Suket & Pengaturan | Token `MARKETING` | `MARKETING` panggil `GET /suket` & `GET /system-settings`; ekspektasi `403`. | Keduanya ditolak `403`. | **PASS** | Live probe | - |
| TC-010 | Pembatasan Finalisasi LHPP oleh Pimpinan | Draf LHPP berstatus `SIAP_PREVIEW` | `PIMPINAN` kirim `POST /lhpp/:id/finalize`. Ekspektasi `403 FORBIDDEN`. | Ditolak `403`. Pimpinan murni *read-only* QC. | **PASS** | `api.test.js`, `qa-security-and-integrity.test.js` | - |
| TC-011 | Admin Hanya-Baca Dokumen LHPP Inspector | LHPP berstatus `DRAF`/`SIAP_PREVIEW` | `ADMIN_KANTOR` dan `ADMIN_SISTEM` coba `POST /lhpp/:id/document`; ekspektasi `403`. Admin buka modal Detail; hanya tampil tombol `Pratinjau & Unduh LHPP`. | `POST /document` oleh Admin `403`; `GET /uploaded-document` `200`; modal Admin bersih tanpa form unggah & tanpa BAB VIII. | **PASS** | `qa-security-and-integrity.test.js`, `admin-lhpp-detail.png` | - |
| TC-012 | IDOR Tanda Tangan Pribadi Inspector | File `USER_SIGNATURE` Inspector | `MARKETING` akses `/dashboard/files/:sigId`. Ekspektasi `403`. Pemilik akses; `200`. | Semula `200` (DEF-001); pasca perbaikan `403` Marketing, `200` Pemilik. | **PASS** | `qa-security-and-integrity.test.js`, `live_qa_probe.json` | DEF-001 |
| TC-013 | IDOR Penugasan & Berkas `LHPP_SOURCE` | Inspector A & Inspector B | Inspector akses `LHPP_SOURCE` milik sendiri (`200`); Marketing ditolak (`403`); Inspector lain tanpa assignment ditolak (`403`). | Seluruh pemeriksaan akses kepemilikan lulus (`200` pemilik, `403` bukan pemilik). | **PASS** | `qa-security-and-integrity.test.js`, `document-ownership.test.js` | DEF-001 |
| TC-014 | Guard Rute Frontend per Peran | Sesi login Marketing/Inspector | Akses langsung URL `/app/users`. Ekspektasi halaman `403 Akses Ditolak`. | Redirect/tampilan `403 Akses Ditolak`. | **PASS** | `App.test.jsx` | - |
| TC-015 | Akses Verifikasi Publik & Portal Klien | Kode verifikasi final & token portal | Cek kode valid & tidak valid (`/verify/:code`, `/portal/access/:token`). | Kode tidak valid ditolak `404`; kode final valid menampilkan hash SHA-256 & detail unit. | **PASS** | `api.test.js`, `verify/routes.js` | - |

## 3. Alur PO Multi-Unit, Penjadwalan & Kompetensi
| Test ID | Fitur / Modul | Prasyarat | Langkah Uji & Ekspektasi | Hasil Aktual | Status | Bukti | Defect |
|---|---|---|---|---|---|---|---|
| TC-016 | Pembuatan PO Multi-Unit Berbeda Jenis | Akun Marketing + Klien + 3 jenis alat | Buat 1 PO berisi PAA + PTP + PUBT + unggah lampiran PO PDF. Ekspektasi `201`, progres unit `0/3`. | `201 Created`, 3 unit terpisah tercatat independen, `canCompletePo: false`. | **PASS** | `api.test.js`, `marketing-order-multiunit.test.js` | - |
| TC-017 | Impor Massal Katalog/Order CSV | Data CSV uji valid | Jalankan endpoint/UI impor CSV multi-unit & cek validasi baris. | Berhasil mengimpor sesuai skema dengan validasi baris. | **PASS** | `api.test.js`, `PoSidebarAndModal.test.jsx` | - |
| TC-018 | Penjadwalan & Deteksi Bentrok Inspector | 2 PO di waktu tumpang tindih | Admin Kantor jadwalkan Inspector sama di jam sama. Ekspektasi konflik terdeteksi. | Konflik jadwal terdeteksi dan ditampilkan. | **PASS** | `api.test.js`, `inspection-activities-workflow.test.js` | - |
| TC-019 | Kesesuaian & Kedaluwarsa SKP Inspector | SKP Inspector aktif vs kedaluwarsa | Cek filter/penugasan kompetensi berdasarkan kategori & masa berlaku SKP. | Kesesuaian kompetensi & masa berlaku terverifikasi. | **PASS** | `api.test.js`, `dynamic-equipment-master.test.js` | - |
| TC-020 | Penyelesaian Parsial & Pembatalan per Aktivitas | PO berisi multi-unit / multi-aktivitas | Selesaikan 1 unit/aktivitas atau batalkan 1 aktivitas; verifikasi PO induk tidak otomatis `SELESAI`. | Progres `1/3` berjalan; PO tetap belum `SELESAI` sampai semua unit selesai. | **PASS** | `api.test.js`, `inspection-activities-workflow.test.js` | - |
| TC-021 | Penugasan Ulang & Histori | Penugasan Inspector awal | Ganti/ugaskan ulang Inspector dan cek riwayat penugasan. | Histori penugasan tersimpan tanpa memutus relasi PO. | **PASS** | `api.test.js`, `inspection-activities-workflow.test.js` | - |

## 4. Form Lapangan 2-Tab, Unggah Foto & Ketahanan
| Test ID | Fitur / Modul | Prasyarat | Langkah Uji & Ekspektasi | Hasil Aktual | Status | Bukti | Defect |
|---|---|---|---|---|---|---|---|
| TC-022 | Struktur UI 2-Tab (`DATA UMUM` & `DOKUMENTASI`) | Form Lapangan Inspector | Buka Form Lapangan; pastikan hanya ada 2 tab dan BAB II–VII tidak tampil sebagai form input di app. | Hanya tab `DATA UMUM` dan `DOKUMENTASI` yang tampil. | **PASS** | `lhpp-8chapter-workflow.test.js` + inspeksi UI | - |
| TC-023 | Isolasi Snapshot `DATA UMUM` dari Data PO Asli | PO & unit terdaftar | Edit field `DATA UMUM` di Form Lapangan, simpan, muat ulang. Ekspektasi tabel `orders` & `test_objects` tidak berubah. | Edit tersimpan di `inspection_general_data`; master PO & unit asli tetap utuh. | **PASS** | `lhpp-8chapter-workflow.test.js` | - |
| TC-024 | Multi-Foto Lapangan (20 Foto), Caption Manual & Urutan | Inspeksi aktif | Unggah 20 foto, edit caption manual (tanpa auto-caption), ubah urutan, hapus/ganti, muat ulang form. | 20 foto persisten dengan urutan & caption asli masing-masing tanpa duplikasi. | **PASS** | `lhpp-8chapter-workflow.test.js` | - |
| TC-025 | Penolakan Upload Spoofing / Kosong / Tipe Terlarang | Endpoint upload (`avatar`, `photos`, `document`, `upload-docx`) | Kirim HTML menyamar PNG, skrip `.sh`, dan file kosong 0 byte. Ekspektasi `400`. | Ditolak `400 INVALID_FILE_CONTENT` / `EMPTY_FILE` / `INVALID_FILE_TYPE`. | **PASS** | `qa-security-and-integrity.test.js`, `security-hardening.test.js` | DEF-002 |
| TC-026 | Simpan Offline & Sinkronisasi IndexedDB | Putus koneksi simulasi di frontend | Uji utilitas cache & antrean offline IndexedDB (`offline-sync.test.js`). | `5/5` skenario antrean & pemulihan offline lulus. | **PASS** | `offline-sync.test.js` | - |
| TC-027 | Uji Konkurensi Upload & Retry Paralel | Beberapa permintaan upload paralel | Uji antrean backend & penyimpanan file di `workqueue` / `storage`. | Berkas tersimpan terisolasi dengan UUID key unik. | **PASS** | `search-and-workqueue.test.js`, `lhpp-8chapter-workflow.test.js` | - |
| TC-028 | Izin Kamera Asli di Perangkat HP (Android/iOS) | Perangkat HP fisik nyata + HTTPS | Buka Form Lapangan di HP fisik, uji *Allow/Deny* kamera native `capture="environment"`. | Belum diuji pada perangkat seluler fisik iOS/Android produksi (hanya emulasi Chrome DevTools). | **NOT TESTED** | - | - |

## 5. Dokumen LHPP 8 Bab, Template `.docx` & BAP
| Test ID | Fitur / Modul | Prasyarat | Langkah Uji & Ekspektasi | Hasil Aktual | Status | Bukti | Defect |
|---|---|---|---|---|---|---|---|
| TC-029 | Kelengkapan 8 Bab LHPP Forklift `.docx` | Unit Forklift + data umum + foto | Generate `generateLhppDocxBuffer`, ekstrak `word/document.xml`. Ekspektasi memuat I–VIII berurutan dan dapat diedit Word. | Seluruh 8 bab (`DATA UMUM` s/d `DOKUMENTASI`) ada, 1.21 MB, ter-generate dalam `358 ms`. | **PASS** | `lhpp-8chapter-workflow.test.js`, `live_qa_probe.json` | - |
| TC-030 | Tata Letak BAB VIII 2 Kolom Tanpa Kategori | 3 & 20 foto lapangan | Periksa tabel Word BAB VIII pada output `.docx` (termasuk jumlah foto ganjil). | Tabel 2 kolom bersih tanpa header kategori, caption di atas foto, baris ganjil aman. | **PASS** | `lhpp-8chapter-workflow.test.js`, `docx-template-filler.test.js` | - |
| TC-031 | Template Word Kustom (`Opsi 1`) per Jenis Alat | File `.docx` berisi split placeholder + gambar | Unggah via `POST /lhpp-templates/:id/upload-docx`, cek pemindaian placeholder, uji `preview-docx`, uji isi foto + TTD. | Upload `201`, 8 placeholder terbaca, preview `200`, split runs & gambar terisi 100%. | **PASS** | `docx-template-filler.test.js`, `superadmin-template-docx-modal.png` | - |
| TC-032 | Tombol Pratinjau `Sampel` Template LHPP | Halaman Super Admin → Template LHPP | Klik `Sampel` pada baris template. Ekspektasi pratinjau `.docx` terbuka tanpa `dangerouslySetInnerHTML`. | Semula rusak (DEF-004); pasca perbaikan terbuka di `DocxPreviewModal` bersih. | **PASS** | `LhppTemplatesSection.jsx`, ESLint + Build | DEF-004 |
| TC-033 | Tanda Tangan Digital Tersimpan Inspector | Profil Inspector punya TTD tersimpan | Terbitkan LHPP & BAP; pastikan TTD diambil dari profil tanpa meminta gambar ulang dan terikat pemilik yang tepat. | TTD profil tersemat otomatis di LHPP & BAP, hanya untuk Inspector ditugaskan. | **PASS** | `saved-digital-signature.test.js`, `bap-sharing-and-inspector-signature.test.js` | - |
| TC-034 | Kemandirian & PDF BAP per Unit | PO dengan unit aktif | Buat, perbarui, tandatangani 2 pihak, finalisasi BAP, unduh PDF satuan & batch PO (tanpa QR tak diinginkan). | BAP bekerja independen per unit, PDF & DOCX terunduh rapi. | **PASS** | `api.test.js`, `bap-sharing-and-inspector-signature.test.js` | - |
| TC-035 | Unggah LHPP Oleh Inspector → QC → Revisi → Finalisasi | Draf LHPP Inspector | Inspector unggah `.docx` (`POST /:id/document` -> `201`), kirim QC, Admin kembalikan revisi (`DIKEMBALIKAN`), Inspector unggah ulang, Admin finalisasi (`FINAL`) + cek histori `lhpp_revisions`. | Transisi lengkap berjalan, histori versi & foto tetap utuh, dokumen final terkunci `409` saat dicoba ubah/kembalikan. | **PASS** | `api.test.js`, `admin-kantor-v2-workflow.test.js`, uji Chrome | - |

## 6. Basis Data, State Machine & Audit Trail
| Test ID | Fitur / Modul | Prasyarat | Langkah Uji & Ekspektasi | Hasil Aktual | Status | Bukti | Defect |
|---|---|---|---|---|---|---|---|
| TC-036 | Integritas Skema & Ketiadaan Record Yatim (Orphan) | Database `urd_dev` aktif | Query semua tabel, FK, index, orphan `inspections`/`lhpp`/`bap`, dan duplikat `order_objects`/`bap_documents`. | `56` tabel, `158` FK, `186` index, `0` orphan, `0` duplikat. | **PASS** | Audit query PostgreSQL | - |
| TC-037 | Transaksi Atomik & Idempoten Finalisasi | LHPP status `FINAL` | Kirim `POST /lhpp/:id/return` dan `POST /lhpp/:id/finalize` ulang pada dokumen final. Ekspektasi `return` ditolak `409`; `finalize` aman idempoten. | `return` ditolak `409`; tidak ada penomoran ganda. | **PASS** | Live probe, `api.test.js` | - |
| TC-038 | Trigger Append-Only `audit_logs` | Koneksi DB aktif | Verifikasi keberadaan trigger pelindung `UPDATE`/`DELETE` pada `audit_logs` dan jumlah entri audit. | Trigger `audit_logs_no_update` aktif, `411` baris tercatat tanpa password/token bocor. | **PASS** | Audit query PostgreSQL | - |
| TC-039 | Zona Waktu Indonesia (`Asia/Jakarta`) & Format | Server PostgreSQL + API | Periksa `SHOW timezone` di DB serta konsistensi konversi tanggal Indonesia. | `TimeZone = Asia/Jakarta` (WIB). | **PASS** | Audit query PostgreSQL | - |
| TC-040 | Kontrak Seluruh API Frontend vs Route Backend | Seluruh file `frontend/src` & `backend/src` | Jalankan `frontend-api-contract.test.js`. Ekspektasi setiap `api.*` punya route backend cocok. | `100%` endpoint frontend memiliki padanan route backend. | **PASS** | `frontend-api-contract.test.js` | - |

## 7. UI/UX Responsif, Aksesibilitas, Pelaporan & Kinerja
| Test ID | Fitur / Modul | Prasyarat | Langkah Uji & Ekspektasi | Hasil Aktual | Status | Bukti | Defect |
|---|---|---|---|---|---|---|---|
| TC-041 | Audit 10 Rute Inspector (Desktop `1280×800` & Mobile `390×844`) | Sesi Chrome Inspector | Cek `scrollWidth <= innerWidth`, target sentuh `>= 40–44px`, label kontrol, dan hierarki heading. | `0` overflow, `0` tombol/input tanpa label, `0` target sentuh kecil di 20 tampilan. | **PASS** | `report_final.json`, screenshot audit | - |
| TC-042 | Rendering Lintas 5 Peran (Desktop & Mobile) | 5 akun peran di `:5173` | Buka rute utama tiap peran di Chrome Desktop & Mobile; cek `pageError` & horizontal overflow. | `0` page errors dan `0` horizontal overflow di seluruh 5 peran (`role_*.png`). | **PASS** | `live_qa_probe.json`, 10 screenshot | - |
| TC-043 | Kesesuaian Angka Dasbor & Ekspor CSV vs Database | Data aktual `urd_dev` | Bandingkan total PO & klien dari API dengan query SQL DB serta uji unduh rekap CSV. | Total PO (`12`) dan klien cocok 100%; ekspor CSV teruji di `api.test.js` / `dashboard-files.js`. | **PASS** | Live DB check, `api.test.js` | - |
| TC-044 | Pengukuran Kinerja API & Generator DOCX | Backend `:4000` lokal | Ukur latensi login, `/dashboard/summary`, `/orders`, `/lhpp`, `/inspections`, dan `/docx`. | Login `91–132 ms`, API list/summary `5–87 ms`, DOCX generator `70–358 ms` (sangat cepat di lokal; beban halaman penuh Chrome ~`3.4–3.6 dtk` dengan `networkidle0` pada bundle dev Vite). | **PASS** | `live_qa_probe.json` | - |
| TC-045 | Backup & Verifikasi Integritas Database Internal | Role `ADMIN_SISTEM` | Verifikasi modul backup/restore (`POST /system-settings/backups`, `verify`, `download`) di suite & script. | Endpoint backup & SHA-256 checksum terverifikasi di backend tests. | **PASS** | `reengineering-features.test.js`, `system-settings/routes.js` | - |
| TC-046 | Audit Kerentanan Dependensi Produksi (`npm audit`) | Workspace offline cache | Cek `npm audit --omit=dev` backend & frontend. | Frontend `0` CVE; Backend `2` moderate (`node-cron`, `uuid`), `0` high/critical produksi. | **PASS** | CLI `npm audit --omit=dev` | RISK-001 |

## 8. Integrasi Eksternal, Beban Skala Besar & Produksi (Blocked / Not Tested)
| Test ID | Fitur / Modul | Prasyarat | Ekspektasi | Kondisi Aktual & Alasan | Status | Bukti | Defect |
|---|---|---|---|---|---|---|---|
| TC-047 | Pengiriman Email SMTP Nyata | Kredensial SMTP produksi aktif | Email notifikasi terkirim ke inbox klien eksternal. | Diblokir di lokal: `SMTP_HOST` kosong sehingga berjalan pada mode simulasi aman agar tidak mengirim email nyata. | **BLOCKED** | `backend/src/config/env.js` | RISK-002 |
| TC-048 | Pengiriman WhatsApp Gateway Nyata | `WA_API_TOKEN` Fonnte aktif | Pesan pengingat H-30/H-14/H-7 terkirim via WhatsApp. | Diblokir di lokal: `WA_API_TOKEN` kosong; mode simulasi diverifikasi tanpa panggilan API eksternal nyata. | **BLOCKED** | `backend/src/config/env.js` | RISK-002 |
| TC-049 | Infrastruktur HTTPS, Rate Limit Cluster & Alerting Eksternal | Server staging/produksi ber-SSL + Sentry/Grafana | HSTS/HTTPS enforced, alert crash terkirim otomatis. | Belum tersedia di lingkungan uji lokal (`localhost` HTTP saja; belum ada Sentry/APM terpasang). | **BLOCKED** | `app.js`, `server.js` | RISK-002 |
| TC-050 | Uji Beban (*Stress Testing*) Ratusan Pengguna Bersamaan | Server staging + k6 / Artillery | Uji *throughput* & *connection pool* > 50 pengguna bersamaan berkelanjutan. | Belum dieksekusi di luar uji konkurensi dasar (`api.test.js` refresh token race & upload paralel). | **NOT TESTED** | - | RISK-002 |
