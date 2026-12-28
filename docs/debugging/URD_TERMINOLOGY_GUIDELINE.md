# Pedoman Istilah Baku & Penulisan Antarmuka URD

Dokumen ini menjadi acuan penulisan seluruh teks antarmuka (UI) pada aplikasi operasional PT Upaya Riksa Daya (**URD**). Tujuannya agar seluruh modul terbaca profesional, ringkas, konsisten, natural dalam bahasa Indonesia, dan bebas dari istilah teknis pengembang maupun frasa generik yang bertele-tele.

---

## 1. Prinsip Penulisan

1. **Bahasa Indonesia profesional dan natural** — hindari kalimat kaku, terlalu panjang, atau campuran Inggris–Indonesia yang tidak perlu.
2. **Ringkas dan berorientasi tugas** — langsung sebutkan informasi atau tindakan yang dibutuhkan pengguna tanpa paragraf pengantar berulang.
3. **Bebas istilah teknis pengembang** — pengguna operasional tidak perlu melihat istilah seperti `RBAC`, `HTTP 500`, `port 4000`, `IndexedDB`, `SHA-256`, `Copy-on-Write`, `immutable`, `payload`, `endpoint`, atau kode enum mentah (`ORDER_BARU`, `MENUNGGU_REVIEW_ADMIN`, `DIUSULKAN`, `AUTO`).
4. **Satu konsep, satu istilah** — gunakan istilah yang sama di seluruh peran (Marketing, Inspector, Admin Kantor, Ahli K3 Spesialis, Pimpinan / Manager, dan Admin Sistem).
5. **Tampilkan hanya bantuan yang benar-benar berguna** — hilangkan teks bantuan yang hanya mengulang label tombol atau judul halaman.
6. **Pisahkan label antarmuka dari format dokumen resmi** — penyesuaian nama bagian pada UI tidak mengubah format resmi dokumen keluaran (DOCX/PDF) seperti LHPP, BAP, dan Suket.

---

## 2. Standar Penamaan Bagian LHPP (UI vs Dokumen Resmi)

Pada seluruh antarmuka **Inspector**, **Pemeriksaan Admin (QC)**, **Pengesahan Ahli K3**, **pratinjau**, dan **pemantauan LHPP**, gunakan nama bagian sebagai label utama (jangan hanya menampilkan nomor `BAB 1`–`BAB 8` atau `BAB I`–`BAB VIII`).

| Nomor pada Dokumen Resmi (DOCX/PDF — **tetap**) | Label Baku pada Antarmuka UI (**wajib**) |
|---|---|
| BAB I | **Data Umum** |
| BAB II | **Data Teknis** |
| BAB III | **Pemeriksaan Visual dan Fungsi** |
| BAB IV | **Pemeriksaan dengan Mesin Hidup** |
| BAB V | **Pengujian** |
| BAB VI | **Kesimpulan** |
| BAB VII | **Syarat-Syarat** |
| BAB VIII | **Dokumentasi Pemeriksaan** |

> **Aturan pelestarian dokumen resmi:** Penomoran `BAB I` sampai `BAB VIII` tetap dipertahankan di dalam template dan berkas LHPP resmi (`.docx`/`.pdf`). Jangan mengubah struktur maupun isi dokumen resmi.

---

## 3. Glosarium Istilah Bisnis Baku

| Konsep | Istilah Baku UI | Hindari / Konteks Penggunaan |
|---|---|---|
| Entitas pekerjaan masuk | **Booking** (`Booking Baru`, `Total Booking`, `Status Booking`, `No. Booking`, `Booking Perpanjangan`) | Jangan pakai `Order`, `Order Baru`, `Total Order`, `Status Order`, `modul Order`, atau `Repeat Order` (gunakan `Perpanjangan`). |
| Dokumen sumber dari klien | **PO/SPK** (`Nomor PO/SPK`, `Dari PO/SPK`, `Non PO`) | Jangan menyamakan `No. Booking` (`order_no`) dengan `PO/SPK` (`po_number`). |
| Proses mengatur waktu | **Penjadwalan** (`Atur Jadwal`, `Penjadwalan & Penugasan`) | Gunakan `Jadwal Pemeriksaan` untuk jadwal yang sudah ditetapkan; hindari `Kalender Jadwal Inspeksi` (pleonasme) dan `Jadwal aktivitas`. |
| Jadwal & tampilan kalender | **Jadwal Pemeriksaan** / **Kalender Pemeriksaan** | Seragam di seluruh peran. |
| Pelaksana lapangan | **Inspector** (`Tugaskan Inspector`, `Penugasan Inspector`, `Atur Inspector`, `Revisi Inspector`) | Jangan menyebut `Petugas` atau `Ahli K3 / Inspector` untuk penugasan lapangan murni. |
| Pemegang SKP & pengesah LHPP | **Ahli K3** / **Ahli K3 Spesialis** (`Pengesahan Ahli K3`, `SKP & Lisensi Ahli K3`, `Menunggu Pengesahan Ahli K3`) | Bedakan tegas dari penugasan lapangan; kompetensi AK3 adalah kewenangan berbasis SKP yang dapat dimiliki akun Inspector maupun Manager. |
| Pengembalian dokumen | **Revisi** (`Revisi Inspector`, `Perlu Revisi`, `Catatan Revisi`, `Riwayat Revisi`) | Gunakan **Perbaikan** hanya untuk tindakan memperbaiki berkas (`Kembalikan untuk Perbaikan`, `Perlu Perbaikan Berkas`). Hindari gabungan `Perlu Perbaikan / Revisi`. |
| Tanda tangan pengesahan LHPP | **Pengesahan** (`Pengesahan Ahli K3`, `Sahkan LHPP`) | Gunakan **Persetujuan** khusus untuk keputusan jadwal/administratif (`Persetujuan Jadwal`, `Menunggu Persetujuan Pimpinan`). Hindari `Approval`. |
| Modul & tahap penyampaian dokumen | **Distribusi** (`Distribusi & BAST Klien`, `Menunggu Distribusi Admin`, `Distribusi Selesai`) | Gunakan **Pengiriman** untuk aksi, status, tanggal, media, dan riwayat kirim (`Catat Pengiriman`, `Dalam Pengiriman`, `Tanggal Pengiriman`, `Media Pengiriman`, `Riwayat Pengiriman`). Ganti `Target` dengan `Tujuan`. |
| Status kunci internal vs terbit | **Final** (terkunci internal: `BAP Final`, `LHPP Final`, `Finalisasi & Kunci BAP`) | Gunakan **Terbit** untuk dokumen yang telah diterbitkan (`Suket Terbit`, `LHPP Terbit`). Hindari akhiran teknis seperti `FINAL (TERKUNCI)` atau `Terkunci (SHA-256)`. |
| Proses keluar dari akun | **Keluar** | Ganti `Keluar Sesi`, `Keluar dari Akun`, `Keluar dari Sistem` (khusus judul dialog konfirmasi: `Keluar dari Sistem?`). |
| Hirarki katalog alat | **Bidang Riksa Uji → Jenis Alat → Nama Alat** | Hindari variasi `Kelompok Alat` atau `Jenis Unit` pada manajemen master alat. |

---

## 4. Istilah yang Dipertahankan vs yang Diganti

### Dipertahankan (akrab di operasional URD)
`Booking`, `PO/SPK`, `Inspector`, `Marketing`, `Admin`, `Pimpinan / Manager`, `LHPP`, `BAP`, `BAST`, `Suket`, `SKP`, `PIC`, `K3`, `Online`, `Offline`, `PDF`, `DOCX`, `CSV`, `Email`, `WhatsApp`, `QR`, `QC` (secukupnya bila konteksnya QC Admin).

### Diganti ke Bahasa Indonesia Profesional

| Hindari | Gunakan |
|---|---|
| `Review` / `Reviewer` | `Tinjauan` / `Pemeriksaan` / `Pemeriksa` |
| `Monitoring` | `Pemantauan` (atau judul ringkas langsung seperti `Riwayat Pengujian K3`, `Kendala Operasional`) |
| `Form` | `Formulir` |
| `File` | `Berkas` |
| `Print` | `Cetak` |
| `Scan` (dokumen) | `Berkas` |
| `Reset` | `Atur Ulang` |
| `Edit` | `Ubah` |
| `Timeline` | `Riwayat Tahapan` / `Riwayat` |
| `Follow-Up` / `Renewal` | `Tindak Lanjut` / `Perpanjangan` |
| `Reminder` | `Pengingat` |
| `Pipeline` | `Alur` / `Prospek` |
| `Site` | `Lokasi` / `Lokasi Pemeriksaan` |
| `Workspace` / `Dossier` | `Detail` / `Ruang Kerja` |
| `Login` / `Username` | `Masuk` / `Nama Pengguna` |
| `Clipboard` | *(hilangkan, cukup: `berhasil disalin`)* |
| `Browser` | `Peramban` |
| `Placeholder` | `Penanda Isian` |
| `Auto-generate` / `Autosave` | `Nomor otomatis` / `Simpan otomatis` |
| `Merender` | `Memuat` / `Menampilkan` |
| `Gateway` / `Engine` | `Integrasi` / *(hapus)* |
| `Token` (di UI klien) | `Tautan Akses` / `Kode Akses` |
| `RBAC` | `Hak Akses` / `Peran & Hak Akses` |
| `Snapshot` / `SQL dump` / `Runbook` | `Cadangan` / `Berkas SQL` / `Panduan Pemulihan` |
| `Copy-on-Write` / `Immutable` / `Changelog` | *(hapus)* / `Riwayat Versi` / `Catatan Perubahan` |
| `IndexedDB` / `URD Field-First` | `Penyimpanan Lokal` |

---

## 5. Ejaan, Kapitalisasi, dan Format

- **Ejaan baku (EYD):**
  - `s/d` → `s.d.`
  - `Merk` / `Brand` → `Merek`
  - `Ijin` → `Izin`
  - `Standard` → `Standar`
  - `Kemenaker RI` → `Kemnaker RI`
  - `Rata2` → `Rata-rata`
  - `mnt` → `menit`, `hr` → `hari` (utamakan bentuk penuh; kecuali label filter sangat sempit seperti `7 Hr`, `30 Hr`, `90 Hr`, `1 Thn`)
  - `tgl` → `tanggal`, `Telp:` / `Tel:` → `Telepon:`
  - `Mis:` / `Misal:` → `Contoh:`
  - `Nomor NPWP` → `NPWP`
  - `S/N:` → `SN:`
- **Kapitalisasi:**
  - *Title Case* untuk judul halaman, judul modal, label tab, header kolom tabel, dan teks tombol (`Daftar Objek Uji K3`, `Simpan Perubahan`, `Belum Diperiksa`).
  - *Sentence case* untuk subjudul, deskripsi, pesan validasi, toast, empty state, dan teks bantuan (`Data belum tersedia atau tidak sesuai dengan pencarian.`).
  - Hindari *ALL CAPS* kecuali singkatan resmi (`K3`, `BAP`, `LHPP`, `BAST`, `SKP`, `PO`, `SPK`, `PIC`, `PDF`, `DOCX`, `CSV`, `QR`, `QC`, `WIB`, `NPWP`, `PAA`, dll.).
- **Placeholder `select`:** gunakan `Pilih klien`, `Pilih jenis alat`, tanpa tanda `-- ... --`.
- **Enum dari backend:** selalu petakan kode seperti `DRAF`, `FINAL`, `TERBIT`, `MENUNGGU_REVIEW_ADMIN`, `DIUSULKAN`, `KURIR`, `AUTO`, atau `ADMIN_KANTOR` ke label Indonesia sebelum ditampilkan.

---

## 6. Pola Microcopy Standar

- **Judul & subjudul halaman:** 2–5 kata untuk judul; maksimal 1 kalimat ringkas (tanpa mengulang judul) untuk subjudul.
- **Tombol aksi:** kata kerja jelas + objek seperlunya (`Simpan Perubahan`, `Cetak / Unduh LHPP`, `Kirim ke Klien`, `Teruskan ke Ahli K3`).
- **Pesan sukses (toast):** ringkas dan faktual (`Status pengiriman diperbarui menjadi Diterima.`, `Data Suket K3 berhasil diperbarui.`).
- **Pesan error:** jelaskan apa yang gagal dan tindakan pemulihan tanpa kode teknis server (`Tidak dapat terhubung ke server. Periksa koneksi internet Anda lalu coba lagi.`, `Terjadi gangguan pada server. Coba lagi beberapa saat atau hubungi Admin Sistem.`).
- **Loading state:** `Memuat <objek>...` (`Memuat dasbor...`, `Memuat daftar Booking...`).
- **Empty state:** judul pendek (`Belum ada data klien`) + 1 kalimat panduan singkat (`Data belum tersedia atau tidak sesuai dengan pencarian.`).
- **Konfirmasi aksi berisiko:** sebutkan dampak secara jelas dan beri tombol aksi spesifik (`Ya, Keluar`, `Ya, Ubah Peran`, `Batalkan Booking`).

## 7. Penerapan lintas peran

- Bedakan nomor Booking internal dan nomor PO/SPK dari klien. Jika keduanya tersedia, beri label masing-masing. Jangan mengubah nomor untuk memperbaiki label.
- Marketing mengatur jadwal dan penugasan. Inspector mengirim LHPP. Admin memeriksa kelengkapan dan meneruskan laporan ke Ahli K3 Spesialis. Pengesahan teknis memerlukan kompetensi aktif sesuai bidang serta penugasan pada LHPP tersebut. Jabatan pengguna saja tidak menentukan hak pengesahan.
- Gunakan **Kembalikan ke Inspector** untuk tindakan, **Revisi** untuk status, dan **catatan revisi** untuk instruksi. Pertahankan **Persetujuan** pada tindakan lain yang memang berupa persetujuan.
- Bedakan pengajuan ke Disnaker, penerbitan Suket, dan distribusi paket ke klien. **Dikirim** belum berarti **Diterima**. **Final** belum berarti **Terbit**.
- Tulis rentang waktu seperti **7 hari** dan **1 tahun**. Pertahankan nilai filter internal. Gunakan **Hapus Filter** untuk mengembalikan pencarian ke kondisi awal.
- Nama bagian yang panjang boleh turun baris. Nama pengguna, nomor SKP, dan bidang harus bisa dibaca utuh pada rincian pilihan pengesah. Jangan menampilkan tanggal atau status aktif rekaan saat tanggal tidak tersedia.
- Untuk kesalahan, jelaskan tindakan yang gagal dan cara mencoba kembali bila aman. Jangan menampilkan pesan data kosong sebagai bukti tidak adanya data ketika permintaan gagal.
- Uji nama aksesibel serta perilaku kontrol setelah teks berubah. Jangan mengubah ID, nama kolom, nilai status, penanda templat, atau tag pemetaan foto untuk memperbaiki teks.
