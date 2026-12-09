# Hasil Pengujian Perangkat HP Fisik (Android & iOS) — URD

**Status Eksekusi (`BLK-004`):** **BLOCKED — NOT TESTED ON PHYSICAL HARDWARE**  
**Penyebab Blokir:** Tidak ada perangkat Android fisik maupun iPhone fisik yang terhubung untuk menjalankan skenario kamera & jaringan lapangan nyata terhadap URL HTTPS staging (`BLK-001` juga masih terbuka).  
*(Sesuai aturan kejujuran verifikasi, emulasi desktop browser **tidak** dihitung sebagai bukti uji perangkat HP fisik.)*

---

## Matriks Protokol Uji Lapangan Wajib (Siap Dieksekusi di Staging HTTPS)

| ID | Platform Target | Skenario Uji | Status | Bukti / Catatan |
|---|---|---|---|---|
| MOB-01 | Android Chrome & iOS Safari | Login & buka penugasan inspeksi aktif | **BLOCKED (`BLK-001`, `BLK-004`)** | Menunggu server HTTPS staging & unit HP fisik |
| MOB-02 | Android Chrome & iOS Safari | Tab `DATA UMUM`: edit field LHPP & simpan/buka ulang tanpa mengubah PO asli | **BLOCKED (`BLK-004`)** | Teruji di desktop/unit test; wajib diverifikasi ulang di UI sentuh mobile |
| MOB-03 | Android Chrome & iOS Safari | Tab `DOKUMENTASI`: buat, ubah nama, dan urutkan kategori dinamis | **BLOCKED (`BLK-004`)** | Menunggu unit HP fisik |
| MOB-04 | Android Chrome & iOS Safari | Ambil foto langsung via kamera perangkat (`capture="environment"`) | **BLOCKED (`BLK-004`)** | Kritis: kamera Safari/Chrome memblokir akses pada origin non-HTTPS |
| MOB-05 | Android Chrome & iOS Safari | Multi-pilih foto dari galeri & kompresi sisi klien | **BLOCKED (`BLK-004`)** | Menunggu unit HP fisik |
| MOB-06 | Android Chrome & iOS Safari | Tambah/ubah caption per foto, ganti foto, hapus foto, ubah urutan foto | **BLOCKED (`BLK-004`)** | Menunggu unit HP fisik |
| MOB-07 | Android Chrome & iOS Safari | Izin kamera ditolak & dicabut di pengaturan browser/OS | **BLOCKED (`BLK-004`)** | Pastikan pesan panduan pemulihan izin tampil jelas |
| MOB-08 | Android Chrome & iOS Safari | Koneksi terputus saat unggah foto + tombol **Retry** unggah gagal | **BLOCKED (`BLK-004`)** | Pastikan tidak ada foto/caption yang hilang diam-diam |
| MOB-09 | Android Chrome & iOS Safari | Browser dipindah ke background, refresh halaman, & sesi token kedaluwarsa saat bekerja | **BLOCKED (`BLK-004`)** | Verifikasi persistensi draf & tidak ada kehilangan progres |
| MOB-10 | Android Chrome & iOS Safari | Potret vs lanskap, isolasi foto antar unit alat & aktivitas, batas ukuran 25 MB | **BLOCKED (`BLK-004`)** | Lampirkan screenshot perangkat asli setelah pengujian dilakukan |
