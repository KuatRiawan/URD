# URD — Laporan Debugging Tahap 2: Role Inspector

- **Tanggal:** 25 Desember 2026
- **Branch Git:** `debug/marketing-remediation`
- **Role Diaudit:** `INSPECTOR` / `AHLI_K3` (Tahap 2 dari 5)
- **Status Akhir Tahap:** **SELESAI & TERVERIFIKASI** (siap tinjau sebelum masuk Tahap 3: Admin Kantor)
- **Prasyarat Terjaga:** Seluruh perbaikan Tahap 1 Marketing (`BUG-MKT-01` s.d. `BUG-MKT-18`) dan migrasi `054_client_internal_notes.sql` tetap utuh dan lulus regresi.

> Catatan keamanan: Tidak ada kata sandi, token, atau data pribadi klien nyata yang dicantumkan pada laporan ini. Pengujian live menggunakan data sintetis (`PT QA Inspector 2026`, `PO-QA-INSP-001`) dan akun QA sementara (`qa.marketing.debug@upayariksadaya.com`, `qa.inspector.debug@upayariksadaya.com`, `qa.admin.debug@upayariksadaya.com`) yang seluruhnya dinonaktifkan (`is_active = false`) dan datanya dibersihkan setelah pengujian selesai.

---

## 1. Checklist Audit 15 Fitur Inspector

Alur bisnis end-to-end yang diverifikasi:
**Marketing membuat Booking → menetapkan Inspector & jadwal → Inspector menerima tugas → membuka detail Booking → melakukan pemeriksaan → mengisi Data Umum LHPP → mengunggah dokumentasi → menyiapkan/TTD/finalisasi BAP → menyelesaikan & mengirim LHPP ke Admin Kantor → status berubah & Admin menerima notifikasi.**

| # | Area / Fitur Inspector | Status | Catatan Bukti |
|---|---|---|---|
| 1 | Dashboard Inspector | FIXED | Unit yang sudah dikirim/menunggu review LHPP dihitung dalam `completedList`; `selectedDetailUnit` diturunkan langsung berdasarkan ID agar selalu sinkron; header & ikon responsif (`shrink-0`, `flex-wrap`). |
| 2 | Daftar Booking & pekerjaan ditugaskan | FIXED | `GET /orders` & `GET /inspections` dibatasi ke kepemilikan unit Inspector; `OrderDetailModal` & `OrderTable` menyembunyikan tombol `BAST` bagi Inspector. |
| 3 | Detail Booking & detail unit pemeriksaan | FIXED | `OrderDetailModal` otomatis membuka tab `Jadwal & Tim K3` bila ada `activityId`, menampilkan aktivitas unit Inspector + tombol `Lanjutkan Pemeriksaan`/`Mulai Pemeriksaan`, serta menampilkan Lokasi Site & Kontak PIC (Telp/WA) di tab `Unit & Dokumen`. `AssignmentDetailModal` menampilkan `manufacturer`/`brand`, `manufacture_year`, dan `model`. |
| 4 | Jadwal inspeksi & kalender | FIXED | `ScheduleCalendarView` memakai `formatDate(selectedDayKey)` dan header `flex-wrap`; navigasi `/app/inspections` diarahkan ke `/app/dashboard` dengan query `?inspectionId=...` utuh. |
| 5 | Informasi klien, lokasi, PIC, dan data unit | FIXED | `GET /clients/:id` menyaring objek/order dan menyembunyikan `auditLogs` untuk Inspector; `GET /objects/:id/qr`, `GET /objects/:id/qr-sticker.pdf`, dan `GET /suket/:id/qr-sticker.pdf` memeriksa kepemilikan unit. |
| 6 | Form Data Umum LHPP | FIXED | Form Inspector hanya memiliki **2 tab** (`Data Umum` & `Dokumentasi`). Reset kolom mengirim `null` sehingga backend menghapus override via `jsonb_strip_nulls`; perubahan Data Umum **tidak** memutasi `clients`/`orders`/`test_objects` (terbukti di live E2E & DB). |
| 7 | Dokumentasi LHPP | FIXED | `LhppDetailModal` `fullScreenMobile={true}`, validasi ekstensi `.docx`/`.pdf` & batas 25 MB di client, hapus label legacy `· Kode QR:`. `LhppPhotosSection` mengunci tambah/edit/hapus foto pasca-submit (`409 LHPP_LOCKED`). |
| 8 | Kamera HP & upload galeri | `NOT TESTED` (hardware fisik) / `PASS` (markup & galeri desktop) | Input kamera (`capture="environment"`) dan galeri (`multiple`) diverifikasi ada di DOM & upload multi-file galeri lulus di headless Chrome (`StepDocumentation.jsx` & `LhppPhotosSection.jsx`). Pengujian **kamera fisik perangkat HP** berstatus **`NOT TESTED`** karena tidak ada perangkat fisik pada lingkungan pengujian. |
| 9 | Kategori dokumentasi & caption foto | FIXED | Kategori kustom (`+ Tambah Kategori`, rename, reorder, hapus, tombol kamera & galeri per kategori, bucket `Dokumentasi Umum`), pemindahan kategori per foto (`<select>`), validasi silang `docCategoryId` lintas inspeksi (`404`), caption manual tersimpan permanen di DB dengan scoping penuh (`order_id`, `object_id`, `activity_id`, `doc_category_id`, `uploaded_by`). |
| 10 | Preview & pembuatan dokumen BAP | FIXED | 1 unit = 1 BAP otomatis dari unit Booking (**tanpa** tombol `Tambah BAP`), **tanpa** QR Code pada PDF/DOCX/modal BAP. Pratinjau, unduh, finalisasi (manual maupun otomatis setelah TTD PIC lengkap), dan `ShareBapModal` (prefill nomor PIC `081300008888`, `DIRECT_DOWNLOAD` hanya dicatat jika sukses) lulus live E2E. |
| 11 | Tanda tangan Inspector pada Pengaturan | FIXED | Upload PNG/JPG/WEBP via `imageUploadMiddleware` (batas 5 MB), preview `bg-white` untuk dark mode, hidrasi async `user.signatureUrl`, `onPointerCancel`, `URL.revokeObjectURL`, dan `useConfirm()` menggantikan `window.confirm`. |
| 12 | Penggunaan TTD otomatis pada BAP & LHPP | FIXED | `ensureBapsForOrderUnits` mengisi TTD Inspector tersimpan; `fetchFullBapContext` melakukan `COALESCE` ke `users.signature_file_id`; `finalizeBapDocumentInTx` mematri permanen file TTD Inspector ke baris `bap_documents`; isolasi antar-akun & penolakan `useSavedSignature: true` untuk `PERWAKILAN_KLIEN`. |
| 13 | Pengiriman LHPP ke Admin Kantor | FIXED | `POST /lhpp/:id/submit-to-admin` mengunci `inspections.status = 'TERKIRIM'`, menjaga `status NOT IN ('SELESAI', 'DIBATALKAN')`, memperbarui status LHPP menjadi `MENUNGGU_REVIEW_ADMIN`, menyimpan `source_file_id`, dan mengirim notifikasi `LHPP_SUBMITTED_TO_ADMIN` ke Admin Kantor. |
| 14 | Status pekerjaan, riwayat, dan notifikasi | FIXED | `TopHeader` mencegah pengalihan Inspector ke `/app/reminders`; tautan revisi & work-queue diarahkan ke `/app/dashboard?inspectionId=...`; `NotificationsPage` merapikan wrapping (`shrink-0`, `min-w-0`). |
| 15 | Tombol, modal, dropdown, validasi, loading, empty/error state | FIXED | `BUG-INSP-26` memperbaiki `confirmText` → `confirmLabel` pada 3 dialog konfirmasi; `BUG-INSP-27` memperbaiki duplikasi `key` sibling `<BapDetailModal>`/`<ShareBapModal>`; `BUG-INSP-28` memperbaiki overlap pill filter mobile `/app/bap` (`shrink-0`). |

---

## 2. Daftar Temuan & Perbaikan (28 Temuan)

> Keterangan prioritas: **P0** (kritis integritas data/keamanan), **P1** (alur bisnis utama gagal/terblokir), **P2** (UX/validasi/aksesibilitas menengah), **P3** (polish/responsivitas ringan).

| ID | Prioritas | Lokasi / Fitur | Ringkasan Bug & Root Cause | Perbaikan Utama | File Terdampak | Status |
|---|---|---|---|---|---|---|
| `BUG-INSP-01` | P0 | `PATCH /orders/:id/units/:objectId` | Inspector dapat memodifikasi metadata/status unit Booking langsung karena `'AHLI_K3'` tercantum di `authorize()`. | Menghapus `'AHLI_K3'` dari otorisasi endpoint mutasi unit Booking. | `backend/src/modules/orders/routes.js` | FIXED |
| `BUG-INSP-02` | P0 | Penugasan Inspector & `ensureBapsForOrderUnits` | Fallback membuat inspeksi/BAP dengan Inspector acak/pemanggil saat unit belum ditugaskan; sinkronisasi `DRAF` inspeksi/BAP tidak jalan saat assign aktivitas. | Menghapus fallback Inspector acak; menyinkronkan `DRAF` `inspections` & `bap_documents` (termasuk TTD tersimpan) serta memanggil `ensureBapsForOrderUnits` pada `assignments`/`activities`/`assign`; menambah scoping `filterInspectorId` di `GET /bap`. | `backend/src/modules/orders/routes.js`, `backend/src/modules/bap/routes.js` | FIXED |
| `BUG-INSP-03` | P1 | `POST /bap/prepare` & `GET /bap` | Tidak ada pemeriksaan kepemilikan tingkat unit pada `prepare`; `contact_phone`/`client_phone` dan `COALESCE` TTD Inspector tidak dikembalikan di context BAP. | Menegakkan ownership unit, pre-populate TTD saat insert, menambahkan `contact_phone`/`client_phone` dan `COALESCE(b.inspector_signature_file_id, u.signature_file_id)`. | `backend/src/modules/bap/routes.js` | FIXED |
| `BUG-INSP-04` | P0 | `POST /bap/:id/signatures` & `POST /bap/:id/share-log` | Alias peran `INSPECTOR`/`PIC_KLIEN` belum dinormalisasi, `useSavedSignature` bisa dipakai untuk PIC, `share-log` kurang otorisasi & validasi schema. | Normalisasi peran kanonik, tolak `useSavedSignature: true` untuk `PERWAKILAN_KLIEN`, ambil TTD dari `cur.inspector_id`, tambah `'MANAGER'` ke `canAccessBap`, tambah `authorize` + `shareLogSchema` (`.unknown(true)`). | `backend/src/modules/bap/routes.js` | FIXED |
| `BUG-INSP-05` | P1 | `PUT /bap/:id/draft` | Edit draf BAP memutasi `order_objects.scope_items` (data asli Booking). | Menghapus `UPDATE order_objects SET scope_items` dari `PUT /bap/:id/draft`. | `backend/src/modules/bap/routes.js` | FIXED |
| `BUG-INSP-06` | P0 | `GET /inspections/:id/bap` | Handler GET memanggil `resolveOrCreateInspectionBapContext` yang melakukan mutasi DB saat read dan kurang cek ownership. | Diganti `resolveInspectionBapContextForRead` read-only dengan ownership check (`404 BAP_NOT_FOUND` bila belum ada). | `backend/src/modules/inspections/routes.js` | FIXED |
| `BUG-INSP-07` | P0 | `POST /inspections/:id/signatures` | Alias `signerRole === 'INSPECTOR'` menimpa TTD PIC; kurang `AND status <> 'FINAL'`; hanya mencocokkan `inspection_id` pada `bap_documents`. | Memperbaiki mapping peran, menolak `useSavedSignature` untuk PIC, memuat TTD dari `curInsp.inspector_id`, menambahkan `AND status <> 'FINAL'`, dan mencocokkan `(inspection_id = $4 OR (order_id = $5 AND object_id = $6))`. | `backend/src/modules/inspections/routes.js` | FIXED |
| `BUG-INSP-08` | P1 | `POST /inspections/start` | Kurang validasi kepemilikan unit & tidak selalu menyinkronkan status unit saat memakai ulang draf. | Menegakkan ownership unit dan selalu memanggil `syncOrderUnitStatus`. | `backend/src/modules/inspections/routes.js` | FIXED |
| `BUG-INSP-09` | P0 | Upload & edit foto inspeksi | Upload foto tidak dibatasi MIME gambar & magic bytes; `docCategoryId` tidak divalidasi lintas inspeksi; status review/pengesahan belum mengunci perubahan foto. | Memakai `imageUploadMiddleware` (`jpeg`/`png`/`webp`), `validateFileMagicBytes` pada replace, validasi `docCategoryId` milik inspeksi sama (`404`), isi scoping cols, dan kunci `assertInspectionNotFinalized` saat `MENUNGGU_REVIEW_ADMIN`/`MENUNGGU_PENGESAHAN_AK3`. | `backend/src/storage/file-storage.js`, `backend/src/modules/inspections/routes.js` | FIXED |
| `BUG-INSP-10` | P1 | Data Umum LHPP & scoping `GET /inspections` | Reset field tidak menghapus override di `general_data`; `PUT /inspections/:id/draft` memutasi `order_objects.scope_items`; link notifikasi revisi kurang tepat. | `saveGeneralData` memakai `jsonb_strip_nulls`, tambah `o.service_type` & `COALESCE(act.inspection_type_code, o.inspection_type_code)`, hapus `UPDATE order_objects SET scope_items`, scope `GET /inspections` ke unit milik Inspector, ubah link revisi ke `/app/dashboard?inspectionId=${id}`. | `backend/src/modules/inspections/routes.js` | FIXED |
| `BUG-INSP-11` | P1 | Foto LHPP (`lhpp/routes.js`) | Foto LHPP tidak terkunci pasca-submit dan endpoint upload belum memakai `imageUploadMiddleware` + default caption kosong. | Kunci `POST`/`DELETE`/`PATCH /:id/photos` ke `EDITABLE_LHPP_PHOTO_STATUSES`, pakai `imageUploadMiddleware`, isi scoping cols dan caption default `''`. | `backend/src/modules/lhpp/routes.js` | FIXED |
| `BUG-INSP-12` | P1 | `POST /lhpp/:id/submit-to-admin` & `GET /lhpp/eligible-ak3` | `inspections.status` tidak dipastikan terkunci `'TERKIRIM'`, order `SELESAI`/`DIBATALKAN` tidak terjaga, dan `eligible-ak3` kurang cek `canAccessLhpp`. | Kunci `inspections.status = 'TERKIRIM'`, guard `status NOT IN ('SELESAI', 'DIBATALKAN')`, tambah cek `canAccessLhpp` di `eligible-ak3`. | `backend/src/modules/lhpp/routes.js` | FIXED |
| `BUG-INSP-13` | P0 | `dashboard-files.js` & akses file lintas role | `inspectorCanAccessAttachment` belum sejajar dengan `oo.inspector_id`; akses `USER_SIGNATURE` terlalu terbuka atau memblokir Admin; data manufaktur/tahun/model kurang di `assignedUnits`. | Menyelaraskan `inspectorCanAccessAttachment` ke `oo.inspector_id`, membatasi baca `USER_SIGNATURE` terkait BAP/LHPP hanya ke `ADMIN_KANTOR`/`PIMPINAN`/`MANAGER` (bukan `MARKETING`), menambah `manufacturer`/`brand`/`model`/`manufacture_year` di `assignedUnits`, perbaiki link `INSPECTION_DRAFT`. | `backend/src/modules/dashboard-files.js` | FIXED |
| `BUG-INSP-14` | P0 | `auth`, `objects`, `suket`, `clients`, `search`, `inspectors` | Endpoint avatar/signature belum image-only; QR/Suket/client/search/inspectors belum membatasi ruang lingkup Inspector secara ketat. | Terapkan `imageUploadMiddleware` di `/avatar` & `/signature`; cek ownership Inspector di `/objects/:id/qr*` & `/suket/:id/qr-sticker.pdf`; filter `GET /clients/:id` & sembunyikan `auditLogs`; filter `search` ke `assignments` aktif; batasi `GET /inspectors` hanya diri sendiri; tambah filter `poNumber` di `history/all`. | `backend/src/modules/auth/routes.js`, `objects/routes.js`, `suket/routes.js`, `clients/routes.js`, `search/routes.js`, `inspectors/routes.js` | FIXED |
| `BUG-INSP-15` | P2 | `StepDataUmum`, `InspectionHeaderSection`, `OfflineSyncDrawer`, `axios.js` | Reset field tidak mengirim `null`; fallback `manufacturer` kurang; tanggal tanpa `max`; catatan revisi LHPP tidak tampil; blob URL preview bocor; error blob tidak diekstrak. | `extractBlobErrorMessage`, reset ke `null`, `max={todayIso}`, tampilkan `lhpp_review_notes` untuk status revisi, revoke blob URL di `useEffect`. | `frontend/src/lib/api/axios.js`, `StepDataUmum.jsx`, `InspectionHeaderSection.jsx`, `OfflineSyncDrawer.jsx` | FIXED |
| `BUG-INSP-16` | P1 | `useInspectionDetailForm.js` & `InspectionDetailModal.jsx` | Antrean upload tidak ter-scope per `inspectionId`; belum ada validasi MIME/25 MB di client; ubah kategori foto & flush draf sebelum preview DOCX belum tersedia; error caption tertutup. | Scoping `uploadQueue`, validasi MIME/25 MB, `handleUpdatePhotoCategory`, `flushDraftToServer`, `handleSaveDraft` menunggu server, rethrow caption error `{ cause: err }`, `key={inspection.id}`, `submitDisabledReason`, footer responsif. | `useInspectionDetailForm.js`, `InspectionDetailModal.jsx` | FIXED |
| `BUG-INSP-17` | P1 | `StepDocumentation.jsx` | Manajemen kategori kustom, unggah per kategori, dan inline error caption belum terpadu untuk mobile. | Menulis ulang antarmuka dengan form inline `+ Tambah Kategori`, kartu kategori (rename, reorder, hapus, tombol kamera `capture="environment"` + galeri multi-file), bucket `Dokumentasi Umum`, dropdown pindah kategori foto, inline error caption, dan sticky action bar mobile. | `frontend/src/features/inspections/components/StepDocumentation.jsx` | FIXED |
| `BUG-INSP-18` | P2 | `ShareBapModal.jsx`, `BapTable.jsx`, `BapDetailModal.jsx` | `phone`/`copied` tidak reset saat ganti BAP; `DIRECT_DOWNLOAD` tercatat meski gagal; tabel BAP sempit di tablet 768px; typo `inspector_saved_sig_file_id`; `hasConclusion` mengabaikan nilai server; form PIC tampil di mode read-only. | Sinkronisasi `useEffect` di `ShareBapModal`, log hanya saat unduh sukses, breakpoint tabel `lg:` (kartu pada tablet), perbaiki typo & `hasConclusion`, tautan cepat `Atur TTD Profil`, sembunyikan form TTD PIC saat `!isEditable`, `URL.revokeObjectURL`. | `ShareBapModal.jsx`, `BapPage.jsx`, `BapTable.jsx`, `BapDetailModal.jsx` | FIXED |
| `BUG-INSP-19` | P2 | `LhppDetailModal.jsx`, `LhppPhotosSection.jsx`, `LhppPage.jsx` | `handleRefreshDetail` & reset state error/file belum bersih; status foto editable terlalu sempit; tombol kamera belum ada di `LhppPhotosSection`; label legacy `· Kode QR:` masih tampil. | `key={detailLhpp.id}`, `fullScreenMobile={true}`, validasi `.docx`/`.pdf` 25 MB, `max` tanggal, hapus `· Kode QR:`, perluas `editableStatus`, tambah tombol `Kamera` & `Pilih Galeri`, jaga editor caption saat PATCH gagal, guard `ErrorBanner`. | `LhppDetailModal.jsx`, `LhppPhotosSection.jsx`, `LhppPage.jsx` | FIXED |
| `BUG-INSP-20` | P2 | `router.jsx`, `InspectionActivitiesSection.jsx`, `OrderDetailModal.jsx`, `OrderTable.jsx`, `useOrderManagement.js` | `/app/inspections` tidak redirect dengan query; `scrollIntoView` bisa melempar error di environment test; tab jadwal & kontak PIC tidak terlihat optimal untuk Inspector; tombol `BAST` tampil untuk Inspector; silent polling menghapus error modal. | Redirect `/app/inspections` → `/app/dashboard` menjaga query; optional chain `?.scrollIntoView?.()`; auto-buka tab `SCHEDULE` saat ada `initialActivityId` (non-Marketing); blok Lokasi Site & Kontak PIC di tab 1; sembunyikan `BAST` untuk Inspector; pertahankan error modal saat polling senyap. | `router.jsx`, `InspectionActivitiesSection.jsx`, `OrderDetailModal.jsx`, `OrderTable.jsx`, `useOrderManagement.js` | FIXED |
| `BUG-INSP-21` | P2 | `TopHeader.jsx`, `navConfig.js`, `SignatureTab.jsx`, `SettingsPage.jsx` | Inspector bisa diarahkan ke `/app/reminders` dari notifikasi; preview TTD menyatu di dark mode; `window.confirm` dipakai saat hapus TTD; `onPointerCancel` & objectURL revoke belum ditangani. | Routing notifikasi aman per peran, footer popover notifikasi, header 360px rapi, `aliases: ['signature']`, wadah `bg-white` preview TTD, validasi MIME/5 MB, `onPointerCancel`, `URL.revokeObjectURL`, `useConfirm()`, `#signature-section` scroll. | `TopHeader.jsx`, `navConfig.js`, `SignatureTab.jsx`, `SettingsPage.jsx` | FIXED |
| `BUG-INSP-22` | P2 | `DashboardPage.jsx`, `InspectorDashboardView.jsx`, `AssignmentDetailModal.jsx`, `InspectorUnitTable.jsx`, `InspectorUnitCard.jsx` | Unit terkirim/menunggu LHPP tidak masuk tab `Selesai`; state detail modal basi; detail manufaktur/tahun/model hilang; literal `&bull;`; ikon tergencet di mobile. | Hitung unit terkirim di `completedList`, derive `selectedDetailUnit` by ID, tampilkan `manufacturer \|\| brand`, `manufacture_year`, `model \|\| model_number`, revoke blob URL, perbaiki `&bull;`, tambah `isReturned` & `shrink-0`. | `DashboardPage.jsx`, `InspectorDashboardView.jsx`, `AssignmentDetailModal.jsx`, `InspectorUnitTable.jsx`, `InspectorUnitCard.jsx` | FIXED |
| `BUG-INSP-23` | P2 | `ClientsPage.jsx`, `ClientDetailModal.jsx`, `ObjectsPage.jsx`, `NotificationsPage.jsx`, `ScheduleCalendarView.jsx` | Tombol `Booking Perpanjangan` muncul untuk read-only; gagal aksi mengganti seluruh halaman jadi `ErrorState`; wrapping notifikasi & header kalender kurang rapi. | Gate `Booking Perpanjangan` ke `canEdit`, link `?orderId=`, toast pada kegagalan aksi, `shrink-0`/`min-w-0` notifikasi, `formatDate(selectedDayKey)` & `flex-wrap` kalender. | `ClientsPage.jsx`, `ClientDetailModal.jsx`, `ObjectsPage.jsx`, `NotificationsPage.jsx`, `ScheduleCalendarView.jsx` | FIXED |
| `BUG-INSP-24` | P0 | `inspector-remediation.test.js` & `api.test.js` / `qa-security-and-integrity.test.js` (regresi) | Temuan saat verifikasi test suite: `MARKETING` tidak boleh baca `USER_SIGNATURE`, `share-log` perlu dukung `NATIVE_APP`/`COPY_SUMMARY`/`DEVICE_NATIVE`, `recommendedValidUntil` tetap perlu update `test_objects.next_inspection_date` di `PUT /lhpp/:id/draft`. | Disesuaikan tanpa mengorbankan keamanan (`MARKETING` tetap diblokir dari `USER_SIGNATURE`). | `dashboard-files.js`, `bap/routes.js`, `lhpp/routes.js`, `objects/routes.js`, `inspection-activities-workflow.test.js`, `AdminKantorWorkspaceV2.test.jsx` | FIXED |
| `BUG-INSP-25` | **P0** | **Duplikasi baris `inspections` & link BAP terpisah** (`bap/routes.js` + `inspections/routes.js`) | Saat live E2E, `POST /orders/:id/activities` memicu `ensureBapsForOrderUnits` yang menyisipkan `DRAF` `inspections` dengan `activity_id = NULL` & `inspected_at = NULL`, lalu `POST /inspections/start` membuat baris `inspections` **kedua**. Akibatnya foto/LHPP dan `bap_documents` menunjuk baris inspeksi berbeda, dan `inspected_at` sempat `NULL`. | `ensureBapsForOrderUnits` mencari & menautkan `activity_id` aktif saat reuse/insert; `POST /inspections/start` mengadopsi baris `DRAF` yatim (`activity_id IS NULL`) untuk `(order_id, object_id)` dan selalu mengisi `inspected_at = COALESCE(inspected_at, now())` saat memakai ulang `existing[0]`. Ditambah tes regresi #7 di `inspector-remediation.test.js`. | `backend/src/modules/bap/routes.js`, `backend/src/modules/inspections/routes.js`, `backend/src/tests/inspector-remediation.test.js` | **FIXED** |
| `BUG-INSP-26` | P1 | Konfirmasi hapus foto/kategori/draf & `targetCategoryRef` (`useInspectionDetailForm.js`, `StepDocumentation.jsx`) | 3 panggilan `confirm()` mengirim prop `confirmText` alih-alih `confirmLabel` sehingga label tombol modal selalu fallback ke `'Ya, Lanjutkan'`; `targetCategoryRef` diinisialisasi `''` bukan `null`. | Mengganti `confirmText:` → `confirmLabel:` di 3 lokasi (`'Ya, Kosongkan Draf'`, `'Ya, Hapus Kategori'`, `'Ya, Hapus Foto'`) dan mengubah `targetCategoryRef` ke `useRef(null)` dengan fallback `activeCategoryId`. | `frontend/src/features/inspections/hooks/useInspectionDetailForm.js`, `frontend/src/features/inspections/components/StepDocumentation.jsx` | **FIXED** |
| `BUG-INSP-27` | P1 | Duplikasi React `key` pada modal BAP (`BapPage.jsx`) | Saat `BapDetailModal` dan `ShareBapModal` terbuka bersamaan untuk BAP yang sama, keduanya memakai `key={bap.id}` (memicu peringatan duplicate key React dan menyisakan portal modal `BapDetailModal` tertinggal saat navigasi/screenshot Step 11). | Memberi prefix unik: `bap-detail-${selectedBap.id}` dan `share-bap-${shareBapTarget.id}`. | `frontend/src/features/bap/BapPage.jsx` | **FIXED** |
| `BUG-INSP-28` | P3 | Overlap filter pills mobile 360px (`BapPage.jsx`) | 5 tombol filter status BAP (`whitespace-nowrap`) di dalam container `flex overflow-x-auto` tidak memiliki `shrink-0`, sehingga pada lebar `360px` teks saling bertumpuk meski `scrollWidth === innerWidth`. | Menambahkan class `shrink-0` pada tombol filter tab di `BapPage.jsx:465`. | `frontend/src/features/bap/BapPage.jsx` | **FIXED** |

---

## 3. Hasil Pengujian Otomatis, Lint & Build

| Pengujian | Hasil | Rincian |
|---|---|---|
| `npm run test:backend` | **PASS** | **32/32 file test, 326/326 test lulus** (`64.76s`), termasuk `inspector-remediation.test.js` (7/7), `lhpp-8chapter-workflow.test.js` (3/3), `lhpp-workflow-and-monitoring.test.js` (16/16), serta regresi Marketing (`marketing-remediation.test.js` 6/6, `marketing-order-multiunit.test.js` 7/7, `marketing-workflow.test.js` 6/6). |
| `npm run test:frontend` | **PASS** | **28/28 file test, 102/102 test lulus** (`34.21s`), termasuk `InspectorRemediation.test.jsx` (7/7) & `AdminKantorWorkspaceV2.test.jsx` (4/4). |
| `npm run lint` | **PASS** | Backend (`eslint src seeds`) & Frontend (`eslint src`): **0 error, 0 warning**. |
| `npm run build` | **PASS** | `vite build` sukses (`7.49s`, 4813 modules transformed). |

---

## 4. Hasil Live E2E & Konsistensi Database PostgreSQL

### A. Live E2E Browser Automation (Headless Chrome via `puppeteer-core`)
- **Total cek:** `15/15 PASS`, `0 FAIL`, `0 PAGE_ERRORS`.
- Catatan jaringan: 1 entri `401 POST /api/v1/auth/refresh` saat halaman `/login` awal memeriksa keberadaan cookie refresh sebelum login (perilaku bootstrap autentikasi normal).
- Alur yang diuji end-to-end:
  1. Marketing membuat Booking sintetis `PO-QA-INSP-001` & menetapkan Inspector + jadwal (`2026-12-25 09:00`).
  2. Inspector login & Dashboard terbuka (`/app/dashboard`).
  3. Pengaturan TTD: unggah PNG pada tab `Unggah Gambar`, simpan (`200`), preview berlatar `bg-white`.
  4. `AssignmentDetailModal` menampilkan `Demag`, `2021`, `EKDR-10`.
  5. `OrderDetailModal` membuka tab `Jadwal & Tim K3` dengan aktivitas unit & tombol `Lanjutkan Pemeriksaan` (tanpa `Cetak BAST`); tab `Unit & Dokumen` menampilkan telepon PIC `081300008888` & lokasi `Plant QA Bekasi`.
  6. Form Pemeriksaan hanya memiliki 2 tab (`Data Umum` & `Dokumentasi`), tanpa tab legacy (`Checklist K3`, `Kesimpulan Teknis`, `Tanda Tangan BAP`).
  7. Edit `owner_name` sementara → Simpan Draf → Reset ke nilai Booking → Simpan Draf (tidak memutasi `clients.name`).
  8. Tab Dokumentasi: markup kamera (`capture="environment"`) & galeri (`multiple`) terverifikasi; buat kategori `'Nameplate & Area Kerja'`; unggah 2 foto; isi caption manual `'Foto Nameplate Demag QA'`; hapus 1 foto via modal konfirmasi (`Ya, Hapus Foto`).
  9. `Selesaikan Dokumentasi Lapangan` (`POST /inspections/:id/submit` → `200`).
  10. Halaman `/app/bap`: **tidak** ada tombol `Tambah BAP`/`Buat BAP`, simpan draf (`200`), tanda tangan PIC di canvas (`POST /signatures` → `201`), finalisasi otomatis ke `FINAL`, modal `Bagikan BAP` terisi `081300008888` dan **tanpa** QR Code.
  11. Halaman `/app/lhpp`: unggah `.docx` & klik `Unggah dan Kirim ke Admin` (`POST /submit-to-admin` → `200`), input upload terkunci pasca-kirim.
  12. RBAC negatif: 4 rute terlarang (`/app/users`, `/app/reminders`, `/app/distributions`, `/app/audit-log`) diblokir.

### B. Bukti Konsistensi PostgreSQL (`verify-db`)
- `orders`: 1 baris, `status = 'MENUNGGU_DOKUMEN'`, `client_name = 'PT QA Inspector 2026'` (**tidak** bermutasi oleh override LHPP).
- `inspections`: **tepat 1 baris** (`status = 'TERKIRIM'`, `general_data = {}` setelah reset, `inspected_at` terisi).
- `inspection_doc_categories`: 1 baris aktif `'Nameplate & Area Kerja'`.
- `file_attachments`: 2 baris foto — 1 aktif (`deleted_at = null`, `caption = 'Foto Nameplate Demag QA'`, `order_id`/`object_id`/`activity_id`/`doc_category_id`/`uploaded_by` terisi akurat) dan 1 soft-deleted (`deleted_at` terisi).
- `bap_documents`: 1 baris, `status = 'FINAL'`, `inspector_signature_file_id` & `client_signature_file_id` tersimpan permanen, `client_signer_name = 'PIC Perusahaan QA'`.
- `lhpp_documents`: 1 baris, `status = 'MENUNGGU_REVIEW_ADMIN'`, `source_file_id` terisi.
- `notifications`: notifikasi `LHPP_SUBMITTED_TO_ADMIN` terkirim ke akun Admin Kantor.

### C. Pembersihan Data Sintetis
- Dev server backend & frontend dihentikan; direktori `.local/qa-inspector/` dihapus.
- Hitungan database `urd_dev` kembali ke baseline: `orders_count: 14`, `clients_count: 11`, `qa_orders: 0`, `qa_clients: 0`, `qa_users_active: 0`, `marketing_user_intact: 1`.

---

## 5. Hasil Pengujian Responsif (6 Viewport × 6 Rute)

Matriks overflow horizontal (`scrollWidth <= innerWidth + 1`) pada rute `/app/dashboard`, `/app/bap`, `/app/lhpp`, `/app/schedule`, `/app/orders`, `/app/settings`:

| Viewport | Kategori | Overflow Check | Inspeksi Visual Screenshot |
|---|---|---|---|
| `360×800` | Mobile kecil | **6/6 PASS** (`0` overflow) | `mobile_360_dashboard.png` rapi; `mobile_360_bap.png` setelah perbaikan `BUG-INSP-28` bersih tanpa overlap pill (`scrollWidth = 360 === innerWidth = 360`). |
| `390×844` | Mobile standar | **6/6 PASS** (`0` overflow) | `mobile_390_schedule.png` bersih, kartu jadwal & navigasi bawah proporsional. |
| `430×932` | Mobile besar | **6/6 PASS** (`0` overflow) | Terverifikasi zero overflow via automated DOM check. |
| `768×1024` | Tablet | **6/6 PASS** (`0` overflow) | `tablet_768_bap.png` menampilkan layout kartu (bukan tabel sempit), seluruh tombol & filter nyaman disentuh. |
| `1366×768` | Laptop/Desktop | **6/6 PASS** (`0` overflow) | `desktop_1366_lhpp.png` bersih menampilkan `Menunggu Review Admin`, `Word Terunggah`, tanpa QR Code, tanpa modal tertinggal. |
| `1440×900` | Desktop lebar | **6/6 PASS** (`0` overflow) | `desktop_1440_dashboard.png` bersih, KPI card, filter, dan kartu tugas lapangan rapi. |

---

## 6. Batasan Pengujian & Risiko Tersisa

| Item | Status | Keterangan & Dampak |
|---|---|---|
| Kamera fisik perangkat HP (`capture="environment"`) | **`NOT TESTED`** | Markup `<input type="file" capture="environment">` dan alur upload galeri multi-file sudah lulus di desktop headless Chrome; namun pengujian hardware kamera langsung pada ponsel Android/iOS belum dilakukan karena keterbatasan perangkat fisik. |
| Subagent `browser` (Chrome DevTools MCP) | **`BLOCKED`** | `DevToolsActivePort` tidak aktif di host; dimitigasi penuh dengan headless Google Chrome (`puppeteer-core`). |
| QR Code pada PDF **LHPP** (di luar BAP) | Risiko rendah / catatan lintas-tahap | Dokumen **BAP** sudah dipastikan **bebas QR Code** di PDF, DOCX, dan UI modal. Namun `backend/src/services/pdf-generator.js:3534-3537` masih menyematkan QR pada **LHPP PDF** — perlu keputusan produk pada Tahap 3 (Admin Kantor) apakah QR LHPP dipertahankan untuk verifikasi publik atau dihapus. |
| Komponen frontend legacy tidak terpakai | Catatan pemeliharaan | Beberapa file legacy (`StartInspectionModal.jsx`, `StepChecklist*`, `StepConclusion`, `StepPhotosFindings`, `StepSignatures`, `LhppTechnicalForm`, `PrepareBapModal`, `RejectAssignmentModal`) masih ada di repo dan sengaja tidak dihapus sebelum audit dependensi menyeluruh. |
| Auto-accept penugasan Inspector | Sesuai keputusan bisnis | Sesuai migrasi `044_auto_accept_inspector_assignments.sql`, endpoint konfirmasi terima/tolak memang mengembalikan `403 ASSIGNMENT_CONFIRMATION_DISABLED` dan penugasan langsung berstatus `DITERIMA`. |
| Pemotongan nomor BAP di kartu 360px | Catatan polish (P3) | Pada `360×800`, nomor `BAP-URD/2026/XII/00...` terpotong elipsis di sebelah 2 badge kanan (`FINAL`, `Sudah TTD PIC`), namun tetap terlihat penuh saat membuka `Detail BAP`. |

---

**Tahap 2 (Inspector) dinyatakan selesai dan berhenti di sini untuk review sebelum melanjutkan ke Tahap 3 (Admin Kantor).**
