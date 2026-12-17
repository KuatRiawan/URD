# Panduan Pengguna & Alur Proses Lengkap — Aplikasi URD
**PT Upaya Riksa Daya (PJK3 Riksa Uji K3)** · Versi Sistem: `v1.0.0`

Dokumen ini menggambarkan **alur proses aktual yang berjalan di aplikasi saat ini** dari input PO hingga penerbitan Suket Disnaker, lengkap dengan peran, menu, tombol, dan aturan statusnya. Anda dapat menandai bagian mana saja yang ingin disederhanakan atau diubah.

---

## 1. Diagram Alur Proses End-to-End

```mermaid
flowchart TD
    A["1. Marketing\nInput Klien, Objek Alat & PO\n(1 PO bisa banyak unit & bidang)"] --> B["2. Admin Kantor\nVerifikasi PO, Buat Jadwal\n& Tugaskan Inspector + Cetak Surat Tugas"]
    B --> D["3. Inspector (HP / Offline-First)\nIsi Data Umum & Foto Dokumentasi\nLalu Submit Inspeksi"]
    B -. "Monitoring Lapangan\n(Read-Only)" .-> C["Manager / Pimpinan\nPantau Jadwal, Progres,\nBeban Kerja & Durasi"]

    D --> E1["4A. BAP (1 Unit = 1 BAP)\nTTD Inspector + TTD PIC Klien\n→ Otomatis FINAL / Finalisasi Inspector"]
    D --> E2["4B. Inspector Susun LHPP\nUnduh Word (.docx) → Isi Bab II–VII\n→ Unggah Word → Kirim ke Admin"]

    E2 --> F{"6. Admin Kantor\nReview Dokumen LHPP\n(MENUNGGU_REVIEW_ADMIN)"}
    F -- "Perlu Revisi" --> E2
    F -- "Lolos Review" --> G{"7. Ahli K3 Spesialis\n(SKP Aktif Sesuai Bidang)\n(MENUNGGU_PENGESAHAN_AK3)"}
    G -- "Kembalikan" --> E2
    G -- "Disahkan" --> H["8. Admin Kantor — Distribusi\n(MENUNGGU_DISTRIBUSI_ADMIN)\nCatat Kirim Klien & Kirim Dinas Terpisah\n+ Cetak BAST"]
    H --> I["9. Admin Kantor — Registri Suket\nDaftarkan Pengajuan Disnaker\n→ Update Progres → Input No. & Scan Suket"]
    I --> J["10. Selesai & Arsip\nUnit & PO Selesai Otomatis\n→ Masuk Pengingat Perpanjangan Suket"]
```

---

## 2. Pembagian Peran & Kewenangan (5 Role)

| Peran | Fokus Utama | Menu Utama di Aplikasi | Batasan Penting |
|---|---|---|---|
| **Marketing** | Komersial, Klien, PO | Dasbor Komersial, PO & Order Masuk, Data Klien & PIC, Basis Objek Uji K3, Pengingat Suket Klien, Monitoring LHPP & Sertifikat | Tidak bisa review/mengesahkan LHPP atau ubah penugasan teknis |
| **Admin Kantor** | Operasional, QC Dokumen, Distribusi & Disnaker | Dasbor Operasional, PO & Order Masuk, Jadwal & Penugasan K3, Dokumen LHPP (QC), Berita Acara (BAP), Distribusi & BAST, Registri Suket Disnaker | **Tidak bisa** mengesahkan LHPP langsung tanpa Ahli K3 Spesialis |
| **Inspector / Ahli K3** | Kerja Lapangan, BAP, Penyusunan LHPP *(+ Pengesahan LHPP jika punya SKP aktif sesuai bidang)* | Tugas Saya (Dasbor), Pemeriksaan Lapangan, Berita Acara (BAP), Dokumen LHPP, Kendala Lapangan | Hanya melihat tugas miliknya; hanya AK3 ber-SKP aktif yang bisa mengesahkan LHPP bidangnya |
| **Manager / Pimpinan** | Monitoring Lapangan (100% Read-Only) | Dasbor Monitoring Lapangan, Jadwal & Penugasan, Monitoring LHPP, Monitoring Sertifikat, Kendala Operasional | **Murni monitoring** — tidak ada tombol persetujuan jadwal, tidak review/mengesahkan LHPP, distribusi, atau Suket |
| **Super Admin (Admin Sistem)** | Konfigurasi, User, SKP, Template & Audit | Manajemen Pengguna & SKP, Pengaturan Sistem, Template LHPP, Jejak Audit, Backup | Mengelola lisensi SKP/sertifikat AK3 & template `.docx` resmi |

---

## 3. Panduan Langkah demi Langkah (Per Tahap)

### Tahap 0 — Persiapan Awal (Sekali di Awal)
1. **Admin Sistem** masuk ke **Manajemen Pengguna**:
   - Buat akun pengguna (username, email, ID Karyawan manual, role).
   - Untuk Inspector yang berwenang mengesahkan LHPP, tambahkan **SKP & Sertifikat AK3** (pilih bidang K3, nomor SKP, masa berlaku, unggah file lisensi).
2. **Admin Sistem** masuk ke **Pengaturan → Template LHPP**:
   - Unggah file `.docx` resmi URD per jenis alat (dengan placeholder `{pemilik}`, `{jenis_pesawat}`, `{dokumentasi_foto}`, `{ttd_inspector}`, dll.).
3. **Setiap Inspector & Manager** masuk ke **Pengaturan Akun → Profil**:
   - Simpan **Tanda Tangan Digital** (gores di layar atau unggah PNG) agar otomatis tertanam di BAP & LHPP.
   - *(Opsional tapi disarankan)* Aktifkan **Notifikasi Push HP** di menu **Notifikasi** agar tugas baru & revisi langsung muncul di HP.

---

### Tahap 1 — Input PO & Daftar Unit Alat (`MARKETING`)
1. Buka menu **PO & Order Masuk** → klik **Buat PO Baru**.
2. **Langkah 1 (Identitas PO):** Isi nomor PO, tanggal PO, dan jenis layanan.
3. **Langkah 2 (Klien & PIC):** Cari & pilih klien (atau tambah klien baru) beserta PIC penanggung jawab.
4. **Langkah 3 (Objek Uji K3):** Tambahkan 1 atau beberapa unit alat *(1 PO boleh berisi banyak unit dari bidang berbeda, mis. Forklift + Listrik + Bejana Tekan)*.
5. **Review & Simpan** (termasuk catatan jika ada).
- **Hasil:** Status PO menjadi `ORDER_BARU` dan muncul titik merah di menu **Admin Kantor**.

---

### Tahap 2 — Verifikasi PO, Jadwal & Penugasan (`ADMIN KANTOR`)
1. **Admin Kantor** buka **PO & Order Masuk** → klik detail PO → verifikasi kelengkapan PO.
2. Buka **Jadwal & Penugasan K3** (atau langsung dari detail PO):
   - Tentukan tanggal & jam pemeriksaan per unit/aktivitas *(jadwal langsung aktif tanpa perlu persetujuan Manager; tiap unit dalam 1 PO boleh punya jadwal berbeda)*.
   - Tugaskan **1 atau beberapa Inspector** *(penugasan lapangan tidak mewajibkan SKP spesialis; sistem otomatis memeriksa bentrok jadwal)*.
   - **Unduh / Pratinjau Surat Tugas** — penandatangan otomatis **GENERAL MANAGER** (diambil dari akun Manager aktif pertama) dan kolom jabatan tampil **`INSPECTOR`** (tanpa nomor SKP).
3. **Manager / Pimpinan** memantau jadwal, progres, dan beban kerja Inspector secara real-time (mode monitoring).
- **Hasil:** Inspector menerima notifikasi (in-app & push HP) dan tugas langsung muncul di dasbor Inspector.

---

### Tahap 3 — Pemeriksaan Lapangan di HP (`INSPECTOR`)
> Mendukung **Offline-First**: jika sinyal di pabrik/lapangan hilang, draf & foto tersimpan aman di IndexedDB perangkat dan otomatis tersinkronisasi saat sinyal kembali.

1. Login di HP → buka tugas pada **Dasbor / Inspeksi**.
2. **Tab 1 — Data Umum:**
   - Data otomatis terisi dari PO.
   - Inspector boleh melengkapi/mengoreksi data khusus LHPP (lokasi detail, tanggal pemeriksaan aktual, spesifikasi, dll.) **tanpa mengubah data master PO**.
   - **Penting:** Pastikan **Tanggal Pemeriksaan Aktual** terisi karena menjadi titik awal perhitungan durasi kerja Inspector.
3. **Tab 2 — Dokumentasi:**
   - Buat/ubah/urutkan kategori dokumentasi sesuai kebutuhan lapangan.
   - Ambil foto langsung dari **Kamera** atau pilih beberapa foto dari **Galeri** (otomatis dikompresi agar cepat di 4G).
   - Isi **keterangan (caption)** untuk setiap foto.
4. Klik **Simpan Draf** kapan saja, lalu klik **Kirim / Submit Inspeksi** jika pekerjaan lapangan selesai.

---

### Tahap 4 — Berita Acara Pemeriksaan / BAP (`INSPECTOR`)
> Aturan: **1 Unit Alat = 1 BAP** (otomatis dibuat dari data PO, tanpa tombol "Tambah BAP" manual, dan **tanpa QR Code**). BAP dapat diproses sebelum maupun sesudah inspeksi selesai.

1. Buka menu **Berita Acara (BAP)** → klik unit terkait.
2. **Tanda Tangan Inspector:** diambil otomatis dari Tanda Tangan Digital tersimpan di Profil Inspector.
3. **Tanda Tangan PIC Perusahaan:** kumpulkan tanda tangan PIC klien langsung di layar HP / modal BAP (atau bagikan ke PIC).
4. **Selesai Otomatis (`FINAL`):** begitu PIC menandatangani BAP (dan TTD Inspector, ruang lingkup, serta kesimpulan sudah lengkap), status BAP **otomatis menjadi `FINAL`**. Inspector juga dapat menekan tombol **Finalisasi BAP Sekarang** secara langsung.
5. BAP final dapat diunduh sebagai **PDF / DOCX** dan dibagikan ke klien.

---

### Tahap 5 — Penyusunan & Pengiriman LHPP (`INSPECTOR`)
Admin Sistem dapat menyiapkan layout resmi per bidang atau jenis alat di **Pengaturan → Template LHPP → Unggah Word**. Buat tabel, header, footer dan ruang tanda tangan di Word, lalu pasang placeholder di lokasi nilai harus muncul. Gunakan `{item_no}` untuk identitas unit, `{nomor_po}` untuk PO dan `{nomor_lhpp}` untuk nomor LHPP. Kolom teknis dapat diisi dari kunci data, misalnya `{teknis_tegangan_sistem}`. Foto dan tanda tangan memakai placeholder pada isi dokumen. Lampiran SKP yang ingin disertakan pada template khusus dapat ditempatkan langsung di Word. Periksa hasil melalui **Pratinjau** setelah unggah.

Setelah template Word aktif, unduhan draf Word menggunakan tata letak template tersebut. Untuk menghasilkan PDF dengan tata letak Word, ekspor berkas dari Word dan unggah PDF hasil ekspor ke LHPP sebelum pengesahan. Pemeriksaan nomor dan lampiran SKP aktual tetap dilakukan sebelum distribusi.

1. Buka menu **Dokumen LHPP** → pilih unit alat (status `DRAF`).
2. Klik **Unduh Draf LHPP (.docx)** — sistem otomatis menghasilkan dokumen Word **8 Bab**:
   - **Bab I:** Data Umum *(terisi otomatis)*
   - **Bab II–VII:** Tabel teknis sesuai template resmi *(siap diisi manual di Microsoft Word)*
   - **Bab VIII:** Dokumentasi foto 2 kolom + caption *(terisi otomatis)*
   - **Lampiran:** SKP contoh mengikuti bidang jika tersedia. Periksa dan ganti dengan SKP yang sesuai penugasan sebelum dokumen dipakai secara resmi.
3. Lengkapi **Bab II–VII** di Microsoft Word pada komputer/laptop.
4. Kembali ke detail LHPP → **Unggah File LHPP (.docx / .pdf)** yang sudah lengkap → klik **Kirim ke Admin**.
- **Hasil:** Status berubah menjadi `MENUNGGU_REVIEW_ADMIN`. **Perhitungan durasi pengerjaan Inspector berhenti** di sini.

---

### Tahap 6 — Review Admin Kantor (`ADMIN KANTOR`)
1. Buka **Dokumen LHPP** (filter **Menunggu Review Admin** — ada indikator titik merah).
2. Buka detail LHPP → klik **Pratinjau** atau **Unduh** untuk QC dokumen.
3. Pilih keputusan:
   - **Kembalikan untuk Revisi:** wajib isi catatan revisi → status menjadi `REVISI_INSPECTOR` → Inspector menerima notifikasi, memperbaiki, unggah versi baru, lalu kirim ulang *(versi lama tetap tersimpan sebagai histori)*.
   - **Setujui & Teruskan ke Ahli K3 Spesialis:** pilih **Ahli K3 Spesialis** yang memiliki **SKP aktif sesuai bidang alat** → status berubah menjadi `MENUNGGU_PENGESAHAN_AK3`.

---

### Tahap 7 — Pengesahan Ahli K3 Spesialis (`AHLI K3 SPESIALIS`)
1. Login menggunakan akun **Inspector/Ahli K3** yang ditunjuk (memiliki SKP aktif bidang terkait).
2. Buka **Dokumen LHPP** (filter **Menunggu Pengesahan AK3**).
3. Periksa dokumen hasil review Admin:
   - Jika perlu koreksi → klik **Kembalikan** beserta catatan.
   - Jika sudah sesuai standar K3 → klik **Sahkan LHPP**.
- **Hasil:**
  - Nomor resmi LHPP, hash SHA-256 berkas, dan kode verifikasi QR terbit otomatis.
  - Dokumen **terkunci permanen** (tidak bisa diubah/ditimpa).
  - Status berubah menjadi **`MENUNGGU_DISTRIBUSI_ADMIN`** dan kembali ke antrean **Admin Kantor**.
  - PO menjadi **Selesai** saat seluruh aktivitas aktif memiliki LHPP sah dan seluruh unit aktif memiliki BAP final. Antrean pengiriman tetap dipantau per tujuan.

---

### Tahap 8 — Distribusi Dokumen ke Klien & Dinas (`ADMIN KANTOR`)
1. Buka detail LHPP (status `MENUNGGU_DISTRIBUSI_ADMIN`) atau menu **Distribusi & BAST**.
   Cocokkan nomor di isi berkas dengan nomor pada registri sebelum pengiriman. Jika berbeda, minta pemeriksaan Admin dan AK3.
2. Catat pengiriman **secara terpisah** untuk masing-masing tujuan yang wajib:
   - **Pengiriman ke Klien:** input tanggal kirim aktual, nomor surat/resi, bukti kirim, dan perbarui status (`BELUM_DIKIRIM` → `DIKIRIM` → `DITERIMA`).
   - **Pengiriman ke Dinas (Disnaker):** input tanggal kirim aktual, nomor referensi, bukti kirim, dan perbarui status secara terpisah.
3. Cetak **BAST (Berita Acara Serah Terima)** dari detail PO / Distribusi jika diperlukan.
- **Status LHPP otomatis mengikuti progres:**
  - Baru salah satu terkirim → `DISTRIBUSI_PROSES`
  - Semua tujuan wajib selesai → `SELESAI_DISTRIBUSI`

---

### Tahap 9 — Pengajuan & Penerbitan Suket Disnaker (`ADMIN KANTOR`)
1. Buka menu **Registri Suket Disnaker** → klik **Daftarkan Pengajuan Suket**.
2. Pilih unit alat & LHPP yang sudah disahkan AK3, isi instansi tujuan (Disnaker) dan tanggal pengajuan.
3. Perbarui progres selama proses di instansi:
   `BERKAS_DISIAPKAN` → `DIAJUKAN` → `PROSES_DISNAKER` → *(jika ada koreksi: `PERLU_PERBAIKAN`)* → **`TERBIT`**.
   Gunakan penanda **Perlu Dicek** untuk pemeriksaan internal. Admin dapat menyelesaikan penanda itu selama status pengajuan tetap berjalan.
4. Saat Suket terbit: input **Nomor Suket**, **Tanggal Terbit**, **Masa Berlaku**, dan **Unggah Scan PDF Suket**.
- **Hasil:**
  - Masa berlaku Suket otomatis masuk ke menu **Pengingat Suket Klien** (H-30 / H-14 / H-7) dan dapat dilihat klien melalui **Portal Klien**.

---

## 4. Indikator Durasi & Monitoring SLA

| Indikator | Titik Mulai | Titik Selesai | Hijau (Normal) | Kuning (Perhatian) | Merah (Terlambat) |
|---|---|---|---|---|---|
| **Durasi LHPP (Pengerjaan Inspector)** | Tanggal pemeriksaan aktual (`Asia/Jakarta`) | Tanggal Inspector kirim LHPP ke Admin | 1–14 hari | 15–25 hari | > 25 hari |
| **Proses Terbit Suket / Sertifikat Disnaker** | Tanggal pengajuan / kirim berkas ke Disnaker (`Asia/Jakarta`) | Tanggal Suket terbit / diterima | 1–20 hari | 21–30 hari | > 30 hari |

> Jika tanggal pemeriksaan aktual belum diisi, status tampil **`BELUM_DIMULAI`** (tidak dihitung otomatis dari tanggal PO/jadwal).

---

## 5. Catatan Titik yang Saat Ini Terasa Panjang (Untuk Bahan Penyesuaian Anda)

> [!TIP]
> Berikut 4 titik gesekan yang bisa kita sederhanakan sesuai arahan Anda nanti:
> 1. **Terlalu banyak pindah halaman** untuk 1 unit (Inspeksi → BAP → LHPP → Distribusi → Registri Suket) tanpa tombol pintas *"Lanjut ke Tahap Berikutnya"*.
> 2. **BAP harus difinalisasi terpisah oleh Admin Kantor** meski Inspector & PIC sudah sama-sama tanda tangan di lapangan.
> 3. **Dua tempat pencatatan distribusi** (di dalam modal LHPP dan di menu Distribusi & BAST) yang berpotensi membingungkan operator.
> 4. **Pengajuan Suket Disnaker** mengharuskan Admin memilih ulang unit & LHPP secara manual di halaman terpisah setelah LHPP disahkan.

Silakan beri catatan pada tahap mana saja yang ingin Anda **ubah, gabungkan, atau sederhanakan**!
