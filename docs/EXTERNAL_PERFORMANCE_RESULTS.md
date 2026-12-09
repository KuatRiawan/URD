# Hasil Uji Performa & Beban — URD (Lokal Baseline vs External Staging)

---

## 1. Status Uji Performa Staging Eksternal

- **Lingkungan Staging Eksternal:** **NOT TESTED (`BLOCKED` oleh `BLK-001`)** — Belum ada server staging eksternal yang terdeploy untuk menampung eksekusi beban nyata.

---

## 2. Baseline Terukur Lokal (Staging-Equivalent, Node v22.20.0 + PostgreSQL 16)

Skrip benchmark [scripts/load-test-urd.mjs](file:///Users/mac/Project/URD/scripts/load-test-urd.mjs) dijalankan terhadap instance lokal `:4000` dengan beban campuran (`/health`, `/ready`, `/dashboard/summary`, `/orders`, `/inspections`, `/lhpp`) serta benchmark generasi `.docx` LHPP paralel (`GET /api/v1/lhpp/:id/docx`).  
*(Data mentah ter-sanitasi: [load_test_results.json](file:///Users/mac/Project/URD/docs/PRODUCTION_EVIDENCE/load_test_results.json) & [load_test_summary.txt](file:///Users/mac/Project/URD/docs/PRODUCTION_EVIDENCE/load_test_summary.txt).)*

| Skenario Beban | Total Req | Durasi | Throughput | p50 | p95 | p99 | Max | Error (`4xx`/`5xx`/Net) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| **10 Virtual Users** | 40 | 214 ms | 186.92 req/s | 32.92 ms | 113.60 ms | 141.74 ms | 141.74 ms | **0** |
| **25 Virtual Users** | 100 | 395 ms | 253.04 req/s | 59.83 ms | 232.54 ms | 277.93 ms | 299.11 ms | **0** |
| **50 Virtual Users** | 200 | 540 ms | 370.61 req/s | 96.71 ms | 282.24 ms | 356.59 ms | 401.57 ms | **0** |
| **5 Concurrent LHPP DOCX** | 5 | 84 ms | — | 65.31 ms | 83.42 ms | — | — | **0** |

- **Konsumsi Memori Pasca-Uji:** RSS `125.1 MB`, Heap Used `40.7 MB`.
- **Utilisasi Pool Database:** `totalCount=20`, `idleCount=20`, `waitingCount=0`.

> **Peringatan Penting:** Angka di atas adalah baseline loopback lokal tanpa latensi WAN/TLS, bukan jaminan kapasitas server produksi. Pengujian wajib diulang dengan skrip yang sama terhadap `URD_BASE_URL=https://<staging-domain>` (termasuk skenario upload foto multipel & login/PO/admin QC) setelah `BLK-001` selesai.
