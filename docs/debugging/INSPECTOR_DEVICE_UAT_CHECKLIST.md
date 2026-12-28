# Checklist UAT Perangkat Fisik Inspector (Android & iOS)

**Status Saat Ini:** `NOT TESTED` (Tidak ada perangkat fisik Android/iOS yang terhubung pada lingkungan pengujian Stage 6.2)

Gunakan checklist ini saat melaksanakan **Controlled Staging/UAT** pada perangkat fisik lapangan sebelum peluncuran produksi penuh.

## Prasyarat Perangkat & Lingkungan

- [ ] **Android:** Minimal 1 perangkat Android 12+ dengan Google Chrome terbaru (layar 360×800 s/d 412×915).
- [ ] **iOS:** Minimal 1 perangkat iPhone (iOS 16+) dengan Safari terbaru (layar 390×844 / 430×932, perangkat dengan notch / Dynamic Island & home indicator).
- [ ] **Akun Uji:** Gunakan akun QA Inspector sintetis pada lingkungan **Staging** (jangan gunakan data klien produksi).
- [ ] **Koneksi:** Uji pada Wi-Fi stabil, jaringan 4G lemah/intermiten, dan transisi Offline → Online.

---

## 1. Kamera & Galeri

| No | Skenario Pengujian | Android Chrome | iOS Safari | Kriteria Lulus |
|---|---|---|---|---|
| 1.1 | Tekan **Ambil Foto** pada tab Dokumentasi LHPP | `NOT TESTED` | `NOT TESTED` | Aplikasi kamera bawaan terbuka langsung (kamera belakang `capture="environment"`), bukan pemilih file kosong |
| 1.2 | Ambil foto dalam orientasi **Portrait** lalu **Landscape** | `NOT TESTED` | `NOT TESTED` | Hasil pratinjau dan file tersimpan tegak lurus sesuai orientasi EXIF (tidak terputar 90°/180°/270°; terverifikasi `imageOrientation: 'from-image'` di `frontend/src/lib/utils/image.js`) |
| 1.3 | Tekan **Pilih dari galeri** dan pilih ≥ 5 foto sekaligus | `NOT TESTED` | `NOT TESTED` | Semua 5 foto masuk antrean unggah, indikator progres tampil per file, tidak ada duplikasi atau foto hilang |
| 1.4 | Uji foto iPhone berformat **HEIC / JPEG resolusi tinggi (> 5 MB)** | `NOT TESTED` | `NOT TESTED` | Foto terkompresi/terkonversi aman ke JPEG (`maxDimension = 1400`, `quality = 0.78`) tanpa error upload atau crash memori browser |
| 1.5 | Ganti foto yang sudah diunggah (**Replace Photo**) | `NOT TESTED` | `NOT TESTED` | Foto lama terganti secara atomik di server, caption dan urutan tetap terjaga |
| 1.6 | Hapus foto dan buat/ubah/urutkan kategori dokumentasi | `NOT TESTED` | `NOT TESTED` | Perubahan tersimpan permanen di PostgreSQL setelah halaman di-refresh |

## 2. Caption, Antrean Jaringan & Offline

| No | Skenario Pengujian | Android Chrome | iOS Safari | Kriteria Lulus |
|---|---|---|---|---|
| 2.1 | Ketik caption foto lalu langsung tekan **Kirim LHPP** tanpa menunggu blur | `NOT TESTED` | `NOT TESTED` | `flushPendingCaptions()` menyimpan caption terakhir sebelum submit LHPP |
| 2.2 | Matikan data seluler / mode pesawat → ambil/tambah foto & ubah caption | `NOT TESTED` | `NOT TESTED` | Status offline terdeteksi jelas; tidak muncul notifikasi sukses palsu |
| 2.3 | Aktifkan kembali koneksi → tekan retry unggahan yang gagal | `NOT TESTED` | `NOT TESTED` | Foto yang tertunda berhasil diunggah tanpa duplikasi (`upload_id` idempoten) |

## 3. Pratinjau, Safe Area & Keyboard Virtual

| No | Skenario Pengujian | Android Chrome | iOS Safari | Kriteria Lulus |
|---|---|---|---|---|
| 3.1 | Buka pratinjau foto ukuran penuh (lightbox modal) | `NOT TESTED` | `NOT TESTED` | Foto tidak terpotong (`max-h-[65dvh]`), tombol tutup mudah dijangkau ibu jari |
| 3.2 | Periksa area atas (notch/Dynamic Island) & bawah (home indicator / navigation bar) | `NOT TESTED` | `NOT TESTED` | Bottom nav (`env(safe-area-inset-bottom)`) dan footer modal tidak tertutup home indicator atau gesture bar |
| 3.3 | Buka keyboard virtual pada input **Data Umum LHPP**, **Caption**, dan **Catatan BAP** | `NOT TESTED` | `NOT TESTED` | Input aktif tetap terlihat (scroll otomatis), tombol Simpan/Kirim tetap dapat dijangkau setelah keyboard ditutup |
| 3.4 | Rotasi layar perangkat dari portrait ke landscape saat modal terbuka | `NOT TESTED` | `NOT TESTED` | Tidak ada horizontal overflow, konten modal tetap dapat digulir |

## 4. Tanda Tangan, BAP & Pengiriman LHPP

| No | Skenario Pengujian | Android Chrome | iOS Safari | Kriteria Lulus |
|---|---|---|---|---|
| 4.1 | Gambar tanda tangan Inspector dengan jari di menu Pengaturan | `NOT TESTED` | `NOT TESTED` | Goresan halus tanpa scroll halaman yang mengganggu, tersimpan dan otomatis muncul di BAP & LHPP |
| 4.2 | Gambar tanda tangan PIC perusahaan di BAP pada layar sentuh | `NOT TESTED` | `NOT TESTED` | Tersimpan terpisah dari tanda tangan Inspector (tidak tertukar) |
| 4.3 | Buka **Preview PDF BAP**, **Unduh**, dan **Bagikan BAP** | `NOT TESTED` | `NOT TESTED` | PDF/DOCX terbaca jelas, tidak memuat QR Code, nomor BAP sesuai aturan, Share Sheet native bekerja (iOS/Android) |
| 4.4 | Kirim LHPP ke Admin Kantor dari perangkat HP | `NOT TESTED` | `NOT TESTED` | Status berubah ke `MENUNGGU_ADMIN` (atau `MENUNGGU_QC_ADMIN`), double-tap tidak mengirim ganda |

---

## Catatan Eksekusi UAT (Diisi Tim Lapangan)

- **Tanggal Uji:** ___________________
- **Perangkat Android (Model / OS / Chrome):** ___________________
- **Perangkat iOS (Model / OS / Safari):** ___________________
- **Nama Penguji (Inspector QA):** ___________________
- **Temuan / Screenshot Lampiran:** ___________________
- **Keputusan:** `PASS` / `FAIL` / `PERLU PERBAIKAN`
