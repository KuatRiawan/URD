# Deploy URD ke Hostinger VPS

Runbook untuk VPS Ubuntu 26.04 LTS dengan domain `upayariksadaya.id`.

## Kondisi DNS yang diketahui

Pada 14 Desember 2026, A record `upayariksadaya.id` masih menunjuk ke `202.10.43.21`, bukan VPS URD. Karena aplikasi dipasang di domain utama sesuai keputusan pemilik, ubah A record `@` ke alamat IPv4 VPS sebelum meminta sertifikat TLS. Perubahan ini memindahkan situs web yang saat ini memakai domain utama. Jangan ubah record MX/TXT email.

## 1. Persiapan VPS

Hostinger menyediakan Ubuntu 26.04; Docker Engine mendukung Ubuntu Resolute 26.04. Pasang Docker dari repository resmi Docker sesuai [panduan Docker Ubuntu](https://docs.docker.com/engine/install/ubuntu/). Buka TCP `22` (batasi ke IP admin jika memungkinkan), `80`, dan `443` di firewall Hostinger/UFW. Port PostgreSQL `5432` tidak boleh dipublikasikan ke internet.

Setelah domain diarahkan ke VPS, verifikasi:

```bash
dig +short A upayariksadaya.id
```

Output harus sama dengan IP VPS sebelum lanjut.

## 2. Pasang kode dan siapkan environment

Simpan project di `/opt/urd`. Siapkan `/opt/urd/.env.production` dengan mode file `0600`; jangan commit atau kirim file ini lewat chat. Buat nilai password PostgreSQL dan JWT secara acak langsung di VPS. Password PostgreSQL yang dibuat sebagai hex dapat digunakan pada URL koneksi tanpa encoding tambahan.

Environment wajib:

```dotenv
POSTGRES_DB=urd_prod
POSTGRES_USER=urd
POSTGRES_PASSWORD=<random-hex-32-bytes>
DATABASE_URL=postgresql://urd:<password-yang-sama>@postgres:5432/urd_prod
JWT_SECRET=<random-hex-32-bytes-yang-berbeda>
APP_BASE_URL=https://upayariksadaya.id
CORS_ORIGIN=https://upayariksadaya.id
ENABLE_HSTS=false
CLIENT_REMINDER_ENABLED=false
ALLOW_SIMULATION_IN_PROD=false
```

Jangan set `SEED_DEFAULT_PASSWORD`. Biarkan notifikasi reminder nonaktif sampai SMTP/WhatsApp sungguhan sudah dikonfigurasi dan diuji.

## 3. Bangun image dan bootstrap database pertama

Gunakan project Compose tetap bernama `urd` agar volume database, upload, dan sertifikat memiliki nama yang konsisten:

```bash
cd /opt/urd
docker compose --env-file .env.production --project-name urd --file deploy/docker-compose.prod.yml build
docker compose --env-file .env.production --project-name urd --file deploy/docker-compose.prod.yml up -d postgres
```

Bootstrap pertama menjalankan migrasi, membuat hanya satu akun `ADMIN_SISTEM`, dan mengisi template LHPP. Script menolak berjalan jika ada pengguna di database. Ia tidak membuat akun bersama, klien contoh, atau SKP fiktif.

Masukkan email dan nama admin sesuai data nyata. Password diminta dari shell tanpa ditampilkan; jangan taruh nilainya di command history:

```bash
read -r -p 'Email admin awal: ' BOOTSTRAP_ADMIN_EMAIL
read -r -p 'Nama admin awal: ' BOOTSTRAP_ADMIN_NAME
read -r -s -p 'Password admin awal (min. 16 karakter, huruf/angka/simbol): ' BOOTSTRAP_ADMIN_PASSWORD
printf '\n'
export BOOTSTRAP_ADMIN_EMAIL BOOTSTRAP_ADMIN_NAME BOOTSTRAP_ADMIN_PASSWORD
docker compose --env-file .env.production --project-name urd --file deploy/docker-compose.prod.yml \
  run --rm -e BOOTSTRAP_ADMIN_EMAIL -e BOOTSTRAP_ADMIN_NAME -e BOOTSTRAP_ADMIN_PASSWORD \
  backend npm run bootstrap:production
unset BOOTSTRAP_ADMIN_EMAIL BOOTSTRAP_ADMIN_NAME BOOTSTRAP_ADMIN_PASSWORD
```

## 4. Sertifikat dan aplikasi

Pastikan DNS dan firewall port 80 sudah benar. Buat volume sertifikat dan webroot. Nginx sementara ini hanya melayani challenge, bukan aplikasi:

```bash
cd /opt/urd
docker volume create urd_letsencrypt_certs
docker volume create urd_certbot_www
docker run --detach --rm --name urd-acme-bootstrap -p 80:80 \
  --volume "$PWD/deploy/nginx/certbot-bootstrap.conf:/etc/nginx/conf.d/default.conf:ro" \
  --volume urd_certbot_www:/var/www/certbot:ro nginx:1.30.9-alpine3.24
read -r -p 'Email untuk pemberitahuan sertifikat: ' CERTBOT_EMAIL
docker run --rm --volume urd_letsencrypt_certs:/etc/letsencrypt \
  --volume urd_certbot_www:/var/www/certbot certbot/certbot \
  certonly --webroot --webroot-path /var/www/certbot --non-interactive \
  --agree-tos --email "$CERTBOT_EMAIL" -d upayariksadaya.id
docker stop urd-acme-bootstrap
unset CERTBOT_EMAIL
```

Jalankan aplikasi:

```bash
docker compose --env-file .env.production --project-name urd --file deploy/docker-compose.prod.yml up -d
docker compose --env-file .env.production --project-name urd --file deploy/docker-compose.prod.yml ps
```

Verifikasi `https://upayariksadaya.id/api/v1/ready` memberi HTTP 200 dan database/storage berstatus `ok`; pastikan login admin berfungsi. Jangan aktifkan HSTS sampai HTTPS terverifikasi.

## 5. Perpanjangan sertifikat

Pasang job systemd yang disediakan setelah aplikasi online:

```bash
sudo chmod 0750 /opt/urd/deploy/hostinger-certbot-renew.sh
sudo install -m 0644 deploy/systemd/urd-certbot-renew.service /etc/systemd/system/
sudo install -m 0644 deploy/systemd/urd-certbot-renew.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now urd-certbot-renew.timer
systemctl list-timers urd-certbot-renew.timer
```

## Update rilis berikutnya

Sebelum update, backup database dan volume upload. Build image baru, jalankan `npm run migrate` sebagai one-off service, lalu perbarui container. Jangan menjalankan `npm run seed` pada production; script itu diblokir. Ikuti prosedur rollback di [PRODUCTION_DEPLOYMENT.md](PRODUCTION_DEPLOYMENT.md).
