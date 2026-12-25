# URD — Laporan Pre-Flight Regression Fix Marketing (Sebelum Stage 4 Manager)

- **Tanggal:** 25 Desember 2026
- **Branch Git:** `debug/admin-kantor-remediation`
- **Cakupan:** Perbaikan 2 bug regresi pada role **Marketing** (`Detail Booking` menu titik tiga & penutupan `Detail Booking` yang dibuka dari `Kalender`).
- **Status Akhir:** **PASS** (terverifikasi unit test + live headless Chrome desktop `1366×768` & mobile `390×844`, `0` error console/pageerror).

---

## 1. Bug 1 — Posisi Menu Titik Tiga (`ActionMenu`) di Detail Booking

- **Status:** **PASS**
- **Tingkat Risiko:** Medium (UX & kerapian tata letak aksi Booking)
- **Lokasi:** [OrderDetailModal.jsx](file:///Users/mac/Project/URD/frontend/src/features/orders/components/OrderDetailModal.jsx#L422-L535)
- **Temuan Awal:**
  - Tombol menu titik tiga (`ActionMenu` — `Aksi Booking`) diletakkan pada baris bawah berpemisah `border-t` (`Tombol Aksi Dokumen PO Tingkat Atas`) bersama tombol `Pratinjau Surat Tugas` dan `Cetak BAST`.
  - Ketika Booking belum memiliki penugasan maupun BAST, tombol titik tiga turun sendirian di kiri bawah kartu *Ringkasan Booking*. Saat tombol lain hadir, tinggi `ActionMenu size="xs"` (`sm:h-8`, 32px) tidak sejajar dengan tombol `min-h-9` (36px).
- **Root Cause:** Struktur JSX menempatkan `<ActionMenu />` di footer baris dokumen kartu, bukan di header kanan kartu sejajar dengan `<Badge>` status Booking.
- **Perbaikan:**
  1. Memindahkan `<ActionMenu label="Aksi Booking" align="right" size="sm" />` ke container header kanan kartu *Ringkasan Booking* (`flex items-center gap-2 shrink-0`) tepat sejajar horizontal dengan `<Badge>` status.
  2. Membungkus baris tombol dokumen (`Pratinjau Surat Tugas` / `Cetak BAST`) dengan kondisi `{(hasAssignments || (isCompleted && !isInspectorRole && handleDownloadBastPdf)) && (...)}` agar tidak ada garis pemisah atau baris kosong saat belum ada dokumen.
  3. Mempertahankan portal `ActionMenu` (`createPortal(..., document.body)`, `position: fixed`, `zIndex: 9999`, viewport clamping, Escape & outside click) tanpa mengubah isi aksi (`Ubah Data Booking`, `Impor Unit CSV`).
- **Bukti Sebelum & Sesudah:**
  - *Desktop (`1366×768`):* `inHeaderRow: true`, `btnRight: 1089 === headerRight: 1089`, `yDiff: 6px`, dropdown `visible: true`, `withinViewport: true`, berisi `["Ubah Data Booking", "Impor Unit CSV"]`.
  - *Mobile (`390×844`):* target sentuh `44×44px`, dropdown di dalam viewport, `scrollWidth: 390 === innerWidth: 390`.

---

## 2. Bug 2 — Detail Booking dari Kalender Tidak Bisa Ditutup

- **Status:** **PASS**
- **Tingkat Risiko:** High (pengguna terjebak di modal detail & perlu refresh)
- **Lokasi:**
  - [useOrderManagement.js](file:///Users/mac/Project/URD/frontend/src/features/orders/hooks/useOrderManagement.js#L118-L490)
  - [OrdersPage.jsx](file:///Users/mac/Project/URD/frontend/src/features/orders/OrdersPage.jsx#L105-L370)
- **Root Cause:**
  1. `openOrderDetail` tidak di-memoize (`useCallback`) dan tidak memiliki penjaga versi request (`detailRequest.current`), sementara `useEffect` pembuka otomatis di `OrdersPage.jsx` bergantung pada `[paramOrderNo, orders, detailOpen, openOrderDetail, setQ]` dan hanya menghentikan eksekusi bila `openedParamRef.current === paramOrderNo && detailOpen`. Akibatnya, selama `detailOpen` masih `false` saat mount / `loadOrders` / `setDetailOpen(false)`, beberapa request `GET /orders/:id` berjalan paralel dan respons yang datang belakangan kembali memanggil `setDetailOpen(true)`.
  2. `onClose` tidak membersihkan `detailData` maupun query parameter `q`, dan memakai boolean `userClosedRef` yang juga tetap `true` setelah menutup modal dari tabel (menghalangi pembukaan berikutnya lewat tautan Kalender/notifikasi tanpa refresh).
- **Perbaikan:**
  1. Menambahkan `detailRequest = useRef(0)`, membungkus `openOrderDetail` dengan `useCallback` + pengecekan `reqId !== detailRequest.current`, serta menambahkan `closeOrderDetail` yang membatalkan request berjalan dan mereset `detailOpen`, `detailData`, `error`, dan `scheduleConflicts`.
  2. Memperbaiki `useEffect` di `OrdersPage.jsx` agar tidak bergantung pada `detailOpen`, menggunakan `closedParamRef` berbasis nilai parameter (`closedParamRef.current === paramOrderNo`), serta menghapus `orderNo`, `orderId`, `activityId`, dan `q` saat modal ditutup.
  3. Mereset `closedParamRef` & `openedParamRef` saat pengguna membuka Booking lain dari daftar tabel.
- **Bukti Pengujian Penutupan & Navigasi Ulang:**
  - Buka dari tautan Kalender (`/app/orders?orderId=...&activityId=...`) → tutup via tombol **X**: `dialogCount: 0`, `search: ""`, `bodyOverflow: ""` (**PASS**).
  - Tutup via **Escape**: `dialogs = 0` (**PASS**).
  - Tutup via tombol **Tutup** (footer): `dialogs = 0` (**PASS**).
  - Tutup via klik **backdrop**: `dialogs = 0` (**PASS**).
  - Buka dan tutup Booking lain secara bergantian tanpa refresh halaman: **PASS**.
  - Error console & `pageerror`: `0` (**PASS**).

---

## 3. Hasil Pengujian Regresi Marketing

| Pengujian | Status | Rincian |
|---|---|---|
| Unit & Component Test (`MarketingRemediation.test.jsx`, `PoSidebarAndModal.test.jsx`, `WorkflowRoleSeparation.test.jsx`) | **PASS** | `3/3` file, `18/18` test lulus (`4.51s`), termasuk 2 test baru khusus Bug 1 & Bug 2. |
| Live Browser QA Headless Chrome (`1366×768` & `390×844`) | **PASS** | `8/8` skenario lulus, `0` console error, `0` `pageerror`. |
| Pembersihan akun QA | **PASS** | Akun `qa.marketing.debug@upayariksadaya.com` dinonaktifkan kembali (`is_active = false`); tidak ada data operasional yang dimutasi. |
