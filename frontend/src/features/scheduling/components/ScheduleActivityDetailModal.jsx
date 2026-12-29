import {
  Buildings,
  CalendarBlank,
  Cube,
  MapPin,
  Note,
  PencilSimple,
  Phone,
  UsersThree
} from '@phosphor-icons/react';
import { ACTIVITY_STATUS_LABELS } from '../../orders/orderConstants.js';
import { Badge } from '../../../components/ui/Badge.jsx';
import { Button } from '../../../components/ui/Button.jsx';
import { Modal } from '../../../components/ui/Modal.jsx';
import {
  formatDateTime,
  ORDER_STATUS_LABELS,
  SERVICE_TYPE_LABELS
} from '../../../lib/utils/format.js';
import { formatDateRange } from '../../../lib/utils/schedule-helpers.js';

function resolveTeamInspectors(schedule) {
  if (!schedule) return [];

  if (Array.isArray(schedule.assignments) && schedule.assignments.length > 0) {
    const active = schedule.assignments.filter(
      (a) => !['DIBATALKAN', 'DITOLAK'].includes(a.status)
    );
    if (active.length > 0) {
      return active.map((a, idx) => ({
        id: a.inspectorId || a.id || `asg-${idx}`,
        fullName: a.fullName || a.full_name || a.inspector_name || '-'
      }));
    }
  }

  if (Array.isArray(schedule.team_inspectors) && schedule.team_inspectors.length > 0) {
    return schedule.team_inspectors.map((m, idx) => ({
      id: m.inspectorId || m.id || `team-${idx}`,
      fullName: m.fullName || m.full_name || '-'
    }));
  }

  if (schedule.inspector_name) {
    return [{ id: schedule.inspector_id || 'prim', fullName: schedule.inspector_name }];
  }

  return [];
}

function resolveScheduleTimeText(schedule) {
  if (!schedule) return '-';
  const startDate = schedule.planned_date || schedule.planned_start_at || schedule.start_at;
  if (schedule.planned_date || schedule.activityId) {
    const rangeText = startDate ? formatDateRange(startDate, schedule.planned_end_date) : '-';
    const timeText = schedule.planned_start_time
      ? ` · ${String(schedule.planned_start_time).slice(0, 5)} WIB`
      : '';
    return `${rangeText}${timeText}`;
  }
  if (schedule.start_at) {
    return `${formatDateTime(schedule.start_at)}${schedule.end_at ? ` - ${formatDateTime(schedule.end_at)}` : ''}`;
  }
  return '-';
}

function resolveStatusInfo(schedule, hasTeam) {
  const actStatus = schedule?.activity_status || (schedule?.activityId || schedule?.planned_date ? schedule?.status : null);
  if (actStatus) {
    const label = ACTIVITY_STATUS_LABELS[actStatus] || actStatus;
    const tone = actStatus === 'SELESAI'
      ? 'success'
      : actStatus === 'DIBATALKAN'
        ? 'danger'
        : hasTeam
          ? 'info'
          : 'warning';
    return { label, tone, isDone: actStatus === 'SELESAI' };
  }
  if (schedule?.order_status) {
    const label = ORDER_STATUS_LABELS[schedule.order_status] || schedule.order_status;
    return {
      label,
      tone: schedule.order_status === 'SELESAI' ? 'success' : hasTeam ? 'info' : 'warning',
      isDone: schedule.order_status === 'SELESAI'
    };
  }
  return {
    label: hasTeam ? 'Terjadwal' : 'Belum Ditugaskan',
    tone: hasTeam ? 'info' : 'warning',
    isDone: false
  };
}

export function ScheduleActivityDetailModal({
  schedule,
  onClose,
  canEdit = false,
  onEdit
}) {
  const open = Boolean(schedule);
  const team = resolveTeamInspectors(schedule);
  const hasTeam = team.length > 0;
  const statusInfo = resolveStatusInfo(schedule, hasTeam);
  const confirmationStatus = schedule?.confirmation_status || '';
  const unitName = schedule?.object_name || '';
  const categoryText = [schedule?.category_name, schedule?.category_code ? `(${schedule.category_code})` : '']
    .filter(Boolean)
    .join(' ');
  const serviceText =
    schedule?.inspection_type_name ||
    SERVICE_TYPE_LABELS[schedule?.service_type] ||
    schedule?.service_type ||
    '';
  const serialText = schedule?.serial_number ? String(schedule.serial_number).trim() : '-';
  const locationParts = [schedule?.location_name, schedule?.location_city].filter(Boolean);
  const locationText = locationParts.length > 0 ? locationParts.join(' · ') : '-';
  const isGrouped = Boolean(
    schedule?.isGroupedVisit &&
    Array.isArray(schedule?.unitSummaries) &&
    schedule.unitSummaries.length > 0
  );
  const refParts = [
    schedule?.po_number ? `PO: ${schedule.po_number}` : '',
    schedule?.order_no ? `Booking: ${schedule.order_no}` : '',
    isGrouped ? `Total ${schedule.totalUnits} unit` : ''
  ].filter(Boolean);
  const showEdit = canEdit && typeof onEdit === 'function' && !statusInfo.isDone;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isGrouped ? (schedule?.client_name || 'Detail Kegiatan') : (unitName || schedule?.client_name || 'Detail Kegiatan')}
      subtitle={refParts.join(' · ') || 'Detail jadwal pemeriksaan K3'}
      size="md"
      footer={
        <>
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>
            Tutup
          </Button>
          {showEdit && (
            <Button
              type="button"
              variant="primary"
              size="sm"
              icon={PencilSimple}
              onClick={() => onEdit(schedule)}
            >
              Ubah Jadwal & Tim
            </Button>
          )}
        </>
      }
    >
      {schedule && (
        <div className="space-y-4">
          {/* Status Badges */}
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={statusInfo.tone}>{statusInfo.label}</Badge>
            {confirmationStatus === 'TENTATIF' && (
              <Badge tone="neutral">Tentatif (?)</Badge>
            )}
            {confirmationStatus === 'CONFIRMED' && !statusInfo.isDone && (
              <Badge tone="warning">Confirmed</Badge>
            )}
            {!hasTeam && !statusInfo.isDone && (
              <Badge tone="danger">Belum Ditugaskan</Badge>
            )}
          </div>

          {/* Informasi Jadwal & Klien */}
          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 divide-y divide-slate-200/70 dark:divide-slate-800">
            <div className="p-3.5 flex items-start gap-3">
              <CalendarBlank size={16} weight="duotone" className="text-[#C81E1E] dark:text-rose-400 mt-0.5 shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block">
                  Jadwal Pelaksanaan
                </span>
                <span className="text-xs sm:text-[13px] font-bold font-mono text-slate-900 dark:text-slate-100">
                  {resolveScheduleTimeText(schedule)}
                </span>
              </div>
            </div>

            <div className="p-3.5 flex items-start gap-3">
              <Buildings size={16} weight="duotone" className="text-slate-500 dark:text-slate-400 mt-0.5 shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block">
                  Perusahaan Klien
                </span>
                <span className="text-xs sm:text-[13px] font-semibold text-slate-900 dark:text-slate-100">
                  {schedule.client_name || '-'}
                </span>
              </div>
            </div>

            <div className="p-3.5 flex items-start gap-3">
              <MapPin size={16} weight="duotone" className="text-slate-500 dark:text-slate-400 mt-0.5 shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block">
                  Lokasi Pemeriksaan
                </span>
                <span className="text-xs sm:text-[13px] text-slate-800 dark:text-slate-200">
                  {locationText}
                </span>
              </div>
            </div>

            {(schedule.contact_name || schedule.contact_phone) && (
              <div className="p-3.5 flex items-start gap-3">
                <Phone size={16} weight="duotone" className="text-slate-500 dark:text-slate-400 mt-0.5 shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block">
                    PIC / Kontak Klien
                  </span>
                  <span className="text-xs sm:text-[13px] text-slate-800 dark:text-slate-200">
                    {schedule.contact_name || '-'}
                    {schedule.contact_phone ? ` · ${schedule.contact_phone}` : ''}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Detail Unit / Objek Uji */}
          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-xs font-bold text-slate-800 dark:text-slate-200">
              <div className="flex items-center gap-2">
                <Cube size={15} weight="duotone" className="text-slate-500 dark:text-slate-400" aria-hidden="true" />
                <span>Detail Unit Pemeriksaan</span>
              </div>
              {isGrouped && (
                <span className="font-mono text-[11px] font-bold text-slate-600 dark:text-slate-300 tabular-nums">
                  Total {schedule.totalUnits} unit
                </span>
              )}
            </div>
            {isGrouped ? (
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                {schedule.unitSummaries.map((unit) => (
                  <div
                    key={`${unit.categoryCode}-${unit.name}-${unit.inspectionTypeName}`}
                    className="py-2 first:pt-0 last:pb-0 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 dark:text-slate-100">
                        {unit.name}
                      </p>
                      {(unit.categoryName || unit.categoryCode || unit.inspectionTypeName) && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {[unit.categoryName || unit.categoryCode, unit.inspectionTypeName]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      )}
                    </div>
                    <span className="font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums shrink-0">
                      ×{unit.count}
                    </span>
                  </div>
                ))}
                <div className="pt-2 flex items-center justify-between font-bold text-slate-900 dark:text-slate-100">
                  <span>Total</span>
                  <span className="font-mono tabular-nums">{schedule.totalUnits} unit</span>
                </div>
              </div>
            ) : (
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 text-xs">
                <div>
                  <dt className="text-[11px] text-slate-500 dark:text-slate-400">Nama Unit</dt>
                  <dd className="font-semibold text-slate-900 dark:text-slate-100">
                    {unitName || '-'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-slate-500 dark:text-slate-400">No. Seri</dt>
                  <dd className="font-mono font-medium text-slate-800 dark:text-slate-200">
                    {serialText}
                  </dd>
                </div>
                {categoryText && (
                  <div>
                    <dt className="text-[11px] text-slate-500 dark:text-slate-400">Kategori</dt>
                    <dd className="text-slate-800 dark:text-slate-200">{categoryText}</dd>
                  </div>
                )}
                {serviceText && (
                  <div>
                    <dt className="text-[11px] text-slate-500 dark:text-slate-400">Jenis Pemeriksaan</dt>
                    <dd className="text-slate-800 dark:text-slate-200">{serviceText}</dd>
                  </div>
                )}
                {schedule.install_location && (
                  <div className="sm:col-span-2">
                    <dt className="text-[11px] text-slate-500 dark:text-slate-400">Lokasi Pasang</dt>
                    <dd className="text-slate-800 dark:text-slate-200">{schedule.install_location}</dd>
                  </div>
                )}
              </dl>
            )}
          </div>

          {/* Tim Inspector */}
          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-3.5 space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200">
              <UsersThree size={15} weight="duotone" className="text-slate-500 dark:text-slate-400" aria-hidden="true" />
              <span>Tim Inspector</span>
            </div>
            {hasTeam ? (
              <div className="flex flex-wrap gap-1.5">
                {team.map((member) => (
                  <span
                    key={member.id}
                    className="inline-flex items-center px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200"
                  >
                    {member.fullName}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs font-medium text-[#C81E1E] dark:text-rose-400">
                Belum ditugaskan
              </p>
            )}
          </div>

          {/* Catatan Kegiatan */}
          {schedule.notes && (
            <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-3.5 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200">
                <Note size={15} weight="duotone" className="text-slate-500 dark:text-slate-400" aria-hidden="true" />
                <span>Catatan</span>
              </div>
              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                {schedule.notes}
              </p>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
