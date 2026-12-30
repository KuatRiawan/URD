# Perubahan selama audit independen

Perubahan yang sudah ada saat audit dimulai tetap dipertahankan dan tidak dihitung sebagai hasil baru.

| ID | Berkas | Perubahan |
| --- | --- | --- |
| A1 | backend/src/app.js, services/logger.js dan middleware/error-handler.js di backend/src, deploy/nginx/urd.conf, deploy/nginx/urd-staging-http.conf, deploy/Dockerfile.frontend | Samakan sanitasi path untuk metrik, log dan peringatan. Hilangkan URL serta referer dari format log akses. |
| A2 | backend/vitest.config.js, backend/src/tests/test-database.js | Pemeriksaan koneksi sebelum tes. Gunakan nama seperti urd_test atau urd_regression_test. |
| A3 | scripts/restore-verify.sh, scripts/check-foreign-keys.sql | Pasangkan kolom berdasarkan urutan katalog PostgreSQL, tangani NULL dan hentikan verifikasi ketika SQL gagal. Kedua berkas wajib disalin bersama. |
| A4 | frontend/vite.config.js, backend/src/app.js, scripts/tunnel | Pulihkan validasi host Vite. Untuk LAN gunakan opsi --host secara eksplisit. Untuk ngrok tambahkan origin HTTPS tepat ke CORS_ORIGIN dan mulai ulang backend. |
| A5 | .dockerignore | Kecualikan dependensi lokal, penyimpanan, rahasia lingkungan dan keluaran build. |
| A6 | backend/src/tests/api.test.js dan production-hardening.test.js | Tes QR sesuai konfigurasi, akun metrik diarsipkan dan sesi dicabut tanpa menghapus riwayat login. |
| A7 | .dockerignore, backend/src/tests/independent-controls.test.js | Perbaiki regresi `**/storage` menjadi `storage` dan `backend/storage` agar `backend/src/storage/file-storage.js` tetap masuk image Docker; tambah asersi negatif `!patterns.includes('**/storage')`. |

Regresi baru di backend/src/tests/independent-controls.test.js, backend/src/tests/openwa-bridge.test.js, backend/src/tests/restore-integrity.test.js dan frontend/src/test-vite-config.test.js. Tidak ada pembaruan paket, migrasi tambahan, perubahan wewenang atau deployment.
