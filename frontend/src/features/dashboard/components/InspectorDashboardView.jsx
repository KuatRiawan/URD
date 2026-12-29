import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import {
  ClipboardText,
  MagnifyingGlass,
  SquaresFour,
  Table,
  X
} from '@phosphor-icons/react';
import { PageHeader } from '../../../components/ui/PageHeader.jsx';
import { useToast } from '../../../components/ui/FeedbackProvider.jsx';
import { EmptyState, PaginationBar } from '../../../components/feedback/StateViews.jsx';
import { useClientPagination } from '../../../lib/hooks/useClientPagination.js';
import { InspectorMetricCards } from './InspectorMetricCards.jsx';
import { InspectorUnitCard } from './InspectorUnitCard.jsx';
import { InspectorUnitTable } from './InspectorUnitTable.jsx';
import { AssignmentDetailModal } from './AssignmentDetailModal.jsx';
import { InspectionDetailModal } from '../../inspections/components/InspectionDetailModal.jsx';
import { PdfPreviewModal } from '../../inspections/components/PdfPreviewModal.jsx';
import { prepareOfflineInspections } from '../../../lib/utils/inspection-offline-cache.js';
import { api } from '../../../lib/api/axios.js';
import { refreshInspectorSchedule } from '../../../lib/utils/inspector-schedule-cache.js';

const TITLE_PREFIXES = new Set(['ir', 'ir.', 'dr', 'dr.', 'drs', 'drs.', 'h', 'h.', 'hj', 'hj.', 'prof', 'prof.', 'st', 'st.', 'mt', 'mt.']);
function getGreetingName(fullName) {
  const parts = String(fullName || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'Inspector';
  const nonTitle = parts.find((p) => !TITLE_PREFIXES.has(p.toLowerCase().replace(/,$/, '')));
  return (nonTitle || parts[0]).replace(/,$/, '');
}

export function InspectorDashboardView({
  user,
  loadSummary,
  categorizedUnits,
  assignedUnits,
  pendingAk3Approvals = [],
  fieldTab,
  setFieldTab,
  _displayMode,
  setDisplayMode,
  fieldViewMode,
  setFieldViewMode,
  fieldSearch,
  setFieldSearch,
  filteredUnitsForTab,
  _matchesSearch
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const toast = useToast();
  const activeInspectionId = searchParams.get('inspectionId') || null;
  const [openingInspection, setOpeningInspection] = useState(false);
  const [pdfPreviewModalOpen, setPdfPreviewModalOpen] = useState(false);
  const [previewPdfUrl, setPreviewPdfUrl] = useState(null);
  const [previewPdfTitle, setPreviewPdfTitle] = useState('');
  const [previewPdfFilename, setPreviewPdfFilename] = useState('');
  const [actionError, setActionError] = useState('');

  useEffect(() => {
    if (actionError) {
      toast(actionError, 'error');
      setActionError('');
    }
  }, [actionError, toast]);

  const [selectedDetailKey, setSelectedDetailKey] = useState(null);
  const selectedDetailUnit = selectedDetailKey
    ? assignedUnits.find((u) => (u.activity_id || `${u.order_id}-${u.object_id}`) === selectedDetailKey) || null
    : null;
  const setSelectedDetailUnit = (unit) => {
    setSelectedDetailKey(unit ? (unit.activity_id || `${unit.order_id}-${unit.object_id}`) : null);
  };
  const [offlineReadiness, setOfflineReadiness] = useState(null);

  useEffect(() => {
    if (!user?.id) return undefined;
    let cancelled = false;
    let preparing = false;
    const prepare = async () => {
      if (preparing || !navigator.onLine || document.visibilityState === 'hidden') return;
      preparing = true;
      try {
        const status = await prepareOfflineInspections({
          api, userId: user.id, assignedUnits, cancelled: () => cancelled
        });
        if (!cancelled) setOfflineReadiness(status);
      } finally {
        preparing = false;
      }
    };

    void prepare();
    window.addEventListener('online', prepare);
    document.addEventListener('visibilitychange', prepare);
    const retryTimer = window.setInterval(prepare, 30000);
    return () => {
      cancelled = true;
      clearInterval(retryTimer);
      window.removeEventListener('online', prepare);
      document.removeEventListener('visibilitychange', prepare);
    };
  }, [assignedUnits, user?.id]);

  useEffect(() => {
    if (!user?.id) return undefined;
    const prepareAgenda = () => {
      if (navigator.onLine) void refreshInspectorSchedule(api, user.id).catch(() => {});
    };
    prepareAgenda();
    window.addEventListener('online', prepareAgenda);
    return () => window.removeEventListener('online', prepareAgenda);
  }, [user?.id]);

  const readinessLabel = offlineReadiness?.attempted
    ? `${offlineReadiness.ready}/${offlineReadiness.attempted} draf tersedia offline`
    : null;

  // Pulihkan sesi inspeksi jika halaman di-reload oleh browser mobile saat mengambil foto (hanya pada initial mount)
  useEffect(() => {
    const urlId = searchParams.get('inspectionId');
    if (urlId) {
      try {
        sessionStorage.setItem('urd_active_inspection_id', urlId);
      } catch {
        void 0;
      }
    } else {
      try {
        const storedId = sessionStorage.getItem('urd_active_inspection_id');
        if (storedId) {
          setSearchParams(
            (prev) => {
              const next = new URLSearchParams(prev);
              next.set('inspectionId', storedId);
              return next;
            },
            { replace: true }
          );
        }
      } catch {
        void 0;
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const unitPagination = useClientPagination(
    filteredUnitsForTab,
    15,
    `${fieldTab}|${fieldSearch}|${fieldViewMode}`
  );

  const handleOpenInspection = async (u) => {
    if (openingInspection) return;
    if (u.inspection_submitted_by_another) {
      setActionError('Pemeriksaan ini sudah dikirim oleh Inspector lain. Hubungi Admin Kantor untuk laporan yang sudah dikirim atau Marketing untuk aktivitas baru.');
      return;
    }
    const targetId = u.inspection_id;
    const needsStart = u.activity_id && u.inspection_status === 'DRAF' && !u.inspected_at && navigator.onLine;
    if (targetId && !needsStart) {
      try {
        sessionStorage.setItem('urd_active_inspection_id', targetId);
      } catch {
        void 0;
      }
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set('inspectionId', targetId);
          return next;
        },
        { replace: true }
      );
      return;
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setActionError(
        u.team_available
          ? 'Hubungkan perangkat ke internet untuk mengambil unit dan memastikan belum ditangani rekan Anda.'
          : 'Aktivitas ini belum memiliki draf. Buka pemeriksaannya sekali saat online agar tersedia di perangkat.'
      );
      return;
    }
    try {
      setOpeningInspection(true);
      const res = await api.post('/inspections/start', {
        orderId: u.order_id,
        objectId: u.object_id,
        ...(u.activity_id ? { activityId: u.activity_id } : {})
      });
      const newId = res.data?.inspection?.id;
      if (newId) {
        try {
          sessionStorage.setItem('urd_active_inspection_id', newId);
        } catch {
          void 0;
        }
        setSearchParams(
          (prev) => {
            const next = new URLSearchParams(prev);
            next.set('inspectionId', newId);
            return next;
          },
          { replace: true }
        );
      }
      if (loadSummary) loadSummary(true);
    } catch (err) {
      if ([403, 409].includes(err.response?.status)) loadSummary?.(true);
      setActionError(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Gagal membuka lembar pemeriksaan.'
      );
    } finally {
      setOpeningInspection(false);
    }
  };

  const handleCloseInspection = () => {
    try {
      sessionStorage.removeItem('urd_active_inspection_id');
    } catch {
      void 0;
    }
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('inspectionId');
        return next;
      },
      { replace: true }
    );
    if (loadSummary) loadSummary(true);
  };

  const handlePreviewPdf = async (endpoint, title, filename) => {
    try {
      const res = await api.get(endpoint, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      setPreviewPdfUrl(url);
      setPreviewPdfTitle(title);
      setPreviewPdfFilename(filename || 'dokumen.pdf');
      setPdfPreviewModalOpen(true);
    } catch {
      setActionError('Gagal memuat pratinjau dokumen PDF.');
    }
  };


  return (
    <div className="space-y-4 sm:space-y-6">
      {/* ============================================================== */}
      {/* TAMPILAN MOBILE: Ringkas, Ergonomis, Khusus Operasional Lapangan */}
      {/* ============================================================== */}
      <div className="sm:hidden space-y-3.5">
        {/* 1. Header Ringkas + Status Offline/Sync */}
        <div className="flex items-center justify-between gap-2 pt-1">
          <div>
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block leading-tight">
              Halo, {getGreetingName(user?.fullName)}
            </span>
            <h1 className="text-xl font-black text-slate-900 dark:text-white tracking-tight">
              Tugas Riksa Uji
            </h1>
          </div>
          {readinessLabel && (
            <span className="text-right text-xs text-slate-600 dark:text-slate-300">{readinessLabel}</span>
          )}
        </div>

        {/* 2. Antrean Pengesahan LHPP (AK3 Spesialis) bila ditugaskan */}
        {pendingAk3Approvals.length > 0 && (
          <section className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-bold text-amber-900 dark:text-amber-200">
                Antrean Pengesahan LHPP (Ahli K3)
              </h2>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-200/80 dark:bg-amber-900 text-amber-900 dark:text-amber-100">
                {pendingAk3Approvals.length}
              </span>
            </div>
            <div className="space-y-1.5">
              {pendingAk3Approvals.map((item) => (
                <div
                  key={item.id}
                  className="rounded-lg bg-white dark:bg-slate-900 border border-amber-200/70 dark:border-amber-800/60 p-2.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{item.object_name}</div>
                    <div className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
                      {item.client_name} · {item.category_code || item.category_name}
                    </div>
                  </div>
                  <Link
                    to={`/app/lhpp?lhppId=${encodeURIComponent(item.id)}`}
                    className="shrink-0 inline-flex items-center min-h-[36px] px-2.5 rounded-lg bg-amber-600 text-white text-[11px] font-bold hover:bg-amber-700"
                  >
                    Tinjau
                  </Link>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* 3. Floating Search Bar */}
        <div className="relative">
          <input
            type="search"
            aria-label="Cari alat, nomor seri, klien, atau nomor dokumen PO/SPK"
            value={fieldSearch}
            onChange={(e) => {
              if (!fieldSearch && e.target.value) setFieldTab('ALL');
              setFieldSearch(e.target.value);
            }}
            placeholder="Cari alat, seri, klien, atau PO"
            className="w-full h-11 pl-3.5 pr-12 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#C81E1E]/20 focus:border-[#C81E1E] shadow-2xs"
          />
          {fieldSearch ? (
            <button
              type="button"
              onClick={() => setFieldSearch('')}
              aria-label="Hapus kata kunci pencarian"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 h-9 w-9 inline-flex items-center justify-center rounded-lg cursor-pointer"
            >
              <X size={15} weight="bold" aria-hidden="true" />
            </button>
          ) : (
            <div className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none">
              <MagnifyingGlass size={16} weight="bold" aria-hidden="true" />
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter tugas">
          {[
            ['TODAY', 'Hari Ini', categorizedUnits.today.length],
            ['PENDING', 'Belum Selesai', categorizedUnits.pending.length],
            ['UPCOMING', 'Mendatang', categorizedUnits.upcoming.length],
            ['COMPLETED', 'Selesai', categorizedUnits.completed.length],
            ['ALL', 'Semua', assignedUnits.length]
          ].map(([key, label, count]) => (
            <button key={key} type="button" aria-pressed={fieldTab === key}
              onClick={() => { setFieldTab(key); setDisplayMode('TABBED'); }}
              className={`min-h-11 flex-auto rounded-lg px-2 text-xs font-semibold ${fieldTab === key
                ? 'bg-[#C81E1E] text-white'
                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-800'}`}>
              {label} ({count})
            </button>
          ))}
        </div>

        {/* 5. Daftar Unit Alat Mobile */}
        <div className="space-y-3 pt-1">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-black text-slate-900 dark:text-white tracking-tight">
              Daftar Unit Pemeriksaan
            </h2>
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 rounded-full">
              {filteredUnitsForTab.length} Unit
            </span>
          </div>

          {filteredUnitsForTab.length === 0 ? (
            <EmptyState
              title="Tidak Ada Unit pada Kategori Ini"
              description={
                fieldSearch
                  ? 'Tidak ada unit alat yang cocok dengan kata kunci pencarian.'
                  : 'Belum ada unit riksa uji pada kelompok status ini.'
              }
            />
          ) : (
            <div className="space-y-3">
              {unitPagination.paginatedItems.map((u) => (
                <InspectorUnitCard
                  key={u.activity_id || `${u.order_id}-${u.object_id}`}
                  unit={u}
                  onOpenInspection={handleOpenInspection}
                  onOpenDetailModal={setSelectedDetailUnit}
                  onPreviewPdf={handlePreviewPdf}
                />
              ))}
              <PaginationBar
                page={unitPagination.page}
                limit={unitPagination.limit}
                total={unitPagination.total}
                onPageChange={unitPagination.setPage}
                itemLabel="unit"
              />
            </div>
          )}
        </div>
      </div>

      {/* ============================================================== */}
      {/* TAMPILAN DESKTOP & TABLET: Profesional, Efisien, Bebas Slop   */}
      {/* ============================================================== */}
      <div className="hidden sm:block space-y-6">
        {/* Header Halaman Desktop */}
        <PageHeader
          title="Dasbor Lapangan Inspector"
          subtitle="Pelaksanaan riksa uji lapangan, pengisian Data Umum & Dokumentasi LHPP, serta Berita Acara (BAP)."
          actions={
            <div className="flex items-center gap-2">
              {readinessLabel && (
                <span className="text-xs text-slate-600 dark:text-slate-300">{readinessLabel}</span>
              )}
              <Link
                to="/app/bap"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#C81E1E] px-4 min-h-[44px] text-xs sm:text-sm font-bold text-white hover:bg-[#a61717] active:scale-[0.98] transition-all shadow-xs"
              >
                <ClipboardText size={16} weight="bold" aria-hidden="true" />
                <span>Berita Acara (BAP)</span>
              </Link>
            </div>
          }
        />

        {pendingAk3Approvals.length > 0 && (
          <section className="rounded-2xl border border-amber-200 dark:border-amber-800 bg-amber-50/60 dark:bg-amber-950/25 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-amber-950 dark:text-amber-100">
                  Antrean Pengesahan LHPP (Ahli K3)
                </h2>
                <p className="text-xs text-amber-800 dark:text-amber-300">
                  Dokumen LHPP yang telah lolos QC Admin dan ditugaskan kepada Anda sesuai kompetensi aktif.
                </p>
              </div>
              <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-amber-200/80 dark:bg-amber-900 text-amber-950 dark:text-amber-100">
                {pendingAk3Approvals.length} Menunggu Pengesahan
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {pendingAk3Approvals.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl bg-white dark:bg-slate-900 border border-amber-200/80 dark:border-amber-800/60 p-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{item.object_name}</div>
                    <div className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
                      {item.client_name} · {item.po_number || item.order_no}
                    </div>
                    <div className="text-[11px] text-amber-800 dark:text-amber-300">
                      Bidang: {item.category_name || item.category_code} · Inspector: {item.inspector_name}
                    </div>
                  </div>
                  <Link
                    to={`/app/lhpp?lhppId=${encodeURIComponent(item.id)}`}
                    className="shrink-0 inline-flex items-center min-h-[36px] px-3 rounded-lg bg-amber-600 text-white text-xs font-bold hover:bg-amber-700"
                  >
                    Tinjau &amp; Sahkan
                  </Link>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* 4 Kartu Status Lapangan Ringkas Desktop */}
        <InspectorMetricCards
          categorizedUnits={categorizedUnits}
          fieldTab={fieldTab}
          setFieldTab={setFieldTab}
          setDisplayMode={setDisplayMode}
        />

        {/* Kontrol Pencarian, Pilihan Tab, dan Tampilan Desktop */}
        <section className="bg-white dark:bg-[#151821] border border-black/[0.06] dark:border-white/[0.08] rounded-2xl shadow-[0_1px_2px_rgba(0,0,0,0.03),0_8px_24px_-4px_rgba(0,0,0,0.03)] overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-black/[0.06] dark:border-white/[0.07] bg-[#F5F5F7]/50 dark:bg-[#11141C] space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <span>Daftar Unit Operasional Riksa Uji</span>
                <span className="inline-flex items-center justify-center px-2.5 py-0.5 text-xs font-bold rounded-full bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                  {assignedUnits.length} Unit
                </span>
              </h2>

              {/* Tombol Pengatur Tampilan Desktop (Kartu vs Tabel) */}
              <div className="flex items-center gap-2">
                <div className="inline-flex items-center p-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-2xs">
                  <button
                    type="button"
                    onClick={() => setFieldViewMode('CARDS')}
                    className={`inline-flex items-center gap-1.5 min-h-9 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                      fieldViewMode === 'CARDS'
                        ? 'bg-[#C81E1E] text-white shadow-2xs font-bold'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <SquaresFour size={14} weight="bold" />
                    <span>Kartu</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFieldViewMode('TABLE')}
                    className={`inline-flex items-center gap-1.5 min-h-9 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                      fieldViewMode === 'TABLE'
                        ? 'bg-[#C81E1E] text-white shadow-2xs font-bold'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Table size={14} weight="bold" />
                    <span>Tabel</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Kolom Pencarian Cepat & Tab Navigasi Lapangan Desktop */}
            <div className="flex flex-col xl:flex-row xl:items-center gap-3 pt-1">
              <div className="relative flex-1">
                <MagnifyingGlass
                  size={16}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="search"
                  aria-label="Cari nama objek alat, nomor seri, nama klien, atau nomor dokumen PO/SPK"
                  placeholder="Cari nama objek alat, nomor seri, nama klien, atau nomor PO/SPK..."
                  value={fieldSearch}
                  onChange={(e) => {
              if (!fieldSearch && e.target.value) setFieldTab('ALL');
              setFieldSearch(e.target.value);
            }}
                  className="w-full pl-9 pr-9 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#C81E1E]/20 focus:border-[#C81E1E]"
                />
                {fieldSearch && (
                  <button
                    type="button"
                    onClick={() => setFieldSearch('')}
                    aria-label="Hapus kata kunci pencarian"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                  >
                    <X size={14} weight="bold" aria-hidden="true" />
                  </button>
                )}
              </div>

              {/* Tab Filter Lapangan */}
              <div className="inline-flex items-center p-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/80 overflow-x-auto scrollbar-none">
                <button
                  type="button"
                  onClick={() => setFieldTab('ALL')}
                  className={`inline-flex items-center min-h-9 px-3 py-1.5 rounded-lg text-xs font-bold transition-all shrink-0 cursor-pointer ${
                    fieldTab === 'ALL'
                      ? 'bg-white dark:bg-slate-900 text-[#C81E1E] dark:text-rose-400 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Semua ({assignedUnits.length})
                </button>
                <button
                  type="button"
                  onClick={() => setFieldTab('TODAY')}
                  className={`inline-flex items-center min-h-9 px-3 py-1.5 rounded-lg text-xs font-bold transition-all shrink-0 cursor-pointer ${
                    fieldTab === 'TODAY'
                      ? 'bg-white dark:bg-slate-900 text-[#C81E1E] dark:text-rose-400 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Hari Ini ({categorizedUnits.today.length})
                </button>
                <button
                  type="button"
                  onClick={() => setFieldTab('PENDING')}
                  className={`inline-flex items-center min-h-9 px-3 py-1.5 rounded-lg text-xs font-bold transition-all shrink-0 cursor-pointer ${
                    fieldTab === 'PENDING'
                      ? 'bg-white dark:bg-slate-900 text-[#C81E1E] dark:text-rose-400 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Belum Selesai ({categorizedUnits.pending.length})
                </button>
                <button
                  type="button"
                  onClick={() => setFieldTab('UPCOMING')}
                  className={`inline-flex items-center min-h-9 px-3 py-1.5 rounded-lg text-xs font-bold transition-all shrink-0 cursor-pointer ${
                    fieldTab === 'UPCOMING'
                      ? 'bg-white dark:bg-slate-900 text-[#C81E1E] dark:text-rose-400 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Mendatang ({categorizedUnits.upcoming.length})
                </button>
                <button
                  type="button"
                  onClick={() => setFieldTab('COMPLETED')}
                  className={`inline-flex items-center min-h-9 px-3 py-1.5 rounded-lg text-xs font-bold transition-all shrink-0 cursor-pointer ${
                    fieldTab === 'COMPLETED'
                      ? 'bg-white dark:bg-slate-900 text-[#C81E1E] dark:text-rose-400 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Selesai ({categorizedUnits.completed.length})
                </button>
              </div>
            </div>
          </div>

          {/* Konten Daftar Desktop */}
          {filteredUnitsForTab.length === 0 ? (
            <div className="p-12 text-center">
              <EmptyState
                title="Tidak Ada Unit pada Kategori Ini"
                description={
                  fieldSearch
                    ? 'Tidak ada unit alat yang cocok dengan kata kunci pencarian.'
                    : 'Belum ada unit riksa uji pada kelompok status ini.'
                }
              />
            </div>
          ) : fieldViewMode === 'CARDS' ? (
            <div className="p-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {unitPagination.paginatedItems.map((u) => (
                <InspectorUnitCard
                  key={u.activity_id || `${u.order_id}-${u.object_id}`}
                  unit={u}
                  onOpenInspection={handleOpenInspection}
                  onOpenDetailModal={setSelectedDetailUnit}
                  onPreviewPdf={handlePreviewPdf}
                />
              ))}
            </div>
          ) : (
            <InspectorUnitTable
              units={unitPagination.paginatedItems}
              onOpenInspection={handleOpenInspection}
              onOpenDetailModal={setSelectedDetailUnit}
            />
          )}
          {unitPagination.total > 0 && (
            <div className="p-4 border-t border-black/[0.06] dark:border-white/[0.07]">
              <PaginationBar
                page={unitPagination.page}
                limit={unitPagination.limit}
                total={unitPagination.total}
                onPageChange={unitPagination.setPage}
                itemLabel="unit"
              />
            </div>
          )}
        </section>
      </div>

      {/* Modal Lembar Kerja Riksa Uji Terpadu */}
      {activeInspectionId && (
        <InspectionDetailModal
          inspectionId={activeInspectionId}
          onClose={handleCloseInspection}
          isInspector={true}
          user={user}
          onSaved={() => {
            if (loadSummary) loadSummary(true);
          }}
          onPreviewPdf={handlePreviewPdf}
        />
      )}

      {/* Modal Detail Tugas & Surat Tugas */}
      {selectedDetailUnit && (
        <AssignmentDetailModal
          isOpen={Boolean(selectedDetailUnit)}
          onClose={() => setSelectedDetailUnit(null)}
          unit={selectedDetailUnit}
          onOpenInspection={handleOpenInspection}
          onPreviewPdf={handlePreviewPdf}
        />
      )}

      {/* Modal Pratinjau Dokumen PDF Resmi */}
      {pdfPreviewModalOpen && (
        <PdfPreviewModal
          open={pdfPreviewModalOpen}
          onClose={() => {
            setPdfPreviewModalOpen(false);
            if (previewPdfUrl) {
              window.URL.revokeObjectURL(previewPdfUrl);
              setPreviewPdfUrl(null);
            }
          }}
          title={previewPdfTitle}
          pdfUrl={previewPdfUrl}
          filename={previewPdfFilename}
        />
      )}
    </div>
  );
}
