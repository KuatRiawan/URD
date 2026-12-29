import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import {
  ArrowsDownUp,
  CalendarBlank,
  CalendarPlus,
  CaretDown,
  CaretUp,
  CaretUpDown,
  CheckCircle,
  MagnifyingGlass,
  PencilSimple,
  Table as TableIcon
} from '@phosphor-icons/react';
import { EmptyState, PaginationBar } from '../../../components/feedback/StateViews.jsx';
import { Button } from '../../../components/ui/Button.jsx';
import {
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TableWrapper
} from '../../../components/ui/TableWrapper.jsx';
import { formatDateRange } from '../../../lib/utils/schedule-helpers.js';
import { ScheduleCalendarView } from './ScheduleCalendarView.jsx';

const VALID_FILTERS = new Set([
  'ALL',
  'UNSCHEDULED',
  'UNASSIGNED',
  'ASSIGNED',
  'TENTATIF',
  'CONFIRMED',
  'DONE'
]);

const VIEW_LABELS = {
  ALL: 'Agenda Aktif',
  UNSCHEDULED: 'Belum Dijadwalkan',
  UNASSIGNED: 'Belum Ditugaskan',
  ASSIGNED: 'Sudah Ditugaskan',
  TENTATIF: 'Tentatif (?)',
  CONFIRMED: 'Confirmed',
  DONE: 'Agenda Selesai'
};

const MOBILE_SORT_OPTIONS = [
  { value: 'plannedDate:asc', label: 'Tanggal Terdekat' },
  { value: 'plannedDate:desc', label: 'Tanggal Terbaru' },
  { value: 'clientName:asc', label: 'Perusahaan (A-Z)' },
  { value: 'clientName:desc', label: 'Perusahaan (Z-A)' },
  { value: 'location:asc', label: 'Lokasi (A-Z)' },
  { value: 'totalUnits:desc', label: 'Unit Terbanyak' },
  { value: 'confirmationStatus:asc', label: 'Status / Ket' }
];

const STATUS_SORT_RANK = {
  UNSCHEDULED: 0,
  TENTATIF: 1,
  CONFIRMED: 2,
  DONE: 3
};

const STATUS_META = {
  DONE: {
    label: 'Selesai',
    className: 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/30'
  },
  CONFIRMED: {
    label: 'Confirmed',
    className: 'bg-amber-400/25 text-amber-950 dark:text-amber-200 border-amber-500/40'
  },
  TENTATIF: {
    label: 'Tentatif (?)',
    className: 'bg-slate-200/80 text-slate-700 dark:bg-slate-700/70 dark:text-slate-200 border-slate-300 dark:border-slate-600'
  },
  UNSCHEDULED: {
    label: 'Belum Jadwal',
    className: 'bg-rose-500/10 text-[#C81E1E] dark:text-rose-300 border-rose-500/25'
  }
};

function normalizeStatusFilter(raw) {
  const upper = String(raw || '').toUpperCase();
  return VALID_FILTERS.has(upper) ? upper : 'ALL';
}

function compareDateAsc(a, b) {
  const aHasDate = Boolean(a.plannedDate);
  const bHasDate = Boolean(b.plannedDate);
  if (aHasDate !== bHasDate) return aHasDate ? -1 : 1;
  if (aHasDate && bHasDate && a.plannedDate !== b.plannedDate) {
    return a.plannedDate.localeCompare(b.plannedDate);
  }
  if ((a.plannedStartTime || '') !== (b.plannedStartTime || '')) {
    return (a.plannedStartTime || '99:99').localeCompare(b.plannedStartTime || '99:99');
  }
  return (a.clientName || '').localeCompare(b.clientName || '', 'id');
}

function compareOptionalText(aVal, bVal, factor) {
  const aText = String(aVal || '').trim();
  const bText = String(bVal || '').trim();
  if (!aText && !bText) return 0;
  if (!aText) return 1;
  if (!bText) return -1;
  return aText.localeCompare(bText, 'id') * factor;
}

function sortBoardItems(items, { key, dir }) {
  const factor = dir === 'desc' ? -1 : 1;
  const list = [...items];

  list.sort((a, b) => {
    if (key === 'plannedDate') {
      const aHasDate = Boolean(a.plannedDate);
      const bHasDate = Boolean(b.plannedDate);
      if (aHasDate !== bHasDate) return aHasDate ? -1 : 1;
      if (aHasDate && bHasDate && a.plannedDate !== b.plannedDate) {
        return a.plannedDate.localeCompare(b.plannedDate) * factor;
      }
      if ((a.plannedStartTime || '') !== (b.plannedStartTime || '')) {
        const aTime = a.plannedStartTime || (dir === 'asc' ? '99:99' : '');
        const bTime = b.plannedStartTime || (dir === 'asc' ? '99:99' : '');
        return aTime.localeCompare(bTime) * factor;
      }
      return (a.clientName || '').localeCompare(b.clientName || '', 'id');
    }

    if (key === 'clientName') {
      const diff = (a.clientName || '').localeCompare(b.clientName || '', 'id') * factor;
      return diff !== 0 ? diff : compareDateAsc(a, b);
    }

    if (key === 'location') {
      const diff = compareOptionalText(
        a.locationCity || a.locationName,
        b.locationCity || b.locationName,
        factor
      );
      return diff !== 0 ? diff : compareDateAsc(a, b);
    }

    if (key === 'inspectors') {
      const aText = (a.inspectors || []).map((m) => m.initials || m.fullName || '').join(',');
      const bText = (b.inspectors || []).map((m) => m.initials || m.fullName || '').join(',');
      const diff = compareOptionalText(aText, bText, factor);
      return diff !== 0 ? diff : compareDateAsc(a, b);
    }

    if (key === 'totalUnits') {
      const diff = (Number(a.totalUnits || 0) - Number(b.totalUnits || 0)) * factor;
      return diff !== 0 ? diff : (a.clientName || '').localeCompare(b.clientName || '', 'id');
    }

    if (key === 'contactName') {
      const diff = compareOptionalText(a.contactName, b.contactName, factor);
      return diff !== 0 ? diff : compareDateAsc(a, b);
    }

    if (key === 'confirmationStatus') {
      const aRank = STATUS_SORT_RANK[a.confirmationStatus] ?? 99;
      const bRank = STATUS_SORT_RANK[b.confirmationStatus] ?? 99;
      const diff = (aRank - bRank) * factor;
      return diff !== 0 ? diff : compareDateAsc(a, b);
    }

    return compareDateAsc(a, b);
  });

  return list;
}

function SortableHeaderCell({
  label,
  sortKey,
  sortConfig,
  onSort,
  defaultDir = 'asc',
  className = ''
}) {
  const isActive = sortConfig.key === sortKey;
  const ariaSort = isActive ? (sortConfig.dir === 'asc' ? 'ascending' : 'descending') : 'none';
  const Icon = !isActive ? CaretUpDown : sortConfig.dir === 'asc' ? CaretUp : CaretDown;

  return (
    <TableCell isHeader aria-sort={ariaSort} className={className}>
      <button
        type="button"
        onClick={() => onSort(sortKey, defaultDir)}
        className={`group inline-flex items-center gap-1 whitespace-nowrap font-semibold text-left transition-colors cursor-pointer ${
          isActive
            ? 'text-[#1D1D1F] dark:text-white'
            : 'text-[#6E6E73] dark:text-[#98989D] hover:text-[#1D1D1F] dark:hover:text-white'
        }`}
      >
        <span>{label}</span>
        <Icon
          size={12}
          weight={isActive ? 'fill' : 'bold'}
          aria-hidden="true"
          className={
            isActive
              ? 'text-[#C81E1E] dark:text-rose-400 shrink-0'
              : 'opacity-45 group-hover:opacity-90 shrink-0'
          }
        />
      </button>
    </TableCell>
  );
}

function InspectorInitialBadges({ inspectors = [] }) {
  if (!inspectors.length) {
    return (
      <span
        title="Inspector belum ditentukan"
        className="inline-flex items-center justify-center min-w-[26px] h-6 px-1.5 rounded-md border border-dashed border-amber-400 bg-amber-50 dark:bg-amber-950/40 text-[11px] font-bold text-amber-800 dark:text-amber-300"
      >
        ?
      </span>
    );
  }
  const namesTooltip = inspectors.map((i) => i.fullName).join(', ');
  return (
    <div className="flex flex-wrap gap-1" title={namesTooltip}>
      {inspectors.map((member) => (
        <span
          key={member.id}
          title={member.fullName}
          className="inline-flex items-center justify-center min-w-[28px] h-6 px-1.5 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-800 dark:text-slate-200"
        >
          {member.initials}
        </span>
      ))}
    </div>
  );
}

function GroupedUnitsList({ unitSummaries = [], expanded, onToggle }) {
  const MAX_VISIBLE = 4;
  const shown = expanded ? unitSummaries : unitSummaries.slice(0, MAX_VISIBLE);
  const hiddenCount = unitSummaries.length - MAX_VISIBLE;
  return (
    <div className="space-y-0.5 text-xs">
      {shown.map((unit) => (
        <div key={`${unit.categoryCode}-${unit.name}`} className="flex items-center justify-between gap-2">
          <span className="text-slate-800 dark:text-slate-200 truncate">
            {unit.name}
          </span>
          <span className="font-mono font-bold text-[11px] text-slate-600 dark:text-slate-400 tabular-nums shrink-0">
            ×{unit.count}
          </span>
        </div>
      ))}
      {hiddenCount > 0 && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggle();
          }}
          className="text-[11px] font-semibold text-[#C81E1E] dark:text-rose-400 hover:underline cursor-pointer"
        >
          {expanded ? 'Ringkas' : `+${hiddenCount} jenis lainnya`}
        </button>
      )}
    </div>
  );
}

export function ScheduleAgendaBoard({
  boardItems = [],
  schedules = [],
  canBatchSchedule = false,
  loadingRowKey = '',
  onEditRow,
  onOpenOrder,
  onSelectSchedule,
  initialViewMode = 'board',
  pageSize = 15
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlQuery = searchParams.get('q') || '';
  const urlStatus = normalizeStatusFilter(searchParams.get('status'));
  const [preferredView, setViewMode] = useState(initialViewMode);
  const [filter, setFilter] = useState(urlStatus);
  const viewMode = filter === 'UNSCHEDULED' ? 'board' : preferredView;
  const [sortConfig, setSortConfig] = useState(() => ({
    key: 'plannedDate',
    dir: urlStatus === 'DONE' ? 'desc' : 'asc'
  }));
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState(urlQuery);
  const [expandedRows, setExpandedRows] = useState(() => new Set());
  const prevFilterRef = useRef(urlStatus);

  useEffect(() => {
    setSearch(urlQuery);
  }, [urlQuery]);

  useEffect(() => {
    setFilter(urlStatus);
  }, [urlStatus]);

  useEffect(() => {
    const prevFilter = prevFilterRef.current;
    if (filter === 'DONE' && prevFilter !== 'DONE') {
      setSortConfig({ key: 'plannedDate', dir: 'desc' });
    } else if (filter !== 'DONE' && prevFilter === 'DONE') {
      setSortConfig({ key: 'plannedDate', dir: 'asc' });
    }
    prevFilterRef.current = filter;
  }, [filter]);

  useEffect(() => {
    setPage(1);
  }, [filter, search, sortConfig]);

  const handleSortColumn = (key, defaultDir = 'asc') => {
    setSortConfig((prev) => {
      if (prev.key === key) {
        return { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' };
      }
      return { key, dir: defaultDir };
    });
  };

  const handleShowActive = () => {
    setFilter('ALL');
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('status');
        return next;
      },
      { replace: true }
    );
  };

  const filteredBoardItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return boardItems.filter((row) => {
      const isDone = row.confirmationStatus === 'DONE';
      const hasInspectors = (row.inspectors || []).length > 0;

      if (filter === 'DONE') {
        if (!isDone) return false;
      } else {
        if (isDone) return false;
        if (filter === 'UNSCHEDULED' && row.confirmationStatus !== 'UNSCHEDULED') return false;
        if (filter === 'UNASSIGNED' && (hasInspectors || !row.plannedDate)) return false;
        if (filter === 'ASSIGNED' && !hasInspectors) return false;
        if (filter === 'TENTATIF' && row.confirmationStatus !== 'TENTATIF') return false;
        if (filter === 'CONFIRMED' && row.confirmationStatus !== 'CONFIRMED') return false;
      }

      if (!q) return true;
      return (
        row.clientName?.toLowerCase().includes(q) ||
        row.orderNo?.toLowerCase().includes(q) ||
        row.poNumber?.toLowerCase().includes(q) ||
        row.locationName?.toLowerCase().includes(q) ||
        row.locationCity?.toLowerCase().includes(q) ||
        row.contactName?.toLowerCase().includes(q) ||
        (row.inspectors || []).some(
          (m) => m.fullName?.toLowerCase().includes(q) || m.initials?.toLowerCase().includes(q)
        ) ||
        (row.unitSummaries || []).some((u) => u.name?.toLowerCase().includes(q))
      );
    });
  }, [boardItems, filter, search]);

  const sortedBoardItems = useMemo(
    () => sortBoardItems(filteredBoardItems, sortConfig),
    [filteredBoardItems, sortConfig]
  );

  const totalPages = Math.max(1, Math.ceil(sortedBoardItems.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedBoardItems = useMemo(
    () => sortedBoardItems.slice((safePage - 1) * pageSize, safePage * pageSize),
    [sortedBoardItems, safePage, pageSize]
  );

  const filteredCalendarSchedules = useMemo(() => {
    const q = search.trim().toLowerCase();
    return schedules.filter((sch) => {
      const isDone = sch.status === 'SELESAI' || sch.activity_status === 'SELESAI';
      const hasTeam = (sch.assignments || []).some(
        (a) => !['DIBATALKAN', 'DITOLAK'].includes(a.status)
      );
      if (filter === 'DONE') {
        if (!isDone) return false;
      } else {
        if (isDone) return false;
        if (filter === 'UNSCHEDULED') return false;
        if (filter === 'UNASSIGNED' && hasTeam) return false;
        if (filter === 'ASSIGNED' && !hasTeam) return false;
        if (filter === 'TENTATIF' && sch.confirmation_status !== 'TENTATIF') return false;
        if (filter === 'CONFIRMED' && sch.confirmation_status === 'TENTATIF') return false;
      }
      if (!q) return true;
      return [
        sch.client_name,
        sch.order_no,
        sch.po_number,
        sch.location_name,
        sch.location_city,
        sch.object_name,
        sch.contact_name
      ].some((v) => v?.toLowerCase().includes(q)) ||
        (sch.assignments || []).some((a) => a.fullName?.toLowerCase().includes(q));
    });
  }, [schedules, filter, search]);

  const toggleExpand = (key) => {
    setExpandedRows((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const isDoneView = filter === 'DONE';
  const activeViewLabel = VIEW_LABELS[filter] || VIEW_LABELS.ALL;
  const mobileSortValue = `${sortConfig.key}:${sortConfig.dir}`;

  return (
    <div className="space-y-3">
      <section className="bg-white dark:bg-[#151821] rounded-2xl border border-black/[0.06] dark:border-white/[0.08] overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.03),0_8px_24px_-4px_rgba(0,0,0,0.03)]">
        {/* Satu Baris Toolbar Ringkas */}
        <div className="px-4 sm:px-5 py-3 border-b border-black/[0.06] dark:border-white/[0.08] flex flex-col md:flex-row md:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 min-w-0">
            {isDoneView && (
              <CheckCircle
                size={16}
                weight="fill"
                aria-hidden="true"
                className="text-emerald-600 dark:text-emerald-400 shrink-0"
              />
            )}
            <h2 className="text-[13px] font-bold text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
              {activeViewLabel}
            </h2>
            {canBatchSchedule && ['UNSCHEDULED', 'UNASSIGNED'].includes(filter) && (
              <span className="px-2 py-0.5 rounded-full text-xs font-bold tabular-nums bg-black/5 dark:bg-white/10">
                {viewMode === 'calendar' ? filteredCalendarSchedules.length : sortedBoardItems.length}
              </span>
            )}
            {isDoneView && (
              <button
                type="button"
                onClick={handleShowActive}
                className="ml-1 text-xs font-semibold text-[#C81E1E] dark:text-rose-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Agenda Aktif
              </button>
            )}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full md:w-auto">
            <div className="relative min-w-0 flex-1 sm:w-64">
              <MagnifyingGlass size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#86868B]" aria-hidden="true" />
              <input
                type="search"
                aria-label="Cari perusahaan, PO, lokasi, PIC, unit, atau Inspector"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari perusahaan, PO, unit, Inspector"
                className="w-full h-9 pl-8 pr-3 text-xs rounded-[10px] border border-black/[0.10] dark:border-white/[0.12] bg-[#F5F5F7]/60 dark:bg-white/[0.04] text-[#1D1D1F] dark:text-[#F5F5F7] placeholder:text-[#86868B] focus:outline-hidden focus:bg-white dark:focus:bg-[#1C1F2B] focus:border-[#C81E1E]"
              />
            </div>

            {viewMode === 'board' && (
              <div className="relative md:hidden shrink-0">
                <ArrowsDownUp size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#86868B]" aria-hidden="true" />
                <select
                  aria-label="Urutkan agenda"
                  value={mobileSortValue}
                  onChange={(e) => {
                    const [key, dir] = e.target.value.split(':');
                    setSortConfig({ key, dir });
                  }}
                  className="w-full h-9 pl-8 pr-7 text-xs font-medium rounded-[10px] border border-black/[0.10] dark:border-white/[0.12] bg-[#F5F5F7]/60 dark:bg-white/[0.04] text-[#1D1D1F] dark:text-[#F5F5F7] focus:outline-hidden focus:bg-white dark:focus:bg-[#1C1F2B] focus:border-[#C81E1E] cursor-pointer"
                >
                  {MOBILE_SORT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {filter !== 'UNSCHEDULED' && <div
              role="group"
              aria-label="Mode tampilan agenda"
              className="inline-flex self-start sm:self-auto rounded-[10px] border border-black/[0.10] dark:border-white/[0.12] bg-[#F5F5F7]/70 dark:bg-white/[0.04] p-0.5 shrink-0"
            >
              <button
                type="button"
                onClick={() => setViewMode('board')}
                aria-pressed={viewMode === 'board'}
                className={`inline-flex items-center gap-1 px-2.5 h-8 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  viewMode === 'board'
                    ? 'bg-white dark:bg-[#1C1F2B] text-[#1D1D1F] dark:text-white shadow-2xs'
                    : 'text-[#6E6E73] dark:text-[#98989D] hover:text-[#1D1D1F] dark:hover:text-white'
                }`}
              >
                <TableIcon size={14} weight="bold" aria-hidden="true" />
                <span>Papan Agenda</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('calendar')}
                aria-pressed={viewMode === 'calendar'}
                className={`inline-flex items-center gap-1 px-2.5 h-8 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  viewMode === 'calendar'
                    ? 'bg-white dark:bg-[#1C1F2B] text-[#C81E1E] dark:text-rose-400 shadow-2xs'
                    : 'text-[#6E6E73] dark:text-[#98989D] hover:text-[#1D1D1F] dark:hover:text-white'
                }`}
              >
                <CalendarBlank size={14} weight="bold" aria-hidden="true" />
                <span>Kalender</span>
              </button>
            </div>}
          </div>
        </div>

        {viewMode === 'calendar' ? (
          <ScheduleCalendarView
            schedules={filteredCalendarSchedules}
            onSelectSchedule={onSelectSchedule}
          />
        ) : boardItems.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="Belum ada agenda pemeriksaan"
              description="Booking baru akan tampil di sini agar Marketing dapat langsung mengatur tanggal dan tim Inspector."
            />
          </div>
        ) : sortedBoardItems.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title={
                isDoneView
                  ? 'Belum ada agenda yang selesai'
                  : 'Tidak ada agenda yang sesuai filter'
              }
              description={
                isDoneView && !search.trim()
                  ? 'Agenda yang seluruh unitnya telah selesai diperiksa akan otomatis pindah ke halaman ini.'
                  : 'Ubah kata kunci pencarian atau pilih submenu status lain.'
              }
            />
          </div>
        ) : (
          <>
            {/* Mobile Card Layout */}
            <div className="md:hidden divide-y divide-black/[0.06] dark:divide-white/[0.07]">
              {paginatedBoardItems.map((row) => {
                const meta = STATUS_META[row.confirmationStatus] || STATUS_META.CONFIRMED;
                const isExpanded = expandedRows.has(row.groupKey);
                return (
                  <div key={row.groupKey} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="font-mono font-bold text-xs text-slate-900 dark:text-white block">
                          {row.plannedDate ? formatDateRange(row.plannedDate, row.plannedEndDate) : '? (Belum dijadwalkan)'}
                          {row.plannedStartTime ? ` · jam ${row.plannedStartTime}` : ''}
                        </span>
                        <button
                          type="button"
                          onClick={() => onOpenOrder?.(row.orderId)}
                          className="text-sm font-bold text-[#C81E1E] dark:text-rose-400 text-left hover:underline cursor-pointer mt-0.5"
                        >
                          {row.clientName}
                        </button>
                        <span className="block text-[11px] font-mono text-slate-500 dark:text-slate-400">
                          {row.poNumber || row.orderNo}
                        </span>
                      </div>
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-bold whitespace-nowrap shrink-0 ${meta.className}`}>
                        {meta.label}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Lokasi</span>
                        <span className="font-medium text-slate-800 dark:text-slate-200">
                          {row.locationCity || row.locationName || '-'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 block">PIC / User</span>
                        <span className="font-medium text-slate-800 dark:text-slate-200">
                          {row.contactName || '-'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Tim Inspector</span>
                      <InspectorInitialBadges inspectors={row.inspectors} />
                    </div>

                    <div className="rounded-xl bg-[#F5F5F7]/70 dark:bg-white/[0.04] p-3">
                      <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                        <span>Unit Pemeriksaan</span>
                        <span className="font-mono tabular-nums">Total {row.totalUnits} unit</span>
                      </div>
                      <GroupedUnitsList
                        unitSummaries={row.unitSummaries}
                        expanded={isExpanded}
                        onToggle={() => toggleExpand(row.groupKey)}
                      />
                    </div>

                    {canBatchSchedule && row.confirmationStatus !== 'DONE' && (
                      <Button
                        type="button"
                        variant={row.confirmationStatus === 'UNSCHEDULED' ? 'primary' : 'secondary'}
                        size="sm"
                        touchFriendly
                        icon={row.confirmationStatus === 'UNSCHEDULED' ? CalendarPlus : PencilSimple}
                        loading={loadingRowKey === row.groupKey}
                        disabled={Boolean(loadingRowKey)}
                        onClick={() => onEditRow?.(row)}
                        className="w-full"
                      >
                        {row.confirmationStatus === 'UNSCHEDULED' ? 'Atur Jadwal & Tim' : 'Ubah Jadwal & Tim'}
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Desktop Agenda Board Table dengan Sort Bergaya Finder */}
            <div className="hidden md:block">
              <TableWrapper containerClassName="rounded-none border-0 shadow-none">
                <TableHead>
                  <tr>
                    <SortableHeaderCell
                      label="Tanggal"
                      sortKey="plannedDate"
                      sortConfig={sortConfig}
                      onSort={handleSortColumn}
                      className="w-[145px]"
                    />
                    <SortableHeaderCell
                      label="Perusahaan"
                      sortKey="clientName"
                      sortConfig={sortConfig}
                      onSort={handleSortColumn}
                      className="min-w-[180px]"
                    />
                    <SortableHeaderCell
                      label="Lokasi"
                      sortKey="location"
                      sortConfig={sortConfig}
                      onSort={handleSortColumn}
                      className="min-w-[130px]"
                    />
                    <SortableHeaderCell
                      label="Inspector"
                      sortKey="inspectors"
                      sortConfig={sortConfig}
                      onSort={handleSortColumn}
                      className="w-[115px]"
                    />
                    <SortableHeaderCell
                      label="Unit & Jumlah"
                      sortKey="totalUnits"
                      defaultDir="desc"
                      sortConfig={sortConfig}
                      onSort={handleSortColumn}
                      className="min-w-[200px]"
                    />
                    <SortableHeaderCell
                      label="PIC / User"
                      sortKey="contactName"
                      sortConfig={sortConfig}
                      onSort={handleSortColumn}
                      className="min-w-[115px]"
                    />
                    <SortableHeaderCell
                      label="Ket"
                      sortKey="confirmationStatus"
                      sortConfig={sortConfig}
                      onSort={handleSortColumn}
                      className="w-[115px]"
                    />
                    {canBatchSchedule && (
                      <TableCell isHeader align="right" className="w-[130px]">Aksi</TableCell>
                    )}
                  </tr>
                </TableHead>
                <TableBody>
                  {paginatedBoardItems.map((row) => {
                    const meta = STATUS_META[row.confirmationStatus] || STATUS_META.CONFIRMED;
                    const isExpanded = expandedRows.has(row.groupKey);
                    return (
                      <TableRow key={row.groupKey}>
                        <TableCell className="text-xs align-top">
                          {row.plannedDate ? (
                            <div>
                              <div className="font-mono font-bold text-slate-900 dark:text-white whitespace-nowrap tabular-nums">
                                {formatDateRange(row.plannedDate, row.plannedEndDate)}
                              </div>
                              {row.plannedStartTime && (
                                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                  jam {row.plannedStartTime}
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="font-mono font-bold text-[#C81E1E] dark:text-rose-400">?</span>
                          )}
                        </TableCell>
                        <TableCell className="text-xs align-top">
                          <button
                            type="button"
                            onClick={() => onOpenOrder?.(row.orderId)}
                            className="font-bold text-slate-900 dark:text-white hover:text-[#C81E1E] dark:hover:text-rose-400 text-left cursor-pointer"
                          >
                            {row.clientName}
                          </button>
                          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                            {row.poNumber || row.orderNo}
                          </div>
                        </TableCell>
                        <TableCell className="text-xs align-top text-slate-700 dark:text-slate-300">
                          <div>{row.locationCity || row.locationName || '-'}</div>
                          {row.locationName && row.locationCity && row.locationName !== row.locationCity && (
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[160px]">
                              {row.locationName}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="align-top">
                          <InspectorInitialBadges inspectors={row.inspectors} />
                        </TableCell>
                        <TableCell className="align-top">
                          <GroupedUnitsList
                            unitSummaries={row.unitSummaries}
                            expanded={isExpanded}
                            onToggle={() => toggleExpand(row.groupKey)}
                          />
                          {row.notes && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 italic truncate max-w-[230px]" title={row.notes}>
                              {row.notes}
                            </p>
                          )}
                        </TableCell>
                        <TableCell className="text-xs align-top text-slate-700 dark:text-slate-300">
                          <div>{row.contactName || '-'}</div>
                          {row.contactPhone && (
                            <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                              {row.contactPhone}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="align-top">
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-bold whitespace-nowrap ${meta.className}`}>
                            {meta.label}
                          </span>
                        </TableCell>
                        {canBatchSchedule && (
                          <TableCell align="right" className="align-top">
                            {row.confirmationStatus !== 'DONE' && (
                              <Button
                                type="button"
                                variant={row.confirmationStatus === 'UNSCHEDULED' ? 'primary' : 'secondary'}
                                size="xs"
                                icon={row.confirmationStatus === 'UNSCHEDULED' ? CalendarPlus : PencilSimple}
                                loading={loadingRowKey === row.groupKey}
                                disabled={Boolean(loadingRowKey)}
                                onClick={() => onEditRow?.(row)}
                              >
                                {row.confirmationStatus === 'UNSCHEDULED' ? 'Atur Jadwal' : 'Ubah'}
                              </Button>
                            )}
                          </TableCell>
                        )}
                      </TableRow>
                    );
                  })}
                </TableBody>
              </TableWrapper>
            </div>
          </>
        )}
      </section>

      {viewMode === 'board' && sortedBoardItems.length > 0 && (
        <PaginationBar
          page={safePage}
          limit={pageSize}
          total={sortedBoardItems.length}
          onPageChange={setPage}
          itemLabel="agenda"
        />
      )}
    </div>
  );
}
