import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import {
  ArrowRight,
  CheckCircle,
  ClipboardText,
  CloudArrowDown,
  MagnifyingGlass,
  Plus,
  SquaresFour,
  Table,
  X
} from '@phosphor-icons/react';
import { PageHeader } from '../../../components/ui/PageHeader.jsx';
import { useToast } from '../../../components/ui/FeedbackProvider.jsx';
import { EmptyState } from '../../../components/feedback/StateViews.jsx';
import { InspectorMetricCards } from './InspectorMetricCards.jsx';
import { InspectorUnitCard } from './InspectorUnitCard.jsx';
import { InspectorUnitTable } from './InspectorUnitTable.jsx';
import { AssignmentDetailModal } from './AssignmentDetailModal.jsx';
import { InspectionDetailModal } from '../../inspections/components/InspectionDetailModal.jsx';
import { PdfPreviewModal } from '../../inspections/components/PdfPreviewModal.jsx';
import { api } from '../../../lib/api/axios.js';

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

  // Modal Detail Tugas & Persiapan Offline
  const [selectedDetailUnit, setSelectedDetailUnit] = useState(null);
  const [preparingOffline, setPreparingOffline] = useState(false);

  // Auto-prefetch detail inspeksi aktif ke localStorage saat online agar langsung siap dibuka offline
  useEffect(() => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return undefined;
    const activeIds = assignedUnits
      .filter((u) => u.inspection_id && !['SELESAI', 'DIBATALKAN'].includes(u.unit_status))
      .map((u) => u.inspection_id)
      .slice(0, 15);
    if (!activeIds.length) return undefined;

    let cancelled = false;
    (async () => {
      for (const id of activeIds) {
        if (cancelled) break;
        const cacheKey = `urd_offline_inspection_${id}`;
        try {
          const existing = localStorage.getItem(cacheKey);
          if (existing) {
            const parsed = JSON.parse(existing);
            if (parsed?.cachedAt && Date.now() - parsed.cachedAt < 5 * 60 * 1000) continue;
          }
          const res = await api.get(`/inspections/${id}`);
          if (!cancelled && res?.data) {
            localStorage.setItem(cacheKey, JSON.stringify({ data: res.data, cachedAt: Date.now() }));
          }
        } catch {
          // Abaikan kegagalan prefetch latar belakang
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [assignedUnits]);

  const handlePrepareOffline = async () => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      toast('Perangkat sedang offline. Sambungkan internet terlebih dahulu untuk mengunduh data tugas.', 'error');
      return;
    }
    const activeUnits = assignedUnits
      .filter((u) => !['SELESAI', 'DIBATALKAN'].includes(u.unit_status))
      .slice(0, 15);
    if (!activeUnits.length) {
      toast('Tidak ada unit tugas aktif yang perlu disiapkan untuk mode offline.', 'info');
      return;
    }
    setPreparingOffline(true);
    let readyCount = 0;
    try {
      for (const u of activeUnits) {
        try {
          let inspId = u.inspection_id;
          if (!inspId) {
            const started = await api.post('/inspections/start', {
              orderId: u.order_id,
              objectId: u.object_id
            });
            inspId = started.data?.inspection?.id;
          }
          if (inspId) {
            const detailRes = await api.get(`/inspections/${inspId}`);
            if (detailRes?.data) {
              localStorage.setItem(
                `urd_offline_inspection_${inspId}`,
                JSON.stringify({ data: detailRes.data, cachedAt: Date.now() })
              );
              readyCount += 1;
            }
          }
        } catch {
          // Lanjut ke unit berikutnya
        }
      }
      if (loadSummary) await loadSummary(true);
      toast(
        readyCount > 0
          ? `${readyCount} unit tugas siap dikerjakan 100% tanpa sinyal (Mode Offline).`
          : 'Gagal menyiapkan data offline. Periksa koneksi internet Anda.',
        readyCount > 0 ? 'success' : 'error'
      );
    } finally {
      setPreparingOffline(false);
    }
  };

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

  const handleOpenInspection = async (u) => {
    const targetId = u.inspection_id;
    if (targetId) {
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
        'Unit ini belum disiapkan untuk mode offline. Klik "Siapkan Offline" di Dasbor saat masih ada sinyal sebelum masuk area tanpa jaringan.'
      );
      return;
    }
    try {
      setOpeningInspection(true);
      const res = await api.post('/inspections/start', {
        orderId: u.order_id,
        objectId: u.object_id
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

  const activeTodayUnit =
    categorizedUnits.today.find((u) => u.unit_status !== 'SELESAI') ||
    categorizedUnits.today[0];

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
          <button
            type="button"
            disabled={preparingOffline}
            onClick={handlePrepareOffline}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 cursor-pointer shrink-0 shadow-2xs"
            title="Unduh semua formulir tugas aktif agar siap dikerjakan tanpa internet"
          >
            <CloudArrowDown size={15} weight="bold" className="text-[#C81E1E]" />
            <span>{preparingOffline ? 'Menyiapkan…' : 'Siapkan Offline'}</span>
          </button>
        </div>

        {/* 2. Floating Search Bar */}
        <div className="relative">
          <input
            type="search"
            aria-label="Cari alat, nomor seri, klien, atau nomor PO"
            value={fieldSearch}
            onChange={(e) => setFieldSearch(e.target.value)}
            placeholder="Cari alat, nomor seri, klien, PO..."
            className="w-full h-11 pl-3.5 pr-10 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#C81E1E]/20 focus:border-[#C81E1E] shadow-2xs"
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

        {/* 3. Horizontal Pill Categories (Scrollable) */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none -mx-3.5 px-3.5">
          <button
            type="button"
            onClick={() => {
              setFieldTab('ALL');
              setDisplayMode('TABBED');
            }}
            className={`min-h-10 px-3.5 py-2 rounded-xl text-xs font-bold shrink-0 transition-all cursor-pointer select-none active:scale-95 ${
              fieldTab === 'ALL'
                ? 'bg-[#C81E1E] text-white shadow-xs'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800'
            }`}
          >
            Semua ({assignedUnits.length})
          </button>

          <button
            type="button"
            onClick={() => {
              setFieldTab('TODAY');
              setDisplayMode('TABBED');
            }}
            className={`min-h-10 px-3.5 py-2 rounded-xl text-xs font-bold shrink-0 transition-all cursor-pointer select-none active:scale-95 ${
              fieldTab === 'TODAY'
                ? 'bg-[#C81E1E] text-white shadow-xs'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800'
            }`}
          >
            Hari Ini ({categorizedUnits.today.length})
          </button>

          <button
            type="button"
            onClick={() => {
              setFieldTab('PENDING');
              setDisplayMode('TABBED');
            }}
            className={`min-h-10 px-3.5 py-2 rounded-xl text-xs font-bold shrink-0 transition-all cursor-pointer select-none active:scale-95 ${
              fieldTab === 'PENDING'
                ? 'bg-[#C81E1E] text-white shadow-xs'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800'
            }`}
          >
            Belum Selesai ({categorizedUnits.pending.length})
          </button>

          <button
            type="button"
            onClick={() => {
              setFieldTab('UPCOMING');
              setDisplayMode('TABBED');
            }}
            className={`min-h-10 px-3.5 py-2 rounded-xl text-xs font-bold shrink-0 transition-all cursor-pointer select-none active:scale-95 ${
              fieldTab === 'UPCOMING'
                ? 'bg-[#C81E1E] text-white shadow-xs'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800'
            }`}
          >
            Mendatang ({categorizedUnits.upcoming.length})
          </button>

          <button
            type="button"
            onClick={() => {
              setFieldTab('COMPLETED');
              setDisplayMode('TABBED');
            }}
            className={`min-h-10 px-3.5 py-2 rounded-xl text-xs font-bold shrink-0 transition-all cursor-pointer select-none active:scale-95 ${
              fieldTab === 'COMPLETED'
                ? 'bg-[#C81E1E] text-white shadow-xs'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800'
            }`}
          >
            Selesai ({categorizedUnits.completed.length})
          </button>
        </div>

        {/* 4. Priority Hero Card (Hari Ini) - Apple-Inspired Light Surface with URD Red Accent */}
        {activeTodayUnit && (fieldTab === 'ALL' || fieldTab === 'TODAY') && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between px-0.5">
              <h2 className="text-xs font-semibold text-[#6E6E73] dark:text-[#98989D]">
                Prioritas Lapangan Hari Ini
              </h2>
              <span className="text-[10px] font-bold text-[#C81E1E] bg-[#C81E1E]/10 dark:bg-rose-950/60 px-2.5 py-0.5 rounded-full">
                Jadwal Aktif
              </span>
            </div>
            <div className="rounded-2xl bg-white dark:bg-[#151821] p-4 text-[#1D1D1F] dark:text-[#F5F5F7] shadow-[0_1px_2px_rgba(0,0,0,0.04),0_12px_28px_-6px_rgba(0,0,0,0.06)] border border-black/[0.07] dark:border-white/[0.08]">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-xl bg-[#C81E1E]/10 flex items-center justify-center shrink-0 border border-[#C81E1E]/15">
                  <ClipboardText size={22} className="text-[#C81E1E] dark:text-rose-400" weight="duotone" aria-hidden="true" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="inline-block px-2 py-0.5 rounded-md bg-[#F5F5F7] dark:bg-white/[0.06] text-[#C81E1E] dark:text-rose-300 text-[10px] font-semibold">
                    {activeTodayUnit.category_code} &bull; {activeTodayUnit.category_name}
                  </div>
                  <h3 className="text-base font-bold text-[#1D1D1F] dark:text-[#F5F5F7] mt-1 leading-snug truncate tracking-[-0.015em]">
                    {activeTodayUnit.object_name}
                  </h3>
                  <p className="text-xs text-[#6E6E73] dark:text-[#98989D] truncate mt-0.5">
                    {activeTodayUnit.client_name}
                  </p>
                </div>
              </div>

              <div className="mt-3.5 pt-3 border-t border-black/[0.06] dark:border-white/[0.07] flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono text-[#6E6E73] dark:text-[#98989D] truncate">
                  SN: {activeTodayUnit.serial_number || '-'}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedDetailUnit(activeTodayUnit)}
                    className="px-3.5 min-h-[44px] rounded-[10px] border border-black/[0.08] dark:border-white/[0.10] bg-[#F5F5F7] dark:bg-white/[0.06] text-[#1D1D1F] dark:text-[#F5F5F7] text-xs font-semibold hover:bg-black/[0.06] transition-all cursor-pointer"
                  >
                    Detail
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenInspection(activeTodayUnit)}
                    disabled={openingInspection}
                    className="inline-flex items-center gap-1.5 px-4 min-h-[44px] rounded-[10px] bg-[#C81E1E] text-white text-xs font-semibold shadow-[0_1px_2px_rgba(200,30,30,0.25)] active:scale-[0.98] transition-all cursor-pointer disabled:opacity-60"
                  >
                    <span>{openingInspection ? 'Membuka...' : 'Mulai Uji'}</span>
                    <ArrowRight size={14} weight="bold" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 5. Daftar Unit Alat Mobile */}
        <div className="space-y-3 pt-1">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-black text-slate-900 dark:text-white tracking-tight">
              Daftar Unit Pemeriksaan
            </h2>
            <span className="text-xs font-bold text-slate-500 bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 rounded-full">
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
              {filteredUnitsForTab.map((u) => (
                <InspectorUnitCard
                  key={`${u.order_id}-${u.object_id}`}
                  unit={u}
                  onOpenInspection={handleOpenInspection}
                  onOpenDetailModal={setSelectedDetailUnit}
                  onPreviewPdf={handlePreviewPdf}
                />
              ))}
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
              <button
                type="button"
                disabled={preparingOffline}
                onClick={handlePrepareOffline}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 min-h-[44px] text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 transition-all cursor-pointer shadow-2xs"
                title="Unduh semua formulir tugas aktif agar siap dikerjakan tanpa internet"
              >
                <CloudArrowDown size={16} weight="bold" className="text-[#C81E1E]" aria-hidden="true" />
                <span>{preparingOffline ? 'Menyiapkan Offline…' : 'Siapkan Offline'}</span>
              </button>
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
                  aria-label="Cari nama objek alat, nomor seri, nama klien, atau nomor PO"
                  placeholder="Cari nama objek alat, nomor seri, nama klien, atau nomor PO..."
                  value={fieldSearch}
                  onChange={(e) => setFieldSearch(e.target.value)}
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
              {filteredUnitsForTab.map((u) => (
                <InspectorUnitCard
                  key={`${u.order_id}-${u.object_id}`}
                  unit={u}
                  onOpenInspection={handleOpenInspection}
                  onOpenDetailModal={setSelectedDetailUnit}
                  onPreviewPdf={handlePreviewPdf}
                />
              ))}
            </div>
          ) : (
            <InspectorUnitTable
              units={filteredUnitsForTab}
              onOpenInspection={handleOpenInspection}
              onOpenDetailModal={setSelectedDetailUnit}
            />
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
