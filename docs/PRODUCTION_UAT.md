# Berita Acara Pengujian Penerimaan Pengguna (Production UAT) — URD

Dokumen ini merangkum skenario UAT produksi untuk seluruh 5 peran operasional PT Upaya Riksa Daya. **Tidak ada tanda tangan atau persetujuan pengguna manusia yang dibuat-buat pada dokumen ini.**

---

## 1. Matriks Skenario UAT Per Peran

| ID UAT | Peran | Skenario Operasional Nyata | Hasil Uji Otomatis / Lokal | Status Uji Manusia di Staging | Bukti Teknis Terkait |
|---|---|---|---|---|---|
| **UAT-MKT-01** | **Marketing** | Membuat PO multi-unit (beda jenis alat & jadwal), verifikasi parent PO progres `0/N`, ubah info komersial tanpa merusak snapshot teknis | **PASS** (API E2E) | **NOT TESTED** | `marketing-workflow.test.js`, `marketing-order-multiunit.test.js` |
| **UAT-ADM-01** | **Admin Kantor** | Verifikasi PO masuk, menugaskan Inspector, memantau konflik jadwal | **PASS** (API E2E) | **NOT TESTED** | `admin-kantor-v2-workflow.test.js` |
| **UAT-PIM-01** | **Manager / Pimpinan** | Menyetujui jadwal inspeksi & memantau progres operasional; memastikan Manager tidak memiliki tombol/akses finalisasi teknis LHPP | **PASS** (API + RBAC Negatif) | **NOT TESTED** | `inspection-activities-workflow.test.js`, `role-permission-negative.test.js` |
| **UAT-INS-01** | **Inspector / Ahli K3** | Membuka Form Lapangan 2 Tab (`DATA UMUM` & `DOKUMENTASI`), ubah Data Umum snapshot (PO asli tetap utuh), buat kategori dinamis, foto kamera/galeri, caption individual, simpan draf, tutup & lanjutkan | **PASS** (Lokal API/Web); **BLOCKED** (Hardware Kamera HP Fisik: `BLK-004`) | **NOT TESTED** | `lhpp-8chapter-workflow.test.js`, `qa-security-and-integrity.test.js` |
| **UAT-INS-02** | **Inspector / Ahli K3** | Proses BAP independen per unit (pratinjau, tanda tangan PIC & tanda tangan tersimpan Inspector, tanpa QR code tidak diinginkan), unduh LHPP `.docx` 8 bab, unggah hasil pengisian office BAB II–VII | **PASS** (DOCX XML + PDF + API) | **NOT TESTED** | `bap-sharing-and-inspector-signature.test.js`, `docx-template-filler.test.js` |
| **UAT-ADM-02** | **Admin Kantor** | Melihat & mengunduh LHPP unggahan Inspector (read-only), mengajukan revisi (`note >= 10 char`), menerima unggahan ulang dengan riwayat versi terjaga, finalisasi & distribusi, arsip Suket K3 | **PASS** (API E2E) | **NOT TESTED** | `document-ownership.test.js`, `independent-bap-and-lhpp-redesign.test.js` |
| **UAT-SYS-01** | **Super Admin (`ADMIN_SISTEM`)** | Kelola pengguna, kompetensi Ahli K3, templat `.docx` LHPP (`Opsi 1`), memantau `/api/v1/metrics` & `audit_logs`, verifikasi akses `/privacy` | **PASS** (API + Unit) | **NOT TESTED** | `super-admin-v2-workspace.test.js`, `production-hardening.test.js` |
| **UAT-NEG-01** | **Semua 5 Peran (Negatif & Batas Wewenang)** | Tolak akses lintas peran (`MARKETING` mengakses tanda tangan/`/metrics`, `PIMPINAN` finalisasi LHPP, `ADMIN` unggah LHPP, UUID tidak valid → `400`, file palsu → `400`, status ilegal ditolak `409`) | **PASS** (API + RBAC Negatif) | **NOT TESTED** | `role-permission-negative.test.js`, `qa-security-and-integrity.test.js`, `production-hardening.test.js` |

---

## 2. Lembar Pengesahan UAT Resmi PT Upaya Riksa Daya

> Bagian di bawah sengaja dibiarkan kosong untuk ditandatangani langsung oleh penguji resmi setelah UAT dilaksanakan pada server staging ber-HTTPS.

- **Lingkungan Uji:** _________________________ (URL Staging: _________________________)
- **Tanggal Pelaksanaan:** ___ / ___ / 2026

| Peran | Nama Lengkap Penguji | Hasil Uji | Catatan / Defek | Tanda Tangan & Tanggal |
|---|---|---|---|---|
| **Marketing** | _________________________ | ☐ PASS  ☐ FAIL | _________________________ | _____________ |
| **Admin Kantor** | _________________________ | ☐ PASS  ☐ FAIL | _________________________ | _____________ |
| **Inspector / Ahli K3** | _________________________ | ☐ PASS  ☐ FAIL | _________________________ | _____________ |
| **Manager / Pimpinan** | _________________________ | ☐ PASS  ☐ FAIL | _________________________ | _____________ |
| **Super Admin / IT** | _________________________ | ☐ PASS  ☐ FAIL | _________________________ | _____________ |

**Keputusan Komite Go-Live PT Upaya Riksa Daya:**  
☐ **GO FOR PRODUCTION**  |  ☐ **NO-GO (Tindak Lanjuti Catatan)**  
Nama & Jabatan Pimpinan Berwenang: _______________________________  
Tanda Tangan: _______________________________  Tanggal: ___ / ___ / 2026
