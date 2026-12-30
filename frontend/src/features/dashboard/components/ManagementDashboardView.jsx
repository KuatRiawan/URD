import { lazy, Suspense, useState } from 'react';
import { Link } from 'react-router';
import {
  Alarm,
  ArrowRight,
  ArrowUp,
  Briefcase,
  Buildings,
  CalendarCheck,
  CaretLeft,
  CaretRight,
  Certificate,
  ChartLineUp,
  CheckCircle,
  Clock,
  Cube,
  DownloadSimple,
  FileText,
  HourglassMedium,
  Plus,
  ShieldCheck,
  Truck,
  Users,
  UsersThree,
  WarningCircle,
  WarningOctagon,
  Wrench
} from '@phosphor-icons/react';
import { PageHeader } from '../../../components/ui/PageHeader.jsx';
import { AnimatedCounter } from '../../../components/ui/AnimatedCounter.jsx';
import { Button } from '../../../components/ui/Button.jsx';
import { Badge, statusTone } from '../../../components/ui/Badge.jsx';
import { useClientPagination } from '../../../lib/hooks/useClientPagination.js';
import { SplineAreaChart } from '../SplineAreaChart.jsx';
import { IndonesiaMapWidget } from '../IndonesiaMapWidget.jsx';
import { WorkQueueWidget } from '../WorkQueueWidget.jsx';
import { formatRelativeTime, ORDER_STATUS_LABELS, SERVICE_TYPE_LABELS } from '../../../lib/utils/format.js';
import { ExecutiveDashboardView } from './ExecutiveDashboardView.jsx';
import { DashboardCalendarCard } from './DashboardCalendarCard.jsx';

const DashboardPoCreator = lazy(() =>
  import('./DashboardPoCreator.jsx').then((module) => ({ default: module.DashboardPoCreator }))
);

/**
 * Kartu Pemantauan Beban Kerja Personel Ahli K3
 * Membantu Admin Kantor dan Pimpinan melihat kapasitas dan keseimbangan penugasan
 */
function InspectorWorkloadCard({ workload = [], className = '' }) {
  const workloadPagination = useClientPagination(workload, 6, workload.length);
  const startItem = workloadPagination.total === 0 ? 0 : (workloadPagination.page - 1) * workloadPagination.limit + 1;
  const endItem = Math.min(workloadPagination.page * workloadPagination.limit, workloadPagination.total);
  const totalPages = Math.max(1, Math.ceil(workloadPagination.total / workloadPagination.limit));

  return (
    <div className={`bg-white dark:bg-[#151821] border border-black/[0.06] dark:border-white/[0.08] rounded-2xl shadow-[0_1px_2px_rgba(0,0,0,0.03),0_8px_24px_-4px_rgba(0,0,0,0.03)] overflow-hidden flex flex-col ${className}`}>
      <div className="border-b border-black/[0.06] dark:border-white/[0.07] bg-[#F5F5F7]/60 dark:bg-[#11141C] px-5 py-3.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <UsersThree size={16} className="text-[#C81E1E] dark:text-rose-400 shrink-0" weight="bold" />
          <h2 className="text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
            Beban Kerja Ahli K3
          </h2>
        </div>
        <span className="text-[11px] font-semibold text-[#6E6E73] dark:text-[#98989D] whitespace-nowrap shrink-0">
          {workload.length} Personel
        </span>
      </div>

      <div className="flex-1 p-4 divide-y divide-slate-100 dark:divide-slate-800/80">
        {workload.length === 0 ? (
          <p className="text-xs text-slate-400 dark:text-slate-500 text-center py-6">
            Belum ada data penugasan Ahli K3 tercatat.
          </p>
        ) : (
          workloadPagination.paginatedItems.map((insp) => (
            <div key={insp.id} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                  {insp.full_name}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {insp.completed_inspections || 0} pengujian selesai
                </p>
              </div>
              <Badge
                tone={
                  Number(insp.active_assignments || 0) > 3
                    ? 'warning'
                    : Number(insp.active_assignments || 0) > 0
                    ? 'info'
                    : 'neutral'
                }
                size="xs"
              >
                {insp.active_assignments || 0} tugas aktif
              </Badge>
            </div>
          ))
        )}
      </div>

      {workload.length > 6 && (
        <div className="mt-auto border-t border-black/[0.06] dark:border-white/[0.07] px-4 py-2.5 flex items-center justify-between gap-2 text-[11px] text-[#6E6E73] dark:text-[#98989D]">
          <span className="whitespace-nowrap tabular-nums">
            {startItem}–{endItem} dari {workloadPagination.total}
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => workloadPagination.setPage(Math.max(1, workloadPagination.page - 1))}
              disabled={workloadPagination.page <= 1}
              aria-label="Halaman personel sebelumnya"
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-black/[0.08] dark:border-white/[0.10] bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <CaretLeft size={13} weight="bold" />
            </button>
            <span className="whitespace-nowrap font-semibold text-slate-700 dark:text-slate-200 tabular-nums px-1">
              Hal. {workloadPagination.page} / {totalPages}
            </span>
            <button
              type="button"
              onClick={() => workloadPagination.setPage(Math.min(totalPages, workloadPagination.page + 1))}
              disabled={workloadPagination.page >= totalPages}
              aria-label="Halaman personel berikutnya"
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-black/[0.08] dark:border-white/[0.10] bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <CaretRight size={13} weight="bold" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function ManagementDashboardView({
  user,
  data,
  loadSummary,
  refreshing,
  period,
  setPeriod
}) {
  const m = data?.metrics || {};
  const [poCreatorOpen, setPoCreatorOpen] = useState(false);

  const role = user?.role;
  const isMarketing = role === 'MARKETING';
  const isAdminKantor = role === 'ADMIN_KANTOR';
  const isPimpinan = ['PIMPINAN', 'MANAGER'].includes(role);

  if (isPimpinan) {
    return (
      <ExecutiveDashboardView
        user={user}
        data={data}
        loadSummary={loadSummary}
        refreshing={refreshing}
        period={period}
        setPeriod={setPeriod}
      />
    );
  }

  const roleHeader = isMarketing
    ? {
        title: 'Dasbor Komersial & Relasi Klien',
        subtitle: 'Pantau klien, progres Booking, dan peluang perpanjangan Suket K3.'
      }
    : isAdminKantor
    ? {
        title: 'Dasbor Operasional',
        subtitle: 'Kelola penugasan Inspector, pemeriksaan LHPP, dan distribusi dokumen.'
      }
    : {
        title: 'Dasbor Sistem',
        subtitle: 'Status platform, jejak audit operasional, dan administrasi modul'
      };

  const trendRows = Array.isArray(data?.analytics?.monthlyTrend) ? data.analytics.monthlyTrend : [];
  const periodBookingsTotal = trendRows.reduce(
    (sum, item) => sum + Number(item?.order_count ?? item?.orders ?? 0),
    0
  );
  const periodCompletedTotal = trendRows.reduce(
    (sum, item) => sum + Number(item?.completed_count ?? item?.completedUnits ?? item?.completed ?? 0),
    0
  );
  const periodLabel = { '7D': '7 hari', '30D': '30 hari', '90D': '90 hari', '1Y': '1 tahun' }[period] || 'periode ini';

  const trendChartCard = (
    <div className="bg-white dark:bg-[#151821] border border-black/[0.06] dark:border-white/[0.08] rounded-2xl shadow-[0_1px_2px_rgba(0,0,0,0.03),0_8px_24px_-4px_rgba(0,0,0,0.03)] overflow-hidden flex flex-col h-full">
      {/* Metis Card Header with Period Buttons */}
      <div className="border-b border-black/[0.06] dark:border-white/[0.07] bg-[#F5F5F7]/60 dark:bg-[#11141C] px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] flex items-center gap-2">
          <ChartLineUp size={18} className="text-[#C81E1E] dark:text-rose-400" weight="bold" />
          <span>Tren &amp; Volume Riksa Uji</span>
        </h2>

        {/* Period Button Group */}
        <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-0.5 text-xs font-semibold self-start sm:self-center shadow-2xs">
          {['7D', '30D', '90D', '1Y'].map((p) => {
            const pLabel = { '7D': '7 hari', '30D': '30 hari', '90D': '90 hari', '1Y': '1 tahun' }[p];
            return (
              <button
                key={p}
                type="button"
                onClick={() => {
                  setPeriod(p);
                  if (loadSummary) loadSummary(false, p);
                }}
                className={`inline-flex items-center px-3 py-1 min-h-9 rounded-md transition-all cursor-pointer ${period === p
                    ? 'bg-[#C81E1E] text-white font-bold shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
              >
                {pLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* Spline Chart Body */}
      <div className="p-5 pt-4 flex-1 flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between text-xs text-slate-500 dark:text-slate-400 gap-2">
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
              <span className="h-2.5 w-2.5 rounded-full bg-[#C81E1E]" /> Total Booking
            </span>
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
              <span className="h-2.5 w-2.5 rounded-full bg-[#10B981]" /> Riksa Uji Selesai
            </span>
          </div>
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Ringkasan {periodLabel}
          </span>
        </div>

        <SplineAreaChart
          monthlyTrend={trendRows}
          period={period}
          height={355}
        />
      </div>

      <div className="mt-auto border-t border-black/[0.06] dark:border-white/[0.07] bg-[#F5F5F7]/40 dark:bg-white/[0.02] px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <span className="text-slate-500 dark:text-slate-400">
            Total Booking ({periodLabel}):{' '}
            <strong className="font-bold text-[#1D1D1F] dark:text-white tabular-nums">{periodBookingsTotal}</strong>
          </span>
          <span className="text-slate-500 dark:text-slate-400">
            Selesai:{' '}
            <strong className="font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">{periodCompletedTotal}</strong>
          </span>
        </div>
        <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
          Rasio selesai: {periodBookingsTotal > 0 ? Math.round((periodCompletedTotal / periodBookingsTotal) * 100) : 0}%
        </span>
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={roleHeader.title}
        subtitle={roleHeader.subtitle}
        actions={
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            {['ADMIN_SISTEM', 'MARKETING'].includes(role) && (
              <Button
                type="button"
                variant="primary"
                size="md"
                icon={Plus}
                onClick={() => setPoCreatorOpen(true)}
                className="flex-1 sm:flex-initial whitespace-nowrap"
              >
                Buat Booking Baru
              </Button>
            )}
            {['ADMIN_SISTEM', 'ADMIN_KANTOR', 'PIMPINAN', 'MANAGER'].includes(role) && (
              <a
                href={`/api/v1/dashboard/export-recap.csv${period ? `?period=${encodeURIComponent(period)}` : ''}`}
                aria-label="Unduh Rekap CSV"
                title="Unduh Rekap CSV"
                className="min-h-[44px] sm:min-h-0 sm:h-9.5 px-3.5 inline-flex items-center justify-center gap-1.5 rounded-[10px] border border-black/[0.09] dark:border-white/[0.10] bg-white dark:bg-[#1E222D] text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-[#F5F5F7] dark:hover:bg-white/[0.08] shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-colors flex-1 sm:flex-initial whitespace-nowrap"
              >
                <DownloadSimple size={15} weight="bold" aria-hidden="true" className="shrink-0" />
                <span>Unduh Rekap</span>
              </a>
            )}
          </div>
        }
      />

      {/* 1.5. Operational Issues Alert Banner */}
      {Number(m.openIssues || 0) > 0 && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/30 p-4 text-xs text-rose-800 dark:text-rose-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
          <div className="flex items-center gap-3">
            <span className="h-8 w-8 rounded-lg bg-rose-500/10 text-[#C81E1E] dark:text-rose-400 flex items-center justify-center shrink-0 border border-rose-500/20">
              <WarningCircle size={18} weight="bold" />
            </span>
            <div>
              <p className="font-bold text-slate-900 dark:text-slate-100">
                Perhatian Operasional: {m.openIssues} Kendala Lapangan Terbuka
                {Number(m.highPriorityIssues || 0) > 0 && ` (${m.highPriorityIssues} Urgensi Tinggi)`}
              </p>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                Ada kendala lapangan atau ketidaksesuaian data unit yang perlu segera ditindaklanjuti.
              </p>
            </div>
          </div>
          <Link
            to="/app/issues"
            className="shrink-0 inline-flex items-center gap-1.5 min-h-9 px-3 py-1.5 rounded-lg bg-[#C81E1E] hover:bg-[#a61717] text-white text-xs font-bold transition-all shadow-2xs"
          >
            <span>Tinjau Kendala Lapangan</span>
            <ArrowRight size={13} weight="bold" />
          </Link>
        </div>
      )}

      {/* 2. KPI Stats Counter Cards (2x2 di mobile, 4 kolom di desktop) - Role-Tailored */}
      <section aria-label="Metrik Operasional Utama" className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
        {isMarketing ? (
          <>
            {/* Marketing Card 1: Booking & Order Berjalan */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl p-3.5 sm:p-5 shadow-xs hover:border-slate-300 dark:hover:border-slate-700 transition-all flex flex-col justify-between gap-2">
              <div className="flex items-start justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 leading-tight line-clamp-2">
                  Booking Berjalan
                </p>
                <div className="h-8 w-8 sm:h-10 sm:w-10 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 flex items-center justify-center shrink-0">
                  <Briefcase size={16} className="sm:w-5 sm:h-5" weight="bold" aria-hidden="true" />
                </div>
              </div>
              <div>
                <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-slate-100 tabular-nums leading-none tracking-tight">
                  <AnimatedCounter value={m.activeOrders || 0} />
                </div>
                <div className="text-[11px] sm:text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1 mt-1.5 truncate">
                  <ArrowUp size={11} weight="bold" className="shrink-0" />
                  <span className="truncate">{m.newOrders || 0} baru · {m.completedOrders || 0} selesai</span>
                </div>
              </div>
            </div>

            {/* Marketing Card 2: Perusahaan Klien Aktif */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl p-3.5 sm:p-5 shadow-xs hover:border-slate-300 dark:hover:border-slate-700 transition-all flex flex-col justify-between gap-2">
              <div className="flex items-start justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 leading-tight line-clamp-2">
                  Klien Aktif
                </p>
                <div className="h-8 w-8 sm:h-10 sm:w-10 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 flex items-center justify-center shrink-0">
                  <Buildings size={16} className="sm:w-5 sm:h-5" weight="bold" aria-hidden="true" />
                </div>
              </div>
              <div>
                <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-slate-100 tabular-nums leading-none tracking-tight">
                  <AnimatedCounter value={m.activeClients || 0} />
                </div>
                <div className="text-[11px] sm:text-xs font-semibold text-slate-600 dark:text-slate-400 flex items-center gap-1 mt-1.5 truncate">
                  <Cube size={12} weight="bold" className="shrink-0" />
                  <span className="truncate">{m.activeObjects || 0} unit alat</span>
                </div>
              </div>
            </div>

            {/* Marketing Card 3: Peluang Repeat Order (Suket <= 30 Hari) */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl p-3.5 sm:p-5 shadow-xs hover:border-slate-300 dark:hover:border-slate-700 transition-all flex flex-col justify-between gap-2">
              <div className="flex items-start justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 leading-tight line-clamp-2">
                  Peluang Perpanjangan
                </p>
                <div className="h-8 w-8 sm:h-10 sm:w-10 rounded-lg bg-rose-500/10 text-[#C81E1E] dark:text-rose-400 border border-rose-500/20 flex items-center justify-center shrink-0">
                  <Alarm size={16} className="sm:w-5 sm:h-5" weight="bold" aria-hidden="true" />
                </div>
              </div>
              <div>
                <div className="text-2xl sm:text-3xl font-extrabold text-[#C81E1E] dark:text-rose-400 tabular-nums leading-none tracking-tight">
                  <AnimatedCounter value={m.suketExpiring30d || 0} />
                </div>
                <div className="text-[11px] sm:text-xs font-semibold text-rose-600 dark:text-rose-400 mt-1.5 truncate">
                  Habis &le; 30 hari
                </div>
              </div>
            </div>

            {/* Marketing Card 4: Prospek Perpanjangan (Suket <= 90 Hari) */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl p-3.5 sm:p-5 shadow-xs hover:border-slate-300 dark:hover:border-slate-700 transition-all flex flex-col justify-between gap-2">
              <div className="flex items-start justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 leading-tight line-clamp-2">
                  Prospek Suket Habis
                </p>
                <div className="h-8 w-8 sm:h-10 sm:w-10 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 flex items-center justify-center shrink-0">
                  <Certificate size={16} className="sm:w-5 sm:h-5" weight="bold" aria-hidden="true" />
                </div>
              </div>
              <div>
                <div className="text-2xl sm:text-3xl font-extrabold text-amber-600 dark:text-amber-400 tabular-nums leading-none tracking-tight">
                  <AnimatedCounter value={m.suketExpiring90d || 0} />
                </div>
                <div className="text-[11px] sm:text-xs font-semibold text-amber-600 dark:text-amber-400 mt-1.5 truncate">
                  Tempo &le; 90 hari
                </div>
              </div>
            </div>
          </>
        ) : isAdminKantor ? (
          <>
            {/* Admin Kantor Card 1: Booking Menunggu Jadwal */}
            <Link
              to="/app/schedule"
              className="group bg-white dark:bg-[#151821] border border-black/[0.06] dark:border-white/[0.08] rounded-2xl p-3.5 sm:p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03),0_8px_24px_-4px_rgba(0,0,0,0.03)] hover:border-black/[0.14] dark:hover:border-white/[0.14] transition-all cursor-pointer flex flex-col justify-between gap-2"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-[11px] sm:text-xs font-semibold text-[#6E6E73] dark:text-[#98989D] leading-tight line-clamp-2">
                  Booking Menunggu Jadwal
                </p>
                <div className="h-8 w-8 sm:h-10 sm:w-10 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                  <CalendarCheck size={16} className="sm:w-5 sm:h-5" weight="bold" aria-hidden="true" />
                </div>
              </div>
              <div>
                <div className="text-2xl sm:text-3xl font-bold text-[#1D1D1F] dark:text-[#F5F5F7] tabular-nums leading-none tracking-[-0.02em]">
                  <AnimatedCounter value={m.newOrders || 0} />
                </div>
                <div className="text-[11px] sm:text-xs font-semibold text-blue-600 dark:text-blue-400 flex items-center gap-1 mt-1.5 truncate">
                  <span className="truncate">{m.activeOrders || 0} Booking berjalan</span>
                  <ArrowRight size={12} weight="bold" className="hidden sm:inline opacity-0 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all shrink-0" />
                </div>
              </div>
            </Link>

            {/* Admin Kantor Card 2: Unit Sedang Diperiksa */}
            <Link
              to="/app/bap"
              className="group bg-white dark:bg-[#151821] border border-black/[0.06] dark:border-white/[0.08] rounded-2xl p-3.5 sm:p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03),0_8px_24px_-4px_rgba(0,0,0,0.03)] hover:border-black/[0.14] dark:hover:border-white/[0.14] transition-all cursor-pointer flex flex-col justify-between gap-2"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-[11px] sm:text-xs font-semibold text-[#6E6E73] dark:text-[#98989D] leading-tight line-clamp-2">
                  Unit Sedang Diperiksa
                </p>
                <div className="h-8 w-8 sm:h-10 sm:w-10 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                  <Wrench size={16} className="sm:w-5 sm:h-5" weight="bold" aria-hidden="true" />
                </div>
              </div>
              <div>
                <div className="text-2xl sm:text-3xl font-bold text-amber-600 dark:text-amber-400 tabular-nums leading-none tracking-[-0.02em]">
                  <AnimatedCounter value={m.inspectingUnits || 0} />
                </div>
                <div className="text-[11px] sm:text-xs font-semibold text-[#6E6E73] dark:text-[#98989D] flex items-center gap-1 mt-1.5 truncate">
                  <span className="truncate">{m.waitingInspectionUnits || 0} unit antre</span>
                  <ArrowRight size={12} weight="bold" className="hidden sm:inline opacity-0 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all shrink-0" />
                </div>
              </div>
            </Link>

            {/* Admin Kantor Card 3: Antrean QC LHPP */}
            <Link
              to="/app/lhpp?status=MENUNGGU_REVIEW_ADMIN"
              className="group bg-white dark:bg-[#151821] border border-black/[0.06] dark:border-white/[0.08] rounded-2xl p-3.5 sm:p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03),0_8px_24px_-4px_rgba(0,0,0,0.03)] hover:border-black/[0.14] dark:hover:border-white/[0.14] transition-all cursor-pointer flex flex-col justify-between gap-2"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-[11px] sm:text-xs font-semibold text-[#6E6E73] dark:text-[#98989D] leading-tight line-clamp-2">
                  Antrean Pemeriksaan LHPP
                </p>
                <div className="h-8 w-8 sm:h-10 sm:w-10 rounded-xl bg-[#C81E1E]/10 text-[#C81E1E] dark:text-rose-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                  <HourglassMedium size={16} className="sm:w-5 sm:h-5" weight="bold" aria-hidden="true" />
                </div>
              </div>
              <div>
                <div className="text-2xl sm:text-3xl font-bold text-[#C81E1E] dark:text-rose-400 tabular-nums leading-none tracking-[-0.02em]">
                  <AnimatedCounter value={m.lhppWaitingReview || 0} />
                </div>
                <div className="text-[11px] sm:text-xs font-semibold text-[#6E6E73] dark:text-[#98989D] flex items-center gap-1 mt-1.5 truncate">
                  <span className="text-amber-600 font-bold shrink-0">{m.revisionUnits || 0} revisi</span>
                  <span className="truncate">· {m.lhppPublished || 0} terbit</span>
                  <ArrowRight size={12} weight="bold" className="hidden sm:inline opacity-0 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all shrink-0" />
                </div>
              </div>
            </Link>

            {/* Admin Kantor Card 4: Suket Siap Kirim */}
            <Link
              to="/app/suket?stage=SIAP_KIRIM"
              className="group bg-white dark:bg-[#151821] border border-black/[0.06] dark:border-white/[0.08] rounded-2xl p-3.5 sm:p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03),0_8px_24px_-4px_rgba(0,0,0,0.03)] hover:border-black/[0.14] dark:hover:border-white/[0.14] transition-all cursor-pointer flex flex-col justify-between gap-2"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-[11px] sm:text-xs font-semibold text-[#6E6E73] dark:text-[#98989D] leading-tight line-clamp-2">
                  Suket Siap Kirim Klien
                </p>
                <div className="h-8 w-8 sm:h-10 sm:w-10 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                  <Truck size={16} className="sm:w-5 sm:h-5" weight="bold" aria-hidden="true" />
                </div>
              </div>
              <div>
                <div className="text-2xl sm:text-3xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums leading-none tracking-[-0.02em]">
                  <AnimatedCounter value={m.suketReadyToSend ?? m.documentPipeline?.suket_ready_to_send ?? m.documentPipeline?.dist_pending ?? m.docsPendingDelivery ?? 0} />
                </div>
                <div className="text-[11px] sm:text-xs font-semibold text-[#6E6E73] dark:text-[#98989D] flex items-center gap-1 mt-1.5 truncate">
                  <span className="truncate">{m.suketUnpaid ?? m.documentPipeline?.suket_unpaid ?? 0} belum bayar</span>
                  <ArrowRight size={12} weight="bold" className="hidden sm:inline opacity-0 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all shrink-0" />
                </div>
              </div>
            </Link>
          </>
        ) : isPimpinan ? (
          <>
            {/* Pimpinan Card 1: Total Volume Booking */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl p-3.5 sm:p-5 shadow-xs hover:border-slate-300 dark:hover:border-slate-700 transition-all flex flex-col justify-between gap-2">
              <div className="flex items-start justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 leading-tight line-clamp-2">
                  Total Booking
                </p>
                <div className="h-8 w-8 sm:h-10 sm:w-10 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 flex items-center justify-center shrink-0">
                  <Briefcase size={16} className="sm:w-5 sm:h-5" weight="bold" aria-hidden="true" />
                </div>
              </div>
              <div>
                <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-slate-100 tabular-nums leading-none tracking-tight">
                  <AnimatedCounter value={m.totalOrders || (m.activeOrders || 0) + (m.completedOrders || 0)} />
                </div>
                <div className="text-[11px] sm:text-xs font-semibold text-slate-600 dark:text-slate-400 mt-1.5 truncate">
                  <span className="text-blue-600 font-bold">{m.activeOrders || 0}</span> jalan · <span className="text-emerald-600 font-bold">{m.completedOrders || 0}</span> selesai
                </div>
              </div>
            </div>

            {/* Pimpinan Card 2: Efisiensi SLA Penyelesaian */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl p-3.5 sm:p-5 shadow-xs hover:border-slate-300 dark:hover:border-slate-700 transition-all flex flex-col justify-between gap-2">
              <div className="flex items-start justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 leading-tight line-clamp-2">
                  Rata-Rata SLA
                </p>
                <div className="h-8 w-8 sm:h-10 sm:w-10 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center justify-center shrink-0">
                  <Clock size={16} className="sm:w-5 sm:h-5" weight="bold" aria-hidden="true" />
                </div>
              </div>
              <div>
                <div className="text-2xl sm:text-3xl font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums leading-none tracking-tight">
                  <AnimatedCounter value={m.avgCompletionHours || 24} suffix=" Jam" />
                </div>
                <div className="text-[11px] sm:text-xs font-semibold text-slate-600 dark:text-slate-400 mt-1.5 truncate">
                  Siklus Booking
                </div>
              </div>
            </div>

            {/* Pimpinan Card 3: Unit Alat Tersertifikasi */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl p-3.5 sm:p-5 shadow-xs hover:border-slate-300 dark:hover:border-slate-700 transition-all flex flex-col justify-between gap-2">
              <div className="flex items-start justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 leading-tight line-clamp-2">
                  Unit Tersertifikasi
                </p>
                <div className="h-8 w-8 sm:h-10 sm:w-10 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 flex items-center justify-center shrink-0">
                  <CheckCircle size={16} className="sm:w-5 sm:h-5" weight="bold" aria-hidden="true" />
                </div>
              </div>
              <div>
                <div className="text-2xl sm:text-3xl font-extrabold text-indigo-600 dark:text-indigo-400 tabular-nums leading-none tracking-tight">
                  <AnimatedCounter value={m.completedUnits || 0} />
                </div>
                <div className="text-[11px] sm:text-xs font-semibold text-slate-600 dark:text-slate-400 mt-1.5 truncate">
                  Dari {m.totalUnits || m.activeObjects || 0} unit
                </div>
              </div>
            </div>

            {/* Pimpinan Card 4: Kepatuhan Suket K3 */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl p-3.5 sm:p-5 shadow-xs hover:border-slate-300 dark:hover:border-slate-700 transition-all flex flex-col justify-between gap-2">
              <div className="flex items-start justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 leading-tight line-clamp-2">
                  Kepatuhan Suket
                </p>
                <div className="h-8 w-8 sm:h-10 sm:w-10 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 flex items-center justify-center shrink-0">
                  <ShieldCheck size={16} className="sm:w-5 sm:h-5" weight="bold" aria-hidden="true" />
                </div>
              </div>
              <div>
                <div className="text-2xl sm:text-3xl font-extrabold text-amber-600 dark:text-amber-400 tabular-nums leading-none tracking-tight">
                  <AnimatedCounter value={m.suketPublished || m.documentPipeline?.suket_published || 0} />
                </div>
                <div className="text-[11px] sm:text-xs font-semibold text-rose-600 dark:text-rose-400 flex items-center gap-1 mt-1.5 truncate">
                  <Alarm size={12} weight="bold" className="shrink-0" />
                  <span className="truncate">{m.suketExpiring30d || 0} habis &le; 30 hr</span>
                </div>
              </div>
            </div>
          </>
        ) : (
          <>
            {/* Admin Sistem Card 1: Total Order Masuk */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl p-3.5 sm:p-5 shadow-xs hover:border-slate-300 dark:hover:border-slate-700 transition-all flex flex-col justify-between gap-2">
              <div className="flex items-start justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 leading-tight line-clamp-2">
                  Total Booking
                </p>
                <div className="h-8 w-8 sm:h-10 sm:w-10 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 flex items-center justify-center shrink-0">
                  <Briefcase size={16} className="sm:w-5 sm:h-5" weight="bold" aria-hidden="true" />
                </div>
              </div>
              <div>
                <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-slate-100 tabular-nums leading-none tracking-tight">
                  <AnimatedCounter value={m.totalOrders || (m.activeOrders || 0) + (m.completedOrders || 0)} />
                </div>
                <div className="text-[11px] sm:text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1 mt-1.5 truncate">
                  <ArrowUp size={11} weight="bold" className="shrink-0" />
                  <span className="truncate">{m.activeOrders || 0} aktif</span>
                </div>
              </div>
            </div>

            {/* Admin Sistem Card 2: Basis Data Objek Uji */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl p-3.5 sm:p-5 shadow-xs hover:border-slate-300 dark:hover:border-slate-700 transition-all flex flex-col justify-between gap-2">
              <div className="flex items-start justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 leading-tight line-clamp-2">
                  Objek Uji
                </p>
                <div className="h-8 w-8 sm:h-10 sm:w-10 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 flex items-center justify-center shrink-0">
                  <Cube size={16} className="sm:w-5 sm:h-5" weight="bold" aria-hidden="true" />
                </div>
              </div>
              <div>
                <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-slate-100 tabular-nums leading-none tracking-tight">
                  <AnimatedCounter value={m.activeObjects || 0} />
                </div>
                <div className="text-[11px] sm:text-xs font-semibold text-slate-600 dark:text-slate-400 flex items-center gap-1 mt-1.5 truncate">
                  <UsersThree size={12} weight="bold" className="shrink-0" />
                  <span className="truncate">{m.activeClients || 0} klien</span>
                </div>
              </div>
            </div>

            {/* Admin Sistem Card 3: Dokumen LHPP Terbit */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl p-3.5 sm:p-5 shadow-xs hover:border-slate-300 dark:hover:border-slate-700 transition-all flex flex-col justify-between gap-2">
              <div className="flex items-start justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 leading-tight line-clamp-2">
                  LHPP Terbit
                </p>
                <div className="h-8 w-8 sm:h-10 sm:w-10 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center justify-center shrink-0">
                  <FileText size={16} className="sm:w-5 sm:h-5" weight="bold" aria-hidden="true" />
                </div>
              </div>
              <div>
                <div className="text-2xl sm:text-3xl font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums leading-none tracking-tight">
                  <AnimatedCounter value={m.lhppPublished || 0} />
                </div>
                <div className="text-[11px] sm:text-xs font-semibold text-slate-600 dark:text-slate-400 mt-1.5 truncate">
                  {m.lhppWaitingReview || 0} tunggu QC
                </div>
              </div>
            </div>

            {/* Admin Sistem Card 4: Kendala Operasional */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl p-3.5 sm:p-5 shadow-xs hover:border-slate-300 dark:hover:border-slate-700 transition-all flex flex-col justify-between gap-2">
              <div className="flex items-start justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 leading-tight line-clamp-2">
                  Kendala Aktif
                </p>
                <div className="h-8 w-8 sm:h-10 sm:w-10 rounded-lg bg-rose-500/10 text-[#C81E1E] dark:text-rose-400 border border-rose-500/20 flex items-center justify-center shrink-0">
                  <WarningOctagon size={16} className="sm:w-5 sm:h-5" weight="bold" aria-hidden="true" />
                </div>
              </div>
              <div>
                <div className="text-2xl sm:text-3xl font-extrabold text-[#C81E1E] dark:text-rose-400 tabular-nums leading-none tracking-tight">
                  <AnimatedCounter value={m.openIssues || 0} />
                </div>
                <div className="text-[11px] sm:text-xs font-semibold text-rose-600 dark:text-rose-400 mt-1.5 truncate">
                  {m.highPriorityIssues || 0} prioritas tinggi
                </div>
              </div>
            </div>
          </>
        )}
      </section>

      {/* 2.5. Commercial Pipeline Widget (Khusus Marketing; Admin Kantor sudah memiliki 4 KPI + Antrean Kerja Prioritas) */}
      {isMarketing ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl p-5 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-2">
              <Briefcase size={16} className="text-[#C81E1E] dark:text-rose-400" weight="bold" />
              <span>Alur Komersial &amp; Siklus Booking Klien</span>
            </h2>
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
              Total {m.totalOrders || (m.activeOrders || 0) + (m.completedOrders || 0)} Booking Klien
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Sub-card 1: Status Siklus Booking Klien */}
            <div className="p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
                <span className="flex items-center gap-1.5">
                  <Clock size={14} className="text-slate-500" />
                  <span>Tahapan Progres Booking Klien</span>
                </span>
              </div>
              <div className="grid grid-cols-4 gap-2 text-center">
                <div className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700/70">
                  <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 truncate">Booking Baru</p>
                  <p className="text-base font-extrabold text-slate-800 dark:text-slate-200 mt-0.5">{m.newOrders || 0}</p>
                </div>
                <div className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700/70">
                  <p className="text-[10px] font-semibold text-blue-600 dark:text-blue-400 truncate">Proses Riksa</p>
                  <p className="text-base font-extrabold text-blue-600 dark:text-blue-400 mt-0.5">{m.activeOrders || 0}</p>
                </div>
                <div className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700/70">
                  <p className="text-[10px] font-semibold text-amber-600 dark:text-amber-400 truncate">QC Dokumen</p>
                  <p className="text-base font-extrabold text-amber-600 dark:text-amber-400 mt-0.5">{m.lhppWaitingReview || 0}</p>
                </div>
                <div className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700/70">
                  <p className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 truncate">Selesai</p>
                  <p className="text-base font-extrabold text-emerald-600 dark:text-emerald-400 mt-0.5">{m.completedOrders || 0}</p>
                </div>
              </div>
            </div>

            {/* Sub-card 2: Potensi Perpanjangan Suket Kemnaker */}
            <div className="p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
                <span className="flex items-center gap-1.5">
                  <Certificate size={14} className="text-slate-500" />
                  <span>Potensi Perpanjangan (Suket Kemnaker)</span>
                </span>
                <Link to="/app/reminders" className="inline-flex items-center min-h-9 text-[11px] font-bold text-[#C81E1E] dark:text-rose-400 hover:underline">
                  Buka Pengingat &rarr;
                </Link>
              </div>
              <div className="grid grid-cols-4 gap-2 text-center">
                <div className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-red-200/70 dark:border-red-900/40">
                  <p className="text-[10px] font-semibold text-red-600 dark:text-red-400 truncate">&le; 30 Hari</p>
                  <p className="text-base font-extrabold text-red-600 dark:text-red-400 mt-0.5">{m.suketExpiring30d || 0}</p>
                  <p className="text-[9px] text-red-500/80 mt-0.5">prioritas</p>
                </div>
                <div className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-amber-200/70 dark:border-amber-900/40">
                  <p className="text-[10px] font-semibold text-amber-600 dark:text-amber-400 truncate">&le; 90 Hari</p>
                  <p className="text-base font-extrabold text-amber-600 dark:text-amber-400 mt-0.5">{m.suketExpiring90d || 0}</p>
                  <p className="text-[9px] text-amber-500/80 mt-0.5">prospek</p>
                </div>
                <div className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700/70">
                  <p className="text-[10px] font-semibold text-indigo-600 dark:text-indigo-400 truncate">Total Objek</p>
                  <p className="text-base font-extrabold text-indigo-600 dark:text-indigo-400 mt-0.5">{m.activeObjects || 0}</p>
                  <p className="text-[9px] text-slate-400 mt-0.5">unit alat</p>
                </div>
                <div className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700/70">
                  <p className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 truncate">Klien Aktif</p>
                  <p className="text-base font-extrabold text-emerald-600 dark:text-emerald-400 mt-0.5">{m.activeClients || 0}</p>
                  <p className="text-[9px] text-slate-400 mt-0.5">perusahaan</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : !isAdminKantor ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl p-5 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-2">
              <Wrench size={16} className="text-[#C81E1E] dark:text-rose-400" weight="bold" />
              <span>Alur Operasional: Siklus Unit &amp; Status Dokumen</span>
            </h2>
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
              Total {m.totalUnits || m.activeObjects || 0} Unit Alat
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Sub-card 1: Tahapan Siklus Unit Alat */}
            <div className="p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
                <span className="flex items-center gap-1.5">
                  <Clock size={14} className="text-slate-500" />
                  <span>Tahapan Siklus Unit Lapangan</span>
                </span>
              </div>
              <div className="grid grid-cols-4 gap-2 text-center">
                <Link
                  to="/app/schedule"
                  className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700/70 hover:border-slate-400 dark:hover:border-slate-600 hover:shadow-2xs transition-all block cursor-pointer"
                >
                  <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 truncate">Menunggu</p>
                  <p className="text-base font-extrabold text-slate-800 dark:text-slate-200 mt-0.5">{m.waitingInspectionUnits || 0}</p>
                </Link>
                <Link
                  to="/app/bap"
                  className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700/70 hover:border-blue-400 dark:hover:border-blue-600 hover:shadow-2xs transition-all block cursor-pointer"
                >
                  <p className="text-[10px] font-semibold text-blue-600 dark:text-blue-400 truncate">BAP</p>
                  <p className="text-base font-extrabold text-blue-600 dark:text-blue-400 mt-0.5">{m.inspectingUnits || 0}</p>
                </Link>
                <Link
                  to="/app/lhpp?status=REVISI_INSPECTOR"
                  className={`p-2 rounded-lg bg-white dark:bg-slate-800 border hover:border-amber-500 hover:shadow-2xs transition-all block cursor-pointer ${Number(m.revisionUnits || 0) > 0 ? 'border-amber-300 dark:border-amber-800 bg-amber-50/30' : 'border-slate-200/70 dark:border-slate-700/70'}`}
                >
                  <p className="text-[10px] font-semibold text-amber-600 dark:text-amber-400 truncate">Perlu Revisi</p>
                  <p className={`text-base font-extrabold ${Number(m.revisionUnits || 0) > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-slate-800 dark:text-slate-200'} mt-0.5`}>
                    {m.revisionUnits || 0}
                  </p>
                </Link>
                <Link
                  to="/app/lhpp?status=SELESAI_DISTRIBUSI"
                  className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700/70 hover:border-emerald-400 dark:hover:border-emerald-600 hover:shadow-2xs transition-all block cursor-pointer"
                >
                  <p className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 truncate">Selesai</p>
                  <p className="text-base font-extrabold text-emerald-600 dark:text-emerald-400 mt-0.5">{m.completedUnits || 0}</p>
                </Link>
              </div>
            </div>

            {/* Sub-card 2: Pipeline Dokumen & Distribusi */}
            <div className="p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
                <span className="flex items-center gap-1.5">
                  <FileText size={14} className="text-slate-500" />
                  <span>Dokumen Resmi &amp; Distribusi</span>
                </span>
                <span className="flex items-center gap-1 text-[11px] font-medium text-slate-500">
                  <Truck size={13} />
                  <span>{m.docsDispatched || 0} Terkirim</span>
                </span>
              </div>
              <div className="grid grid-cols-4 gap-2 text-center">
                <Link
                  to="/app/bap?status=FINAL"
                  className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700/70 hover:border-purple-400 dark:hover:border-purple-600 hover:shadow-2xs transition-all block cursor-pointer"
                >
                  <p className="text-[10px] font-semibold text-purple-600 dark:text-purple-400 truncate">BAP Final</p>
                  <p className="text-base font-extrabold text-purple-600 dark:text-purple-400 mt-0.5">{m.bapFinal || 0}</p>
                  <p className="text-[9px] text-slate-400 mt-0.5">{m.bapDraft || 0} draf</p>
                </Link>
                <Link
                  to="/app/lhpp?status=MENUNGGU_DISTRIBUSI_ADMIN"
                  className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700/70 hover:border-blue-400 dark:hover:border-blue-600 hover:shadow-2xs transition-all block cursor-pointer"
                >
                  <p className="text-[10px] font-semibold text-blue-600 dark:text-blue-400 truncate">LHPP Terbit</p>
                  <p className="text-base font-extrabold text-blue-600 dark:text-blue-400 mt-0.5">{m.lhppPublished || 0}</p>
                  <p className="text-[9px] text-slate-400 mt-0.5">{m.lhppWaitingReview || 0} QC</p>
                </Link>
                <Link
                  to="/app/suket"
                  className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700/70 hover:border-indigo-400 dark:hover:border-indigo-600 hover:shadow-2xs transition-all block cursor-pointer"
                >
                  <p className="text-[10px] font-semibold text-indigo-600 dark:text-indigo-400 truncate">Suket Disnaker</p>
                  <p className="text-base font-extrabold text-indigo-600 dark:text-indigo-400 mt-0.5">{m.suketPublished || 0}</p>
                  <p className="text-[9px] text-slate-400 mt-0.5">tercatat</p>
                </Link>
                <Link
                  to="/app/suket?stage=SIAP_KIRIM"
                  className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700/70 hover:border-emerald-400 dark:hover:border-emerald-600 hover:shadow-2xs transition-all block cursor-pointer"
                >
                  <p className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 truncate">Siap Kirim</p>
                  <p className="text-base font-extrabold text-emerald-600 dark:text-emerald-400 mt-0.5">{m.suketReadyToSend ?? m.docsPendingDelivery ?? 0}</p>
                  <p className="text-[9px] text-slate-400 mt-0.5">{m.suketUnpaid || 0} belum bayar</p>
                </Link>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* 3. Admin Kantor: Dua baris sejajar (tanpa Aksi Cepat); role lain mempertahankan layout existing */}
      {isAdminKantor ? (
        <div className="space-y-5">
          {/* Baris 1: Antrean Tindakan Prioritas & Beban Kerja Ahli K3 */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <div className="lg:col-span-8 min-w-0">
              <WorkQueueWidget summary={data} className="h-full flex flex-col" />
            </div>
            <div className="lg:col-span-4 min-w-0">
              <InspectorWorkloadCard workload={data?.inspectorWorkload || []} className="h-full" />
            </div>
          </div>

          {/* Baris 2: Tren & Volume Riksa Uji & Kalender Penjadwalan */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <div className="lg:col-span-8 min-w-0">
              {trendChartCard}
            </div>
            <div className="lg:col-span-4 min-w-0">
              <DashboardCalendarCard actionLabel="Buka Jadwal" className="h-full" />
            </div>
          </div>
        </div>
      ) : (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column (8-cols): Operational Overview Chart & Pipeline */}
        <div className="lg:col-span-8 space-y-6">
          {trendChartCard}

          {/* Action Queue: Only for Operational Admin roles, replaced by geographic distribution for Marketing */}
          {isMarketing ? (
            <IndonesiaMapWidget regions={data?.analytics?.regionalMapping || []} />
          ) : (
            <WorkQueueWidget summary={data} />
          )}
        </div>

        {/* Right Column (4-cols): Role-Tailored Activity Stream, Workload, and Quick Actions */}
        <div className="lg:col-span-4 space-y-6">
          {isMarketing ? (
            <>
              {/* 1. Pengingat Suket Klien (Peluang Repeat Order) */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl shadow-xs overflow-hidden">
                <div className="border-b border-slate-200/90 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/60 px-5 py-4 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Alarm size={16} className="text-[#C81E1E] dark:text-rose-400" weight="bold" />
                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                      Pengingat Suket (Perpanjangan)
                    </h2>
                  </div>
                  <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400">
                    {Number(m.suketExpiring90d || 0)} Klien
                  </span>
                </div>

                <div className="p-4 space-y-3">
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div className="p-3 rounded-xl border border-red-200/80 dark:border-red-900/40 bg-red-50/50 dark:bg-red-950/20 text-center">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-red-700 dark:text-red-400">
                        Habis &le; 30 Hari
                      </p>
                      <p className="text-2xl font-black text-red-600 dark:text-red-400 mt-1">
                        {m.suketExpiring30d || 0}
                      </p>
                      <span className="text-[10px] text-red-600/80 dark:text-red-400/80 font-medium">Urgensi Tinggi</span>
                    </div>

                    <div className="p-3 rounded-xl border border-amber-200/80 dark:border-amber-900/40 bg-amber-50/50 dark:bg-amber-950/20 text-center">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                        Habis &le; 90 Hari
                      </p>
                      <p className="text-2xl font-black text-amber-600 dark:text-amber-400 mt-1">
                        {m.suketExpiring90d || 0}
                      </p>
                      <span className="text-[10px] text-amber-600/80 dark:text-amber-400/80 font-medium">Tindak Lanjut Rutin</span>
                    </div>
                  </div>

                  <div className="pt-2">
                    <Link
                      to="/app/reminders"
                      className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 dark:bg-slate-800 px-4 py-2.5 text-xs font-bold text-white hover:bg-neutral-800 dark:hover:bg-slate-700 transition-colors shadow-2xs"
                    >
                      <span>Buka Daftar Pengingat &amp; Kontak Klien</span>
                      <ArrowRight size={14} weight="bold" />
                    </Link>
                  </div>
                </div>
              </div>

              {/* 2. Pemantauan Status Booking Klien Terkini */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl shadow-xs overflow-hidden">
                <div className="border-b border-slate-200/90 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/60 px-5 py-4 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Briefcase size={16} className="text-[#C81E1E] dark:text-rose-400" weight="bold" />
                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                      Booking Klien Terkini Dipantau
                    </h2>
                  </div>
                  <Link
                    to="/app/orders"
                    className="inline-flex items-center min-h-9 text-[11px] font-bold text-[#C81E1E] dark:text-rose-400 hover:underline"
                  >
                    Semua Booking
                  </Link>
                </div>

                <div className="p-4 divide-y divide-slate-100 dark:divide-slate-800/80 max-h-[380px] overflow-y-auto">
                  {(data?.recentOrders || []).length === 0 ? (
                    <p className="text-xs text-slate-400 dark:text-slate-500 text-center py-6">
                      Belum ada Booking aktif tercatat.
                    </p>
                  ) : (
                    (data?.recentOrders || []).slice(0, 5).map((ord) => (
                      <Link
                        key={ord.id}
                        to={`/app/orders?orderNo=${encodeURIComponent(ord.order_no)}`}
                        className="py-3 first:pt-0 last:pb-0 block group hover:bg-slate-50 dark:hover:bg-slate-800/50 -mx-2 px-2 rounded-lg transition-colors"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-900 dark:text-slate-100 group-hover:text-[#C81E1E] truncate">
                              {ord.order_no}
                            </p>
                            <p className="text-[11px] text-slate-600 dark:text-slate-400 font-medium truncate mt-0.5">
                              {ord.client_name}
                            </p>
                          </div>
                          <Badge tone={statusTone(ord.status)} size="sm">
                            {ORDER_STATUS_LABELS[ord.status] || ord.status}
                          </Badge>
                        </div>
                        <div className="flex items-center justify-between text-[10px] text-slate-400 dark:text-slate-500 mt-1.5">
                          <span>{SERVICE_TYPE_LABELS[ord.service_type] || ord.service_type?.replace(/_/g, ' ') || 'Riksa Uji'}</span>
                          <span>{formatRelativeTime(ord.created_at)}</span>
                        </div>
                      </Link>
                    ))
                  )}
                </div>
              </div>

              {/* 3. Aksi Cepat & Navigasi Komersial */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl p-4 shadow-xs space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Aksi Cepat Marketing
                </h3>
                <div className="grid grid-cols-1 gap-2">
                  <button
                    type="button"
                    onClick={() => setPoCreatorOpen(true)}
                    className="w-full inline-flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/60 dark:bg-rose-950/20 text-xs font-bold text-[#C81E1E] dark:text-rose-400 hover:bg-rose-100/70 transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <Plus size={15} weight="bold" />
                      <span>Buat Booking Baru Multi-Unit</span>
                    </span>
                    <ArrowRight size={13} weight="bold" />
                  </button>
                  <Link
                    to="/app/clients"
                    className="w-full inline-flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 transition-colors"
                  >
                    <span className="flex items-center gap-2">
                      <UsersThree size={15} weight="bold" />
                      <span>Kelola Klien &amp; Banyak PIC</span>
                    </span>
                    <ArrowRight size={13} weight="bold" />
                  </Link>
                  <Link
                    to="/app/objects"
                    className="w-full inline-flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 transition-colors"
                  >
                    <span className="flex items-center gap-2">
                      <Wrench size={15} weight="bold" />
                      <span>Basis Data Objek Uji K3</span>
                    </span>
                    <ArrowRight size={13} weight="bold" />
                  </Link>
                </div>
              </div>
            </>
          ) : isPimpinan ? (
            <>
              {/* Pimpinan: Beban Kerja Tim Ahli K3 */}
              <InspectorWorkloadCard workload={data?.inspectorWorkload || []} />

              {/* Pimpinan: Pintasan Kepatuhan & Log Audit */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl p-4 shadow-xs space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
                  <div className="flex items-center gap-2">
                    <ShieldCheck size={16} className="text-[#C81E1E] dark:text-rose-400" weight="bold" />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                      Pengawasan &amp; Kepatuhan
                    </h3>
                  </div>
                  <span className="text-[11px] font-semibold text-slate-400">Eksekutif</span>
                </div>
                <div className="grid grid-cols-1 gap-2">
                  <Link
                    to="/app/audit-logs"
                    className="h-9 inline-flex items-center justify-between px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/60 transition-colors"
                  >
                    <span className="flex items-center gap-2 truncate">
                      <Clock size={14} className="text-slate-500" />
                      <span>Log Audit Operasional</span>
                    </span>
                    <ArrowRight size={13} weight="bold" className="text-slate-400" />
                  </Link>
                  <Link
                    to="/app/lhpp"
                    className="h-9 inline-flex items-center justify-between px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/60 transition-colors"
                  >
                    <span className="flex items-center gap-2 truncate">
                      <FileText size={14} className="text-slate-500" />
                      <span>Dokumen LHPP &amp; BAP</span>
                    </span>
                    <ArrowRight size={13} weight="bold" className="text-slate-400" />
                  </Link>
                  <Link
                    to="/app/suket"
                    className="h-9 inline-flex items-center justify-between px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/60 transition-colors"
                  >
                    <span className="flex items-center gap-2 truncate">
                      <Certificate size={14} className="text-slate-500" />
                      <span>Registri Suket Disnaker</span>
                    </span>
                    <ArrowRight size={13} weight="bold" className="text-slate-400" />
                  </Link>
                </div>
              </div>

              {/* Kalender Penjadwalan */}
              <DashboardCalendarCard actionLabel="Lihat Jadwal" />
            </>
          ) : (
            <>
              {/* Admin Sistem: Aksi Cepat Administrasi */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl p-4 shadow-xs space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Aksi Cepat Administrasi Sistem
                </h3>
                <div className="grid grid-cols-1 gap-2">
                  <Link
                    to="/app/users"
                    className="w-full inline-flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/60 dark:bg-indigo-950/20 text-xs font-bold text-indigo-700 dark:text-indigo-400 hover:bg-indigo-100/70 transition-colors"
                  >
                    <span className="flex items-center gap-2">
                      <Users size={15} weight="bold" />
                      <span>Manajemen Akun &amp; Peran Pengguna</span>
                    </span>
                    <ArrowRight size={13} weight="bold" />
                  </Link>
                  <Link
                    to="/app/audit-logs"
                    className="w-full inline-flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 transition-colors"
                  >
                    <span className="flex items-center gap-2">
                      <ShieldCheck size={15} weight="bold" />
                      <span>Log Audit Sistem Mendalam</span>
                    </span>
                    <ArrowRight size={13} weight="bold" />
                  </Link>
                  <Link
                    to="/app/settings"
                    className="w-full inline-flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 transition-colors"
                  >
                    <span className="flex items-center gap-2">
                      <Wrench size={15} weight="bold" />
                      <span>Pengaturan &amp; Parameter Sistem</span>
                    </span>
                    <ArrowRight size={13} weight="bold" />
                  </Link>
                </div>
              </div>

              {/* Beban Kerja Ahli K3 */}
              <InspectorWorkloadCard workload={data?.inspectorWorkload || []} />

              {/* Kalender Penjadwalan */}
              <DashboardCalendarCard actionLabel="Buka Jadwal" />
            </>
          )}
        </div>
      </div>
      )}
      {!isMarketing && (
        <section aria-label="Sebaran Geografis Objek Uji K3">
          <IndonesiaMapWidget regions={data?.analytics?.regionalMapping || []} />
        </section>
      )}

      {poCreatorOpen && (
        <Suspense fallback={null}>
          <DashboardPoCreator open={poCreatorOpen} onClose={() => setPoCreatorOpen(false)} />
        </Suspense>
      )}
    </div>
  );
}
