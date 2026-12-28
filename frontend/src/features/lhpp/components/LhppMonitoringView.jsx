import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle,
  Eye,
  Funnel,
  GitBranch,
  MagnifyingGlass,
  Scroll,
  UserCheck,
  WarningCircle,
  X
} from '@phosphor-icons/react';
import { api } from '../../../lib/api/axios.js';
import { useAutoSync } from '../../../lib/hooks/useAutoSync.js';
import { EmptyState, ErrorBanner, LoadingState } from '../../../components/feedback/StateViews.jsx';
import { Badge } from '../../../components/ui/Badge.jsx';
import { Button } from '../../../components/ui/Button.jsx';
import { useDialogFocus } from '../../../components/ui/useDialogFocus.js';
import {
  TableWrapper,
  TableHead,
  TableBody,
  TableRow,
  TableCell
} from '../../../components/ui/TableWrapper.jsx';
import {
  LHPP_DISTRIBUTION_STATUS_LABELS,
  formatDate,
  formatDateTime,
  LHPP_STATUS_LABELS
} from '../../../lib/utils/format.js';
import { STATUS_TONE } from '../lhppConstants.js';

const REVIEW_STATUS_LABELS = {
  BELUM_DIREVIEW: 'Belum Diperiksa',
  DALAM_REVIEW: 'Sedang Diperiksa',
  DISETUJUI: 'Lolos Pemeriksaan',
  REVISI: 'Perlu Revisi'
};

const AK3_STATUS_LABELS = {
  BELUM_DISAHKAN: 'Menunggu Pengesahan',
  DISETUJUI: 'Disahkan',
  DIKEMBALIKAN: 'Dikembalikan'
};

const SLA_PILL_STYLES = {
  green: {
    wrap: 'bg-emerald-50/90 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200/70 dark:border-emerald-900/60',
    dot: 'bg-emerald-500'
  },
  yellow: {
    wrap: 'bg-amber-50/90 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200/70 dark:border-amber-900/60',
    dot: 'bg-amber-500'
  },
  red: {
    wrap: 'bg-rose-50/80 dark:bg-rose-950/35 text-rose-700 dark:text-rose-300 border-rose-200/70 dark:border-rose-900/60',
    dot: 'bg-rose-500'
  },
  neutral: {
    wrap: 'bg-slate-100/80 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-slate-200/70 dark:border-slate-700/70',
    dot: 'bg-slate-400'
  }
};

function SlaPill({ sla, fallbackText = '-' }) {
  if (!sla) {
    const style = SLA_PILL_STYLES.neutral;
    return (
      <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium border whitespace-nowrap shrink-0 tabular-nums ${style.wrap}`}>
        <span className={`size-1.5 rounded-full shrink-0 ${style.dot}`} />
        <span>{fallbackText}</span>
      </span>
    );
  }
  const style = SLA_PILL_STYLES[sla.color] || SLA_PILL_STYLES.neutral;
  const text =
    sla.days !== null && sla.days !== undefined
      ? `${sla.label} · ${sla.days} hari`
      : sla.label || fallbackText;
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium border whitespace-nowrap shrink-0 tabular-nums ${style.wrap}`}>
      <span className={`size-1.5 rounded-full shrink-0 ${style.dot}`} />
      <span>{text}</span>
    </span>
  );
}

function getPipelineStage(row) {
  const status = row.status;
  const distComplete = status === 'SELESAI_DISTRIBUSI' || Boolean(row.distributionPhase?.isComplete);
  if (distComplete) {
    return { step: 5, label: 'Distribusi Selesai', activeTone: 'bg-emerald-500', textTone: 'text-emerald-700 dark:text-emerald-300' };
  }
  if (['MENUNGGU_DISTRIBUSI_ADMIN', 'DISTRIBUSI_PROSES', 'FINAL', 'TERBIT'].includes(status)) {
    return {
      step: 4,
      label: LHPP_STATUS_LABELS[status] || 'Menunggu Distribusi Admin',
      activeTone: 'bg-blue-500',
      textTone: 'text-blue-700 dark:text-blue-300'
    };
  }
  if (status === 'MENUNGGU_PENGESAHAN_AK3') {
    return {
      step: 3,
      label: 'Pengesahan Ahli K3',
      activeTone: 'bg-blue-500',
      textTone: 'text-blue-700 dark:text-blue-300'
    };
  }
  if (status === 'MENUNGGU_REVIEW_ADMIN') {
    return {
      step: 2,
      label: 'Menunggu Pemeriksaan Admin',
      activeTone: 'bg-blue-500',
      textTone: 'text-blue-700 dark:text-blue-300'
    };
  }
  if (['REVISI_INSPECTOR', 'DIKEMBALIKAN'].includes(status)) {
    return {
      step: 1,
      label: 'Revisi Inspector',
      activeTone: 'bg-amber-500',
      textTone: 'text-amber-700 dark:text-amber-300'
    };
  }
  return {
    step: 1,
    label: LHPP_STATUS_LABELS[status] || 'Draf Inspector',
    activeTone: 'bg-slate-400 dark:bg-slate-500',
    textTone: 'text-slate-600 dark:text-slate-300'
  };
}

function PipelineProgress({ row }) {
  const stage = getPipelineStage(row);
  const destinations = [
    ['Klien', row.client_distribution_status, row.requires_client_distribution],
    ['Dinas', row.dinas_distribution_status, row.requires_dinas_distribution]
  ].filter(([, , required]) => required !== false);
  const showDistSummary = stage.step >= 4 || destinations.some(([, status]) => ['DIKIRIM', 'DITERIMA'].includes(status));

  return (
    <div className="space-y-1.5 min-w-[125px]">
      <div className="flex items-center gap-1 max-w-[140px]" aria-hidden="true">
        {[1, 2, 3, 4, 5].map((idx) => {
          let barCls = 'bg-slate-200 dark:bg-slate-700/80';
          if (idx < stage.step || (stage.step === 5 && idx === 5)) {
            barCls = 'bg-emerald-500';
          } else if (idx === stage.step) {
            barCls = stage.activeTone;
          }
          return <span key={idx} className={`h-1.5 flex-1 rounded-full ${barCls}`} />;
        })}
      </div>
      <div className={`text-xs font-medium leading-tight ${stage.textTone}`}>
        {stage.label}
      </div>
      {showDistSummary && (
        <div className="text-xs text-slate-600 dark:text-slate-300">
          {destinations.map(([label, status]) => (
            <div key={label} className={status === 'DITERIMA' ? 'text-emerald-700 dark:text-emerald-300' : ''}>
              {label} · {LHPP_DISTRIBUTION_STATUS_LABELS[status] || 'Belum Dikirim'}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const INITIAL_FILTERS = {
  q: '',
  dateFrom: '',
  dateTo: '',
  clientId: '',
  inspectorId: '',
  specialistAk3Id: '',
  categoryId: '',
  inspectionTypeCode: '',
  status: '',
  reviewStatus: '',
  ak3Status: '',
  distributionStatus: '',
  delayCategory: ''
};

export function LhppMonitoringView({ onOpenDetail }) {
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [page, setPage] = useState(1);
  const limit = 20;

  const [items, setItems] = useState([]);
  const [summary, setSummary] = useState({
    total: 0,
    waitingInspector: 0,
    waitingAdminReview: 0,
    inspectorRevision: 0,
    waitingAk3Approval: 0,
    waitingAdminDistribution: 0,
    sentClient: 0,
    sentDinas: 0,
    distributionCompleted: 0,
    delayed: 0
  });
  const [facets, setFacets] = useState(null);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const requestId = useRef(0);
  const [filterError, setFilterError] = useState(false);
  const [clients, setClients] = useState([]);
  const [inspectors, setInspectors] = useState([]);

  const [timelineRow, setTimelineRow] = useState(null);
  const timelineDrawerRef = useRef(null);
  useDialogFocus(
    Boolean(timelineRow),
    timelineDrawerRef,
    () => setTimelineRow(null),
    true
  );

  useEffect(() => {
    let active = true;
    Promise.allSettled([
      api.get('/clients', { params: { limit: 200 } }),
      api.get('/inspectors', { params: { includeManagers: true } })
    ]).then(([cRes, iRes]) => {
      if (!active) return;
      setFilterError(cRes.status === 'rejected' || iRes.status === 'rejected');
      setClients(cRes.value?.data?.items || cRes.value?.data?.data?.items || []);
      setInspectors(iRes.value?.data?.items || iRes.value?.data?.data?.items || []);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!timelineRow) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setTimelineRow(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [timelineRow]);

  const loadMonitoring = useCallback(async (silent = false) => {
    const current = ++requestId.current;
    if (!silent) setLoading(true);
    setError('');
    try {
      if (filters.dateFrom && filters.dateTo && filters.dateFrom > filters.dateTo) {
        setError('Tanggal akhir mendahului tanggal awal.');
        return;
      }
      const params = { page, limit };
      Object.entries(filters).forEach(([k, v]) => {
        if (v !== '' && v !== null && v !== undefined) {
          params[k] = v;
        }
      });
      const res = await api.get('/lhpp/monitoring', { params });
      if (requestId.current !== current) return;
      setItems(res.data?.items || []);
      setFacets(res.data?.facets || null);
      if (res.data?.summary) setSummary(res.data.summary);
      setTotal(Number(res.data?.total || 0));
    } catch (err) {
      if (requestId.current !== current) return;
      setError(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Data LHPP gagal dimuat. Coba lagi.'
      );
    } finally {
      if (requestId.current === current) setLoading(false);
    }
  }, [filters, page]);

  useEffect(() => {
    loadMonitoring();
  }, [loadMonitoring]);

  useAutoSync(() => loadMonitoring(true));

  const categoryOptions = useMemo(() => {
    if (facets) return facets.categories;
    const map = new Map();
    items.forEach((r) => {
      if (r.category_id && r.category_name) {
        map.set(String(r.category_id), r.category_name);
      }
    });
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [items, facets]);

  const inspectionTypeOptions = useMemo(() => {
    if (facets) return facets.types;
    const map = new Map();
    items.forEach((r) => {
      if (r.inspection_type_code) {
        map.set(r.inspection_type_code, r.inspection_type_name || r.inspection_type_code);
      }
    });
    return Array.from(map.entries()).map(([code, name]) => ({ code, name }));
  }, [items, facets]);

  const updateFilter = (key, value) => {
    setPage(1);
    setFilters((prev) => ({ ...prev, [key]: value }));
  };

  const resetFilters = () => {
    setPage(1);
    setFilters(INITIAL_FILTERS);
  };

  const activeAdvancedCount = useMemo(() => {
    const advKeys = [
      'dateFrom',
      'dateTo',
      'clientId',
      'inspectorId',
      'specialistAk3Id',
      'categoryId',
      'inspectionTypeCode',
      'reviewStatus',
      'ak3Status',
      'distributionStatus',
      'delayCategory'
    ];
    return advKeys.filter((k) => Boolean(filters[k])).length;
  }, [filters]);

  const hasAnyFilter = useMemo(
    () => Object.values(filters).some((v) => Boolean(v)),
    [filters]
  );

  const totalPages = Math.max(1, Math.ceil(total / limit));

  const summaryCards = [
    {
      key: 'total',
      label: 'Total LHPP',
      value: summary.total,
      sub: `${summary.waitingInspector} draf · ${summary.inspectorRevision} revisi`,
      tone: 'neutral',
      icon: Scroll,
      active: !filters.status && !filters.distributionStatus && !filters.delayCategory,
      onClick: resetFilters
    },
    {
      key: 'reviewAndAk3',
      label: 'Menunggu Pemeriksaan Admin',
      value: summary.waitingAdminReview,
      sub: `${summary.waitingAk3Approval} menunggu pengesahan Ahli K3`,
      tone: 'info',
      icon: UserCheck,
      active: filters.status === 'MENUNGGU_REVIEW_ADMIN',
      onClick: () =>
        updateFilter('status', filters.status === 'MENUNGGU_REVIEW_ADMIN' ? '' : 'MENUNGGU_REVIEW_ADMIN')
    },
    {
      key: 'distribution',
      label: 'Distribusi Selesai',
      value: summary.distributionCompleted,
      sub: `${summary.waitingAdminDistribution} antre · ${summary.sentClient} klien · ${summary.sentDinas} dinas`,
      tone: 'success',
      icon: CheckCircle,
      active: filters.distributionStatus === 'SELESAI_DISTRIBUSI',
      onClick: () =>
        updateFilter(
          'distributionStatus',
          filters.distributionStatus === 'SELESAI_DISTRIBUSI' ? '' : 'SELESAI_DISTRIBUSI'
        )
    },
    {
      key: 'delayed',
      label: 'Dokumen Terlambat',
      value: summary.delayed,
      sub: 'Melebihi batas waktu',
      tone: 'danger',
      icon: WarningCircle,
      active: filters.delayCategory === 'TERLAMBAT',
      onClick: () =>
        updateFilter('delayCategory', filters.delayCategory === 'TERLAMBAT' ? '' : 'TERLAMBAT')
    }
  ];

  const stageTabs = [
    {
      key: 'all',
      label: 'Semua',
      count: summary.total,
      active: !filters.status && !filters.distributionStatus && !filters.delayCategory,
      onClick: resetFilters
    },
    {
      key: 'draft',
      label: 'Draf',
      count: summary.waitingInspector,
      active: filters.status === 'DRAF',
      onClick: () => updateFilter('status', filters.status === 'DRAF' ? '' : 'DRAF')
    },
    ...(Number(summary.inspectorRevision || 0) > 0
      ? [
          {
            key: 'revision',
            label: 'Revisi',
            count: summary.inspectorRevision,
            active: filters.status === 'REVISI_INSPECTOR',
            onClick: () =>
              updateFilter('status', filters.status === 'REVISI_INSPECTOR' ? '' : 'REVISI_INSPECTOR')
          }
        ]
      : []),
    {
      key: 'reviewAdmin',
      label: 'Pemeriksaan Admin',
      count: summary.waitingAdminReview,
      active: filters.status === 'MENUNGGU_REVIEW_ADMIN',
      onClick: () =>
        updateFilter('status', filters.status === 'MENUNGGU_REVIEW_ADMIN' ? '' : 'MENUNGGU_REVIEW_ADMIN')
    },
    {
      key: 'ak3',
      label: 'Pengesahan Ahli K3',
      count: summary.waitingAk3Approval,
      active: filters.status === 'MENUNGGU_PENGESAHAN_AK3',
      onClick: () =>
        updateFilter('status', filters.status === 'MENUNGGU_PENGESAHAN_AK3' ? '' : 'MENUNGGU_PENGESAHAN_AK3')
    },
    {
      key: 'dist',
      label: 'Distribusi',
      count: summary.waitingAdminDistribution,
      active: filters.status === 'MENUNGGU_DISTRIBUSI_ADMIN',
      onClick: () =>
        updateFilter(
          'status',
          filters.status === 'MENUNGGU_DISTRIBUSI_ADMIN' ? '' : 'MENUNGGU_DISTRIBUSI_ADMIN'
        )
    }
  ];

  const timelineStages = timelineRow
    ? Array.isArray(timelineRow.timeline)
      ? timelineRow.timeline
      : timelineRow.timeline?.stages || []
    : [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
        <span><strong>Inspector</strong> · Perlu perhatian mulai hari ke-11, terlambat setelah 20 hari.</span>
        <span><strong>Dinas</strong> · Perlu perhatian mulai hari ke-31, terlambat setelah 60 hari.</span>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {summaryCards.map((card) => {
          const IconComp = card.icon;
          const iconWrapCls =
            card.tone === 'danger'
              ? 'bg-rose-100/70 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400'
              : card.tone === 'info'
                ? 'bg-blue-100/70 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400'
                : card.tone === 'success'
                  ? 'bg-emerald-100/70 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400'
                  : 'bg-black/[0.04] dark:bg-white/[0.06] text-[#1D1D1F] dark:text-[#F5F5F7]';

          const valueCls =
            card.tone === 'danger'
              ? 'text-rose-700 dark:text-rose-400'
              : card.tone === 'info'
                ? 'text-blue-700 dark:text-blue-400'
                : card.tone === 'success'
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-[#1D1D1F] dark:text-[#F5F5F7]';

          const activeCardCls = card.active
            ? 'border-slate-300 dark:border-slate-600 ring-1 ring-slate-900/5 dark:ring-white/10'
            : 'border-black/[0.06] dark:border-white/[0.08] hover:border-slate-300 dark:hover:border-slate-700';

          return (
            <button
              key={card.key}
              type="button"
              onClick={card.onClick}
              className={`text-left rounded-2xl border bg-white dark:bg-[#151821] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-all cursor-pointer flex items-center gap-3.5 ${activeCardCls}`}
            >
              <div className={`hidden sm:block p-2.5 rounded-xl shrink-0 ${iconWrapCls}`}>
                <IconComp size={18} weight="bold" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#6E6E73] dark:text-[#98989D] break-words">
                  {card.label}
                </div>
                <div className={`text-xl font-bold tabular-nums leading-snug ${valueCls}`}>
                  {card.value}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 break-words mt-0.5">
                  {card.sub}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Satu Baris Toolbar Segmented + Search + Filter + Segarkan */}
      <div className="rounded-2xl border border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-[#151821] p-3.5 space-y-3 shadow-2xs">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2.5">
          {/* Segmented Stage Tabs */}
          <div role="group" aria-label="Tahap LHPP" className="flex min-w-0 flex-wrap items-center gap-1 rounded-xl bg-slate-100/80 dark:bg-white/[0.05] p-1">
            {stageTabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                aria-pressed={tab.active}
                onClick={tab.onClick}
                className={`inline-flex min-h-11 shrink-0 items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  tab.active
                    ? 'bg-white dark:bg-[#1E222D] text-[#1D1D1F] dark:text-white shadow-xs font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold tabular-nums ${
                    tab.active
                      ? 'bg-[#C81E1E]/10 text-[#C81E1E] dark:bg-rose-500/20 dark:text-rose-300'
                      : 'bg-slate-200/70 dark:bg-white/10 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {tab.count ?? 0}
                </span>
              </button>
            ))}
          </div>

          {/* Search & Actions */}
          <div className="flex w-full items-center gap-2 xl:max-w-sm">
            <div className="relative flex-1 min-w-0">
              <MagnifyingGlass size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                aria-label="Cari Pemantauan LHPP"
                value={filters.q}
                onChange={(e) => updateFilter('q', e.target.value)}
                placeholder="Cari Booking, LHPP, klien, unit..."
                className="w-full h-9 pl-8.5 pr-3 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#C81E1E]"
              />
            </div>

            <Button
              type="button"
              variant={showAdvancedFilters || activeAdvancedCount > 0 ? 'secondary' : 'outline'}
              size="sm"
              icon={Funnel}
              onClick={() => setShowAdvancedFilters((v) => !v)}
            >
              <span>Filter</span>
              {activeAdvancedCount > 0 && (
                <span className="ml-0.5 px-1.5 py-0.5 rounded-full bg-[#C81E1E] text-white text-[10px] font-bold tabular-nums">
                  {activeAdvancedCount}
                </span>
              )}
            </Button>

            {hasAnyFilter && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                icon={X}
                onClick={resetFilters}
                aria-label="Hapus semua filter"
                title="Hapus filter"
              >
                Hapus Filter
              </Button>
            )}
          </div>
        </div>

        {/* Collapsible Advanced Filters */}
        {showAdvancedFilters && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Status LHPP</label>
              <select
                aria-label="Filter Status LHPP"
                value={filters.status}
                onChange={(e) => updateFilter('status', e.target.value)}
                className="w-full h-9 px-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              >
                <option value="">Semua Status LHPP</option>
                {Object.entries(LHPP_STATUS_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Indikator Durasi</label>
              <select
                aria-label="Filter Kategori Keterlambatan"
                value={filters.delayCategory}
                onChange={(e) => updateFilter('delayCategory', e.target.value)}
                className="w-full h-9 px-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              >
                <option value="">Semua Indikator Durasi</option>
                <option value="NORMAL">Normal</option>
                <option value="PERLU_PERHATIAN">Perlu Perhatian</option>
                <option value="TERLAMBAT">Terlambat</option>
                <option value="BELUM_DIMULAI">Belum Dimulai</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Pemeriksaan dari</label>
              <input
                type="date"
                aria-label="Pemeriksaan dari"
                value={filters.dateFrom}
                onChange={(e) => updateFilter('dateFrom', e.target.value)}
                className="w-full h-9 px-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Pemeriksaan sampai</label>
              <input
                type="date"
                aria-label="Pemeriksaan sampai"
                value={filters.dateTo}
                onChange={(e) => updateFilter('dateTo', e.target.value)}
                className="w-full h-9 px-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Klien</label>
              <select
                aria-label="Klien"
                value={filters.clientId}
                onChange={(e) => updateFilter('clientId', e.target.value)}
                className="w-full h-9 px-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              >
                <option value="">Semua Klien</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Inspector</label>
              <select
                aria-label="Inspector"
                value={filters.inspectorId}
                onChange={(e) => updateFilter('inspectorId', e.target.value)}
                className="w-full h-9 px-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              >
                <option value="">Semua Inspector</option>
                {inspectors.filter(i => !['PIMPINAN', 'MANAGER'].includes(i.role)).map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.fullName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Ahli K3 Spesialis</label>
              <select
                aria-label="Ahli K3 Spesialis"
                value={filters.specialistAk3Id}
                onChange={(e) => updateFilter('specialistAk3Id', e.target.value)}
                className="w-full h-9 px-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              >
                <option value="">Semua Ahli K3 Spesialis</option>
                {inspectors.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.fullName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Status Distribusi</label>
              <select
                aria-label="Status Distribusi"
                value={filters.distributionStatus}
                onChange={(e) => updateFilter('distributionStatus', e.target.value)}
                className="w-full h-9 px-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              >
                <option value="">Semua Status Distribusi</option>
                <option value="BELUM_DIKIRIM">Disahkan · Belum Dikirim</option>
                <option value="DALAM_PROSES">Distribusi Dalam Proses</option>
                <option value="DIKIRIM_KLIEN">Sudah Dikirim ke Klien</option>
                <option value="DIKIRIM_DINAS">Sudah Dikirim ke Dinas</option>
                <option value="DIKIRIM_KEDUANYA">Dikirim ke Klien &amp; Dinas</option>
                <option value="SELESAI_DISTRIBUSI">Distribusi Selesai</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Status Pemeriksaan Admin</label>
              <select
                aria-label="Status Pemeriksaan Admin"
                value={filters.reviewStatus}
                onChange={(e) => updateFilter('reviewStatus', e.target.value)}
                className="w-full h-9 px-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              >
                <option value="">Semua Status Pemeriksaan</option>
                {Object.entries(REVIEW_STATUS_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Status Pengesahan Ahli K3</label>
              <select
                aria-label="Status Pengesahan Ahli K3"
                value={filters.ak3Status}
                onChange={(e) => updateFilter('ak3Status', e.target.value)}
                className="w-full h-9 px-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              >
                <option value="">Semua Status Pengesahan</option>
                {Object.entries(AK3_STATUS_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            {categoryOptions.length > 0 && (
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">Kategori Unit Alat</label>
                <select
                  aria-label="Kategori Unit Alat"
                value={filters.categoryId}
                  onChange={(e) => updateFilter('categoryId', e.target.value)}
                  className="w-full h-9 px-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                >
                  <option value="">Semua Kategori Unit</option>
                  {categoryOptions.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {inspectionTypeOptions.length > 0 && (
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">Jenis Riksa Uji</label>
                <select
                  aria-label="Jenis Riksa Uji"
                value={filters.inspectionTypeCode}
                  onChange={(e) => updateFilter('inspectionTypeCode', e.target.value)}
                  className="w-full h-9 px-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                >
                  <option value="">Semua Jenis Riksa Uji</option>
                  {inspectionTypeOptions.map((t) => (
                    <option key={t.code} value={t.code}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}
      </div>

      {filterError && (
        <p role="alert" className="text-sm text-amber-800 dark:text-amber-300">
          Sebagian pilihan filter gagal dimuat. Muat ulang halaman untuk mencoba lagi.
        </p>
      )}
      {/* Konten Monitoring */}
      {loading ? (
        <LoadingState label="Memuat pemantauan LHPP..." />
      ) : error ? (
        <ErrorBanner message={error} onRetry={loadMonitoring} />
      ) : items.length === 0 ? (
        <EmptyState
          title="Belum ada data pemantauan LHPP"
          description="Ubah filter atau tunggu dokumen LHPP tersedia."
        />
      ) : (
        <div className="space-y-4">
          {/* Mobile Cards */}
          <div className="md:hidden space-y-3">
            {items.map((row) => {
              const isOverdue =
                row.inspectorDuration?.color === 'red' ||
                row.clientDistributionDuration?.color === 'red' ||
                row.dinasDistributionDuration?.color === 'red';
              const isActionable = [
                'MENUNGGU_REVIEW_ADMIN',
                'REVISI_INSPECTOR',
                'MENUNGGU_PENGESAHAN_AK3',
                'MENUNGGU_DISTRIBUSI_ADMIN'
              ].includes(row.status);
              return (
              <div
                key={row.id}
                onClick={() => setTimelineRow(row)}
                className={`rounded-2xl border p-4 space-y-3 shadow-2xs cursor-pointer ${
                  isOverdue
                    ? 'border-slate-200 dark:border-slate-800 border-l-4 border-l-[#C81E1E] bg-rose-50/35 dark:bg-rose-950/15'
                    : isActionable
                      ? 'border-slate-200 dark:border-slate-800 border-l-4 border-l-amber-500 bg-amber-50/30 dark:bg-amber-950/15'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151821]'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800">
                  <div className="min-w-0">
                    <span className="font-mono font-semibold text-xs text-slate-900 dark:text-white block break-words">
                      {row.po_number || row.order_no}
                    </span>
                    <span className="text-[11px] text-slate-500 block break-words">
                      {row.client_name} · {row.object_name}
                    </span>
                  </div>
                  <SlaPill sla={row.inspectorDuration} fallbackText="Belum Dimulai" />
                </div>

                <PipelineProgress row={row} />

                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                  <span className="break-words">{row.inspector_name || '-'}</span>
                  <span className="tabular-nums shrink-0">
                    {row.inspectorDuration?.startedAt || row.inspected_at ? formatDate(row.inspectorDuration?.startedAt || row.inspected_at) : 'Belum diperiksa'}
                  </span>
                </div>

                {(row.clientDistributionDuration?.days !== null &&
                  row.clientDistributionDuration?.days !== undefined) ||
                (row.dinasDistributionDuration?.days !== null &&
                  row.dinasDistributionDuration?.days !== undefined) ? (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {row.clientDistributionDuration?.days !== null &&
                      row.clientDistributionDuration?.days !== undefined && (
                        <span className="inline-flex items-center gap-1 text-xs">Klien <SlaPill sla={row.clientDistributionDuration} /></span>
                      )}
                    {row.dinasDistributionDuration?.days !== null &&
                      row.dinasDistributionDuration?.days !== undefined && (
                        <span className="inline-flex items-center gap-1 text-xs">Dinas <SlaPill sla={row.dinasDistributionDuration} /></span>
                      )}
                  </div>
                ) : null}

                <div
                  className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800"
                  onClick={(e) => e.stopPropagation()}
                >
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    icon={GitBranch}
                    onClick={() => setTimelineRow(row)}
                  >
                    Timeline
                  </Button>
                  {onOpenDetail && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      icon={Eye}
                      onClick={() => onOpenDetail(row.id)}
                    >
                      Detail
                    </Button>
                  )}
                </div>
              </div>
              );
            })}
          </div>

          {/* Desktop 5-Column Pipeline Table */}
          <div className="hidden md:block">
            <TableWrapper>
              <TableHead>
                <tr>
                  <TableCell isHeader>Booking &amp; Unit Alat</TableCell>
                  <TableCell isHeader>Inspector &amp; Tgl Periksa</TableCell>
                  <TableCell isHeader>Progres Tahap</TableCell>
                  <TableCell isHeader>Durasi dan Batas Waktu</TableCell>
                  <TableCell isHeader align="right">Aksi</TableCell>
                </tr>
              </TableHead>
              <TableBody>
                {items.map((row) => {
                  const isOverdue =
                    row.inspectorDuration?.color === 'red' ||
                    row.clientDistributionDuration?.color === 'red' ||
                    row.dinasDistributionDuration?.color === 'red';
                  const isActionable = [
                    'MENUNGGU_REVIEW_ADMIN',
                    'REVISI_INSPECTOR',
                    'MENUNGGU_PENGESAHAN_AK3',
                    'MENUNGGU_DISTRIBUSI_ADMIN'
                  ].includes(row.status);
                  return (
                  <TableRow
                    key={row.id}
                    onClick={() => setTimelineRow(row)}
                    className={`cursor-pointer transition-colors ${
                      isOverdue
                        ? 'bg-rose-50/45 dark:bg-rose-950/15'
                        : isActionable
                          ? 'bg-amber-50/35 dark:bg-amber-950/10'
                          : 'hover:bg-slate-50/80 dark:hover:bg-white/[0.02]'
                    }`}
                  >
                    <TableCell
                      className={`py-3 max-w-[225px] ${
                        isOverdue
                          ? 'border-l-[3px] border-l-[#C81E1E]'
                          : isActionable
                            ? 'border-l-[3px] border-l-amber-500'
                            : ''
                      }`}
                    >
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-mono font-semibold text-xs text-slate-900 dark:text-white">
                          {row.po_number || row.order_no}
                        </span>
                        {row.lhpp_no && (
                          <span className="text-[11px] font-mono text-slate-400 dark:text-slate-500 truncate">
                            · {row.lhpp_no}
                          </span>
                        )}
                      </div>
                      <div
                        className="text-xs font-medium text-slate-700 dark:text-slate-200 truncate mt-0.5"
                        title={`${row.client_name} · ${row.object_name}`}
                      >
                        {row.client_name}
                      </div>
                      <div
                        className="text-[11px] text-slate-500 dark:text-slate-400 truncate"
                        title={`${row.object_name} (${row.serial_number || '-'}) · ${row.inspection_type_name || row.inspection_type_code || '-'}`}
                      >
                        {row.object_name} ({row.serial_number || '-'})
                      </div>
                    </TableCell>

                    <TableCell className="py-3 max-w-[165px]">
                      <div
                        className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate"
                        title={row.inspector_name || '-'}
                      >
                        {row.inspector_name || '-'}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5 whitespace-nowrap">
                        {row.inspectorDuration?.startedAt || row.inspected_at ? formatDate(row.inspectorDuration?.startedAt || row.inspected_at) : 'Belum diperiksa'}
                      </div>
                    </TableCell>

                    <TableCell className="py-3">
                      <PipelineProgress row={row} />
                    </TableCell>

                    <TableCell className="py-3 whitespace-nowrap">
                      <div className="flex flex-col items-start gap-1">
                        <SlaPill sla={row.inspectorDuration} fallbackText="Belum Dimulai" />
                        {row.clientDistributionDuration?.days !== null &&
                          row.clientDistributionDuration?.days !== undefined && (
                            <div className="flex items-center gap-1.5 text-[11px]">
                              <span className="text-slate-400">Klien:</span>
                              <SlaPill sla={row.clientDistributionDuration} />
                            </div>
                          )}
                        {row.dinasDistributionDuration?.days !== null &&
                          row.dinasDistributionDuration?.days !== undefined && (
                            <div className="flex items-center gap-1.5 text-[11px]">
                              <span className="text-slate-400">Dinas:</span>
                              <SlaPill sla={row.dinasDistributionDuration} />
                            </div>
                          )}
                      </div>
                    </TableCell>

                    <TableCell align="right" className="py-3 whitespace-nowrap">
                      <div
                        className="inline-flex items-center gap-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Button
                          type="button"
                          variant="ghost"
                          size="xs"
                          icon={GitBranch}
                          onClick={() => setTimelineRow(row)}
                        >
                          Riwayat
                        </Button>
                        {onOpenDetail && (
                          <Button
                            type="button"
                            variant="outline"
                            size="xs"
                            icon={Eye}
                            onClick={() => onOpenDetail(row.id)}
                          >
                            Detail
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                  );
                })}
              </TableBody>
            </TableWrapper>
          </div>

          {/* Pagination */}
          {total > limit && (
            <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 pt-1">
              <span className="tabular-nums">
                Halaman <strong>{page}</strong> dari <strong>{totalPages}</strong> ({total} dokumen)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Sebelumnya
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Berikutnya
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Slide-Over Detail & Timeline Drawer */}
      {timelineRow && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[1px]"
          onClick={() => setTimelineRow(null)}
        >
          <div
            ref={timelineDrawerRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label={`Riwayat Tahapan LHPP ${timelineRow.po_number || timelineRow.order_no}`}
            className="w-full max-w-lg h-dvh bg-white dark:bg-[#151821] border-l border-black/[0.08] dark:border-white/[0.1] shadow-2xl flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Sticky Header */}
            <div className="px-5 py-4 border-b border-slate-200/80 dark:border-slate-800 flex items-start justify-between gap-3 shrink-0">
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono font-bold text-sm text-slate-900 dark:text-white">
                    {timelineRow.po_number || timelineRow.order_no}
                  </span>
                  <Badge tone={STATUS_TONE[timelineRow.status] || 'neutral'}>
                    {LHPP_STATUS_LABELS[timelineRow.status] || timelineRow.status}
                  </Badge>
                </div>
                <div className="text-xs font-medium text-slate-700 dark:text-slate-200 truncate">
                  {timelineRow.client_name} · {timelineRow.object_name}
                </div>
                <div className="text-[11px] text-slate-500 font-mono">
                  {timelineRow.lhpp_no || 'Draf LHPP'} · SN: {timelineRow.serial_number || '-'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTimelineRow(null)}
                aria-label="Tutup panel riwayat"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <X size={18} />
              </button>
            </div>

            {/* Scrollable Drawer Content */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
              {/* Ringkasan 4 Tahap */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-white/[0.02] p-3 space-y-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    1. Inspector &amp; Lapangan
                  </div>
                  <div className="font-semibold text-slate-900 dark:text-white">
                    {timelineRow.inspector_name || '-'}
                  </div>
                  <div className="text-[11px] text-slate-500 tabular-nums">
                    Periksa: {timelineRow.inspectorDuration?.startedAt || timelineRow.inspected_at ? formatDate(timelineRow.inspectorDuration?.startedAt || timelineRow.inspected_at) : 'Belum dimulai'}
                  </div>
                  <div className="text-[11px] text-slate-500 tabular-nums">
                    Kirim: {timelineRow.submitted_to_admin_at ? formatDate(timelineRow.submitted_to_admin_at) : '-'}
                  </div>
                  <div className="pt-1 space-y-1">
                    <SlaPill sla={timelineRow.inspectorDuration} fallbackText="Belum Dimulai" />
                    {(timelineRow.inspectorDuration?.initialDays !== null ||
                      timelineRow.inspectorDuration?.totalRevisionDays > 0) && (
                      <div className="text-[10px] text-slate-600 dark:text-slate-400 tabular-nums leading-relaxed">
                        Total proses: <strong>{timelineRow.inspectorDuration?.totalProcessDays ?? '-'} hari</strong> · Awal: <strong>{timelineRow.inspectorDuration?.initialDays ?? '-'} hari</strong>
                        <br />
                        Total revisi: <strong>{timelineRow.inspectorDuration?.totalRevisionDays ?? 0} hari</strong>
                        {timelineRow.inspectorDuration?.openRevisionDays > 0
                          ? ` · Revisi terbuka: ${timelineRow.inspectorDuration.openRevisionDays} hari`
                          : ''}
                      </div>
                    )}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-white/[0.02] p-3 space-y-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    2. Pemeriksaan Admin
                  </div>
                  <div className="font-semibold text-slate-900 dark:text-white">
                    {REVIEW_STATUS_LABELS[timelineRow.admin_review_status] || timelineRow.admin_review_status || '-'}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Pemeriksa: {timelineRow.admin_reviewer_name || 'Menunggu'}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-white/[0.02] p-3 space-y-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    3. Pengesahan Ahli K3
                  </div>
                  <div className="font-semibold text-slate-900 dark:text-white">
                    {timelineRow.specialist_ak3_name || '-'}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {AK3_STATUS_LABELS[timelineRow.ak3_approval_status] || timelineRow.ak3_approval_status || '-'}
                  </div>
                  {timelineRow.ak3_approved_at && (
                    <div className="text-[11px] text-emerald-700 dark:text-emerald-400 tabular-nums">
                      Sah: {formatDate(timelineRow.ak3_approved_at)}
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-white/[0.02] p-3 space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    4. Distribusi Klien &amp; Dinas
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-medium text-slate-600 dark:text-slate-300">Klien:</span>
                    <span>
                      {LHPP_DISTRIBUTION_STATUS_LABELS[timelineRow.client_distribution_status] || 'Belum Dikirim'}
                    </span>
                  </div>
                  {timelineRow.clientDistributionDuration?.days !== null &&
                    timelineRow.clientDistributionDuration?.days !== undefined && (
                      <SlaPill sla={timelineRow.clientDistributionDuration} />
                    )}
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-medium text-slate-600 dark:text-slate-300">Dinas:</span>
                    <span>
                      {LHPP_DISTRIBUTION_STATUS_LABELS[timelineRow.dinas_distribution_status] || 'Belum Dikirim'}
                    </span>
                  </div>
                  {timelineRow.dinasDistributionDuration?.days !== null &&
                    timelineRow.dinasDistributionDuration?.days !== undefined && (
                      <SlaPill sla={timelineRow.dinasDistributionDuration} />
                    )}
                </div>
              </div>

              {/* Timeline 10 Tahap */}
              <div className="space-y-2.5">
                <h4 className="font-bold uppercase tracking-wider text-slate-500 text-[11px]">
                  Riwayat Tahapan LHPP
                </h4>
                {timelineStages.length === 0 ? (
                  <p className="text-slate-500">Belum ada tahapan yang tercatat.</p>
                ) : (
                  <ol className="space-y-2.5 border-l-2 border-slate-200 dark:border-slate-700 pl-4 ml-2">
                    {timelineStages.map((stage) => (
                      <li key={`${stage.key}-${stage.step}`} className="relative">
                        <span
                          className={`absolute -left-[22px] top-1 size-3 rounded-full border-2 ${
                            stage.done
                              ? 'bg-emerald-500 border-emerald-600'
                              : 'bg-amber-400 border-amber-500'
                          }`}
                        />
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {stage.step}. {stage.label}
                          </span>
                          <span className="text-[11px] text-slate-500 tabular-nums">
                            {stage.at ? formatDateTime(stage.at) : '-'}
                          </span>
                        </div>
                        {stage.actor && (
                          <div className="text-[11px] text-slate-600 dark:text-slate-300">
                            Oleh: {stage.actor}
                          </div>
                        )}
                        {stage.note && (
                          <div className="mt-1 rounded-lg bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-[11px] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700">
                            Catatan: {stage.note}
                          </div>
                        )}
                      </li>
                    ))}
                  </ol>
                )}
              </div>

              {(timelineRow.inspectorDuration?.revisionPeriods || []).length > 0 && (
                <div className="space-y-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                  <h4 className="font-bold uppercase tracking-wider text-slate-500 text-[11px]">
                    Riwayat Periode Revisi Inspector
                  </h4>
                  {timelineRow.inspectorDuration.revisionPeriods.map((rev, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl bg-rose-50/60 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900/60 p-2.5 flex flex-wrap justify-between gap-2"
                    >
                      <div>
                        <span className="font-bold text-rose-800 dark:text-rose-300">
                          Revisi #{idx + 1}
                        </span>{' '}
                        · Dikembalikan {formatDateTime(rev.returnedAt)}
                        {rev.reason && (
                          <p className="text-[11px] text-rose-700 dark:text-rose-300 mt-0.5">{rev.reason}</p>
                        )}
                      </div>
                      <div className="text-right">
                        <Badge
                          tone={
                            rev.days > 20
                              ? 'danger'
                              : rev.days >= 11
                                ? 'warning'
                                : 'success'
                          }
                        >
                          {rev.days ? `${rev.days} hari` : '-'}
                        </Badge>
                        <div className="text-[10px] text-slate-500 mt-0.5">
                          {rev.resubmittedAt ? `Kirim ulang ${formatDate(rev.resubmittedAt)}` : 'Masih berjalan'}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {(timelineRow.distributionHistory || []).length > 0 && (
                <div className="space-y-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                  <h4 className="font-bold uppercase tracking-wider text-slate-500 text-[11px]">
                    Riwayat Perubahan Distribusi
                  </h4>
                  {timelineRow.distributionHistory.map((h) => (
                    <div
                      key={h.id}
                      className="rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-2.5 flex flex-wrap justify-between gap-2"
                    >
                      <div>
                        <span className="font-bold">[{h.destination === 'DINAS' ? 'Disnaker' : h.destination === 'KLIEN' ? 'Klien' : h.destination}]</span>{' '}
                        {LHPP_DISTRIBUTION_STATUS_LABELS[h.previous_status] || h.previous_status || '-'} &rarr; {LHPP_DISTRIBUTION_STATUS_LABELS[h.new_status] || h.new_status}
                        {(h.reason || h.change_reason) && (
                          <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                            Alasan: {h.reason || h.change_reason}
                          </p>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        {h.actor_name || 'Admin'} · {formatDateTime(h.created_at)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Sticky Footer */}
            <div className="px-5 py-3.5 border-t border-slate-200/80 dark:border-slate-800 flex items-center justify-end gap-2 shrink-0 bg-white dark:bg-[#151821]">
              <Button type="button" variant="secondary" size="sm" onClick={() => setTimelineRow(null)}>
                Tutup
              </Button>
              {onOpenDetail && (
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  icon={Eye}
                  onClick={() => {
                    const targetId = timelineRow.id;
                    setTimelineRow(null);
                    onOpenDetail(targetId);
                  }}
                >
                  Buka Dokumen LHPP
                </Button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
