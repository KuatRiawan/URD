# OpenWA untuk URD

## Pengembangan lokal

Gunakan Node.js 22.21.1 atau lebih baru dan Google Chrome. Di luar macOS, atur `WA_EXECUTABLE_PATH` ke berkas Chrome. Jalankan `npm run openwa` di akar proyek sebelum menyalakan backend. Jika backend sudah berjalan saat kunci pertama dibuat, jalankan ulang backend. Biarkan proses OpenWA tetap berjalan.

Layanan menggunakan port lokal 18080 untuk OpenWA serta 18081 untuk penghubung URD. Kunci dan sesi privat berada di `.local/openwa/`. Nilai `WA_OPENWA_TOKEN` dari lingkungan atau `.env` mendapat prioritas. Jangan bagikan direktori sesi, log, kunci atau QR. Hanya gunakan di komputer tepercaya karena API lokal OpenWA dapat menampilkan QR di port 18080.

1. Sebagai Super Admin buka Pengaturan, lalu Gateway Notifikasi dan pilih OpenWA.
2. Tekan **Lihat status dan QR**. Di WhatsApp ponsel kantor pilih **Perangkat tertaut**, lalu pindai QR. Tunggu sampai muncul **WhatsApp terhubung**.
3. Tekan **Simpan WhatsApp** untuk memakai penyedia ini. Saat beralih penyedia, periksa tujuan pesan dan pengaturan notifikasi yang sudah aktif.
4. **Kirim Pesan Uji** menghubungi nomor yang diisi. Gunakan hanya nomor yang diizinkan.

Jika kunci tidak cocok, samakan sumber kunci pada kedua proses dan jalankan ulang. Jika layanan tidak terjangkau, periksa proses, port, lokasi Chrome dan log lokal. Selama ponsel belum tertaut, server penghubung menolak pengiriman.

## Docker produksi

Gunakan jaringan eksternal `urd_default` sesuai berkas Compose. Simpan `WA_API_KEY` di `deploy/openwa/.env` dan gunakan nilai yang sama pada `WA_OPENWA_TOKEN` milik backend produksi. Gunakan kunci acak minimal 32 karakter. Tetapkan `OPENWA_IMAGE` ke image dasar tervalidasi yang digunakan perusahaan. Jalankan `docker compose -f deploy/openwa/compose.yml up -d --build` dan terapkan backend yang sesuai bersamaan dengan penghubung. Backend produksi menggunakan `http://urd-openwa-bridge:8080` untuk status dan pengiriman. Jangan menerbitkan port OpenWA ke internet. Pertahankan volume sesi saat memperbarui layanan.
