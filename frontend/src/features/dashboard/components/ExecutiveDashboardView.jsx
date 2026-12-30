import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import {
  ArrowRight,
  ArrowUpRight,
  Briefcase,
  CalendarCheck,
  ChartLineUp,
  ClipboardText,
  Clock,
  DownloadSimple,
  Eye,
  FileText,
  HourglassMedium,
  MagnifyingGlass,
  ShieldCheck,
  Truck,
  User,
  UsersThree,
  WarningCircle,
  WarningOctagon,
  Wrench
} from '@phosphor-icons/react';
import { PageHeader } from '../../../components/ui/PageHeader.jsx';
import { AnimatedCounter } from '../../../components/ui/AnimatedCounter.jsx';
import { Badge, statusTone } from '../../../components/ui/Badge.jsx';
import { PaginationBar } from '../../../components/feedback/StateViews.jsx';
import { useClientPagination } from '../../../lib/hooks/useClientPagination.js';
import { SplineAreaChart } from '../SplineAreaChart.jsx';
import { IndonesiaMapWidget } from '../IndonesiaMapWidget.jsx';
import { WorkQueueWidget } from '../WorkQueueWidget.jsx';
import { DashboardCalendarCard } from './DashboardCalendarCard.jsx';
import {
  formatDate,
  formatRelativeTime,
  ORDER_STATUS_LABELS,
  ROLE_LABELS,
  SERVICE_TYPE_LABELS
} from '../../../lib/utils/format.js';

const ACTION_LABELS = {
  LOGIN: 'Masuk ke sistem',
  AUTH_LOGIN: 'Masuk ke sistem',
  LOGOUT: 'Keluar dari Sistem',
  AUTH_LOGOUT: 'Keluar dari Sistem',
  USER_UPDATE_PROFILE: 'Pembaruan Profil Pengguna',
  USER_CHANGE_PASSWORD: 'Perubahan Kata Sandi Akun',
  CREATE_ORDER: 'Pendaftaran Booking Baru',
  ORDER_CREATE: 'Pendaftaran Booking Baru',
  UPDATE_ORDER: 'Pembaruan Rincian Booking',
  ORDER_UPDATE: 'Pembaruan Rincian Booking',
  SCHEDULE_CREATE: 'Penjadwalan Riksa Uji Lapangan',
  ORDER_ASSIGN_INSPECTORS: 'Penugasan / Perubahan Ahli K3',
  ORDER_ACTIVITY_ASSIGN: 'Penugasan / Perubahan Ahli K3',
  INSPECTION_SUBMIT: 'Pengiriman Daftar Periksa Hasil Uji',
  LHPP_REVIEW: 'Tinjauan QC Dokumen LHPP',
  LHPP_PUBLISH: 'Pengesahan Dokumen LHPP',
  BAP_FINALIZE: 'Finalisasi Berita Acara (BAP)',
  SUKET_PUBLISH: 'Penerbitan Suket K3 Disnaker',
  DISTRIBUTION_UPDATE: 'Pembaruan Distribusi Dokumen & BAST'
};

const SURFACE_CARD =
  'bg-white dark:bg-[#151821] border border-black/[0.06] dark:border-white/[0.08] rounded-2xl shadow-[0_1px_2px_rgba(0,0,0,0.03),0_8px_24px_-4px_rgba(0,0,0,0.03)]';

const EXECUTIVE_TABS = ['OVERVIEW', 'ORDERS', 'WORKLOAD', 'DOCUMENTS', 'ACTIVITIES'];

function formatActivityTitle(act) {
  if (!act) return 'Aktivitas Operasional';
  if (typeof act.title === 'string' && act.title.trim()) {
    return act.title.trim();
  }
  if (typeof act.action === 'string' && act.action.trim()) {
    const code = act.action.trim().toUpperCase();
    return ACTION_LABELS[code] || act.action.replace(/_/g, ' ');
  }
  if (typeof act.summary === 'string' && act.summary.trim()) {
    return act.summary.trim();
  }
  return 'Aktivitas Operasional';
}

function formatActivitySummary(act) {
  if (!act || !act.summary) return '';
  const summary = act.summary;
  if (typeof summary === 'string') {
    return summary.trim();
  }
  if (typeof summary === 'object' && summary !== null) {
    if (summary.message || summary.note) {
      return String(summary.message || summary.note);
    }
    const details = [];
    if (summary.poNumber || summary.po_number) details.push(`No. dokumen: ${summary.poNumber || summary.po_number}`);
    if (summary.orderNo || summary.order_no) details.push(`Booking: ${summary.orderNo || summary.order_no}`);
    if (summary.clientName || summary.client_name) details.push(`Klien: ${summary.clientName || summary.client_name}`);
    if (summary.fullName || summary.full_name) details.push(`Nama: ${summary.fullName || summary.full_name}`);
    if (summary.email) details.push(`Akun: ${summary.email}`);
    if (summary.role) details.push(`Peran: ${ROLE_LABELS[summary.role] || summary.role}`);
    if (summary.status) details.push(`Status: ${summary.status}`);
    if (details.length > 0) {
      return details.join(' · ');
    }
    return '';
  }
  return String(summary);
}

function getSlaBadgeTone(sla) {
  if (!sla) return 'neutral';
  if (sla.color === 'red') return 'danger';
  if (sla.color === 'yellow') return 'warning';
  if (sla.color === 'green') return 'success';
  return 'neutral';
}

function getSlaText(sla) {
  if (!sla) return 'Belum Dimulai';
  if (sla.days !== null && sla.days !== undefined) {
    return `${sla.label} · ${sla.days} hr`;
  }
  return sla.label || 'Belum Dimulai';
}

export function ExecutiveDashboardView({
  _user,
  data,
  loadSummary,
  refreshing: _refreshing,
  period,
  setPeriod
}) {
  const m = data?.metrics || {};

  // Sub-halaman dasbor eksekutif dipilih dari sidebar (?tab=workload, dst.).
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = (searchParams.get('tab') || '').toUpperCase();
  const activeTab = EXECUTIVE_TABS.includes(requestedTab) ? requestedTab : 'OVERVIEW';
  const setActiveTab = (tabKey) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('tab', String(tabKey).toLowerCase());
      return next;
    });
  };

  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState('');
  const [inspectorFilter, setInspectorFilter] = useState('ALL');
  const [fieldUnitFilter, setFieldUnitFilter] = useState('ALL');

  const hasUrgentAttention =
    Number(m.openIssues || 0) > 0 ||
    Number(m.revisionUnits || 0) > 0 ||
    Number(m.overdueUnits || 0) > 0 ||
    Number(m.suketExpiring30d || 0) > 0 ||
    Number(m.calibrationNeedsAttention || 0) > 0;

  // Gabungkan ringkasan durasi lapangan per inspector agar kartu Beban Tim menampilkan data lengkap.
  const inspectorDurationMap = useMemo(() => {
    const map = new Map();
    for (const row of data?.fieldOperations?.inspectorDurationSummary || []) {
      if (row.inspectorId) {
        map.set(String(row.inspectorId), row);
      }
    }
    return map;
  }, [data?.fieldOperations?.inspectorDurationSummary]);

  // Filter daftar unit kegiatan lapangan
  const filteredFieldUnits = useMemo(() => {
    const list = data?.fieldOperations?.units || [];
    return list.filter((u) => {
      const sla = u.inspectorDuration || u.duration || null;
      const inspectedAt = u.inspectedAt || u.inspected_at;
      const submittedAt = u.submittedToAdminAt || u.submitted_to_admin_at;
      if (fieldUnitFilter === 'DELAYED') return sla?.color === 'red';
      if (fieldUnitFilter === 'ACTIVE') return Boolean(sla?.hasOpenRevision) || (Boolean(inspectedAt) && !submittedAt);
      if (fieldUnitFilter === 'NOT_STARTED') return !inspectedAt && !submittedAt;
      return true;
    });
  }, [data?.fieldOperations?.units, fieldUnitFilter]);

  // Filter daftar order terkini pada tab monitoring
  const filteredOrders = useMemo(() => {
    const list = data?.recentOrders || [];
    return list.filter((ord) => {
      if (orderStatusFilter && ord.status !== orderStatusFilter) return false;
      if (!orderSearch.trim()) return true;
      const q = orderSearch.toLowerCase();
      return (
        (ord.order_no || '').toLowerCase().includes(q) ||
        (ord.po_number || '').toLowerCase().includes(q) ||
        (ord.client_name || '').toLowerCase().includes(q) ||
        (ord.service_type || '').toLowerCase().includes(q)
      );
    });
  }, [data?.recentOrders, orderSearch, orderStatusFilter]);

  // Filter daftar workload inspector
  const workloadList = useMemo(() => data?.inspectorWorkload || [], [data?.inspectorWorkload]);
  const filteredWorkload = useMemo(() => {
    return workloadList.filter((insp) => {
      const active = Number(insp.active_assignments ?? insp.activeOrders ?? 0);
      const assignedUnits = Number(insp.assigned_units ?? insp.totalUnitsAssigned ?? active);
      if (inspectorFilter === 'OVERLOAD') return active > 3 || assignedUnits > 8;
      if (inspectorFilter === 'ACTIVE') return (active > 0 || assignedUnits > 0) && active <= 3 && assignedUnits <= 8;
      if (inspectorFilter === 'AVAILABLE') return active === 0 && assignedUnits === 0;
      return true;
    });
  }, [workloadList, inspectorFilter]);

  const fieldSummary = data?.fieldOperations?.summary || null;
  const fieldUnitsPagination = useClientPagination(filteredFieldUnits, 10, fieldUnitFilter);
  const ordersPagination = useClientPagination(
    filteredOrders,
    15,
    `${orderSearch}|${orderStatusFilter}`
  );
  const workloadPagination = useClientPagination(filteredWorkload, 15, inspectorFilter);

  return (
    <div className="space-y-5">
      {/* 1. Executive Header */}
      <PageHeader
        title="Pemantauan Lapangan & Operasional K3"
        subtitle="Pantau jadwal tim, progres riksa uji per unit, beban kerja Ahli K3, dan status dokumen."
        actions={
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <span
              className={`min-h-[44px] sm:min-h-0 sm:h-9.5 inline-flex items-center justify-center gap-1.5 px-3 rounded-[10px] text-xs font-semibold border flex-1 sm:flex-initial whitespace-nowrap ${
                hasUrgentAttention
                  ? 'border-amber-500/25 bg-amber-500/10 text-amber-800 dark:text-amber-300'
                  : 'border-emerald-500/25 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full shrink-0 ${hasUrgentAttention ? 'bg-amber-500' : 'bg-emerald-500'}`}
              />
              <span>{hasUrgentAttention ? 'Perhatian Diperlukan' : 'Operasional Lancar'}</span>
            </span>
            <a
              href={
                period
                  ? `/api/v1/dashboard/export-recap.csv?period=${encodeURIComponent(period)}`
                  : '/api/v1/dashboard/export-recap.csv'
              }
              title="Unduh Rekapitulasi Operasional (CSV)"
              className="min-h-[44px] sm:min-h-0 sm:h-9.5 px-3.5 inline-flex items-center justify-center gap-1.5 rounded-[10px] border border-black/[0.09] dark:border-white/[0.10] bg-white dark:bg-[#1E222D] text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-[#F5F5F7] dark:hover:bg-white/[0.08] shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-colors flex-1 sm:flex-initial whitespace-nowrap"
            >
              <DownloadSimple size={15} weight="bold" aria-hidden="true" className="shrink-0" />
              <span>Unduh Rekap</span>
            </a>
          </div>
        }
      />

      {/* ========================================================= */}
      {/* PERSPECTIVE 1: OVERVIEW                                   */}
      {/* ========================================================= */}
      {activeTab === 'OVERVIEW' && (
        <div className="space-y-5">
          {/* A. 4 Key Executive Counters — 2x2 di mobile, 4 kolom di desktop */}
          <section aria-label="Ringkasan Operasional Utama" className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            {/* Card 1: Booking Aktif */}
            <Link
              to="/app/orders"
              className={`${SURFACE_CARD} group p-3.5 sm:p-5 hover:border-black/[0.14] dark:hover:border-white/[0.16] transition-all block`}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-[11px] sm:text-xs font-medium text-[#6E6E73] dark:text-[#98989D] leading-snug">
                  Booking Aktif Diproses
                </span>
                <span className="h-7 w-7 sm:h-8 sm:w-8 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                  <Briefcase size={15} weight="bold" aria-hidden="true" />
                </span>
              </div>
              <div className="mt-2 text-2xl sm:text-[28px] font-bold text-[#1D1D1F] dark:text-[#F5F5F7] tabular-nums leading-none tracking-[-0.02em]">
                <AnimatedCounter value={m.activeOrders || 0} />
              </div>
              <div className="mt-2 flex items-center justify-between gap-1 text-[11px] font-medium text-[#6E6E73] dark:text-[#98989D] whitespace-nowrap truncate">
                <span className="truncate">
                  <strong className="text-blue-600 dark:text-blue-400 tabular-nums">{m.newOrders || 0}</strong> baru ·{' '}
                  <strong className="text-emerald-600 dark:text-emerald-400 tabular-nums">{m.completedOrders || 0}</strong> selesai
                </span>
                <ArrowRight size={12} weight="bold" className="opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
              </div>
            </Link>

            {/* Card 2: Unit Sedang Riksa Uji */}
            <Link
              to="/app/schedule"
              className={`${SURFACE_CARD} group p-3.5 sm:p-5 hover:border-black/[0.14] dark:hover:border-white/[0.16] transition-all block`}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-[11px] sm:text-xs font-medium text-[#6E6E73] dark:text-[#98989D] leading-snug">
                  Unit Sedang Riksa Uji
                </span>
                <span className="h-7 w-7 sm:h-8 sm:w-8 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <Wrench size={15} weight="bold" aria-hidden="true" />
                </span>
              </div>
              <div className="mt-2 text-2xl sm:text-[28px] font-bold text-amber-600 dark:text-amber-400 tabular-nums leading-none tracking-[-0.02em]">
                <AnimatedCounter value={(m.waitingInspectionUnits || 0) + (m.inspectingUnits || 0)} />
              </div>
              <div className="mt-2 flex items-center justify-between gap-1 text-[11px] font-medium text-[#6E6E73] dark:text-[#98989D] whitespace-nowrap truncate">
                <span className="truncate">
                  <span className="tabular-nums">{m.inspectingUnits || 0}</span> diuji ·{' '}
                  <span className="tabular-nums">{m.waitingInspectionUnits || 0}</span> antre
                </span>
                <ArrowRight size={12} weight="bold" className="opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
              </div>
            </Link>

            {/* Card 3: Unit Perlu Revisi */}
            <Link
              to="/app/lhpp?status=REVISI_INSPECTOR"
              className={`${SURFACE_CARD} group p-3.5 sm:p-5 transition-all block ${
                Number(m.revisionUnits || 0) > 0
                  ? 'border-amber-500/35 hover:border-amber-500/55'
                  : 'hover:border-black/[0.14] dark:hover:border-white/[0.16]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-[11px] sm:text-xs font-medium text-[#6E6E73] dark:text-[#98989D] leading-snug">
                  Unit Perlu Revisi
                </span>
                <span
                  className={`h-7 w-7 sm:h-8 sm:w-8 rounded-lg flex items-center justify-center shrink-0 ${
                    Number(m.revisionUnits || 0) > 0
                      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400'
                      : 'bg-black/[0.04] dark:bg-white/[0.06] text-[#6E6E73] dark:text-[#98989D]'
                  }`}
                >
                  <HourglassMedium size={15} weight="bold" aria-hidden="true" />
                </span>
              </div>
              <div
                className={`mt-2 text-2xl sm:text-[28px] font-bold tabular-nums leading-none tracking-[-0.02em] ${
                  Number(m.revisionUnits || 0) > 0
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-[#1D1D1F] dark:text-[#F5F5F7]'
                }`}
              >
                <AnimatedCounter value={m.revisionUnits || 0} />
              </div>
              <div className="mt-2 flex items-center justify-between gap-1 text-[11px] font-medium text-[#6E6E73] dark:text-[#98989D] whitespace-nowrap truncate">
                <span className="truncate">
                  <span className="tabular-nums">{m.lhppWaitingReview || 0}</span> diperiksa ·{' '}
                  <span className="tabular-nums">{m.lhppPublished || 0}</span> terbit
                </span>
                <ArrowRight size={12} weight="bold" className="opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
              </div>
            </Link>

            {/* Card 4: Suket Habis <= 30 Hari */}
            <Link
              to="/app/suket"
              className={`${SURFACE_CARD} group p-3.5 sm:p-5 transition-all block ${
                Number(m.suketExpiring30d || 0) > 0
                  ? 'border-[#C81E1E]/30 hover:border-[#C81E1E]/50'
                  : 'hover:border-black/[0.14] dark:hover:border-white/[0.16]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-[11px] sm:text-xs font-medium text-[#6E6E73] dark:text-[#98989D] leading-snug">
                  Suket Habis &le; 30 Hari
                </span>
                <span
                  className={`h-7 w-7 sm:h-8 sm:w-8 rounded-lg flex items-center justify-center shrink-0 ${
                    Number(m.suketExpiring30d || 0) > 0
                      ? 'bg-[#C81E1E]/10 text-[#C81E1E] dark:text-rose-400'
                      : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  <ShieldCheck size={15} weight="bold" aria-hidden="true" />
                </span>
              </div>
              <div
                className={`mt-2 text-2xl sm:text-[28px] font-bold tabular-nums leading-none tracking-[-0.02em] ${
                  Number(m.suketExpiring30d || 0) > 0
                    ? 'text-[#C81E1E] dark:text-rose-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                <AnimatedCounter value={m.suketExpiring30d || 0} />
              </div>
              <div className="mt-2 flex items-center justify-between gap-1 text-[11px] font-medium text-[#6E6E73] dark:text-[#98989D] whitespace-nowrap truncate">
                <span className="truncate">
                  <span className="tabular-nums">{m.suketExpiring90d || 0}</span> unit &le; 90 hari
                </span>
                <ArrowRight size={12} weight="bold" className="opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
              </div>
            </Link>
          </section>

          {/* B. Actionable Attention Strip (hanya muncul bila ada item perlu tindak lanjut) */}
          {hasUrgentAttention && (
            <div className="rounded-2xl border border-amber-500/25 bg-amber-50/75 dark:bg-amber-950/20 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start sm:items-center gap-3 min-w-0">
                <span className="h-8 w-8 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <WarningOctagon size={18} weight="bold" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                    Perlu Perhatian Manajemen
                  </p>
                  <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 mt-1 text-xs">
                    {Number(m.openIssues || 0) > 0 && (
                      <span className="inline-flex items-center gap-1 font-medium text-rose-700 dark:text-rose-400">
                        <WarningCircle size={13} weight="bold" />
                        <span className="tabular-nums">
                          {m.openIssues} Kendala Terbuka
                          {Number(m.highPriorityIssues || 0) > 0 ? ` (${m.highPriorityIssues} Prioritas Tinggi)` : ''}
                        </span>
                      </span>
                    )}
                    {Number(m.overdueUnits || 0) > 0 && (
                      <span className="inline-flex items-center gap-1 font-medium text-rose-700 dark:text-rose-400">
                        <Clock size={13} weight="bold" />
                        <span className="tabular-nums">{m.overdueUnits} Unit Melewati Jadwal</span>
                      </span>
                    )}
                    {Number(m.revisionUnits || 0) > 0 && (
                      <span className="inline-flex items-center gap-1 font-medium text-amber-700 dark:text-amber-400">
                        <HourglassMedium size={13} weight="bold" />
                        <span className="tabular-nums">{m.revisionUnits} Unit Perlu Revisi</span>
                      </span>
                    )}
                    {Number(m.suketExpiring30d || 0) > 0 && (
                      <span className="inline-flex items-center gap-1 font-medium text-amber-800 dark:text-amber-300">
                        <ShieldCheck size={13} weight="bold" />
                        <span className="tabular-nums">{m.suketExpiring30d} Suket Kedaluwarsa &le; 30 Hari</span>
                      </span>
                    )}
                    {Number(m.calibrationNeedsAttention || 0) > 0 && (
                      <span
                        className={`inline-flex items-center gap-1 font-medium ${
                          Number(m.calibrationExpired || 0) > 0
                            ? 'text-rose-700 dark:text-rose-400'
                            : 'text-amber-800 dark:text-amber-300'
                        }`}
                      >
                        <Wrench size={13} weight="bold" />
                        <span className="tabular-nums">
                          {m.calibrationNeedsAttention} Alat Uji Perlu Kalibrasi
                        </span>
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {Number(m.openIssues || 0) > 0 && (
                  <Link
                    to="/app/issues"
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl bg-[#C81E1E] text-white text-xs font-semibold hover:bg-[#a11616] transition-colors"
                  >
                    <span>Tinjau Kendala</span>
                    <ArrowRight size={12} weight="bold" />
                  </Link>
                )}
                {Number(m.overdueUnits || 0) > 0 && (
                  <Link
                    to="/app/schedule"
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl border border-amber-500/35 bg-white dark:bg-[#1C1F2B] text-amber-800 dark:text-amber-300 text-xs font-semibold hover:bg-amber-50 dark:hover:bg-white/[0.06] transition-colors"
                  >
                    <span>Cek Jadwal</span>
                    <ArrowRight size={12} weight="bold" />
                  </Link>
                )}
                {Number(m.revisionUnits || 0) > 0 && (
                  <Link
                    to="/app/lhpp?status=REVISI_INSPECTOR"
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl border border-amber-500/35 bg-white dark:bg-[#1C1F2B] text-amber-800 dark:text-amber-300 text-xs font-semibold hover:bg-amber-50 dark:hover:bg-white/[0.06] transition-colors"
                  >
                    <span>Lihat Revisi</span>
                    <ArrowRight size={12} weight="bold" />
                  </Link>
                )}
                {Number(m.suketExpiring30d || 0) > 0 && (
                  <Link
                    to="/app/suket?status=EXPIRING_SOON"
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#1C1F2B] text-[#1D1D1F] dark:text-[#F5F5F7] text-xs font-semibold hover:bg-[#F5F5F7] dark:hover:bg-white/[0.06] transition-colors"
                  >
                    <span>Cek Suket</span>
                    <ArrowRight size={12} weight="bold" />
                  </Link>
                )}
                {Number(m.calibrationNeedsAttention || 0) > 0 && (
                  <Link
                    to="/app/reminders?tab=calibration"
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl border border-amber-500/35 bg-white dark:bg-[#1C1F2B] text-amber-800 dark:text-amber-300 text-xs font-semibold hover:bg-amber-50 dark:hover:bg-white/[0.06] transition-colors"
                  >
                    <span>Cek Kalibrasi</span>
                    <ArrowRight size={12} weight="bold" />
                  </Link>
                )}
              </div>
            </div>
          )}

          {/* C. Compact End-to-End Operational Pipeline */}
          <section className={`${SURFACE_CARD} p-4 sm:p-5 space-y-3.5`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] flex items-center gap-2">
                <Wrench size={16} className="text-[#C81E1E] dark:text-rose-400" weight="bold" />
                <span>Alur Operasional Unit &amp; Dokumen</span>
              </h2>
              <span className="text-xs font-medium text-[#6E6E73] dark:text-[#98989D] tabular-nums">
                Total {m.totalOrders || (m.activeOrders || 0) + (m.completedOrders || 0)} Booking
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
              {[
                { label: 'Booking Baru', count: m.newOrders || 0, link: '/app/orders?status=ORDER_BARU', accent: 'neutral' },
                { label: 'Antrean', count: m.waitingInspectionUnits || 0, link: '/app/schedule', accent: 'neutral' },
                { label: 'Proses BAP', count: m.bapDraft ?? m.documentPipeline?.bap_draft ?? 0, link: '/app/bap?status=DRAF', accent: 'blue' },
                { label: 'Tinjauan', count: m.lhppWaitingReview || 0, link: '/app/lhpp?status=MENUNGGU_REVIEW_ADMIN', accent: 'amber' },
                { label: 'Revisi', count: m.revisionUnits || 0, link: '/app/lhpp?status=REVISI_INSPECTOR', accent: Number(m.revisionUnits || 0) > 0 ? 'amber' : 'neutral' },
                { label: 'LHPP Terbit', count: m.lhppPublished || 0, link: '/app/lhpp?view=monitoring', accent: 'emerald' },
                { label: 'Suket K3', count: m.suketPublished || m.documentPipeline?.suket_published || 0, link: '/app/suket?status=TERBIT', accent: 'indigo' },
                { label: 'Siap Kirim', count: m.documentPipeline?.dist_pending ?? m.docsPendingDelivery ?? 0, link: '/app/distributions?status=SIAP_DIKIRIM', accent: 'emerald' }
              ].map((step, idx) => {
                const valueColor =
                  step.count <= 0
                    ? 'text-[#1D1D1F] dark:text-[#F5F5F7]'
                    : step.accent === 'amber'
                    ? 'text-amber-600 dark:text-amber-400'
                    : step.accent === 'blue'
                    ? 'text-blue-600 dark:text-blue-400'
                    : step.accent === 'emerald'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : step.accent === 'indigo'
                    ? 'text-indigo-600 dark:text-indigo-400'
                    : 'text-[#1D1D1F] dark:text-[#F5F5F7]';
                return (
                  <Link
                    key={step.label}
                    to={step.link}
                    className="rounded-xl border border-black/[0.05] dark:border-white/[0.07] bg-[#F5F5F7]/60 dark:bg-white/[0.03] hover:bg-white dark:hover:bg-white/[0.06] hover:border-black/[0.12] dark:hover:border-white/[0.14] px-3 py-2.5 transition-all block"
                  >
                    <p className="text-[11px] font-medium text-[#6E6E73] dark:text-[#98989D] truncate whitespace-nowrap">
                      {idx + 1}. {step.label}
                    </p>
                    <p className={`text-lg font-bold tabular-nums mt-0.5 leading-tight ${valueColor}`}>
                      <AnimatedCounter value={step.count} />
                    </p>
                  </Link>
                );
              })}
            </div>
          </section>

          {/* D. Progres Kegiatan Lapangan & Durasi Inspector (Consolidated, Zero Duplication) */}
          {data?.fieldOperations && (
            <section
              aria-label="Kegiatan Lapangan dan Durasi Pemeriksaan"
              className={`${SURFACE_CARD} overflow-hidden`}
            >
              <div className="px-4 sm:px-5 py-3.5 border-b border-black/[0.06] dark:border-white/[0.07] space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] flex items-center gap-2">
                    <UsersThree size={17} className="text-[#C81E1E] dark:text-rose-400" weight="bold" />
                    <span>Progres Lapangan &amp; Durasi Inspector</span>
                  </h2>
                  <Link
                    to="/app/schedule"
                    className="text-xs font-semibold text-[#C81E1E] dark:text-rose-400 hover:underline whitespace-nowrap shrink-0"
                  >
                    Jadwal &rarr;
                  </Link>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  {fieldSummary && (
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium">
                      <span className="px-2 py-0.5 rounded-md bg-[#F5F5F7] dark:bg-white/[0.06] text-[#6E6E73] dark:text-[#98989D] tabular-nums">
                        {fieldSummary.notStarted || 0} belum mulai
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-blue-500/10 text-blue-700 dark:text-blue-400 tabular-nums">
                        {fieldSummary.inProgress || 0} berjalan
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 tabular-nums">
                        {fieldSummary.completed || 0} selesai
                      </span>
                      {Number(fieldSummary.delayed || 0) > 0 && (
                        <span className="px-2 py-0.5 rounded-md bg-rose-500/10 text-rose-700 dark:text-rose-400 tabular-nums">
                          {fieldSummary.delayed} terlambat
                        </span>
                      )}
                    </div>
                  )}

                  <div className="inline-flex flex-wrap self-start sm:self-auto rounded-xl border border-black/[0.06] dark:border-white/[0.08] bg-[#F5F5F7] dark:bg-white/[0.04] p-0.5 text-xs font-medium">
                    {[
                      { key: 'ALL', label: 'Semua' },
                      { key: 'ACTIVE', label: 'Berjalan' },
                      { key: 'DELAYED', label: 'Terlambat' },
                      { key: 'NOT_STARTED', label: 'Belum Mulai' }
                    ].map((f) => (
                      <button
                        key={f.key}
                        type="button"
                        onClick={() => setFieldUnitFilter(f.key)}
                        className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                          fieldUnitFilter === f.key
                            ? 'bg-white dark:bg-[#1C1F2B] text-[#1D1D1F] dark:text-white font-semibold shadow-2xs'
                            : 'text-[#6E6E73] dark:text-[#98989D] hover:text-[#1D1D1F] dark:hover:text-white'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {filteredFieldUnits.length === 0 ? (
                <div className="p-8 text-center text-xs text-[#6E6E73] dark:text-[#98989D]">
                  Tidak ada aktivitas unit lapangan untuk filter ini.
                </div>
              ) : (
                <>
                  {/* Desktop Table */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-[#F5F5F7]/70 dark:bg-white/[0.03] border-b border-black/[0.06] dark:border-white/[0.07] text-[11px] font-semibold text-[#6E6E73] dark:text-[#98989D]">
                          <th className="py-2.5 px-4">Booking &amp; Klien</th>
                          <th className="py-2.5 px-4">Unit &amp; Jenis Riksa Uji</th>
                          <th className="py-2.5 px-4">Inspector</th>
                          <th className="py-2.5 px-4">Tgl Periksa</th>
                          <th className="py-2.5 px-4 text-right">Durasi Inspector</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                        {fieldUnitsPagination.paginatedItems.map((u, idx) => {
                          const sla = u.inspectorDuration || u.duration || null;
                          const poCode = u.poNumber || u.po_number || u.orderNo || u.order_no || '-';
                          const client = u.clientName || u.client_name || '-';
                          const objName = u.objectName || u.object_name || '-';
                          const typeName = u.inspectionTypeName || u.inspection_type_name || u.inspection_type_code || '-';
                          const inspector = u.inspectorName || u.inspector_name || '-';
                          const inspectedAt = u.inspectedAt || u.inspected_at;

                          return (
                            <tr
                              key={u.inspectionId || u.activityId || u.orderObjectId || u.id || idx}
                              className="hover:bg-[#F5F5F7]/50 dark:hover:bg-white/[0.02] transition-colors"
                            >
                              <td className="py-2.5 px-4">
                                <div className="font-mono font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                                  {poCode}
                                </div>
                                <div className="text-[11px] text-[#6E6E73] dark:text-[#98989D] truncate max-w-[200px]">
                                  {client}
                                </div>
                              </td>
                              <td className="py-2.5 px-4">
                                <div className="font-medium text-[#1D1D1F] dark:text-[#F5F5F7] truncate max-w-[220px]">
                                  {objName}
                                </div>
                                <div className="text-[11px] text-[#6E6E73] dark:text-[#98989D] truncate max-w-[220px]">
                                  {typeName}
                                </div>
                              </td>
                              <td className="py-2.5 px-4 text-[#1D1D1F] dark:text-[#F5F5F7] whitespace-nowrap">
                                {inspector}
                              </td>
                              <td className="py-2.5 px-4 text-[#6E6E73] dark:text-[#98989D] tabular-nums whitespace-nowrap">
                                {inspectedAt ? formatDate(inspectedAt) : 'Belum Dimulai'}
                              </td>
                              <td className="py-2.5 px-4 text-right whitespace-nowrap">
                                <Badge tone={getSlaBadgeTone(sla)} size="sm">
                                  {getSlaText(sla)}
                                </Badge>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Card List */}
                  <div className="md:hidden divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                    {fieldUnitsPagination.paginatedItems.map((u, idx) => {
                      const sla = u.inspectorDuration || u.duration || null;
                      const poCode = u.poNumber || u.po_number || u.orderNo || u.order_no || '-';
                      const client = u.clientName || u.client_name || '-';
                      const objName = u.objectName || u.object_name || '-';
                      const inspector = u.inspectorName || u.inspector_name || '-';
                      const inspectedAt = u.inspectedAt || u.inspected_at;

                      return (
                        <div key={u.inspectionId || u.activityId || u.orderObjectId || u.id || idx} className="p-3.5 space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                                {objName}
                              </p>
                              <p className="text-[11px] text-[#6E6E73] dark:text-[#98989D] truncate">
                                <span className="font-mono">{poCode}</span> · {client}
                              </p>
                            </div>
                            <Badge tone={getSlaBadgeTone(sla)} size="xs" className="shrink-0 whitespace-nowrap">
                              {getSlaText(sla)}
                            </Badge>
                          </div>
                          <div className="flex items-center justify-between text-[11px] text-[#6E6E73] dark:text-[#98989D]">
                            <span className="truncate">{inspector}</span>
                            <span className="tabular-nums shrink-0">
                              {inspectedAt ? formatDate(inspectedAt) : 'Belum Dimulai'}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="px-4 sm:px-5 py-3 border-t border-black/[0.05] dark:border-white/[0.06] space-y-2.5">
                    <PaginationBar
                      page={fieldUnitsPagination.page}
                      limit={fieldUnitsPagination.limit}
                      total={fieldUnitsPagination.total}
                      onPageChange={fieldUnitsPagination.setPage}
                      itemLabel="aktivitas"
                    />
                    <div className="flex justify-end text-xs">
                      <Link
                        to="/app/lhpp?view=monitoring"
                        className="font-semibold text-[#C81E1E] dark:text-rose-400 hover:underline inline-flex items-center gap-1"
                      >
                        <span>Lihat Semua di Pemantauan LHPP</span>
                        <ArrowRight size={12} weight="bold" />
                      </Link>
                    </div>
                  </div>
                </>
              )}
            </section>
          )}

          {/* E. Balanced 2-Column Analytics + Team Workload */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left 8-cols: Trend Chart & Priority Queue */}
            <div className="lg:col-span-8 space-y-5">
              <div className={`${SURFACE_CARD} overflow-hidden`}>
                <div className="border-b border-black/[0.06] dark:border-white/[0.07] px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-4 flex-wrap">
                    <h2 className="text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] flex items-center gap-2">
                      <ChartLineUp size={17} className="text-[#C81E1E] dark:text-rose-400" weight="bold" />
                      <span>Tren &amp; Volume Riksa Uji K3</span>
                    </h2>
                    <div className="flex items-center gap-3 text-[11px] font-medium text-[#6E6E73] dark:text-[#98989D]">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full bg-[#C81E1E]" /> Total Booking
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full bg-[#10B981]" /> Selesai
                      </span>
                    </div>
                  </div>

                  {/* Period Segmented Switcher */}
                  <div className="inline-flex rounded-xl border border-black/[0.06] dark:border-white/[0.08] bg-[#F5F5F7] dark:bg-white/[0.04] p-0.5 text-xs font-medium self-start sm:self-center">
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
                          className={`px-3 py-1 rounded-lg transition-colors cursor-pointer ${
                            period === p
                              ? 'bg-[#C81E1E] text-white font-semibold'
                              : 'text-[#6E6E73] dark:text-[#98989D] hover:text-[#1D1D1F] dark:hover:text-white'
                          }`}
                        >
                          {pLabel}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="p-4 sm:p-5">
                  <SplineAreaChart
                    monthlyTrend={data?.analytics?.monthlyTrend || []}
                    period={period}
                  />

                  <div className="grid grid-cols-3 gap-4 pt-4 mt-4 border-t border-black/[0.06] dark:border-white/[0.07]">
                    <div>
                      <p className="text-[11px] font-medium text-[#6E6E73] dark:text-[#98989D]">
                        Rata-Rata Waktu Penyelesaian
                      </p>
                      <p className="text-base font-bold text-[#1D1D1F] dark:text-[#F5F5F7] tabular-nums mt-0.5">
                        {m.avgCompletionHours ? `${m.avgCompletionHours} Jam` : 'Belum tercatat'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-medium text-[#6E6E73] dark:text-[#98989D]">
                        Unit Tersertifikasi
                      </p>
                      <p className="text-base font-bold text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
                        {m.completedUnits || 0}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-medium text-[#6E6E73] dark:text-[#98989D]">
                        Total Volume Booking
                      </p>
                      <p className="text-base font-bold text-[#1D1D1F] dark:text-[#F5F5F7] tabular-nums mt-0.5">
                        {m.totalOrders || (m.activeOrders || 0) + (m.completedOrders || 0)}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {(data?.myPendingAk3Approvals || []).length > 0 && (
                <section className={`${SURFACE_CARD} border-amber-200 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/20 p-4 space-y-3`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-bold text-amber-950 dark:text-amber-100">
                        Antrean Pengesahan LHPP (Ahli K3 Spesialis)
                      </h2>
                      <p className="text-xs text-amber-800 dark:text-amber-300">
                        LHPP lolos QC Admin yang ditugaskan kepada Anda sesuai kompetensi aktif.
                      </p>
                    </div>
                    <Badge tone="warning">{data.myPendingAk3Approvals.length} Menunggu</Badge>
                  </div>
                  <div className="space-y-2">
                    {data.myPendingAk3Approvals.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-xl bg-white dark:bg-[#151821] border border-amber-200/80 dark:border-amber-800/60 p-3 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#1D1D1F] dark:text-[#F5F5F7] truncate">{item.object_name}</div>
                          <div className="text-[11px] text-[#6E6E73] dark:text-[#98989D] truncate">
                            {item.client_name} · Bidang {item.category_name || item.category_code} · Inspector: {item.inspector_name}
                          </div>
                        </div>
                        <Link
                          to={`/app/lhpp?lhppId=${encodeURIComponent(item.id)}`}
                          className="shrink-0 inline-flex items-center min-h-[36px] px-3 rounded-lg bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700"
                        >
                          Tinjau &amp; Sahkan
                        </Link>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              <WorkQueueWidget summary={data} />
            </div>

            {/* Right 4-cols: Unified Team Workload + Recent Activity */}
            <div className="lg:col-span-4 space-y-5">
              {/* Card 1: Beban Tim Ahli K3 (terintegrasi dengan rata-rata durasi) */}
              <div className={`${SURFACE_CARD} overflow-hidden`}>
                <div className="border-b border-black/[0.06] dark:border-white/[0.07] px-4 sm:px-5 py-3.5 flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] flex items-center gap-2">
                    <UsersThree size={16} className="text-[#C81E1E] dark:text-rose-400" weight="bold" />
                    <span>Beban Tim Ahli K3</span>
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('WORKLOAD')}
                    className="text-xs font-semibold text-[#C81E1E] dark:text-rose-400 hover:underline cursor-pointer"
                  >
                    Detail Tim &rarr;
                  </button>
                </div>

                <div className="p-4 divide-y divide-black/[0.05] dark:divide-white/[0.06] max-h-[360px] overflow-y-auto">
                  {workloadList.length === 0 ? (
                    <p className="text-xs text-[#6E6E73] dark:text-[#98989D] text-center py-6">
                      Belum ada penugasan Ahli K3 tercatat.
                    </p>
                  ) : (
                    workloadList.slice(0, 6).map((insp) => {
                      const active = Number(insp.active_assignments ?? insp.activeOrders ?? 0);
                      const assignedUnits = Number(insp.assigned_units ?? insp.totalUnitsAssigned ?? active);
                      const completed = Number(insp.completed_inspections ?? insp.completedOrders ?? 0);
                      const durInfo = inspectorDurationMap.get(String(insp.id));
                      const delayedCount = Number(durInfo?.delayedUnits || 0);
                      const avgDays = durInfo?.avgDurationDays;
                      const isHigh = active > 3 || assignedUnits > 8;
                      const name = insp.full_name || insp.name || 'Ahli K3';

                      return (
                        <div key={insp.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="h-8 w-8 rounded-full bg-[#F5F5F7] dark:bg-white/[0.07] text-[#1D1D1F] dark:text-[#F5F5F7] flex items-center justify-center text-[11px] font-bold shrink-0">
                              {name.slice(0, 2).toUpperCase()}
                            </span>
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                                {name}
                              </p>
                              <p className="text-[11px] text-[#6E6E73] dark:text-[#98989D] mt-0.5 tabular-nums truncate">
                                {completed} selesai
                                {avgDays !== null && avgDays !== undefined ? ` · Rata-rata ${avgDays} hari` : ''}
                              </p>
                            </div>
                          </div>
                          <div className="flex flex-col items-end gap-1 shrink-0">
                            <Badge
                              tone={delayedCount > 0 ? 'danger' : isHigh ? 'warning' : active > 0 ? 'info' : 'success'}
                              size="xs"
                              className="whitespace-nowrap"
                            >
                              {delayedCount > 0
                                ? `${delayedCount} terlambat`
                                : active > 0
                                ? `${active} tugas aktif`
                                : 'Tersedia'}
                            </Badge>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Card 2: Kalender Penjadwalan */}
              <DashboardCalendarCard actionLabel="Lihat Jadwal" />
            </div>
          </div>

          {/* F. Sebaran Wilayah Pengujian */}
          <section aria-label="Sebaran Geografis Lokasi Pengujian">
            <IndonesiaMapWidget regions={data?.analytics?.regionalMapping || []} />
          </section>
        </div>
      )}

      {/* ========================================================= */}
      {/* PERSPECTIVE 2: MONITORING BOOKING & PROGRESS UNIT         */}
      {/* ========================================================= */}
      {activeTab === 'ORDERS' && (
        <div className="space-y-4">
          <div className={`${SURFACE_CARD} p-3.5 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between`}>
            <div className="relative flex-1">
              <MagnifyingGlass size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6E6E73]" />
              <input
                type="search"
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder="Cari nomor dokumen PO/SPK, nomor Booking, nama klien, atau layanan..."
                className="w-full h-9 pl-9 pr-3 text-xs rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-[#F5F5F7]/50 dark:bg-white/[0.04] text-[#1D1D1F] dark:text-[#F5F5F7] placeholder:text-[#6E6E73] focus:outline-hidden focus:ring-1 focus:ring-[#C81E1E]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter status Booking"
                value={orderStatusFilter}
                onChange={(e) => setOrderStatusFilter(e.target.value)}
                className="flex-1 sm:flex-initial min-w-0 h-9 px-3 text-xs rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#1C1F2B] text-[#1D1D1F] dark:text-[#F5F5F7] cursor-pointer"
              >
                <option value="">Semua Status Booking</option>
                {Object.entries(ORDER_STATUS_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>

              <Link
                to="/app/orders"
                className="h-9 inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-[#C81E1E] text-white text-xs font-semibold hover:bg-[#a11616] transition-colors shrink-0"
              >
                <span>Buka Registri Booking</span>
                <ArrowRight size={13} weight="bold" />
              </Link>
            </div>
          </div>

          <div className={`${SURFACE_CARD} overflow-hidden`}>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#F5F5F7]/70 dark:bg-white/[0.03] border-b border-black/[0.06] dark:border-white/[0.07] text-[11px] font-semibold text-[#6E6E73] dark:text-[#98989D]">
                    <th className="py-3 px-3 sm:px-4">Booking &amp; Klien</th>
                    <th className="py-3 px-3 sm:px-4">Progres Unit Alat</th>
                    <th className="hidden lg:table-cell py-3 px-4">Tanggal Masuk</th>
                    <th className="hidden sm:table-cell py-3 px-4">Status Booking</th>
                    <th className="py-3 px-3 sm:px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                  {filteredOrders.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-[#6E6E73] dark:text-[#98989D]">
                        Tidak ada Booking yang cocok dengan filter pencarian.
                      </td>
                    </tr>
                  ) : (
                    ordersPagination.paginatedItems.map((ord) => {
                      const totalUnits = Number(ord.unitProgress?.totalUnits ?? ord.object_count ?? 0);
                      const completedUnits = Number(
                        ord.unitProgress?.completed ?? ord.completed_units ?? (ord.status === 'SELESAI' ? totalUnits : 0)
                      );
                      const revisionUnits = Number(ord.unitProgress?.revision ?? ord.revision_units ?? 0);
                      const waitingDocsUnits = Number(ord.unitProgress?.waitingDocs ?? ord.waiting_doc_units ?? 0);
                      const pct = totalUnits > 0 ? Math.min(100, Math.round((completedUnits / totalUnits) * 100)) : 0;
                      return (
                        <tr key={ord.id} className="hover:bg-[#F5F5F7]/50 dark:hover:bg-white/[0.02] transition-colors">
                          <td className="py-3 px-3 sm:px-4 min-w-0">
                            <div className="font-mono font-semibold text-[#C81E1E] dark:text-rose-400">
                              {ord.po_number || ord.order_no}
                            </div>
                            <div className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] mt-0.5 truncate max-w-[160px] sm:max-w-[240px]">
                              {ord.client_name}
                            </div>
                            <div className="text-[11px] text-[#6E6E73] dark:text-[#98989D] truncate max-w-[160px] sm:max-w-[240px]">
                              {ord.order_no} · {SERVICE_TYPE_LABELS[ord.service_type] || ord.service_type}
                            </div>
                          </td>
                          <td className="py-3 px-3 sm:px-4 min-w-[120px] sm:min-w-[180px]">
                            <div className="flex items-center justify-between text-[11px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] mb-1 tabular-nums gap-2">
                              <span className="whitespace-nowrap">
                                {completedUnits} / {totalUnits} Unit Selesai
                              </span>
                              <span className="text-[#6E6E73] dark:text-[#98989D] hidden sm:inline">{pct}%</span>
                            </div>
                            <div className="w-full h-1.5 rounded-full bg-black/[0.06] dark:bg-white/[0.08] overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all ${
                                  pct === 100 ? 'bg-emerald-500' : revisionUnits > 0 ? 'bg-amber-500' : 'bg-blue-600'
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            {(revisionUnits > 0 || waitingDocsUnits > 0) && (
                              <div className="flex flex-wrap gap-2 mt-1 text-[10px] font-medium tabular-nums">
                                {revisionUnits > 0 && (
                                  <span className="text-amber-600 dark:text-amber-400">{revisionUnits} revisi</span>
                                )}
                                {waitingDocsUnits > 0 && (
                                  <span className="text-blue-600 dark:text-blue-400">{waitingDocsUnits} proses dokumen</span>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="hidden lg:table-cell py-3 px-4 text-[#6E6E73] dark:text-[#98989D] tabular-nums whitespace-nowrap">
                            <div>{formatDate(ord.created_at)}</div>
                            <div className="text-[10px]">{formatRelativeTime(ord.created_at)}</div>
                          </td>
                          <td className="hidden sm:table-cell py-3 px-4 whitespace-nowrap">
                            <Badge tone={statusTone(ord.status)} size="sm">
                              {ORDER_STATUS_LABELS[ord.status] || ord.status}
                            </Badge>
                          </td>
                          <td className="py-3 px-3 sm:px-4 text-right whitespace-nowrap">
                            <Link
                              to={`/app/orders?orderNo=${encodeURIComponent(ord.order_no)}`}
                              className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#1C1F2B] text-xs font-medium text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-[#F5F5F7] dark:hover:bg-white/[0.06] transition-colors"
                            >
                              <Eye size={13} />
                              <span>Detail</span>
                            </Link>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
          {ordersPagination.total > 0 && (
            <PaginationBar
              page={ordersPagination.page}
              limit={ordersPagination.limit}
              total={ordersPagination.total}
              onPageChange={ordersPagination.setPage}
              itemLabel="Booking"
            />
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* PERSPECTIVE 3: BEBAN KERJA & KAPASITAS TIM AHLI K3        */}
      {/* ========================================================= */}
      {activeTab === 'WORKLOAD' && (
        <div className="space-y-4">
          <div className={`${SURFACE_CARD} p-3.5 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between`}>
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { key: 'ALL', label: 'Semua Personel' },
                { key: 'OVERLOAD', label: 'Beban Tinggi (>3)' },
                { key: 'ACTIVE', label: 'Aktif (1–3)' },
                { key: 'AVAILABLE', label: 'Tersedia (0)' }
              ].map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setInspectorFilter(f.key)}
                  className={`px-3 py-1.5 text-xs rounded-xl font-medium transition-colors cursor-pointer ${
                    inspectorFilter === f.key
                      ? 'bg-[#C81E1E] text-white font-semibold'
                      : 'bg-[#F5F5F7] dark:bg-white/[0.05] text-[#6E6E73] dark:text-[#98989D] hover:text-[#1D1D1F] dark:hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <Link
              to="/app/schedule"
              className="h-9 inline-flex items-center justify-center gap-1.5 px-3.5 rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#1C1F2B] text-[#1D1D1F] dark:text-[#F5F5F7] text-xs font-semibold hover:bg-[#F5F5F7] dark:hover:bg-white/[0.06] transition-colors shrink-0"
            >
              <CalendarCheck size={14} weight="bold" />
              <span>Pemantauan Jadwal Tim</span>
            </Link>
          </div>

          <div className={`${SURFACE_CARD} overflow-hidden`}>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#F5F5F7]/70 dark:bg-white/[0.03] border-b border-black/[0.06] dark:border-white/[0.07] text-[11px] font-semibold text-[#6E6E73] dark:text-[#98989D]">
                    <th className="py-3 px-3 sm:px-4">Personel Ahli K3</th>
                    <th className="hidden md:table-cell py-3 px-4 text-center">Booking Aktif</th>
                    <th className="py-3 px-3 sm:px-4 text-center">Unit Ditugaskan</th>
                    <th className="hidden lg:table-cell py-3 px-4 text-center">Draf / Revisi</th>
                    <th className="hidden md:table-cell py-3 px-4 text-center">Selesai</th>
                    <th className="hidden sm:table-cell py-3 px-4">Status Kapasitas</th>
                    <th className="py-3 px-3 sm:px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                  {filteredWorkload.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-[#6E6E73] dark:text-[#98989D]">
                        Tidak ada personel Ahli K3 pada kategori filter ini.
                      </td>
                    </tr>
                  ) : (
                    workloadPagination.paginatedItems.map((insp) => {
                      const active = Number(insp.active_assignments ?? insp.activeOrders ?? 0);
                      const assignedUnits = Number(insp.assigned_units ?? insp.totalUnitsAssigned ?? active);
                      const drafts = Number(insp.draft_inspections ?? 0);
                      const revisions = Number(insp.revision_count ?? 0);
                      const completed = Number(insp.completed_inspections ?? insp.completedOrders ?? 0);
                      const validSkp = insp.valid_skp_count !== undefined ? Number(insp.valid_skp_count) : null;
                      const isOverloaded = active > 3 || assignedUnits > 8;
                      const isAvailable = active === 0 && assignedUnits === 0;
                      const inspectorName = insp.full_name || insp.name || 'Ahli K3';
                      const durInfo = inspectorDurationMap.get(String(insp.id));

                      return (
                        <tr key={insp.id} className="hover:bg-[#F5F5F7]/50 dark:hover:bg-white/[0.02] transition-colors">
                          <td className="py-3 px-3 sm:px-4">
                            <div className="flex items-center gap-2.5">
                              <span className="h-8 w-8 rounded-full bg-[#F5F5F7] dark:bg-white/[0.07] flex items-center justify-center text-[#1D1D1F] dark:text-[#F5F5F7] shrink-0 font-bold text-[11px]">
                                {inspectorName.slice(0, 2).toUpperCase() || 'K3'}
                              </span>
                              <div className="min-w-0">
                                <div className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] truncate">{inspectorName}</div>
                                <div className="text-[11px] text-[#6E6E73] dark:text-[#98989D] flex items-center gap-2 mt-0.5 tabular-nums">
                                  {validSkp !== null && <span>{validSkp} SKP Aktif</span>}
                                  {durInfo?.avgDurationDays !== null && durInfo?.avgDurationDays !== undefined && (
                                    <span>· Rata-rata {durInfo.avgDurationDays} hari</span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="hidden md:table-cell py-3 px-4 text-center font-bold text-sm tabular-nums text-[#1D1D1F] dark:text-[#F5F5F7]">
                            {active}
                          </td>
                          <td className="py-3 px-3 sm:px-4 text-center font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] tabular-nums whitespace-nowrap">
                            {assignedUnits} Unit
                          </td>
                          <td className="hidden lg:table-cell py-3 px-4 text-center tabular-nums">
                            <span className="text-[#6E6E73] dark:text-[#98989D]">{drafts} draf</span>
                            {revisions > 0 && (
                              <span className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-amber-300 font-semibold text-[10px]">
                                {revisions} revisi
                              </span>
                            )}
                          </td>
                          <td className="hidden md:table-cell py-3 px-4 text-center text-emerald-600 dark:text-emerald-400 font-bold tabular-nums">
                            {completed}
                          </td>
                          <td className="hidden sm:table-cell py-3 px-4">
                            <Badge tone={isOverloaded ? 'warning' : isAvailable ? 'success' : 'info'} size="sm">
                              {isOverloaded ? 'Beban Tinggi' : isAvailable ? 'Tersedia' : 'Normal'}
                            </Badge>
                          </td>
                          <td className="py-3 px-3 sm:px-4 text-right whitespace-nowrap">
                            <Link
                              to="/app/schedule"
                              className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#1C1F2B] text-xs font-medium text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-[#F5F5F7] dark:hover:bg-white/[0.06] transition-colors"
                            >
                              <span>Jadwal</span>
                              <ArrowRight size={12} />
                            </Link>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
          {workloadPagination.total > 0 && (
            <PaginationBar
              page={workloadPagination.page}
              limit={workloadPagination.limit}
              total={workloadPagination.total}
              onPageChange={workloadPagination.setPage}
              itemLabel="personel"
            />
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* PERSPECTIVE 4: JALUR DOKUMEN LHPP, BAP & SUKET DISNAKER   */}
      {/* ========================================================= */}
      {activeTab === 'DOCUMENTS' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Berita Acara (BAP) */}
          <div className={`${SURFACE_CARD} p-5 space-y-3.5`}>
            <div className="flex items-center justify-between border-b border-black/[0.06] dark:border-white/[0.07] pb-3">
              <div className="flex items-center gap-2">
                <ClipboardText size={17} className="text-[#C81E1E]" weight="bold" />
                <h3 className="text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">Berita Acara (BAP)</h3>
              </div>
              <Link to="/app/bap" className="text-xs font-semibold text-[#C81E1E] hover:underline">
                Buka &rarr;
              </Link>
            </div>
            <div className="grid grid-cols-2 gap-3 text-center">
              <div className="p-3 rounded-xl bg-[#F5F5F7]/70 dark:bg-white/[0.04]">
                <p className="text-[11px] font-medium text-[#6E6E73] dark:text-[#98989D]">Draf BAP</p>
                <p className="text-xl font-bold text-[#1D1D1F] dark:text-[#F5F5F7] tabular-nums mt-1">
                  <AnimatedCounter value={m.bapDraft ?? m.documentPipeline?.bap_draft ?? m.documentPipeline?.bapDraft ?? 0} />
                </p>
              </div>
              <div className="p-3 rounded-xl bg-emerald-500/10">
                <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">BAP Final</p>
                <p className="text-xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums mt-1">
                  <AnimatedCounter value={m.bapFinal ?? m.documentPipeline?.bap_final ?? m.documentPipeline?.bapFinal ?? 0} />
                </p>
              </div>
            </div>
          </div>

          {/* Laporan LHPP */}
          <div className={`${SURFACE_CARD} p-5 space-y-3.5`}>
            <div className="flex items-center justify-between border-b border-black/[0.06] dark:border-white/[0.07] pb-3">
              <div className="flex items-center gap-2">
                <FileText size={17} className="text-blue-600" weight="bold" />
                <h3 className="text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">Laporan LHPP</h3>
              </div>
              <Link to="/app/lhpp?view=monitoring" className="text-xs font-semibold text-blue-600 hover:underline">
                Buka &rarr;
              </Link>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-2.5 rounded-xl bg-amber-500/10">
                <p className="text-[10px] font-medium text-amber-700 dark:text-amber-400">Antre</p>
                <p className="text-lg font-bold text-amber-700 dark:text-amber-400 tabular-nums mt-0.5">
                  <AnimatedCounter value={m.lhppWaitingReview || 0} />
                </p>
              </div>
              <div className="p-2.5 rounded-xl bg-[#F5F5F7]/70 dark:bg-white/[0.04]">
                <p className="text-[10px] font-medium text-[#6E6E73] dark:text-[#98989D]">Revisi</p>
                <p className="text-lg font-bold text-[#1D1D1F] dark:text-[#F5F5F7] tabular-nums mt-0.5">
                  <AnimatedCounter value={m.revisionUnits || m.lhppReturned || 0} />
                </p>
              </div>
              <div className="p-2.5 rounded-xl bg-blue-500/10">
                <p className="text-[10px] font-medium text-blue-700 dark:text-blue-400">Terbit</p>
                <p className="text-lg font-bold text-blue-700 dark:text-blue-400 tabular-nums mt-0.5">
                  <AnimatedCounter value={m.lhppPublished || 0} />
                </p>
              </div>
            </div>
          </div>

          {/* Suket K3 Disnaker */}
          <div className={`${SURFACE_CARD} p-5 space-y-3.5`}>
            <div className="flex items-center justify-between border-b border-black/[0.06] dark:border-white/[0.07] pb-3">
              <div className="flex items-center gap-2">
                <ShieldCheck size={17} className="text-indigo-600" weight="bold" />
                <h3 className="text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">Suket K3 Disnaker</h3>
              </div>
              <Link to="/app/suket?view=monitoring" className="text-xs font-semibold text-indigo-600 hover:underline">
                Buka &rarr;
              </Link>
            </div>
            <div className="grid grid-cols-2 gap-3 text-center">
              <div className="p-3 rounded-xl bg-indigo-500/10">
                <p className="text-[11px] font-medium text-indigo-700 dark:text-indigo-400">Suket Terbit</p>
                <p className="text-xl font-bold text-indigo-700 dark:text-indigo-400 tabular-nums mt-1">
                  <AnimatedCounter value={m.suketPublished ?? m.documentPipeline?.suket_published ?? m.documentPipeline?.suketIssued ?? 0} />
                </p>
              </div>
              <div className="p-3 rounded-xl bg-rose-500/10">
                <p className="text-[11px] font-medium text-[#C81E1E] dark:text-rose-400">&le; 30 Hari</p>
                <p className="text-xl font-bold text-[#C81E1E] dark:text-rose-400 tabular-nums mt-1">
                  <AnimatedCounter value={m.suketExpiring30d || 0} />
                </p>
              </div>
            </div>
          </div>

          {/* Distribusi & BAST */}
          <div className={`${SURFACE_CARD} p-5 space-y-3.5`}>
            <div className="flex items-center justify-between border-b border-black/[0.06] dark:border-white/[0.07] pb-3">
              <div className="flex items-center gap-2">
                <Truck size={17} className="text-emerald-600" weight="bold" />
                <h3 className="text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">Distribusi &amp; BAST</h3>
              </div>
              <Link to="/app/distributions" className="text-xs font-semibold text-emerald-600 hover:underline">
                Buka &rarr;
              </Link>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-2.5 rounded-xl bg-[#F5F5F7]/70 dark:bg-white/[0.04]">
                <p className="text-[10px] font-medium text-[#6E6E73] dark:text-[#98989D]">Siap</p>
                <p className="text-lg font-bold text-[#1D1D1F] dark:text-[#F5F5F7] tabular-nums mt-0.5">
                  <AnimatedCounter value={m.documentPipeline?.dist_pending ?? 0} />
                </p>
              </div>
              <div className="p-2.5 rounded-xl bg-blue-500/10">
                <p className="text-[10px] font-medium text-blue-700 dark:text-blue-400">Dikirim</p>
                <p className="text-lg font-bold text-blue-700 dark:text-blue-400 tabular-nums mt-0.5">
                  <AnimatedCounter value={m.documentPipeline?.dist_dispatched ?? 0} />
                </p>
              </div>
              <div className="p-2.5 rounded-xl bg-emerald-500/10">
                <p className="text-[10px] font-medium text-emerald-700 dark:text-emerald-400">Diterima</p>
                <p className="text-lg font-bold text-emerald-700 dark:text-emerald-400 tabular-nums mt-0.5">
                  <AnimatedCounter value={m.documentPipeline?.dist_received ?? 0} />
                </p>
              </div>
            </div>
          </div>

          {/* Kalibrasi Alat Uji & Ukur */}
          <div className={`${SURFACE_CARD} p-5 space-y-3.5 sm:col-span-2 lg:col-span-4`}>
            <div className="flex items-center justify-between border-b border-black/[0.06] dark:border-white/[0.07] pb-3">
              <div className="flex items-center gap-2">
                <Wrench size={17} className="text-[#C81E1E]" weight="bold" />
                <h3 className="text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                  Kalibrasi Alat Uji &amp; Ukur
                </h3>
              </div>
              <Link
                to="/app/reminders?tab=calibration"
                className="text-xs font-semibold text-[#C81E1E] dark:text-rose-400 hover:underline"
              >
                Buka &rarr;
              </Link>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-5 gap-3 items-start">
              <div className="grid grid-cols-3 gap-2 text-center lg:col-span-2">
                <div className="p-2.5 rounded-xl bg-rose-500/10">
                  <p className="text-[10px] font-medium text-[#C81E1E] dark:text-rose-400">Kedaluwarsa</p>
                  <p className="text-lg font-bold text-[#C81E1E] dark:text-rose-400 tabular-nums mt-0.5">
                    <AnimatedCounter value={m.calibrationExpired || 0} />
                  </p>
                </div>
                <div className="p-2.5 rounded-xl bg-amber-500/10">
                  <p className="text-[10px] font-medium text-amber-700 dark:text-amber-400">&le; 30 Hari</p>
                  <p className="text-lg font-bold text-amber-700 dark:text-amber-400 tabular-nums mt-0.5">
                    <AnimatedCounter value={m.calibrationExpiring30d || 0} />
                  </p>
                </div>
                <div className="p-2.5 rounded-xl bg-emerald-500/10">
                  <p className="text-[10px] font-medium text-emerald-700 dark:text-emerald-400">Berlaku</p>
                  <p className="text-lg font-bold text-emerald-700 dark:text-emerald-400 tabular-nums mt-0.5">
                    <AnimatedCounter value={Math.max(0, Number(m.calibrationTotal || 0) - Number(m.calibrationExpired || 0) - Number(m.calibrationExpiring30d || 0))} />
                  </p>
                </div>
              </div>
              <div className="lg:col-span-3 space-y-1.5">
                {(data?.calibrationTools || []).slice(0, 3).length === 0 ? (
                  <p className="text-xs text-[#6E6E73] dark:text-[#98989D] py-2">
                    Belum ada data kalibrasi alat uji terdaftar.
                  </p>
                ) : (
                  (data?.calibrationTools || []).slice(0, 3).map((tool) => {
                    const days = tool.daysRemaining;
                    const badgeTone =
                      days !== null && days !== undefined && days < 0
                        ? 'danger'
                        : days !== null && days !== undefined && days <= 30
                          ? 'warning'
                          : 'success';
                    const badgeText =
                      days === null || days === undefined
                        ? 'Belum Diatur'
                        : days < 0
                          ? `Lewat ${Math.abs(days)} hr`
                          : days === 0
                            ? 'Habis Hari Ini'
                            : `Sisa ${days} hr`;
                    return (
                      <div
                        key={tool.code}
                        className="flex items-center justify-between gap-2 rounded-xl border border-black/[0.05] dark:border-white/[0.06] bg-[#F5F5F7]/50 dark:bg-white/[0.03] px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                            {tool.name}
                          </p>
                          <p className="text-[11px] text-[#6E6E73] dark:text-[#98989D] font-mono truncate">
                            {tool.code} · s/d {tool.validUntil ? formatDate(tool.validUntil) : '-'}
                          </p>
                        </div>
                        <Badge tone={badgeTone} className="shrink-0 whitespace-nowrap tabular-nums">
                          {badgeText}
                        </Badge>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* PERSPECTIVE 5: JEJAK AKTIVITAS OPERASIONAL LENGKAP        */}
      {/* ========================================================= */}
      {activeTab === 'ACTIVITIES' && (
        <div className={`${SURFACE_CARD} p-5 space-y-4`}>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/[0.06] dark:border-white/[0.07] pb-3">
            <h2 className="text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] flex items-center gap-2">
              <Clock size={16} className="text-[#C81E1E] dark:text-rose-400" weight="bold" />
              <span>Kronologi Aktivitas Operasional Terkini</span>
            </h2>
            <Link
              to="/app/audit-logs"
              className="text-xs font-semibold text-[#C81E1E] dark:text-rose-400 hover:underline flex items-center gap-1"
            >
              <span>Buka Log Audit Lengkap</span>
              <ArrowUpRight size={13} />
            </Link>
          </div>

          <div className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
            {(data?.recentActivities || []).length === 0 ? (
              <p className="text-xs text-[#6E6E73] dark:text-[#98989D] text-center py-10">
                Belum ada aktivitas operasional tercatat.
              </p>
            ) : (
              (data?.recentActivities || []).map((act) => {
                const titleText = formatActivityTitle(act);
                const detailText = formatActivitySummary(act);
                const actorName = typeof act.user_name === 'string' && act.user_name ? act.user_name : 'Sistem';
                const actorRole =
                  typeof act.user_role === 'string' && act.user_role ? ROLE_LABELS[act.user_role] || act.user_role : '-';
                return (
                  <div key={act.id} className="py-3 first:pt-0 last:pb-0 flex items-start gap-3.5">
                    <div className="h-8 w-8 rounded-full bg-[#F5F5F7] dark:bg-white/[0.06] flex items-center justify-center text-[#6E6E73] dark:text-[#98989D] shrink-0 mt-0.5">
                      <User size={15} weight="bold" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                          {titleText}
                        </p>
                        <span className="text-[11px] text-[#6E6E73] dark:text-[#98989D] whitespace-nowrap tabular-nums">
                          {formatRelativeTime(act.created_at)}
                        </span>
                      </div>
                      {detailText && detailText !== titleText && (
                        <p className="text-xs text-[#6E6E73] dark:text-[#98989D] mt-0.5">{detailText}</p>
                      )}
                      <p className="text-[11px] text-[#6E6E73] dark:text-[#98989D] mt-0.5">
                        Pelaku: <strong className="text-[#1D1D1F] dark:text-[#F5F5F7]">{actorName}</strong> ({actorRole})
                      </p>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
