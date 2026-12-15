# Audit Pasca-Deploy URD — 14 Desember 2026

## Ringkasan eksekutif

**Penilaian: PRODUCTION AT RISK — layanan aplikasi berjalan, tetapi perlindungan data dan notifikasi operasional belum siap.** Situs publik dan API dasar berjalan melalui HTTPS, health/readiness lulus, endpoint operasional yang diuji menolak akses tanpa autentikasi, suite otomatis lokal lulus, dan container produksi sehat. Namun, tidak ditemukan jadwal/artefak backup aplikasi pada lokasi yang diperiksa, kunci enkripsi backup belum dikonfigurasi, dan integrasi email, WhatsApp, serta alert eksternal kosong. HSTS juga belum aktif. UAT tiap peran dan keputusan Legal masih terbuka.

Audit dimulai dengan pemeriksaan read-only. Tidak ada data produksi, skema, konfigurasi VPS, DNS, sertifikat, atau layanan yang diubah selama audit. Pengujian otomatis berjalan menggunakan database lokal terisolasi `urd_test`; konfigurasi lokal juga membedakannya dari `urd_dev`.

## Cakupan dan batas bukti

- Layanan live: `https://myurd.tech` dan endpoint publik/API yang disebut di bawah.
- Repository: `/Users/mac/Project/URD`, branch `release/pre-deployment-audit`, commit `bb7c655` dengan empat file tracked dalam keadaan modified sebelum audit. Perubahan lokal dipertahankan.
- Deployment sebelumnya telah membangun ulang backend dan frontend. Pemeriksaan live sebelumnya mengonfirmasi footer perusahaan yang benar; perubahan kode error PostgreSQL yang turut dideploy belum diverifikasi melalui transaksi nyata produksi.
- Terminal VPS hanya tersedia untuk satu batch pemeriksaan read-only. Status container, resource host, timer Certbot, variabel runtime dalam bentuk set/empty, dan pencarian artefak pada lokasi terbatas berhasil diperiksa. Database privilege, integritas relasi/migrasi, firewall host, dan seluruh kemungkinan lokasi backup eksternal belum diverifikasi.
- Uji beban, pemindaian eksploitasi, transaksi bisnis, upload berkas, dan login dengan akun nyata tidak dilakukan pada produksi.

## Hasil pemeriksaan

| Area | Status | Bukti dan catatan |
|---|---|---|
| HTTPS, domain, sertifikat | **PASS** | HTTPS root dan `/login` mengembalikan `200`. HTTP mengalihkan ke HTTPS (`301`). Pemeriksaan sesi deployment sebelumnya menunjukkan sertifikat untuk `myurd.tech` masih berlaku hingga 14 Maret 2027. |
| Liveness/readiness | **PASS** | `/api/v1/health` dan `/api/v1/ready` mengembalikan `200`. Readiness melaporkan database `ok`, storage `ok`, latensi DB 1 ms, pool 1 koneksi idle dan 0 antrean pada saat pengukuran. |
| Akses API tanpa autentikasi | **PASS (cakupan terbatas)** | GET ke `/api/v1/orders`, `/users`, `/system-settings`, dan `/metrics` semuanya mengembalikan `401`. Ini menguji batas autentikasi dasar, bukan otorisasi setiap role atau kepemilikan objek. |
| Header keamanan | **PARTIAL** | API mengirim CSP, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy`, COOP/CORP, dan header Helmet lain. **HSTS tidak ditemukan** pada respons root maupun API. Di konfigurasi aplikasi HSTS opt-in melalui `ENABLE_HSTS`; Nginx juga belum menambahkannya. |
| Autentikasi sesi, CSRF, RBAC | **PASS (kode dan tes); NOT RUN (login live)** | Kode memakai cookie `HttpOnly`, `Secure` pada production, `SameSite=Lax`, refresh token berputar dan tersimpan sebagai hash, perlindungan CSRF untuk permintaan berbasis cookie, serta pemeriksaan role server-side. Suite mencakup penolakan lintas role. Kredensial produksi tidak digunakan. |
| Validasi unggahan | **PASS (kode dan tes); NOT RUN (unggahan live)** | Batas ukuran, allowlist tipe, pemeriksaan magic bytes, nama storage acak, dan pembatasan akses berkas tercakup di kode/suite. Belum diuji dengan storage produksi dan role nyata. |
| Test otomatis | **PASS** | Backend: 30 file / 296 tes. Frontend: 15 file / 60 tes. Semua lulus. Backend memakai `TEST_DATABASE_URL` menuju database lokal `urd_test`, bukan `urd_dev` atau produksi. |
| Lint | **PASS WITH WARNINGS** | Tidak ada error lint. Empat warning dependency React Hook yang sudah ada pada fitur inspeksi, objek, pengaturan, dan master peralatan. |
| Build frontend | **PASS WITH WARNING** | Build Vite berhasil. Peringatan ukuran chunk: `pdfjs` 500.10 kB dan ikon 392.16 kB sebelum gzip; dapat memperlambat unduhan awal pada jaringan lapangan. |
| Dependensi produksi | **PASS (snapshot repository)** | `npm audit --omit=dev` backend dan frontend: 0 total advisori. Hasil ini berlaku untuk lockfile/repository saat audit; tidak membuktikan image di VPS identik atau bebas CVE sistem operasi. |
| Privasi & retensi | **FAIL (konten lokal belum final); NOT RUN (tampilan live)** | `PrivacyNoticePage.jsx` masih memuat placeholder konfirmasi Legal tentang lama retensi dokumen. Dokumen kesiapan privasi juga mencatat kebutuhan keputusan alamat kantor, kontak PPDP/DPO, retensi, serta peninjauan kontrak pemroses data. Jangan menganggap kepatuhan hukum telah disahkan. |
| Backup dan pemulihan produksi | **FAIL (backup aplikasi); BLOCKED (snapshot provider)** | Tidak ditemukan timer backup URD atau artefak backup di lokasi yang diperiksa. `BACKUP_DIR` dan `BACKUP_ENCRYPTION_KEY` tidak disetel. Backup provider Hostinger/off-site lain belum diperiksa. |
| Email, WhatsApp, alert eksternal | **FAIL (belum dikonfigurasi)** | `SMTP_HOST`, `SMTP_USER`, `WA_API_TOKEN`, `SENTRY_DSN`, dan `ALERT_WEBHOOK_URL` kosong/tidak disetel pada `.env.production`. Tidak ada pengiriman nyata yang diuji. |
| Workflow produksi dan dokumen | **NOT RUN** | PO multi-unit, penugasan, aktivitas inspeksi, BAP, LHPP, review/finalisasi, distribusi, Suket dan notifikasi memiliki cakupan tes lokal. UAT langsung sebagai Marketing, Admin Kantor, Inspector/Ahli K3, Manager, dan Super Admin belum dilakukan/ditandatangani. |
| Host dan container produksi | **PASS (snapshot)** | Backend dan PostgreSQL healthy, frontend dan Nginx berjalan. Hanya Nginx memetakan port host 80/443; backend dan PostgreSQL hanya internal Docker. Disk root 3% terpakai, RAM tersedia 14 GiB. Firewall dan privilege host/database belum diperiksa. |
| Integritas data dan migrasi produksi | **BLOCKED** | Tidak menjalankan audit relasi yatim, hitung/validasi dokumen, atau pemeriksaan migration ledger pada database produksi. |
| UI/responsif dan perangkat lapangan | **NOT RUN** | Build dan unit test lulus; tidak dilakukan penelusuran visual seluruh alur pada ukuran desktop/mobile, perangkat Android/iOS fisik, kamera, atau jaringan lapangan. |

## Temuan prioritas dan tindakan

### P1 — Backup aplikasi produksi belum tersedia/terbukti

Dokumen internal menetapkan backup database dan unggahan, enkripsi, retensi, serta latihan restore. Pada VPS, timer yang ditemukan hanya timer Certbot dan pemeliharaan paket; tidak ditemukan timer backup URD. Pencarian read-only pada `/opt/urd` dan `/var/backups` tidak menemukan arsip/manifest backup. `BACKUP_DIR` dan `BACKUP_ENCRYPTION_KEY` juga kosong/tidak disetel. Backup provider Hostinger atau lokasi lain mungkin ada, tetapi belum diverifikasi. Karena LHPP, BAP, tanda tangan, dan foto inspeksi adalah arsip penting, sampai bukti backup off-site tersedia risiko kehilangan data harus dianggap tinggi.

**Tindakan:** administrator VPS perlu menunjukkan waktu backup terakhir, status enkripsi/checksum, lokasi off-site, retensi, kegagalan job, dan hasil restore terbaru pada lingkungan terisolasi. Jangan menjalankan restore pada database produksi.

**Kondisi saat ini:** temuan dinaikkan dari “belum diverifikasi” menjadi **FAIL untuk backup aplikasi yang dikelola repository**. Ini belum membuktikan tidak ada snapshot dari Hostinger atau provider lain.

### P1 — UAT operasional manusia belum disahkan

Tes otomatis memverifikasi banyak kontrak API dan kontrol role, tetapi belum menggantikan proses lapangan, kualitas dokumen, kamera ponsel, dan persetujuan pengguna URD.

**Tindakan:** jalankan `docs/PRODUCTION_UAT.md` dengan akun dan data uji yang ditetapkan URD untuk lima peran; catat temuan dan persetujuan manusia. Hindari menguji dengan PO/klien aktif.

### P2 — Email, WhatsApp, dan alert eksternal belum dikonfigurasi

Pemeriksaan flag `.env.production` tanpa membuka nilainya menunjukkan `SMTP_HOST`, `SMTP_USER`, `WA_API_TOKEN`, `SENTRY_DSN`, dan `ALERT_WEBHOOK_URL` kosong/tidak disetel. Pengiriman email pengingat, WhatsApp, dan alert eksternal karena itu belum dapat dianggap operasional; tidak ada uji pengiriman nyata.

**Tindakan:** tentukan kanal notifikasi dan endpoint on-call yang disetujui URD, masukkan kredensial melalui saluran aman di VPS/secret manager, lalu verifikasi satu pesan uji internal dan satu alert uji non-sensitif.

### P2 — HSTS belum aktif

Respons server startup produksi mencatat `enableHsts:false`. TLS dan pengalihan HTTPS bekerja, tetapi browser belum menerima kebijakan HSTS.

**Tindakan:** setelah pemilik domain memastikan seluruh subdomain yang terdampak siap HTTPS, aktifkan HSTS secara terencana di satu lapisan edge/aplikasi dan verifikasi header. Hindari `includeSubDomains` atau preload sebelum inventaris subdomain disetujui.

### P2 — Informasi privasi memuat keputusan Legal yang belum terisi

Pemberitahuan privasi di sumber aplikasi masih menyebut placeholder retensi. Ini berdampak pada transparansi pemrosesan dan tata kelola arsip yang dapat memuat data pribadi.

**Tindakan:** Legal/Manajemen menetapkan kontak PPDP/DPO, alamat dan periode retensi; setelah itu perbarui halaman, tinjau ulang, dan verifikasi hasil di domain live. Tidak ada klaim kepatuhan hukum yang dibuat oleh audit teknis ini.

### P3 — Bundle frontend besar dan lint warnings

Build berhasil tetapi `pdfjs` menghasilkan chunk lebih dari 500 kB; empat warning hook dapat menambah risiko regresi saat dependency state berubah.

**Tindakan:** pantau waktu muat pada jaringan lapangan; pertimbangkan pemecahan lazy-load untuk fitur PDF. Evaluasi warning hook secara terpisah agar perbaikan tidak mengubah perilaku form.

## Remediasi aman yang sudah tercakup deployment sebelumnya

- Respons kesalahan constraint PostgreSQL dipetakan ke respons klien yang sesuai (`22P02` → 400, `23505` → 409, `23503` → 400) agar error validasi/duplikasi tidak disamarkan sebagai server error.
- Ejaan nama perusahaan di footer diperbaiki menjadi “PT Upaya Riksa Daya”; teks tersebut tampak pada bundle live yang diverifikasi setelah deployment.
- Pada audit ini tidak ada deployment, restart, migrasi, perubahan DNS/TLS, atau perubahan data produksi.

## Status keputusan

- **Kondisi layanan saat diperiksa:** tersedia; backend dan PostgreSQL dilaporkan healthy. Nginx satu-satunya layanan dengan port host 80/443; backend dan PostgreSQL tidak dipetakan langsung ke host.
- **Kondisi host saat diperiksa:** disk root 3% terpakai (189 GB tersedia), memori tersedia 14 GiB dari 15 GiB; swap tidak ada. Ini adalah snapshot, bukan pemantauan berkelanjutan.
- **Timer:** `urd-certbot-renew.timer` terjadwal; timer backup URD tidak ditemukan. Output `docker compose ps` menunjukkan backend dan PostgreSQL healthy, frontend dan Nginx berjalan.
- **Kondisi keamanan aplikasi:** kontrol dasar tampak berfungsi; HSTS nonaktif dan pengujian produksi per-role terbatas.
- **Kesiapan operasional penuh:** **belum siap** sampai backup terenkripsi/off-site dan restore diuji, kanal email/WhatsApp/alert diputuskan dan diverifikasi, HSTS disetujui, keputusan privasi Legal selesai, serta UAT manusia ditandatangani.
- **Rujukan keamanan:** audit teknis ini menggunakan OWASP ASVS sebagai kerangka verifikasi aplikasi, bukan sertifikasi atau klaim kesesuaian penuh. Lihat https://asvs.owasp.org/ (versi stabil 5.0.0 saat audit).

## Bukti perintah dan URL yang diperiksa

- `https://myurd.tech/`, `https://myurd.tech/login`
- `http://myurd.tech/` → redirect HTTPS
- `https://myurd.tech/api/v1/health`
- `https://myurd.tech/api/v1/ready`
- unauthenticated GET `/api/v1/orders`, `/api/v1/users`, `/api/v1/system-settings`, `/api/v1/metrics`
- terminal VPS read-only: `docker compose ps`, `docker stats --no-stream`, `df -h`, `free -h`, `systemctl list-timers`, pencarian file backup terbatas, dan status configured/empty key tanpa menampilkan nilainya
- `npm test`, `npm run lint`, `npm run build`
- `npm audit --omit=dev` pada backend dan frontend

