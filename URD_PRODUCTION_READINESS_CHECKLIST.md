# Kesiapan rilis URD

| Tahap | Keputusan | Ruang lingkup |
| --- | --- | --- |
| READY FOR UAT | YA, lokal & staging HTTP terisolasi | Pakai data sintetis. Prioritaskan UAT perangkat fisik lapangan Inspector, QC, AK3 dan distribusi. |
| READY FOR STAGING | YA (lokal HTTP Docker) | Image bersih, PG 16.16, `nginx -t` (3 konfigurasi), A1 log privacy, E2E multi-unit, offline sync, dan restore terenkripsi lulus lokal. TLS/host staging nyata tetap wajib diverifikasi di server tujuan. |
| READY FOR PRODUCTION | BELUM | Belum ada uji perangkat fisik Android/iOS, pengiriman nyata WA/SMTP, TLS/DNS/salinan cadangan off-site produksi, dan penerimaan UAT formal. |

- [x] Regresi aplikasi (`451/451` BE, `195/195` FE), pengujian SQL khusus, migrasi kosong, lint, dan build (`9,69 dtk`).
- [x] Pemulihan dua jenis cadangan sintetis + cadangan terenkripsi PG 16.16 (`62` tabel, `65` migrasi, `180` FK, `206` indeks, `0` yatim, `74` berkas aktif, `5` hash SHA-256 LHPP sah cocok).
- [x] Kontrol kompetensi, penugasan, QC dan status diuji pada API dan browser E2E (`20/20` PASS, Manager tanpa SKP `403`, Manager & Inspector ber-SKP `200`, `unit_status=SELESAI`).
- [x] Validasi runtime A1 di `urd-nginx`, `urd-frontend`, dan `urd-backend` termasuk URL portal sintetis + query + Referer (`0` kebocoran rahasia di log runtime). Retensi log lama tetap perlu ditinjau di server produksi.
- [x] Image Docker bersih (`deploy/docker-compose.staging-http.yml`) dengan PostgreSQL 16.16 lulus health, higienitas image, `nginx -t` (3 konfigurasi termasuk `deploy/nginx/urd.conf` dengan sertifikat TLS sementara), SSE melalui Nginx, dan rate limiter login (`429`).
- [x] Satu transaksi lengkap multi-unit lintas pengguna melalui browser Chrome (`20/20` PASS, `0` pageerror, `0` HTTP >=500), termasuk mode offline nyata Inspector -> antrean IndexedDB -> auto-sync saat online, `SuketDetailModal`, BAST PDF, dan halaman Super Admin.
- [x] Pengujian HTTP bridge OpenWA terisolasi (`openwa-bridge.test.js` `4/4` PASS) dan sintaks `scripts/openwa-local`. Probe lokal CLI OpenWA `@open-wa/wa-automate@5.15.2` merespons `HTTP 200` di `/health`, namun `PuppeteerDriver` gagal meluncurkan browser headless lokal (`Code: null`) sehingga sesi WA nyata tetap `NOT TESTED`.
- [ ] Tinjau dependensi transitif dan provenance image dengan proses keamanan organisasi. npm ls hanya memeriksa instalasi.
- [ ] Uji perangkat fisik Android/iOS (kamera, galeri, rotasi, keyboard virtual, jaringan putus-nyambung di lapangan).
- [ ] Uji pengiriman eksternal WhatsApp (OpenWA/WABA), SMTP, dan Web Push ke penerima uji resmi.
- [ ] Verifikasi TLS/DNS, cookie secure, firewall, rotasi rahasia, riwayat migrasi 065, pemulihan, dan rencana rollback pada salinan data/server yang diizinkan (jangan promosikan `urd_dev` yang memiliki orphan FK historis).
- [ ] Dapatkan keputusan bisnis (arti selesai tingkat PO & nasib rute jadwal lama) dan persetujuan rilis. Tidak ada izin commit, push, atau deploy saat ini.
