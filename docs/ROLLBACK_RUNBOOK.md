# Rollback Runbook — URD (PT Upaya Riksa Daya)

Prosedur pemulihan cepat apabila rilis staging/produksi mengalami regresi kritikal, kegagalan migrasi, atau gangguan integritas data.

---

## 1. Kriteria Pemicu Rollback

Lakukan rollback segera bila terjadi salah satu kondisi berikut pasca-rilis:
- Endpoint `/api/v1/ready` mengembalikan HTTP `503` terus-menerus selama > 3 menit.
- Lonjakan HTTP `5xx` pada alur inti (login, PO, BAP, upload dokumentasi, generate LHPP `.docx`).
- Kegagalan migrasi SQL atau ketidaksesuaian skema antara kode aplikasi dan database.

---

## 2. Rollback Aplikasi (Container / Rilis Kode)

1. Hentikan rollout baru dan kembalikan tag image / branch ke rilis stabil sebelumnya:
   ```bash
   git checkout <previous-stable-tag-or-commit>
   docker compose -f deploy/docker-compose.prod.yml up -d --no-deps --build backend frontend
   ```
2. Verifikasi graceful restart selesai tanpa error:
   - `curl -fsS https://<domain>/api/v1/health`
   - `curl -fsS https://<domain>/api/v1/ready`
3. Catat `X-Request-Id` insiden untuk investigasi pasca-pemulihan.

---

## 3. Rollback / Pemulihan Migrasi Database

Skema database URD menggunakan forward SQL migrations (`backend/src/database/migrations/001_*.sql` s/d `041_*.sql`).

- **Bila migrasi gagal di tengah jalan:** `migrate.js` menjalankan tiap file dalam transaksi atau menghentikan proses sebelum container API baru diaktifkan. Perbaiki skrip SQL lalu jalankan ulang.
- **Bila skema sudah berubah dan tidak kompatibel ke belakang dengan versi kode sebelumnya:**
  1. Aktifkan mode maintenance pada Nginx (tutup trafik mutasi ke `/api/`).
  2. Ambil backup snapshot kondisi terkini (`./scripts/backup-urd.sh`) untuk audit sebelum restore.
  3. Kembalikan backup database pra-rilis yang sudah tervalidasi (`pg_restore --clean --if-exists --no-owner --no-privileges --exit-on-error`).
  4. Pulihkan sinkronisasi file `uploads` dari arsip `uploads.tar.gz` pada direktori backup yang sama agar referensi `file_attachments` tetap konsisten.
  5. Jalankan `curl -fsS https://<domain>/api/v1/ready` dan smoke test login, order, serta LHPP `.docx`.

---

## 4. Uji Smoke Pasca-Rollback

- Login multi-peran berhasil.
- `GET /api/v1/ready` mengembalikan `status: "ready"`.
- Pembukaan 1 PO, pratinjau BAP, dan unduh 1 LHPP `.docx` berjalan normal tanpa HTTP `500`.
