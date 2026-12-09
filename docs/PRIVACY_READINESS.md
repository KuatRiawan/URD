# Kesiapan Privasi & Pelindungan Data Pribadi (UU No. 27 Tahun 2022) — URD

Dokumen ini memetakan implementasi teknis privasi pada aplikasi URD terhadap kewajiban dasar Undang-Undang Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi (UU PDP), sekaligus menandai butir yang **wajib ditinjau dan disahkan oleh bagian Legal/Manajemen PT Upaya Riksa Daya**.

> **Catatan Kepatuhan:** Implementasi kontrol teknis di aplikasi **bukan** merupakan sertifikasi kepatuhan hukum formal. Keputusan hukum final berada pada tim Legal dan pimpinan PT Upaya Riksa Daya.

---

## 1. Inventaris Data Pribadi yang Diproses Sistem

| Kategori Subjek Data | Atribut Data Pribadi di Sistem | Tujuan Pemrosesan | Kontrol Akses Saat Ini |
|---|---|---|---|
| Karyawan / Pengguna Internal (`users`, `inspectors`) | Nama lengkap, email kerja, no. telepon, peran, SKP Ahli K3, foto avatar, gambar tanda tangan digital (`USER_SIGNATURE`) | Autentikasi, otorisasi peran, penugasan jadwal, pencantuman penandatangan resmi pada Surat Tugas, BAP, dan LHPP | Password di-hash (`bcryptjs`); tanda tangan & profil dibatasi hak akses endpoint; token refresh di-hash di DB |
| Kontak & PIC Klien (`clients`, `client_contacts`, `bap_documents`) | Nama PIC, email, no. HP/WhatsApp, tanda tangan PIC pada BAP, alamat lokasi kerja | Pelaksanaan layanan riksa uji K3, penandatanganan BAP lapangan, pengiriman notifikasi/pengingat berkala, akses Portal Klien | Dibatasi pada peran operasional berwenang (`MARKETING`, `ADMIN_KANTOR`, `INSPECTOR`, `PIMPINAN`, `ADMIN_SISTEM`); Portal Klien memakai token ter-hash berbatas waktu |
| Dokumentasi Lapangan & Log (`file_attachments`, `audit_logs`) | Foto lokasi/peralatan kerja (dapat memuat personel di latar), alamat IP, log aktivitas | Bukti teknis BAB VIII LHPP, ketelusuran audit perubahan, mitigasi penyalahgunaan | Unduhan berkas melewati validasi kepemilikan & penugasan server-side (`DEF-001` fixed); tidak diekspos lewat folder publik tanpa autentikasi |

---

## 2. Pemberitahuan Privasi di Aplikasi (`PrivacyNoticePage.jsx`)

- Rute publik: `/privacy` (`frontend/src/features/public/PrivacyNoticePage.jsx`).
- Tautan langsung tersedia pada:
  1. **Halaman Login (`LoginPage.jsx`)** — footer kartu desktop & footer mobile.
  2. **Portal Klien (`ClientPortalPage.jsx`)** — footer portal publik klien.
  3. **Pengaturan Akun (`ProfileTab.jsx`)** — panel status akun pengguna internal.
- **Tidak ada cookie-consent popup palsu:** Aplikasi hanya menggunakan cookie sesi esensial (`HttpOnly`) untuk autentikasi, bukan cookie pelacakan/iklan pihak ketiga.
- **Placeholder Legal Eksplisit:** Alamat kantor resmi, jabatan/nama Pejabat Pelindungan Data Pribadi (PPDP/DPO), email kontak privasi khusus, dan durasi tahun retensi dokumen hukum diberi penanda `[PERLU KONFIRMASI LEGAL URD: ...]` agar tidak mengarang data korporat yang belum terverifikasi.

---

## 3. SOP Retensi, Penghapusan / Anonimisasi & Insiden Kebocoran Data

### A. Retensi & Anonimisasi
- **Tidak menghapus arsip wajib K3 secara membabi buta:** Data pada BAP, LHPP final, Suket K3, dan `audit_logs` memiliki fungsi pembuktian hukum, kontrak, dan keselamatan K3 sehingga tidak dapat dihapus begitu saja selama masa retensi regulasi berlaku.
- **Pengakhiran Akun / Nonaktif:** Karyawan yang tidak lagi bertugas dinonaktifkan (`is_active = false`), refresh token dicabut, dan akses ke API diblokir tanpa memutus integritas riwayat dokumen K3 masa lalu.
- **Permintaan Subjek Data (Akses/Koreksi/Penghapusan):** Diajukan melalui kanal resmi perusahaan setelah verifikasi identitas pemohon, ditindaklanjuti oleh Admin Sistem dengan persetujuan pimpinan/legal, dan dicatat pada jejak audit.

### B. Prosedur Penanganan Dugaan Kebocoran Data Pribadi (Mengacu UU PDP Pasal 46 — Notifikasi <= 3 x 24 Jam)
1. **Deteksi & Isolasi (0–2 jam):** Blokir kredensial/token portal/sesi terdampak (`refresh_tokens`, `client_portal_tokens`), hentikan titik kebocoran, dan simpan log korelasi `X-Request-Id` serta `audit_logs`.
2. **Evaluasi Cakupan (2–12 jam):** Identifikasi kategori data pribadi, jumlah subjek terdampak, dan dampak keamanan.
3. **Pelaporan & Pemberitahuan (< 72 jam):** Siapkan laporan tertulis untuk manajemen/Legal PT Upaya Riksa Daya guna penyampaian pemberitahuan kepada subjek data pribadi dan lembaga pengawas pelindungan data pribadi sesuai tenggat 3 x 24 jam apabila diwajibkan oleh ketentuan UU PDP.
4. **Remediasi & Pencegahan Ulang:** Rotasi `JWT_SECRET`, kunci enkripsi backup, serta uji regresi kontrol akses.

---

## 4. Butir Menunggu Keputusan / Pengesahan Legal URD (`DECISION REQUIRED`)

1. Penetapan nama/jabatan dan alamat email resmi Pejabat/Penanggung Jawab Pelindungan Data Pribadi (PPDP/DPO) PT Upaya Riksa Daya.
2. Penetapan alamat kantor resmi yang tercantum pada Pemberitahuan Privasi `/privacy`.
3. Penetapan jadwal retensi dokumen hukum (mis. minimal tahun penyimpanan BAP, LHPP, foto lapangan, `audit_logs`, dan log pengingat klien) sesuai regulasi K3 Kementerian Ketenagakerjaan & kontrak klien.
4. Tinjauan akhir redaksional kontrak/adendum pemrosesan data dengan pihak penyedia SMTP dan WhatsApp Gateway.
