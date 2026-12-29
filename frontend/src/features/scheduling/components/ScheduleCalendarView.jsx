import { useMemo, useState } from 'react';
import { CaretLeft, CaretRight, Clock, MapPin, UsersThree } from '@phosphor-icons/react';
import { ACTIVITY_STATUS_LABELS } from '../../orders/orderConstants.js';
import { Badge } from '../../../components/ui/Badge.jsx';
import { Button } from '../../../components/ui/Button.jsx';
import {
  formatDate,
  formatDateTime,
  ORDER_STATUS_LABELS,
  SERVICE_TYPE_LABELS
} from '../../../lib/utils/format.js';
import {
  expandDateRangeKeys,
  formatDateRange,
  groupSchedulesByVisit
} from '../../../lib/utils/schedule-helpers.js';

const WEEKDAYS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
const MONTH_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember'
];

function toDateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getScheduleDates(sch) {
  const dateValue = sch?.planned_date || sch?.planned_start_at || sch?.start_at;
  if (!dateValue) return [];
  const endValue = sch?.planned_end_date || sch?.end_at || dateValue;
  return expandDateRangeKeys(dateValue, endValue, 31);
}

export function ScheduleCalendarView({
  schedules = [],
  canManageSchedule = false,
  onOpenAssignInspectors,
  onVisibleMonthChange,
  onSelectSchedule
}) {
  const today = useMemo(() => new Date(), []);
  const todayKey = toDateKey(today);

  const [viewMonth, setViewMonth] = useState(
    () => new Date(today.getFullYear(), today.getMonth(), 1)
  );
  const [selectedDayKey, setSelectedDayKey] = useState(todayKey);
  const [expandedVisits, setExpandedVisits] = useState(() => new Set());

  const groupedSchedules = useMemo(
    () => groupSchedulesByVisit(schedules),
    [schedules]
  );

  const eventsByDay = useMemo(() => {
    const map = new Map();
    for (const sch of groupedSchedules) {
      const keys = getScheduleDates(sch);
      for (const key of keys) {
        if (!map.has(key)) map.set(key, []);
        map.get(key).push(sch);
      }
    }
    return map;
  }, [groupedSchedules]);

  const calendarCells = useMemo(() => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const firstOfMonth = new Date(year, month, 1);
    // Shift so Monday = 0, Sunday = 6
    const startOffset = (firstOfMonth.getDay() + 6) % 7;
    const gridStart = new Date(year, month, 1 - startOffset);

    const cells = [];
    for (let i = 0; i < 42; i += 1) {
      const d = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
      const key = toDateKey(d);
      cells.push({
        date: d,
        key,
        inCurrentMonth: d.getMonth() === month,
        isToday: key === todayKey,
        events: eventsByDay.get(key) || []
      });
    }
    return cells;
  }, [viewMonth, eventsByDay, todayKey]);

  const selectedDayEvents = eventsByDay.get(selectedDayKey) || [];
  const selectedDayTotalUnits = selectedDayEvents.reduce(
    (sum, sch) => sum + (sch.isGroupedVisit ? Number(sch.totalUnits || 1) : 1),
    0
  );

  const toggleVisitExpand = (visitId) => {
    setExpandedVisits((prev) => {
      const next = new Set(prev);
      if (next.has(visitId)) next.delete(visitId);
      else next.add(visitId);
      return next;
    });
  };

  const goPrevMonth = () => {
    const next = new Date(viewMonth.getFullYear(), viewMonth.getMonth() - 1, 1);
    setViewMonth(next);
    onVisibleMonthChange?.(next);
  };
  const goNextMonth = () => {
    const next = new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 1);
    setViewMonth(next);
    onVisibleMonthChange?.(next);
  };
  const goToday = () => {
    const next = new Date(today.getFullYear(), today.getMonth(), 1);
    setViewMonth(next);
    onVisibleMonthChange?.(next);
    setSelectedDayKey(todayKey);
  };
  const getEventTime = (schedule) => {
    if (schedule.planned_date || schedule.activityId) {
      const date = formatDateRange(
        schedule.planned_date || schedule.planned_start_at || schedule.start_at,
        schedule.planned_end_date
      );
      const time = schedule.planned_start_time
        ? ` · ${String(schedule.planned_start_time).slice(0, 5)}`
        : '';
      return `${date}${time}`;
    }
    return `${formatDateTime(schedule.start_at)}${schedule.end_at ? ` – ${formatDateTime(schedule.end_at)}` : ''}`;
  };

  return (
    <div className="p-4 sm:p-5 space-y-4">
      {/* Calendar Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={goPrevMonth}
            aria-label="Bulan sebelumnya"
            className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-black/[0.10] dark:border-white/[0.12] bg-white dark:bg-[#1C1F2B] text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer"
          >
            <CaretLeft size={14} weight="bold" />
          </button>
          <h3 className="text-sm font-bold text-[#1D1D1F] dark:text-[#F5F5F7] min-w-[140px] text-center">
            {MONTH_NAMES[viewMonth.getMonth()]} {viewMonth.getFullYear()}
          </h3>
          <button
            type="button"
            onClick={goNextMonth}
            aria-label="Bulan berikutnya"
            className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-black/[0.10] dark:border-white/[0.12] bg-white dark:bg-[#1C1F2B] text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer"
          >
            <CaretRight size={14} weight="bold" />
          </button>
          <button
            type="button"
            onClick={goToday}
            className="h-8 px-2.5 rounded-lg border border-black/[0.10] dark:border-white/[0.12] bg-white dark:bg-[#1C1F2B] text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer"
          >
            Hari Ini
          </button>
        </div>

        <div className="flex items-center gap-3 text-[11px] font-medium text-[#6E6E73] dark:text-[#98989D]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-blue-600" />
            Sudah Ditugaskan
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#C81E1E]" />
            Belum Ditugaskan
          </span>
        </div>
      </div>

      {/* Calendar Grid */}
      <div className="rounded-xl border border-black/[0.08] dark:border-white/[0.08] overflow-hidden">
        <div className="grid grid-cols-7 bg-[#FAFAFC] dark:bg-[#1B1F2A] border-b border-black/[0.06] dark:border-white/[0.07]">
          {WEEKDAYS.map((day) => (
            <div
              key={day}
              className="py-2 text-center text-[11px] font-semibold text-[#6E6E73] dark:text-[#98989D]"
            >
              {day}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 divide-x divide-y divide-black/[0.05] dark:divide-white/[0.06]">
          {calendarCells.map((cell) => {
            const isSelected = cell.key === selectedDayKey;
            return (
              <div
                key={cell.key}
                role="gridcell"
                aria-selected={isSelected}
                onClick={() => setSelectedDayKey(cell.key)}
                className={`min-h-[76px] sm:min-h-[96px] p-1.5 sm:p-2 text-left align-top flex flex-col gap-1 transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-rose-50/70 dark:bg-rose-950/25 ring-1 ring-inset ring-[#C81E1E]/40'
                    : cell.inCurrentMonth
                      ? 'bg-white dark:bg-[#151821] hover:bg-[#F5F5F7]/70 dark:hover:bg-white/[0.03]'
                      : 'bg-[#FAFAFC]/70 dark:bg-[#11141C]/60 text-[#86868B] hover:bg-[#F5F5F7]/70'
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <button
                    type="button"
                    aria-label={`Pilih tanggal ${cell.key}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedDayKey(cell.key);
                    }}
                    className={`h-7 w-7 sm:h-6 sm:w-6 inline-flex items-center justify-center rounded-full text-xs font-semibold tabular-nums cursor-pointer ${
                      cell.isToday
                        ? 'bg-[#C81E1E] text-white'
                        : cell.inCurrentMonth
                          ? 'text-[#1D1D1F] dark:text-[#F5F5F7]'
                          : 'text-[#86868B] dark:text-[#636366]'
                    }`}
                  >
                    {cell.date.getDate()}
                  </button>
                  {cell.events.length > 0 && (
                    <span className="sm:hidden h-1.5 w-1.5 rounded-full bg-[#C81E1E]" />
                  )}
                </div>

                {/* Desktop event pills */}
                <div className="hidden sm:flex flex-col gap-1 w-full">
                  {cell.events.slice(0, 2).map((sch) => {
                    const activeAsgs = (sch.assignments || []).filter(
                      (a) => !['DIBATALKAN', 'DITOLAK'].includes(a.status)
                    );
                    const unassigned = activeAsgs.length === 0;
                    const isMulti = Boolean(sch.isGroupedVisit && sch.totalUnits > 1);
                    const timeLabel = sch.planned_start_time
                      ? `${String(sch.planned_start_time).slice(0, 5)} `
                      : '';
                    const pillLabel = isMulti
                      ? `${timeLabel}${sch.client_name || sch.order_no} (${sch.totalUnits} unit)`
                      : `${timeLabel}${sch.object_name || sch.client_name || sch.order_no}`;
                    const pillTitle = isMulti
                      ? `${sch.client_name} · ${sch.unitSummaryText} (${sch.order_no})`
                      : `${sch.object_name || sch.client_name}${sch.planned_start_time ? ` · ${String(sch.planned_start_time).slice(0, 5)}` : ''} (${sch.order_no})`;
                    const pillAria = isMulti
                      ? `Detail jadwal ${sch.client_name} ${sch.totalUnits} unit ${sch.order_no}`
                      : `Detail jadwal ${sch.object_name || sch.client_name} ${sch.order_no}`;
                    return (
                      <button
                        key={sch.id}
                        type="button"
                        title={pillTitle}
                        aria-label={pillAria}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectSchedule?.(sch);
                        }}
                        className={`min-h-7 truncate text-left rounded px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer hover:ring-1 hover:ring-inset hover:ring-current ${
                          unassigned
                            ? 'bg-rose-100 text-[#C81E1E] dark:bg-rose-950/60 dark:text-rose-300'
                            : 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300'
                        }`}
                      >
                        {pillLabel}
                      </button>
                    );
                  })}
                  {cell.events.length > 2 && (
                    <span className="text-[10px] font-semibold text-[#6E6E73] dark:text-[#98989D] px-1">
                      +{cell.events.length - 2} lagi
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Agenda Tanggal Terpilih */}
      <div className="rounded-xl border border-black/[0.06] dark:border-white/[0.08] bg-[#FAFAFC] dark:bg-[#1B1F2A]/60 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-xs font-bold text-[#1D1D1F] dark:text-[#F5F5F7]">
            Jadwal Tanggal {formatDate(selectedDayKey)} (
            {selectedDayTotalUnits > selectedDayEvents.length
              ? `${selectedDayEvents.length} kunjungan · ${selectedDayTotalUnits} unit`
              : selectedDayEvents.length}
            )
          </h4>
        </div>

        {selectedDayEvents.length === 0 ? (
          <p className="text-xs text-[#6E6E73] dark:text-[#98989D]">
            Tidak ada jadwal pemeriksaan pada tanggal ini.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {selectedDayEvents.map((sch) => {
              const activeAsgs = (sch.assignments || []).filter(
                (a) => !['DIBATALKAN', 'DITOLAK'].includes(a.status)
              );
              const unassigned = activeAsgs.length === 0;
              return (
                <div
                  key={sch.id}
                  className={`rounded-xl border bg-white dark:bg-[#151821] p-3.5 space-y-2.5 ${
                    unassigned
                      ? 'border-slate-200 dark:border-slate-800 border-l-4 border-l-[#C81E1E]'
                      : 'border-black/[0.06] dark:border-white/[0.08]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-mono text-xs font-bold text-[#C81E1E] dark:text-rose-400">
                        {sch.order_no}
                      </span>
                      <p className="text-sm font-bold text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                        {sch.client_name}
                      </p>
                    </div>
                    <Badge tone={unassigned ? 'danger' : 'info'}>
                      {unassigned
                        ? 'Belum Ditugaskan'
                        : sch.activity_status
                        ? ACTIVITY_STATUS_LABELS[sch.activity_status] || sch.activity_status
                        : ORDER_STATUS_LABELS[sch.order_status] || sch.order_status}
                    </Badge>
                  </div>

                  <div className="space-y-1 text-[11px] text-[#6E6E73] dark:text-[#98989D]">
                    <div className="flex items-center gap-1.5">
                      <Clock size={13} className="shrink-0" />
                      <span>{getEventTime(sch)}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <MapPin size={13} className="shrink-0" />
                      <span>
                        {sch.location_name || 'Lokasi Utama'}
                        {sch.location_city ? ` · ${sch.location_city}` : ''}
                        {!sch.isGroupedVisit && (
                          <>
                            {' · '}
                            {sch.object_name
                              ? `${sch.object_name} · ${sch.inspection_type_name || sch.service_type}`
                              : SERVICE_TYPE_LABELS[sch.service_type] || sch.service_type}
                          </>
                        )}
                      </span>
                    </div>
                  </div>

                  {sch.isGroupedVisit && Array.isArray(sch.unitSummaries) && sch.unitSummaries.length > 0 && (() => {
                    const MAX_UNITS = 4;
                    const expanded = expandedVisits.has(sch.id);
                    const shownUnits = expanded ? sch.unitSummaries : sch.unitSummaries.slice(0, MAX_UNITS);
                    const hiddenCount = sch.unitSummaries.length - MAX_UNITS;
                    return (
                      <div className="rounded-lg bg-[#F5F5F7]/80 dark:bg-white/[0.04] px-3 py-2 space-y-1 text-xs">
                        <div className="flex items-center justify-between text-[11px] font-semibold text-[#6E6E73] dark:text-[#98989D]">
                          <span>Unit Pemeriksaan</span>
                          <span className="font-mono font-bold text-[#1D1D1F] dark:text-[#F5F5F7] tabular-nums">
                            Total {sch.totalUnits} unit
                          </span>
                        </div>
                        <div className="space-y-0.5">
                          {shownUnits.map((unit) => (
                            <div
                              key={`${unit.categoryCode}-${unit.name}-${unit.inspectionTypeName}`}
                              className="flex items-center justify-between gap-2 text-[11px]"
                            >
                              <span className="text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                                {unit.name}
                                {unit.inspectionTypeName ? ` · ${unit.inspectionTypeName}` : ''}
                              </span>
                              <span className="font-mono font-bold text-[#6E6E73] dark:text-[#98989D] tabular-nums shrink-0">
                                ×{unit.count}
                              </span>
                            </div>
                          ))}
                        </div>
                        {hiddenCount > 0 && (
                          <button
                            type="button"
                            onClick={() => toggleVisitExpand(sch.id)}
                            className="text-[11px] font-semibold text-[#C81E1E] dark:text-rose-400 hover:underline cursor-pointer"
                          >
                            {expanded ? 'Ringkas' : `+${hiddenCount} jenis lainnya`}
                          </button>
                        )}
                      </div>
                    );
                  })()}

                  <div className="pt-2 border-t border-black/[0.05] dark:border-white/[0.06] flex items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1">
                      {activeAsgs.length === 0 ? (
                        <span className="text-[11px] font-semibold text-[#C81E1E] dark:text-rose-400">
                          Perlu penugasan tim
                        </span>
                      ) : (
                        activeAsgs.map((a) => (
                          <span
                            key={a.id}
                            className="px-2 py-0.5 rounded-md bg-[#F5F5F7] dark:bg-white/[0.06] text-[11px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]"
                          >
                            {a.fullName}
                          </span>
                        ))
                      )}
                    </div>
                    {canManageSchedule && !sch.activityId && onOpenAssignInspectors && (
                      <Button
                        type="button"
                        variant={unassigned ? 'primary' : 'secondary'}
                        size="xs"
                        icon={UsersThree}
                        onClick={() => onOpenAssignInspectors(sch)}
                      >
                        Atur Petugas
                      </Button>
                    )}
                    {onSelectSchedule && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="xs"
                        onClick={() => onSelectSchedule(sch)}
                      >
                        Detail Jadwal
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
