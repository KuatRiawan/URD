import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import {
  CalendarBlank,
  ListBullets,
  MagnifyingGlass,
  UsersThree
} from '@phosphor-icons/react';
import { EmptyState, PaginationBar } from '../../../components/feedback/StateViews.jsx';
import { useClientPagination } from '../../../lib/hooks/useClientPagination.js';
import { ACTIVITY_STATUS_LABELS } from '../../orders/orderConstants.js';
import { Badge } from '../../../components/ui/Badge.jsx';
import { Button } from '../../../components/ui/Button.jsx';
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
  ORDER_STATUS_LABELS,
  SERVICE_TYPE_LABELS
} from '../../../lib/utils/format.js';
import { ScheduleCalendarView } from './ScheduleCalendarView.jsx';

function formatScheduleTime(schedule) {
  if (schedule.activityId || schedule.planned_date) {
    const date = formatDate(schedule.planned_date || schedule.start_at);
    const time = schedule.planned_start_time
      ? ` · ${String(schedule.planned_start_time).slice(0, 5)} WIB`
      : '';
    return `${date}${time}`;
  }
  return `${formatDateTime(schedule.start_at)}${schedule.end_at ? ` – ${formatDateTime(schedule.end_at)}` : ''}`;
}

export function ScheduleAgendaSection({
  schedules,
  personal = false,
  canManageSchedule = false,
  onOpenAssignInspectors,
  initialViewMode = 'list',
  onCalendarMonthChange,
  onSelectSchedule
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlStatus = personal ? 'ALL' : (searchParams.get('status') || 'ALL').toUpperCase();
  const [filterStatus, setFilterStatus] = useState(urlStatus);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState(initialViewMode);

  useEffect(() => {
    setFilterStatus(urlStatus);
  }, [urlStatus]);

  const stats = useMemo(() => {
    let assigned = 0;
    let unassigned = 0;

    for (const sch of schedules) {
      const activeAsgs = (sch.assignments || []).filter(
        (a) => !['DIBATALKAN', 'DITOLAK'].includes(a.status)
      );
      if (activeAsgs.length > 0) assigned += 1;
      else unassigned += 1;
    }

    return { total: schedules.length, assigned, unassigned };
  }, [schedules]);

  const handleSelectFilter = (next) => {
    setFilterStatus(next);
    setSearchParams(
      (prev) => {
        const params = new URLSearchParams(prev);
        if (next === 'ALL') params.delete('status');
        else params.set('status', next);
        return params;
      },
      { replace: true }
    );
  };

  const filteredSchedules = useMemo(() => {
    return schedules.filter((sch) => {
      const activeAsgs = (sch.assignments || []).filter(
        (a) => !['DIBATALKAN', 'DITOLAK'].includes(a.status)
      );
      const isAssigned = activeAsgs.length > 0;

      if ((filterStatus === 'ASSIGNED' || filterStatus === 'CONFIRMED') && !isAssigned) return false;
      if (filterStatus === 'UNASSIGNED' && isAssigned) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesOrder = [sch.order_no, sch.po_number, sch.object_name, sch.serial_number].some(value => value?.toLowerCase().includes(q));
        const matchesClient = sch.client_name?.toLowerCase().includes(q);
        const matchesCity = sch.location_city?.toLowerCase().includes(q);
        const matchesLocation = sch.location_name?.toLowerCase().includes(q);
        const matchesInspector = activeAsgs.some((a) => a.fullName?.toLowerCase().includes(q));

        if (!matchesOrder && !matchesClient && !matchesCity && !matchesLocation && !matchesInspector) {
          return false;
        }
      }

      return true;
    });
  }, [schedules, filterStatus, searchQuery]);

  const listPagination = useClientPagination(
    filteredSchedules,
    15,
    `${filterStatus}|${searchQuery}`
  );

  const filterPills = [
    { key: 'ALL', label: 'Semua', count: stats.total },
    { key: 'ASSIGNED', label: 'Sudah Ditugaskan', count: stats.assigned },
    { key: 'UNASSIGNED', label: 'Belum Ditugaskan', count: stats.unassigned }
  ];

  return (
    <div className="space-y-3">
      <section className="bg-white dark:bg-[#151821] rounded-2xl border border-black/[0.06] dark:border-white/[0.08] overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.03),0_8px_24px_-4px_rgba(0,0,0,0.03)]">
      {/* Filter Pills & Pencarian */}
      <div className="px-5 py-3.5 border-b border-black/[0.06] dark:border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
          {personal ? <span className="text-sm font-semibold">Penugasan saya ({stats.total})</span> : filterPills.map((pill) => {
            const active =
              filterStatus === pill.key ||
              (pill.key === 'ASSIGNED' && filterStatus === 'CONFIRMED');
            return (
              <button
                key={pill.key}
                type="button"
                onClick={() => handleSelectFilter(pill.key)}
                className={`inline-flex shrink-0 items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#C81E1E] text-white'
                    : 'bg-black/[0.04] dark:bg-white/[0.06] text-[#6E6E73] dark:text-[#98989D] hover:bg-black/[0.08] dark:hover:bg-white/[0.10]'
                }`}
              >
                <span>{pill.label}</span>
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
                    active
                      ? 'bg-white/20 text-white'
                      : 'bg-black/[0.06] dark:bg-white/[0.08] text-[#1D1D1F] dark:text-[#F5F5F7]'
                  }`}
                >
                  {pill.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full sm:w-auto">
          <div className="relative min-w-0 flex-1 sm:w-64">
            <MagnifyingGlass size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#86868B]" />
            <input
              type="search"
              aria-label="Cari Booking, unit, klien, atau Inspector"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari unit, PO, klien, Inspector"
              className="w-full h-9 pl-8 pr-3 text-xs rounded-[10px] border border-black/[0.10] dark:border-white/[0.12] bg-[#F5F5F7]/60 dark:bg-white/[0.04] text-[#1D1D1F] dark:text-[#F5F5F7] placeholder:text-[#86868B] focus:outline-hidden focus:bg-white dark:focus:bg-[#1C1F2B] focus:border-[#C81E1E]"
            />
          </div>

          <div
            role="group"
            aria-label="Mode tampilan jadwal"
            className="inline-flex self-start sm:self-auto rounded-[10px] border border-black/[0.10] dark:border-white/[0.12] bg-[#F5F5F7]/70 dark:bg-white/[0.04] p-0.5 shrink-0"
          >
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-pressed={viewMode === 'list'}
              className={`inline-flex items-center gap-1 px-2.5 h-8 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-white dark:bg-[#1C1F2B] text-[#1D1D1F] dark:text-white shadow-2xs'
                  : 'text-[#6E6E73] dark:text-[#98989D] hover:text-[#1D1D1F] dark:hover:text-white'
              }`}
            >
              <ListBullets size={14} weight="bold" />
              <span>Daftar</span>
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
              <CalendarBlank size={14} weight="bold" />
              <span>Kalender</span>
            </button>
          </div>
        </div>
      </div>

      {viewMode === 'calendar' ? (
        <ScheduleCalendarView
          schedules={filteredSchedules}
          canManageSchedule={canManageSchedule}
          onOpenAssignInspectors={onOpenAssignInspectors}
          onVisibleMonthChange={onCalendarMonthChange}
          onSelectSchedule={onSelectSchedule}
        />
      ) : schedules.length === 0 ? (
        <div className="p-6">
          <EmptyState
            title="Belum ada jadwal pemeriksaan"
            description={personal ? "Jadwal akan tampil setelah Anda ditugaskan." : "Jadwal per unit dibuat dari detail Booking."}
          />
        </div>
      ) : filteredSchedules.length === 0 ? (
        <div className="p-6">
          <EmptyState
            title="Tidak ada jadwal yang sesuai filter"
            description="Coba ubah kata kunci pencarian atau pilih filter status lain."
          />
        </div>
      ) : (
        <>
          {/* Mobile Cards */}
          <div className="md:hidden divide-y divide-black/[0.06] dark:divide-white/[0.07]">
            {listPagination.paginatedItems.map((sch) => {
              const activeAsgs = (sch.assignments || []).filter(
                (a) => !['DIBATALKAN', 'DITOLAK'].includes(a.status)
              );
              const needsAssignment = activeAsgs.length === 0;
              return (
                <div
                  key={sch.id}
                  className={`p-4 space-y-3 ${
                    needsAssignment
                      ? 'border-l-4 border-l-[#C81E1E] bg-rose-50/35 dark:bg-rose-950/15'
                      : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono font-bold text-xs text-[#C81E1E] dark:text-rose-400">
                        {onSelectSchedule ? (
                          <button type="button" className="underline underline-offset-2 py-2" onClick={() => onSelectSchedule(sch)}>
                            {sch.order_no}
                          </button>
                        ) : sch.order_no}
                      </span>
                      {needsAssignment && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#C81E1E] dark:text-rose-400">
                          <span className="h-1.5 w-1.5 rounded-full bg-[#C81E1E]" />
                          Perlu penugasan
                        </span>
                      )}
                    </div>
                    <Badge tone="info">
                      {sch.activity_status
                        ? ACTIVITY_STATUS_LABELS[sch.activity_status] || sch.activity_status
                        : ORDER_STATUS_LABELS[sch.order_status] || sch.order_status}
                    </Badge>
                  </div>

                  <div>
                    <h3 className="text-sm font-bold text-[#1D1D1F] dark:text-[#F5F5F7]">
                      {sch.client_name}
                    </h3>
                    <p className="text-xs text-[#6E6E73] dark:text-[#98989D] mt-0.5">
                      {sch.location_name || 'Lokasi Utama'}
                      {sch.location_city ? ` · ${sch.location_city}` : ''}
                    </p>
                  </div>

                  <div className="rounded-xl bg-[#F5F5F7]/70 dark:bg-white/[0.04] p-2.5 text-xs space-y-1">
                    <div className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                      {formatScheduleTime(sch)}
                    </div>
                    <div className="text-[11px] text-[#6E6E73] dark:text-[#98989D]">
                      {sch.object_name && <strong className="block break-words">{[sch.object_name, sch.serial_number].filter(Boolean).join(' · ')}</strong>}
                      {SERVICE_TYPE_LABELS[sch.service_type] || sch.service_type}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-[#6E6E73] dark:text-[#98989D]">
                        Tim Inspector ({activeAsgs.length})
                      </span>
                      {canManageSchedule && !sch.activityId && onOpenAssignInspectors && (
                        <Button
                          type="button"
                          variant="secondary"
                          size="xs"
                          icon={UsersThree}
                          onClick={() => onOpenAssignInspectors(sch)}
                        >
                          Atur Petugas
                        </Button>
                      )}
                    </div>
                    {activeAsgs.length === 0 ? (
                      <span className="text-xs text-[#86868B]">Belum ada penugasan</span>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {activeAsgs.map((asg) => (
                          <span
                            key={asg.id}
                            className="inline-flex items-center px-2.5 py-1 rounded-lg bg-[#F5F5F7] dark:bg-white/[0.06] text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]"
                          >
                            {asg.fullName}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table (5 Clean Columns) */}
          <div className="hidden md:block">
            <TableWrapper>
              <TableHead>
                <tr>
                  <TableCell isHeader className="w-[180px]">Waktu Pelaksanaan</TableCell>
                  <TableCell isHeader className="min-w-[160px]">Booking &amp; Unit</TableCell>
                  <TableCell isHeader className="min-w-[190px]">Klien &amp; Lokasi</TableCell>
                  <TableCell isHeader className="min-w-[200px]">Tim Inspector</TableCell>
                  <TableCell isHeader align="right" className="w-[160px]">Status &amp; Aksi</TableCell>
                </tr>
              </TableHead>
              <TableBody>
                {listPagination.paginatedItems.map((sch) => {
                  const activeAsgs = (sch.assignments || []).filter(
                    (a) => !['DIBATALKAN', 'DITOLAK'].includes(a.status)
                  );
                  const needsAssignment = activeAsgs.length === 0;
                  return (
                    <TableRow
                      key={sch.id}
                      className={needsAssignment ? 'bg-rose-50/45 dark:bg-rose-950/15' : ''}
                    >
                      <TableCell
                        className={`text-xs ${needsAssignment ? 'border-l-[3px] border-l-[#C81E1E]' : ''}`}
                      >
                        <div className="font-bold text-[#1D1D1F] dark:text-[#F5F5F7] font-mono tabular-nums">
                          {formatScheduleTime(sch)}
                        </div>
                        {needsAssignment && (
                          <div className="mt-1 inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#C81E1E] dark:text-rose-400">
                            <span className="h-1.5 w-1.5 rounded-full bg-[#C81E1E]" />
                            Perlu penugasan
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-xs">
                        <div className="font-mono font-bold text-[#C81E1E] dark:text-red-400">
                          {onSelectSchedule ? (
                          <button type="button" className="underline underline-offset-2 py-2" onClick={() => onSelectSchedule(sch)}>
                            {sch.order_no}
                          </button>
                        ) : sch.order_no}
                        </div>
                        <div className="text-[#6E6E73] dark:text-[#98989D]">
                          {sch.object_name && <strong className="block break-words">{[sch.object_name, sch.serial_number].filter(Boolean).join(' · ')}</strong>}
                      {SERVICE_TYPE_LABELS[sch.service_type] || sch.service_type}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs">
                        <div className="font-bold text-[#1D1D1F] dark:text-[#F5F5F7]">
                          {sch.client_name}
                        </div>
                        <div className="text-[#6E6E73] dark:text-[#98989D]">
                          {sch.location_name || 'Lokasi Utama'}
                          {sch.location_city ? ` · ${sch.location_city}` : ''}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs">
                        {activeAsgs.length === 0 ? (
                          <span className="text-[#86868B] dark:text-[#8E8E93]">Belum ada penugasan</span>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {activeAsgs.map((asg) => (
                              <span
                                key={asg.id}
                                className="inline-flex items-center px-2.5 py-0.5 rounded-lg bg-[#F5F5F7] dark:bg-white/[0.06] border border-black/[0.06] dark:border-white/[0.08] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]"
                              >
                                {asg.fullName}
                              </span>
                            ))}
                          </div>
                        )}
                      </TableCell>
                      <TableCell align="right">
                        <div className="inline-flex flex-col items-end gap-1.5">
                          <Badge tone="info">
                            {sch.activity_status
                        ? ACTIVITY_STATUS_LABELS[sch.activity_status] || sch.activity_status
                        : ORDER_STATUS_LABELS[sch.order_status] || sch.order_status}
                          </Badge>
                          {canManageSchedule && !sch.activityId && onOpenAssignInspectors && (
                            <Button
                              type="button"
                              variant="secondary"
                              size="xs"
                              icon={UsersThree}
                              onClick={() => onOpenAssignInspectors(sch)}
                            >
                              Atur Petugas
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
        </>
      )}
      </section>
      {viewMode === 'list' && listPagination.total > 0 && (
        <PaginationBar
          page={listPagination.page}
          limit={listPagination.limit}
          total={listPagination.total}
          onPageChange={listPagination.setPage}
          itemLabel="jadwal"
        />
      )}
    </div>
  );
}
