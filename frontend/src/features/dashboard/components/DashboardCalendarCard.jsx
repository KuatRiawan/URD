import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import {
  ArrowRight,
  CalendarBlank,
  CaretLeft,
  CaretRight
} from '@phosphor-icons/react';
import { api } from '../../../lib/api/axios.js';
import { formatDate } from '../../../lib/utils/format.js';
import {
  expandDateRangeKeys,
  formatDateRange,
  getInspectorInitials,
  groupSchedulesByVisit
} from '../../../lib/utils/schedule-helpers.js';
import { ScheduleActivityDetailModal } from '../../scheduling/components/ScheduleActivityDetailModal.jsx';

const WEEKDAYS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
const MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

function toDateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getActivityDateKey(act) {
  const raw = act?.planned_date || act?.planned_start_at;
  if (!raw) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(raw))) return String(raw);
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? '' : toDateKey(d);
}

export function DashboardCalendarCard({
  activities: initialActivities,
  title = 'Kalender Penjadwalan',
  actionLabel = 'Atur Jadwal',
  awaitingScheduleCount,
  showAwaitingLink = false,
  className = ''
}) {
  const today = useMemo(() => new Date(), []);
  const todayKey = useMemo(() => toDateKey(today), [today]);
  const [calendarMonth, setCalendarMonth] = useState(
    () => new Date(today.getFullYear(), today.getMonth(), 1)
  );
  const [selectedDateKey, setSelectedDateKey] = useState('');
  const [selectedSchedule, setSelectedSchedule] = useState(null);
  const [scheduledActivities, setScheduledActivities] = useState(() => initialActivities || []);
  const [scheduleLoading, setScheduleLoading] = useState(!Array.isArray(initialActivities));

  useEffect(() => {
    if (Array.isArray(initialActivities)) {
      setScheduledActivities(initialActivities);
      setScheduleLoading(false);
      return undefined;
    }
    let active = true;
    const load = () => {
      setScheduleLoading(true);
      api
        .get('/schedules/activities')
        .then((res) => {
          if (active) setScheduledActivities(res.data?.items || []);
        })
        .catch(() => {
          if (active) setScheduledActivities([]);
        })
        .finally(() => {
          if (active) setScheduleLoading(false);
        });
    };
    load();
    window.addEventListener('urd:refresh', load);
    return () => {
      active = false;
      window.removeEventListener('urd:refresh', load);
    };
  }, [initialActivities]);

  const groupedScheduledActivities = useMemo(
    () => groupSchedulesByVisit(scheduledActivities),
    [scheduledActivities]
  );

  const activitiesByDay = useMemo(() => {
    const map = new Map();
    for (const item of groupedScheduledActivities) {
      const startKey = getActivityDateKey(item);
      if (!startKey) continue;
      const keys = expandDateRangeKeys(startKey, item.planned_end_date || startKey, 31);
      for (const key of keys) {
        if (!map.has(key)) map.set(key, []);
        map.get(key).push(item);
      }
    }
    return map;
  }, [groupedScheduledActivities]);

  const miniCalendarCells = useMemo(() => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const first = new Date(year, month, 1);
    const offset = (first.getDay() + 6) % 7;
    const start = new Date(year, month, 1 - offset);
    const cells = [];
    for (let i = 0; i < 42; i += 1) {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      const key = toDateKey(d);
      const dayItems = activitiesByDay.get(key) || [];
      cells.push({
        key,
        day: d.getDate(),
        inMonth: d.getMonth() === month,
        isToday: key === todayKey,
        count: dayItems.length,
        hasUnassigned: dayItems.some(
          (it) =>
            !it.inspector_id &&
            !(Array.isArray(it.team_inspectors) && it.team_inspectors.length > 0)
        )
      });
    }
    return cells;
  }, [calendarMonth, activitiesByDay, todayKey]);

  const visibleScheduleItems = useMemo(() => {
    if (selectedDateKey) {
      return (activitiesByDay.get(selectedDateKey) || []).slice(0, 4);
    }
    const upcoming = groupedScheduledActivities.filter((it) => {
      const key = getActivityDateKey(it);
      return key && key >= todayKey;
    });
    return (upcoming.length > 0 ? upcoming : groupedScheduledActivities).slice(0, 4);
  }, [selectedDateKey, activitiesByDay, groupedScheduledActivities, todayKey]);

  return (
    <>
      <div
        className={`bg-white dark:bg-[#151821] border border-black/[0.06] dark:border-white/[0.08] rounded-2xl p-4 sm:p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03),0_8px_24px_-4px_rgba(0,0,0,0.03)] flex flex-col justify-between space-y-4 ${className}`}
      >
        <div className="space-y-3">
          <div className="flex items-center justify-between pb-3 border-b border-black/[0.06] dark:border-white/[0.08]">
            <h3 className="font-semibold text-sm tracking-[-0.015em] text-[#1D1D1F] dark:text-[#F5F5F7] flex items-center gap-2">
              <CalendarBlank size={16} className="text-[#C81E1E]" weight="bold" />
              <span>{title}</span>
            </h3>
            <Link
              to="/app/schedule"
              className="inline-flex items-center gap-1 min-h-8 text-xs font-bold text-[#C81E1E] hover:underline cursor-pointer"
            >
              <span>Buka Kalender</span>
              <ArrowRight size={12} weight="bold" />
            </Link>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
              {MONTH_NAMES[calendarMonth.getMonth()]} {calendarMonth.getFullYear()}
            </span>
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                aria-label="Bulan sebelumnya"
                onClick={() =>
                  setCalendarMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1))
                }
                className="h-8 w-8 sm:h-7 sm:w-7 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
              >
                <CaretLeft size={13} weight="bold" />
              </button>
              <button
                type="button"
                aria-label="Bulan berikutnya"
                onClick={() =>
                  setCalendarMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1))
                }
                className="h-8 w-8 sm:h-7 sm:w-7 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
              >
                <CaretRight size={13} weight="bold" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center">
            {WEEKDAYS.map((day) => (
              <span
                key={day}
                className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 py-0.5"
              >
                {day}
              </span>
            ))}
            {miniCalendarCells.map((cell) => {
              const isSelected = selectedDateKey === cell.key;
              return (
                <button
                  key={cell.key}
                  type="button"
                  data-calendar-day="true"
                  aria-label={`Tanggal ${cell.key}`}
                  onClick={() =>
                    setSelectedDateKey((prev) => (prev === cell.key ? '' : cell.key))
                  }
                  className={`relative min-h-[36px] sm:min-h-0 sm:h-7 rounded-lg text-[11px] font-medium tabular-nums transition-colors cursor-pointer flex flex-col items-center justify-center ${
                    isSelected
                      ? 'bg-[#C81E1E] text-white font-bold'
                      : cell.isToday
                      ? 'bg-rose-50 dark:bg-rose-950/50 text-[#C81E1E] dark:text-rose-300 font-bold ring-1 ring-[#C81E1E]/40'
                      : cell.inMonth
                      ? 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                      : 'text-slate-300 dark:text-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <span>{cell.day}</span>
                  {cell.count > 0 && (
                    <span
                      className={`h-1 w-1 rounded-full ${
                        isSelected
                          ? 'bg-white'
                          : cell.hasUnassigned
                          ? 'bg-[#C81E1E]'
                          : 'bg-blue-600'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-slate-600 dark:text-slate-400">
                {selectedDateKey
                  ? `Jadwal ${formatDate(selectedDateKey)}`
                  : 'Jadwal Terdekat'}
              </span>
              {selectedDateKey && (
                <button
                  type="button"
                  onClick={() => setSelectedDateKey('')}
                  className="text-[11px] font-semibold text-[#C81E1E] hover:underline cursor-pointer"
                >
                  Lihat Terdekat
                </button>
              )}
            </div>

            {scheduleLoading ? (
              <p className="text-xs text-slate-400 dark:text-slate-500 py-2 text-center">
                Memuat jadwal...
              </p>
            ) : visibleScheduleItems.length === 0 ? (
              <p className="text-xs text-slate-400 dark:text-slate-500 py-2 text-center">
                {selectedDateKey
                  ? 'Tidak ada jadwal pemeriksaan pada tanggal ini.'
                  : 'Belum ada jadwal pemeriksaan tercatat.'}
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {visibleScheduleItems.map((item) => {
                  const dateKey = getActivityDateKey(item);
                  const timeText = item.planned_start_time
                    ? ` · ${String(item.planned_start_time).slice(0, 5)}`
                    : '';
                  const team =
                    Array.isArray(item.team_inspectors) && item.team_inspectors.length > 0
                      ? item.team_inspectors
                      : item.inspector_name
                        ? [{ fullName: item.inspector_name }]
                        : [];
                  const teamLabel =
                    team.length > 1
                      ? team.map((m) => getInspectorInitials(m.fullName || m.full_name)).join(', ')
                      : team[0]?.fullName || team[0]?.full_name || 'Belum ditugaskan';
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedSchedule(item)}
                      className="w-full text-left py-2 first:pt-0 last:pb-0 hover:bg-slate-50 dark:hover:bg-slate-800/50 rounded-lg px-2 -mx-2 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                          {item.isGroupedVisit
                            ? `${item.client_name} (${item.totalUnits} unit)`
                            : item.object_name || item.client_name}
                        </span>
                        <span className="text-[10px] font-mono font-semibold text-slate-500 dark:text-slate-400 shrink-0">
                          {dateKey ? formatDateRange(dateKey, item.planned_end_date) : '-'}
                          {timeText}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        <span className="truncate">
                          {item.isGroupedVisit ? item.unitSummaryText : item.client_name}
                        </span>
                        <span
                          className={`shrink-0 font-semibold ${
                            team.length > 0
                              ? 'text-blue-600 dark:text-blue-400'
                              : 'text-[#C81E1E] dark:text-rose-400'
                          }`}
                        >
                          {teamLabel}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
          {showAwaitingLink ? (
            <Link
              to="/app/orders?status=ORDER_BARU"
              className="text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              Menunggu jadwal:{' '}
              <strong className="text-slate-900 dark:text-white tabular-nums">
                {awaitingScheduleCount ?? 0}
              </strong>
            </Link>
          ) : (
            <span className="inline-flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-blue-600" />
                Terjadwal
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-[#C81E1E]" />
                Belum ditugaskan
              </span>
            </span>
          )}
          <Link
            to="/app/schedule"
            className="inline-flex items-center gap-1 min-h-8 px-3 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold hover:bg-slate-800 dark:hover:bg-white transition-colors shrink-0"
          >
            <span>{actionLabel}</span>
            <ArrowRight size={12} weight="bold" />
          </Link>
        </div>
      </div>

      <ScheduleActivityDetailModal
        schedule={selectedSchedule}
        onClose={() => setSelectedSchedule(null)}
      />
    </>
  );
}
