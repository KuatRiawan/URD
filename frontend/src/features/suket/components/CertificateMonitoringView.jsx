import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ClockCounterClockwise,
  Eye,
  Funnel,
  MagnifyingGlass,
  X
} from '@phosphor-icons/react';
import { api } from '../../../lib/api/axios.js';
import { useAutoSync } from '../../../lib/hooks/useAutoSync.js';
import { EmptyState, ErrorBanner, LoadingState } from '../../../components/feedback/StateViews.jsx';
import { Badge } from '../../../components/ui/Badge.jsx';
import { Button } from '../../../components/ui/Button.jsx';
import { Modal } from '../../../components/ui/Modal.jsx';
import {
  TableWrapper,
  TableHead,
  TableBody,
  TableRow,
  TableCell
} from '../../../components/ui/TableWrapper.jsx';
import {
  formatDate,
  formatDateTime,
  SUKET_DISTRIBUTION_STATUS_LABELS,
  SUKET_STATUS_LABELS
} from '../../../lib/utils/format.js';

const SUKET_TONE = {
  BERKAS_DISIAPKAN: 'neutral',
  DIAJUKAN: 'info',
  DALAM_PROSES: 'warning',
  TERBIT: 'success',
  PERLU_PERBAIKAN: 'danger'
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

function resolveSuketProcessSla(row) {
  if (row?.processDuration && row.processDuration.days !== undefined) {
    return row.processDuration;
  }
  const days = row?.process_days ?? null;
  if (days === null || days === undefined) {
    return { status: 'BELUM_DIAJUKAN', label: 'Belum Diajukan', color: 'neutral', days: null };
  }
  if (days > 30) return { status: 'TERLAMBAT', label: 'Terlambat', color: 'red', days };
  if (days >= 21) return { status: 'PERLU_PERHATIAN', label: 'Perlu Perhatian', color: 'yellow', days };
  return { status: 'NORMAL', label: 'Normal', color: 'green', days };
}

function SuketProcessSlaPill({ row }) {
  const sla = resolveSuketProcessSla(row);
  if (sla.days === null || sla.days === undefined) {
    return <span className="text-[11px] text-slate-500">Belum diajukan</span>;
  }
  const style = SLA_PILL_STYLES[sla.color] || SLA_PILL_STYLES.neutral;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium border whitespace-nowrap tabular-nums ${style.wrap}`}
    >
      <span className={`size-1.5 rounded-full shrink-0 ${style.dot}`} />
      <span>{`${sla.label} · ${sla.days} hari`}</span>
    </span>
  );
}

const INITIAL_FILTERS = {
  q: '',
  clientId: '',
  dateFrom: '',
  dateTo: '',
  inspectionTypeCode: '',
  status: '',
  issuer: ''
};

export function CertificateMonitoringView({ onOpenDetail, canManage = false }) {
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [page, setPage] = useState(1);
  const limit = 20;

  const [items, setItems] = useState([]);
  const [summary, setSummary] = useState({
    total: 0,
    berkasDisiapkan: 0,
    diajukan: 0,
    dalamProses: 0,
    perluPerbaikan: 0,
    terbit: 0,
    distributed: 0
  });
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [clients, setClients] = useState([]);
  const [historyRow, setHistoryRow] = useState(null);

  useEffect(() => {
    let active = true;
    api
      .get('/clients', { params: { limit: 200 } })
      .then((res) => {
        if (!active) return;
        setClients(res.data?.items || res.data?.data?.items || []);
      })
      .catch(() => {
        if (active) setClients([]);
      });
    return () => {
      active = false;
    };
  }, []);

  const loadMonitoring = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      const params = { page, limit };
      Object.entries(filters).forEach(([k, v]) => {
        if (v !== '' && v !== null && v !== undefined) params[k] = v;
      });
      const res = await api.get('/suket/monitoring', { params });
      setItems(res.data?.items || []);
      if (res.data?.summary) setSummary(res.data.summary);
      setTotal(Number(res.data?.total || 0));
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Gagal memuat monitoring pengajuan sertifikat.'
      );
    } finally {
      setLoading(false);
    }
  }, [filters, page]);

  useEffect(() => {
    loadMonitoring();
  }, [loadMonitoring]);

  useAutoSync(() => loadMonitoring(true));

  const [savingReview, setSavingReview] = useState(false);
  const toggleReview = async row => {
    setSavingReview(true);
    try {
      await api.patch(`/suket/${row.id}/review`, { perlu_dicek: !row.perlu_dicek });
      if (page > 1 && items.length === 1 && filters.perlu_dicek) setPage(page - 1);
      else await loadMonitoring(true);
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Gagal menyimpan penanda pengecekan.');
    } finally {
      setSavingReview(false);
    }
  };
  const reviewControl = row => canManage ? (
    <Button type="button" size="sm" variant="outline" disabled={savingReview}
      aria-label={`${row.perlu_dicek ? 'Selesaikan pengecekan' : 'Tandai perlu dicek'} ${row.application_no || row.object_name}`}
      onClick={() => toggleReview(row)}>
      {row.perlu_dicek ? 'Selesaikan pengecekan' : 'Tandai perlu dicek'}
    </Button>
  ) : null;

  const inspectionTypes = useMemo(() => {
    const map = new Map();
    items.forEach((r) => {
      if (r.inspection_type_code) {
        map.set(r.inspection_type_code, r.inspection_type_name || r.inspection_type_code);
      }
    });
    return Array.from(map.entries()).map(([code, name]) => ({ code, name }));
  }, [items]);

  const updateFilter = (key, value) => {
    setPage(1);
    setFilters((prev) => ({ ...prev, [key]: value }));
  };

  const resetFilters = () => {
    setPage(1);
    setFilters(INITIAL_FILTERS);
  };

  const totalPages = Math.max(1, Math.ceil(total / limit));

  const activeAdvancedCount = useMemo(
    () => ['clientId', 'dateFrom', 'dateTo', 'inspectionTypeCode', 'issuer'].filter((k) => Boolean(filters[k])).length,
    [filters]
  );

  const hasAnyFilter = useMemo(
    () => Object.values(filters).some((v) => Boolean(v)),
    [filters]
  );

  const statusTabs = [
    {
      key: 'all',
      label: 'Semua',
      count: summary.total,
      active: !filters.status,
      onClick: resetFilters
    },
    {
      key: 'berkas',
      label: 'Disiapkan',
      count: summary.berkasDisiapkan,
      active: filters.status === 'BERKAS_DISIAPKAN',
      onClick: () => updateFilter('status', filters.status === 'BERKAS_DISIAPKAN' ? '' : 'BERKAS_DISIAPKAN')
    },
    {
      key: 'diajukan',
      label: 'Diajukan',
      count: summary.diajukan,
      active: filters.status === 'DIAJUKAN',
      onClick: () => updateFilter('status', filters.status === 'DIAJUKAN' ? '' : 'DIAJUKAN')
    },
    {
      key: 'proses',
      label: 'Diproses',
      count: summary.dalamProses,
      active: filters.status === 'DALAM_PROSES',
      onClick: () => updateFilter('status', filters.status === 'DALAM_PROSES' ? '' : 'DALAM_PROSES')
    },
    ...(Number(summary.perluPerbaikan || 0) > 0
      ? [
          {
            key: 'revisi',
            label: 'Perbaikan',
            count: summary.perluPerbaikan,
            active: filters.status === 'PERLU_PERBAIKAN',
            onClick: () =>
              updateFilter('status', filters.status === 'PERLU_PERBAIKAN' ? '' : 'PERLU_PERBAIKAN')
          }
        ]
      : []),
    {
      key: 'terbit',
      label: 'Terbit',
      count: summary.terbit,
      active: filters.status === 'TERBIT',
      onClick: () => updateFilter('status', filters.status === 'TERBIT' ? '' : 'TERBIT')
    }
  ];

  return (
    <div className="space-y-4">
      {/* Satu Baris Toolbar Segmented + Search + Filter */}
      <div className="rounded-2xl border border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-[#151821] p-3 space-y-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2.5">
          <div className="flex items-center gap-1 overflow-x-auto rounded-xl bg-slate-100/80 dark:bg-white/[0.05] p-1">
            {statusTabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={tab.onClick}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-all cursor-pointer ${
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

          <div className="flex items-center gap-2 flex-1 xl:max-w-md">
            <div className="relative flex-1 min-w-[180px]">
              <MagnifyingGlass size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                aria-label="Cari Monitoring Sertifikat"
                value={filters.q}
                onChange={(e) => updateFilter('q', e.target.value)}
                placeholder="Cari PO, No. Suket, klien..."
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
                <span className="ml-0.5 px-1.5 py-0.2 rounded-full bg-[#C81E1E] text-white text-[10px] font-bold tabular-nums">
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
                aria-label="Reset semua filter sertifikat"
                title="Reset filter"
              >
                Reset
              </Button>
            )}
          </div>
        </div>

        <label className="inline-flex min-h-11 items-center gap-2 text-sm cursor-pointer">
          <input type="checkbox" checked={Boolean(filters.perlu_dicek)}
            onChange={e => updateFilter('perlu_dicek', e.target.checked ? 'true' : '')} />
          Hanya yang perlu dicek
        </label>
        {showAdvancedFilters && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Status Pengajuan</label>
              <select
                aria-label="Filter Status Pengajuan Sertifikat"
                value={filters.status}
                onChange={(e) => updateFilter('status', e.target.value)}
                className="w-full h-9 px-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              >
                <option value="">Semua Status Pengajuan</option>
                {Object.entries(SUKET_STATUS_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Klien</label>
              <select
                aria-label="Filter Klien Sertifikat"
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
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Instansi / Dinas</label>
              <input
                type="text"
                aria-label="Filter Instansi Dinas"
                value={filters.issuer}
                onChange={(e) => updateFilter('issuer', e.target.value)}
                placeholder="Nama Disnaker..."
                className="w-full h-9 px-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Tanggal Mulai</label>
              <input
                type="date"
                value={filters.dateFrom}
                onChange={(e) => updateFilter('dateFrom', e.target.value)}
                className="w-full h-9 px-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Tanggal Sampai</label>
              <input
                type="date"
                value={filters.dateTo}
                onChange={(e) => updateFilter('dateTo', e.target.value)}
                className="w-full h-9 px-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
            {inspectionTypes.length > 0 && (
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">Jenis Riksa Uji</label>
                <select
                  value={filters.inspectionTypeCode}
                  onChange={(e) => updateFilter('inspectionTypeCode', e.target.value)}
                  className="w-full h-9 px-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                >
                  <option value="">Semua Jenis Riksa Uji</option>
                  {inspectionTypes.map((t) => (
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

      {/* Results */}
      {loading ? (
        <LoadingState label="Memuat data monitoring pengajuan sertifikat..." />
      ) : error ? (
        <ErrorBanner message={error} onRetry={loadMonitoring} />
      ) : items.length === 0 ? (
        <EmptyState
          title="Belum ada pengajuan sertifikat"
          description="Belum ada pengajuan Suket K3 Disnaker yang cocok dengan filter pencarian."
        />
      ) : (
        <div className="space-y-4">
          {/* Mobile Cards */}
          <div className="md:hidden space-y-3">
            {items.map((row) => (
              <div
                key={row.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5 shadow-2xs"
              >
                <div className="flex items-start justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                  <div className="min-w-0">
                    <div className="font-mono font-bold text-xs text-slate-900 dark:text-white truncate">
                      {row.suket_no || row.application_no || 'Menunggu Nomor'}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      PO: {row.po_number || row.order_no || '-'} · {row.client_name}
                    </div>
                  </div>
                   {row.perlu_dicek && <Badge tone="warning">Perlu dicek</Badge>}
                  <Badge tone={SUKET_TONE[row.status] || 'neutral'}>
                    {SUKET_STATUS_LABELS[row.status] || row.status}
                  </Badge>
                </div>

                <div className="space-y-1 text-xs">
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Unit &amp; Jenis:</span>
                    <span className="font-semibold text-right">
                      {row.object_name} · {row.inspection_type_name || '-'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Instansi / Dinas:</span>
                    <span className="text-right">{row.issuer || '-'}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Diajukan / Terbit:</span>
                    <span className="text-right">
                      {row.submitted_date ? formatDate(row.submitted_date) : '-'} /{' '}
                      {row.issued_date ? formatDate(row.issued_date) : '-'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Diterima Admin / Distribusi:</span>
                    <span className="text-right">
                      {row.received_date ? formatDate(row.received_date) : '-'} /{' '}
                      {row.distributed_date
                        ? formatDate(row.distributed_date)
                        : SUKET_DISTRIBUTION_STATUS_LABELS[row.distribution_status] || 'Belum Dikirim'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Durasi Terbit Disnaker:</span>
                    <SuketProcessSlaPill row={row} />
                  </div>
                  {(row.requirement_notes || row.status_notes) && (
                    <div className="text-[11px] text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800 rounded p-2">
                      Catatan: {row.requirement_notes || row.status_notes}
                    </div>
                  )}
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    icon={ClockCounterClockwise}
                    onClick={() => setHistoryRow(row)}
                  >
                    Riwayat
                  </Button>
                  {reviewControl(row)}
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
            ))}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block">
            <TableWrapper>
              <TableHead>
                <tr>
                  <TableCell isHeader>PO &amp; Unit Alat</TableCell>
                  <TableCell isHeader>Pengajuan &amp; Instansi</TableCell>
                  <TableCell isHeader>No. Suket &amp; Status</TableCell>
                  <TableCell isHeader>Distribusi &amp; Durasi</TableCell>
                  <TableCell isHeader align="right">Aksi</TableCell>
                </tr>
              </TableHead>
              <TableBody>
                {items.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="py-3 max-w-[230px]">
                      <div className="font-mono font-semibold text-xs text-slate-900 dark:text-white truncate">
                        {row.po_number || row.order_no || '-'}
                      </div>
                      <div className="text-xs font-medium text-slate-700 dark:text-slate-200 truncate mt-0.5">
                        {row.client_name}
                      </div>
                      <div
                        className="text-[11px] text-slate-500 dark:text-slate-400 truncate"
                        title={`${row.object_name} (${row.serial_number || '-'}) · ${row.inspection_type_name || row.inspection_type_code || '-'}`}
                      >
                        {row.object_name} ({row.serial_number || '-'})
                      </div>
                    </TableCell>
                    <TableCell className="py-3 max-w-[190px]">
                      <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                        {row.issuer || '-'}
                      </div>
                      <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                        Diajukan: {row.submitted_date ? formatDate(row.submitted_date) : '-'}
                      </div>
                      {row.application_no && (
                        <div className="text-[11px] font-mono text-slate-500 truncate">
                          Reg: {row.application_no}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="py-3 max-w-[210px]">
                      <div className="font-mono font-semibold text-xs text-slate-900 dark:text-white truncate">
                        {row.suket_no || 'Belum Terbit'}
                      </div>
                      <div className="flex items-center gap-2 mt-1 flex-wrap">
                         {row.perlu_dicek && <Badge tone="warning">Perlu dicek</Badge>}
                  <Badge tone={SUKET_TONE[row.status] || 'neutral'}>
                          {SUKET_STATUS_LABELS[row.status] || row.status}
                        </Badge>
                        {row.issued_date && (
                          <span className="text-[11px] text-slate-500 tabular-nums">
                            {formatDate(row.issued_date)}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="py-3 max-w-[200px]">
                      <div className="text-xs font-medium text-slate-800 dark:text-slate-200">
                        {SUKET_DISTRIBUTION_STATUS_LABELS[row.distribution_status] || 'Belum Dikirim'}
                      </div>
                      <div className="mt-1">
                        <SuketProcessSlaPill row={row} />
                      </div>
                      {(row.distributed_date || row.received_date) && (
                        <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                          {row.distributed_date
                            ? `Kirim: ${formatDate(row.distributed_date)}`
                            : `Terima: ${formatDate(row.received_date)}`}
                        </div>
                      )}
                      {(row.requirement_notes || row.status_notes) && (
                        <div className="text-[11px] text-slate-500 truncate mt-0.5" title={row.requirement_notes || row.status_notes}>
                          {row.requirement_notes || row.status_notes}
                        </div>
                      )}
                    </TableCell>
                    <TableCell align="right" className="py-3 whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="xs"
                          icon={ClockCounterClockwise}
                          onClick={() => setHistoryRow(row)}
                        >
                          Riwayat
                        </Button>
                        {reviewControl(row)}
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
                ))}
              </TableBody>
            </TableWrapper>
          </div>

          {total > limit && (
            <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
              <span>
                Halaman <strong>{page}</strong> dari <strong>{totalPages}</strong> ({total} pengajuan)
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

      {/* Modal Riwayat Perubahan Status Sertifikat */}
      <Modal
        open={Boolean(historyRow)}
        onClose={() => setHistoryRow(null)}
        title={
          historyRow
            ? `Riwayat Pengajuan Sertifikat · ${historyRow.object_name} (${historyRow.client_name})`
            : 'Riwayat Sertifikat'
        }
        size="md"
        footer={
          <div className="flex justify-end w-full">
            <Button type="button" variant="secondary" onClick={() => setHistoryRow(null)}>
              Tutup
            </Button>
          </div>
        }
      >
        {historyRow && (
          <div className="space-y-2.5 text-xs">
            {(historyRow.history || []).length === 0 ? (
              <p className="text-slate-500">Belum ada riwayat perubahan status pengajuan sertifikat.</p>
            ) : (
              historyRow.history.map((h) => (
                <div
                  key={h.id}
                  className="rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-3 flex flex-wrap justify-between gap-2"
                >
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">
                      {h.previous_status ? `${SUKET_STATUS_LABELS[h.previous_status] || h.previous_status} → ` : ''}
                      {SUKET_STATUS_LABELS[h.new_status] || h.new_status}
                    </div>
                    {h.note && <p className="text-slate-600 dark:text-slate-300 mt-0.5">{h.note}</p>}
                  </div>
                  <div className="text-[11px] text-slate-500 text-right">
                    <div>{h.actor_name || 'Admin'}</div>
                    <div>{formatDateTime(h.created_at)}</div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
