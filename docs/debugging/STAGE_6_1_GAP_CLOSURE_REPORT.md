# URD — Stage 6.1: Gap Closure, Real Interactive & Business-Flow Verification Report

- **Proyek:** PT Upaya Riksa Daya (URD) — Digitalisasi Dokumen Riksa Uji K3 & Pengingat Berkala
- **Branch aktif:** `feature/uiux-final-audit` (di atas Stage 6 `f4a282a`; `develop` utuh di `c95bbe3`, `main` utuh di `c2e23c8`)
- **Tanggal:** 28 Desember 2026
- **Tujuan:** Menutup celah `NOT TESTED` dari Stage 6 dengan data QA sintetis terisolasi (`QA-S61-*`), memisahkan bukti **`VISUAL`**, **`INTERACTION`**, dan **`BUSINESS FLOW`**, menguji **Manager dengan vs tanpa SKP AK3**, serta memverifikasi `/portal/:token`, `/verifikasi/:code`, `/verify/:code`, `InspectionDetailModal`, `StepDocumentation`, `DocxPreviewModal`, dan `PdfPreviewModal`.

---

## 1. Celah `NOT TESTED` yang Ditutup & Bug Baru yang Ditemukan

### A. Celah yang Berhasil Ditutup (`PASS` Live Chrome + PostgreSQL)
1. **Inspector — `InspectionDetailModal` & `StepDocumentation`:**
   - Dibuka pada `390×844` mobile (`overflowX=0`) dan `1440×900` desktop, light & true dark mode.
   - Tambah kategori dokumentasi kustom (`"Nameplate QA S61"`), upload **2 foto PNG sintetis** via input kamera (`capture="environment"`) & galeri (`multiple`).
   - **Verifikasi P0 `flushPendingCaptions()`:** mengetik caption `"Foto Nameplate Uji S61 967494"` **tanpa blur manual**, langsung klik **`Simpan Draf`**, `page.reload()`, buka ulang modal → caption **tetap tersimpan di PostgreSQL**!
2. **Inspector — `DocxPreviewModal` & `PdfPreviewModal`:**
   - Pratinjau **9 halaman `.docx` LHPP** terbuka dan ter-render tanpa error di `DocxPreviewModal` (`inspector-docx-preview-1440.png`).
   - Pratinjau **PDF BAP** terbuka dan ter-render tanpa error di `PdfPreviewModal` (`inspector-bap-pdf-preview-1440.png`), dengan TTD `AHLI_K3` & `PERWAKILAN_KLIEN`, status `FINAL`, dan kode verifikasi `URD-BAP-0A53FD86`.
3. **Portal Klien `/portal/:token` (token sintetis unauthenticated):**
   - Dibuka tanpa login pada `1440×900` & `390×844` dark mode (`overflowX=0`, `0` nested `<table>`, label Indonesia `"Siap Distribusi"`, tombol `"Verifikasi BAP"` & `"Verifikasi LHPP"` tampil, hitungan `1/1/1/1`).
4. **Halaman Verifikasi Publik `/verifikasi/:code` & `/verify/:code`:**
   - LHPP `URD-52DE4FB62D` menampilkan banner hijau `"Dokumen Resmi Terverifikasi"`, **`LHPP-URD/2026/XII/0006`**, badge **`Terbit Resmi`**, dan nama pengesah `QA Manager SKP S61 967494`.
   - BAP `URD-BAP-0A53FD86` melalui alias `/verify/:code` pada `390×844` menampilkan badge **`Memenuhi Syarat K3`** dan informasi unit.
   - Kode tidak valid (`/verifikasi/INVALID-CODE-999`) menampilkan state error bersih `"Dokumen Tidak Terverifikasi"`.
5. **Perbandingan Manager TANPA SKP vs Manager DENGAN SKP:**
   - **Manager TANPA SKP (`pimpinan@upayariksadaya.com`, 0 SKP):**
     - Tidak melihat `"Antrean Pengesahan AK3"`, tidak melihat `"Periksa & Sahkan"`, tidak melihat `"Sahkan LHPP"` / `"Kembalikan untuk Perbaikan"` di `LhppDetailModal` (`manager-no-skp-lhpp-1440.png`).
     - Tidak muncul pada dropdown pilihan pengesah AK3 milik Admin Kantor.
     - Request API langsung `POST /api/v1/lhpp/:id/ak3-approve` mengembalikan **`HTTP 403 Forbidden`**.
   - **Manager DENGAN SKP valid (`qa.mgr.skp.s61.967494`, `PAA`, `SKP-MGR-S61-967494`, direct FK `users(id)`):**
     - Muncul pada dropdown pengesah AK3 milik Admin Kantor (`admin-qc-lhpp-1440.png`) dengan info `"Status: Aktif s/d 31 Des 2030"`.
     - Melihat tombol filter **`Antrean Pengesahan AK3`** & CTA utama **`Periksa & Sahkan`** (`manager-ak3-approval-1440.png`, `manager-ak3-approval-mobile-390.png`).
     - Validasi alasan pengembalian kosong memunculkan error inline `"Alasan pengembalian minimal 5 karakter."`.
     - **Return** mengembalikan status ke `REVISI_INSPECTOR`.
     - Setelah Inspector resubmit & Admin QC ulang → **Approve** memfinalisasi status menjadi **`MENUNGGU_DISTRIBUSI_ADMIN`** dengan snapshot DB terverifikasi:
       ```json
       {
         "status": "MENUNGGU_DISTRIBUSI_ADMIN",
         "ak3_approver_role": "PIMPINAN",
         "ak3_certificate_no": "SKP-MGR-S61-967494",
         "verification_code": "URD-52DE4FB62D",
         "ak3_approved_version": 2
       }
       ```

### B. 2 Bug Baru Ditemukan & Langsung Diperbaiki di Stage 6.1
| ID | Prioritas | File | Masalah & Root Cause | Perbaikan | Status |
|---|---|---|---|---|---|
| `UIUX-31` | **P0** | `VerificationPage.jsx`, `router.jsx`, `Badge.jsx`, `ClientPortalPage.jsx` | `VerificationPage` memanggil endpoint lama `/public/verify/:code` (backend aktual: **`/api/v1/verify/:code`**) dan membaca shape response lama (`documentLabel`, `client.name`, `equipment`, `signatures`), serta tidak memiliki alias route `/verify/:code` dan badge `TERBIT_RESMI`/`FINAL_RESMI`. `ClientPortalPage` juga belum menghitung status 5-tahap di `doneCount` dan menampilkan enum `resultStatus` mentah. | Ubah endpoint ke `/verify/:code`, normalisasi field response backend aktual secara *backward-compatible*, tambah route `/verify/:code`, tambah label & tone `success` untuk `TERBIT_RESMI`/`FINAL_RESMI` di `Badge.jsx`, perbarui `doneCount` & `CONCLUSION_LABELS` di `ClientPortalPage.jsx`. | **FIXED & PASS (Live + Auto)** |
| `UIUX-32` | **P1** | `LhppPage.jsx`, `LhppTable.jsx`, `LhppDetailModal.jsx` | Manager/Inspector yang ditunjuk sebagai pengesah AK3 (`specialist_ak3_id === user.id`) hanya melihat tombol sekunder **`Detail`** (tanpa filter **`Antrean Pengesahan AK3`**) di daftar LHPP. Selain itu alert berkas kosong di `LhppDetailModal.jsx:572` kurang `dark:text-rose-400`. | Teruskan `currentUserId` ke `LhppTable` (mobile & desktop), tampilkan CTA primer **`Periksa & Sahkan`** khusus bila `MENUNGGU_PENGESAHAN_AK3 && specialist_ak3_id === currentUserId`, tambah filter cepat **`Antrean Pengesahan AK3`** hanya bagi pengesah yang memiliki tugas aktif, dan perbaiki kontras dark mode alert. | **FIXED & PASS (Live + Auto)** |

---

## 2. Celah yang Secara Jujur Tetap `NOT TESTED`
1. **Kamera & galeri perangkat fisik Android/iOS (`capture="environment"`)** — tidak ada perangkat fisik terpasang pada environment pengujian. Upload file programatik berhasil di desktop Chrome.
2. **Perangkat HP/tablet fisik** (safe area notch, keyboard virtual native, gestur sentuh OS nyata).
3. **Pengiriman eksternal nyata** WhatsApp / WABA / Email SMTP.
4. **Paritas PostgreSQL 16 produksi** (lokal menggunakan PostgreSQL 18.3).
5. **Submit akhir nomor resi di UI `UpdateDistributionModal`** — modal terbuka di `390px` (`overflowX=0`) dan **validasi resi kosong terbukti bekerja**, namun pengisian otomatis input resi oleh skrip `stage6_1_dist_capture.mjs` tidak cocok dengan placeholder (`"Contoh: JNE-0291823901 atau Surat..."`), sehingga simpan `DIKIRIM` belum tersubmit via UI.

---

## 3. Bukti Screenshot Nyata (`docs/debugging/stage6-1-evidence/`)

| Kategori Diminta | Screenshot | Viewport / Tema |
|---|---|---|
| Dashboard Marketing | [marketing-dashboard-1440.png](stage6-evidence/after/marketing-dashboard-1440.png) *(Stage 6)* | `1440×900` Light |
| Dashboard Inspector | [inspector-dashboard-320.png](stage6-evidence/after/inspector-dashboard-320.png) *(Stage 6)* | `320×720` Light |
| Dashboard Admin Kantor | [admin-kantor-dashboard-1440.png](stage6-1-evidence/admin-kantor-dashboard-1440.png) | `1440×900` Light |
| Dashboard Manager | [manager-dashboard-1440.png](stage6-evidence/after/manager-dashboard-1440.png) *(Stage 6)* | `1440×900` Light |
| Form Booking | [marketing-booking-form-1440.png](stage6-1-evidence/marketing-booking-form-1440.png) | `1440×900` Light |
| Form Inspector (Step 1 Data Umum) | [inspector-form-390.png](stage6-1-evidence/inspector-form-390.png) · [inspector-form-1440.png](stage6-1-evidence/inspector-form-1440.png) | `390×844` & `1440×900` |
| Dokumentasi LHPP (Light & Dark) | [inspector-docs-390.png](stage6-1-evidence/inspector-docs-390.png) · [inspector-docs-dark-390.png](stage6-1-evidence/inspector-docs-dark-390.png) | `390×844` Light & Dark |
| Pratinjau Word LHPP (`.docx`) | [inspector-docx-preview-1440.png](stage6-1-evidence/inspector-docx-preview-1440.png) | `1440×900` Light |
| Pratinjau PDF BAP | [inspector-bap-pdf-preview-1440.png](stage6-1-evidence/inspector-bap-pdf-preview-1440.png) | `1440×900` Light |
| QC Admin Kantor | [admin-qc-lhpp-1440.png](stage6-1-evidence/admin-qc-lhpp-1440.png) | `1440×900` Light |
| Manager TANPA SKP (Read-Only) | [manager-no-skp-lhpp-1440.png](stage6-1-evidence/manager-no-skp-lhpp-1440.png) | `1440×900` Light |
| Pengesahan AK3 (Manager WITH SKP) | [manager-ak3-approval-1440.png](stage6-1-evidence/manager-ak3-approval-1440.png) · [manager-ak3-approval-mobile-390.png](stage6-1-evidence/manager-ak3-approval-mobile-390.png) | `1440×900` & `390×844` |
| Distribusi Dokumen & Modal | [admin-distributions-populated-1440.png](stage6-1-evidence/admin-distributions-populated-1440.png) · [admin-distributions-modal-390.png](stage6-1-evidence/admin-distributions-modal-390.png) | `1440×900` & `390×844` |
| Pengaturan Super Admin (Light & Dark) | [superadmin-settings-light-1440.png](stage6-1-evidence/superadmin-settings-light-1440.png) · [superadmin-settings-dark-1440.png](stage6-1-evidence/superadmin-settings-dark-1440.png) | `1440×900` Light & Dark |
| Portal Klien (Light & Dark) | [public-portal-1440.png](stage6-1-evidence/public-portal-1440.png) · [public-portal-dark-390.png](stage6-1-evidence/public-portal-dark-390.png) | `1440×900` & `390×844` Dark |
| Verifikasi Publik LHPP & BAP | [public-verify-lhpp-1440.png](stage6-1-evidence/public-verify-lhpp-1440.png) · [public-verify-bap-390.png](stage6-1-evidence/public-verify-bap-390.png) | `1440×900` & `390×844` |

*(Catatan: pada `superadmin-settings-light/dark-1440.png`, data konfigurasi `urd_dev` saat ini untuk pola `BAP`, `LHPP`, dan `SUKET` belum mengandung `{COUNTER}` — sehingga validasi Stage 6 secara tepat menyorot merah dan menonaktifkan tombol `"Simpan Format Nomor Dokumen"`.)*

---

## 4. Hasil Interaksi, Business Flow & Cleanup DB

- **Hasil skrip E2E utama (`stage6_1_e2e_gap_closure.mjs`):** **29/31 assertion lulus langsung**; 2 assertion skrip yang tercatat `FAIL` disebabkan oleh:
  1. Assertion mengharapkan `ak3_approver_role === 'MANAGER'`, padahal nilai kanonik DB yang tersimpan benar adalah **`'PIMPINAN'`** (beserta `status='MENUNGGU_DISTRIBUSI_ADMIN'`, `ak3_certificate_no='SKP-MGR-S61-967494'`, `ak3_approved_version=2`, `verification_code='URD-52DE4FB62D'`).
  2. Selector step 7 mencari teks lama sebelum diperbaiki pada `stage6_1_dist_capture.mjs` (yang kemudian berhasil membuka 4 baris distribusi QA, klik `Catat Pengiriman`, memvalidasi resi kosong `KURIR_FISIK`, dan memverifikasi `overflowX=0` di `390px`).
- **Page errors / HTTP >= 400 tak terduga:** **`0` / `0`**.
- **Cleanup PostgreSQL (`urd_dev`):**
  - Seluruh **14 akun sementara `qa.%.s61.%@upayariksadaya.com`** dari percobaan skrip telah dinonaktifkan & diarsipkan (`is_active = false`, `archived_at` terisi).
  - **`activeQaUsers: 0`**, **`activeQaTokens: 0`**.
  - Tidak ada data klien atau operasional nyata yang diubah atau dihapus.

---

## 5. Hasil Regression Test

| Pengujian | Hasil | Status |
|---|---|---|
| `npm run test:frontend` | **31/31 file, 123/123 test** (`0` uncaught error; `Stage6UiUxRemediation.test.jsx` **8/8 PASS**) | **PASS** |
| `npm run test:backend` | **35/35 file, 352/352 test** (`97.85s`) | **PASS** |
| `npm run lint` | **0 error, 0 warning** | **PASS** |
| `npm run build` | **PASS** (`25.46s`, `4813 modules`) | **PASS** |

---

## 6. Risiko Terbuka
1. Uji perangkat fisik Android/iOS (kamera asli, galeri, safe area, Safari iOS popup `ShareBapModal`).
2. Pola nomor dokumen `BAP`, `LHPP`, `SUKET` di `urd_dev` belum mengandung `{COUNTER}` (perlu diperiksa/disesuaikan Super Admin di Staging/produksi).
3. Verifikasi end-to-end pengiriman WhatsApp/SMTP eksternal nyata dan paritas PostgreSQL 16 produksi.
4. Uji submit akhir resi `KURIR_FISIK` di `UpdateDistributionModal` via UI pada Staging/UAT.
