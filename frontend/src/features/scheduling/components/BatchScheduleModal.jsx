import { useEffect, useMemo, useState } from 'react';
import { CalendarPlus, Check, MagnifyingGlass, UsersThree, Warning } from '@phosphor-icons/react';
import { api } from '../../../lib/api/axios.js';
import { Modal } from '../../../components/ui/Modal.jsx';
import { Button } from '../../../components/ui/Button.jsx';
import { useToast } from '../../../components/ui/FeedbackProvider.jsx';
import {
  dateRangesOverlap,
  formatDateRange,
  getInspectorInitials,
  parseDateOnly
} from '../../../lib/utils/schedule-helpers.js';

function getLatestActivityForUnit(activities, objectId) {
  const matched = (activities || []).filter(
    (act) => act.object_id === objectId && act.status !== 'DIBATALKAN'
  );
  if (!matched.length) return null;
  return matched[matched.length - 1];
}

function getTeamFromActivity(activity) {
  if (!activity) return [];
  if (Array.isArray(activity.team_inspectors) && activity.team_inspectors.length > 0) {
    return activity.team_inspectors
      .map((m) => m.id || m.inspectorId)
      .filter(Boolean);
  }
  return activity.inspector_id ? [activity.inspector_id] : [];
}

function isUnitLocked(unit, activity) {
  if (['SELESAI', 'DIBATALKAN'].includes(unit.unit_status)) return true;
  if (activity && ['SELESAI', 'DIBATALKAN', 'SEDANG_DIPERIKSA'].includes(activity.status)) return true;
  if (activity?.field_work_started) return true;
  if (unit.inspection_status && unit.inspection_status !== 'DRAF') return true;
  if (activity?.inspection_status && activity.inspection_status !== 'DRAF') return true;
  return false;
}

function getLockReason(unit, activity) {
  if (unit.unit_status === 'SELESAI' || activity?.status === 'SELESAI') return 'Selesai';
  if (unit.unit_status === 'DIBATALKAN' || activity?.status === 'DIBATALKAN') return 'Dibatalkan';
  return 'Sedang diperiksa';
}

export function BatchScheduleModal({
  open,
  onClose,
  order,
  units = [],
  activities = [],
  inspectors = [],
  initialObjectIds,
  initialValues,
  existingBoardRows = [],
  onSaved
}) {
  const toast = useToast();

  const [selectedIds, setSelectedIds] = useState([]);
  const [unitSearch, setUnitSearch] = useState('');
  const [inspectorSearch, setInspectorSearch] = useState('');
  const [plannedDate, setPlannedDate] = useState('');
  const [plannedEndDate, setPlannedEndDate] = useState('');
  const [plannedStartTime, setPlannedStartTime] = useState('');
  const [confirmationStatus, setConfirmationStatus] = useState('CONFIRMED');
  const [inspectorIds, setInspectorIds] = useState([]);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const unitRows = useMemo(() => {
    return (units || []).map((unit) => {
      const objectId = unit.object_id || unit.id;
      const activity = getLatestActivityForUnit(activities, objectId);
      const locked = isUnitLocked(unit, activity);
      const teamIds = getTeamFromActivity(activity);
      const hasSchedule = Boolean(activity?.planned_date);
      return {
        objectId,
        name: unit.name || 'Unit Alat',
        serialNumber: unit.serial_number || '-',
        categoryCode: unit.category_code || activity?.category_code || 'K3',
        locked,
        lockReason: locked ? getLockReason(unit, activity) : '',
        activity,
        hasSchedule,
        teamIds
      };
    });
  }, [units, activities]);

  const selectableRows = useMemo(() => unitRows.filter((u) => !u.locked), [unitRows]);
  const unscheduledRows = useMemo(
    () => selectableRows.filter((u) => !u.hasSchedule),
    [selectableRows]
  );
  const unassignedRows = useMemo(
    () => selectableRows.filter((u) => u.hasSchedule && u.teamIds.length === 0),
    [selectableRows]
  );

  const categoryCounts = useMemo(() => {
    const map = new Map();
    for (const row of selectableRows) {
      map.set(row.categoryCode, (map.get(row.categoryCode) || 0) + 1);
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [selectableRows]);

  const fieldInspectors = useMemo(
    () => (inspectors || []).filter((i) => !['PIMPINAN', 'MANAGER'].includes(i.role)),
    [inspectors]
  );

  useEffect(() => {
    if (!open || !order) return;
    setError('');
    setUnitSearch('');
    setInspectorSearch('');

    const selectableSet = new Set(selectableRows.map((u) => u.objectId));
    if (Array.isArray(initialObjectIds) && initialObjectIds.length > 0) {
      const filtered = initialObjectIds.filter((id) => selectableSet.has(id));
      setSelectedIds(filtered);
      if (!filtered.length) setError('Unit yang dipilih sudah dikerjakan atau tidak lagi tersedia.');
    } else if (unscheduledRows.length > 0) {
      setSelectedIds(unscheduledRows.map((u) => u.objectId));
    } else {
      setSelectedIds(selectableRows.map((u) => u.objectId));
    }

    setPlannedDate(parseDateOnly(initialValues?.plannedDate)?.key || '');
    setPlannedEndDate(parseDateOnly(initialValues?.plannedEndDate)?.key || '');
    setPlannedStartTime(
      initialValues?.plannedStartTime ? String(initialValues.plannedStartTime).slice(0, 5) : ''
    );
    setConfirmationStatus(
      initialValues?.confirmationStatus === 'TENTATIF' ? 'TENTATIF' : 'CONFIRMED'
    );
    setInspectorIds(Array.isArray(initialValues?.inspectorIds) ? initialValues.inspectorIds : []);
    setNotes(initialValues?.notes || '');
  }, [open, order?.id, initialObjectIds, initialValues]); // eslint-disable-line react-hooks/exhaustive-deps

  const filteredUnits = useMemo(() => {
    const q = unitSearch.trim().toLowerCase();
    if (!q) return unitRows;
    return unitRows.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.serialNumber.toLowerCase().includes(q) ||
        u.categoryCode.toLowerCase().includes(q)
    );
  }, [unitRows, unitSearch]);

  const filteredInspectors = useMemo(() => {
    const q = inspectorSearch.trim().toLowerCase();
    if (!q) return fieldInspectors;
    return fieldInspectors.filter(
      (i) =>
        (i.fullName || '').toLowerCase().includes(q) ||
        getInspectorInitials(i.fullName).toLowerCase().includes(q)
    );
  }, [fieldInspectors, inspectorSearch]);

  // Soft hint: inspectors busy with another Booking on overlapping date(s)
  const sameDayHints = useMemo(() => {
    if (!plannedDate || inspectorIds.length === 0 || !existingBoardRows.length) return [];
    const hints = [];
    for (const inspId of inspectorIds) {
      const otherVisits = existingBoardRows.filter(
        (row) =>
          row.orderId !== order?.id &&
          row.confirmationStatus !== 'DONE' &&
          row.plannedDate &&
          dateRangesOverlap(plannedDate, plannedEndDate || plannedDate, row.plannedDate, row.plannedEndDate) &&
          (row.inspectors || []).some((m) => m.id === inspId)
      );
      if (otherVisits.length > 0) {
        const inspName = fieldInspectors.find((i) => i.id === inspId)?.fullName || 'Inspector';
        hints.push({
          inspectorId: inspId,
          inspectorName: inspName,
          visits: otherVisits.map((v) => ({
            client: v.clientName,
            date: formatDateRange(v.plannedDate, v.plannedEndDate),
            time: v.plannedStartTime ? `jam ${v.plannedStartTime}` : ''
          }))
        });
      }
    }
    return hints;
  }, [plannedDate, plannedEndDate, inspectorIds, existingBoardRows, order?.id, fieldInspectors]);

  const toggleUnit = (objectId) => {
    setSelectedIds((prev) =>
      prev.includes(objectId) ? prev.filter((id) => id !== objectId) : [...prev, objectId]
    );
  };

  const toggleCategory = (categoryCode) => {
    const catIds = selectableRows
      .filter((u) => u.categoryCode === categoryCode)
      .map((u) => u.objectId);
    const allSelected = catIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !catIds.includes(id)));
    } else {
      setSelectedIds((prev) => [...new Set([...prev, ...catIds])]);
    }
  };

  const toggleInspector = (inspId) => {
    setInspectorIds((prev) =>
      prev.includes(inspId) ? prev.filter((id) => id !== inspId) : [...prev, inspId]
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!order?.id) return;
    if (selectedIds.length === 0) {
      setError('Pilih minimal 1 unit alat yang akan dijadwalkan.');
      return;
    }
    if (plannedEndDate && !plannedDate) {
      setError('Isi tanggal mulai terlebih dahulu sebelum tanggal selesai.');
      return;
    }
    if (plannedDate && plannedEndDate && plannedEndDate < plannedDate) {
      setError('Tanggal selesai tidak boleh sebelum tanggal mulai.');
      return;
    }
    if (plannedStartTime && !plannedDate) {
      setError('Isi tanggal mulai terlebih dahulu sebelum jam mulai.');
      return;
    }
    if (inspectorIds.length > 0 && !plannedDate) {
      setError('Tanggal pemeriksaan wajib diisi sebelum menugaskan tim Inspector.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const res = await api.post(`/orders/${order.id}/activities/batch`, {
        objectIds: selectedIds,
        plannedDate: plannedDate || null,
        plannedEndDate: plannedDate && plannedEndDate ? plannedEndDate : null,
        plannedStartTime: plannedDate && plannedStartTime ? plannedStartTime : null,
        confirmationStatus,
        inspectorIds: plannedDate ? inspectorIds : [],
        notes: notes.trim() || null
      });
      const updated = res.data?.updatedCount ?? selectedIds.length;
      const skipped = res.data?.skippedCount ?? 0;
      const suffix = skipped > 0 ? ` (${skipped} unit dilewati karena sudah berjalan/selesai)` : '';
      toast(`Jadwal & tim berhasil disimpan untuk ${updated} unit${suffix}.`, 'success');
      await onSaved?.(res.data);
      onClose?.();
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Gagal menyimpan jadwal massal. Silakan coba lagi.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={submitting ? undefined : onClose}
      title={order ? `Atur Jadwal & Tim: ${order.client_name || order.order_no}` : 'Atur Jadwal & Tim'}
      subtitle={order ? `Booking ${order.po_number || order.order_no}` : undefined}
      size="xl"
      fullScreenMobile
      footer={
        <div className="flex items-center justify-between gap-3 w-full">
          <span className="text-xs text-slate-600 dark:text-slate-400">
            <strong className="text-slate-900 dark:text-white tabular-nums">{selectedIds.length}</strong> unit dipilih
            {inspectorIds.length > 0 ? (
              <span>
                {' '}· <strong className="text-slate-900 dark:text-white tabular-nums">{inspectorIds.length}</strong> Inspector
              </span>
            ) : (
              <span> · Tim belum ditentukan (?)</span>
            )}
          </span>
          <div className="flex items-center gap-2">
            <Button type="button" variant="secondary" size="md" disabled={submitting} onClick={onClose}>
              Batal
            </Button>
            <Button
              type="submit"
              form="batch-schedule-form"
              variant="primary"
              size="md"
              icon={CalendarPlus}
              loading={submitting}
              disabled={selectedIds.length === 0}
            >
              Simpan Jadwal ({selectedIds.length} Unit)
            </Button>
          </div>
        </div>
      }
    >
      <form id="batch-schedule-form" onSubmit={handleSubmit} className="space-y-5 text-xs">
        {error && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 px-3.5 py-2.5 text-rose-800 dark:text-rose-200 flex items-start gap-2"
          >
            <Warning size={16} weight="fill" className="shrink-0 mt-0.5 text-[#C81E1E]" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {/* Bagian 1: Pilih Unit */}
        <section className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              1. Pilih Unit Alat ({selectedIds.length}/{selectableRows.length} aktif)
            </h3>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedIds(selectableRows.map((u) => u.objectId))}
                className="min-h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
              >
                Semua Aktif ({selectableRows.length})
              </button>
              {unscheduledRows.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedIds(unscheduledRows.map((u) => u.objectId))}
                  className="min-h-8 px-2.5 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 font-semibold text-[#C81E1E] dark:text-rose-300 hover:bg-rose-100 cursor-pointer"
                >
                  Belum Dijadwalkan ({unscheduledRows.length})
                </button>
              )}
              {unassignedRows.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedIds(unassignedRows.map((u) => u.objectId))}
                  className="min-h-8 px-2.5 rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-100 cursor-pointer"
                >
                  Belum Ada Tim ({unassignedRows.length})
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="min-h-8 px-2.5 rounded-lg border border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 font-semibold cursor-pointer"
              >
                Bersihkan
              </button>
            </div>
          </div>

          {categoryCounts.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-slate-500 dark:text-slate-400 mr-1">Per bidang:</span>
              {categoryCounts.map(([code, count]) => {
                const catIds = selectableRows
                  .filter((u) => u.categoryCode === code)
                  .map((u) => u.objectId);
                const allChecked = catIds.every((id) => selectedIds.includes(id));
                return (
                  <button
                    key={code}
                    type="button"
                    aria-pressed={allChecked}
                    onClick={() => toggleCategory(code)}
                    className={`min-h-7 px-2.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                      allChecked
                        ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100'
                        : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {code} ({count})
                  </button>
                );
              })}
            </div>
          )}

          {unitRows.length > 8 && (
            <div className="relative">
              <MagnifyingGlass size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <input
                type="search"
                aria-label="Cari unit alat"
                value={unitSearch}
                onChange={(e) => setUnitSearch(e.target.value)}
                placeholder="Cari nama unit, nomor seri, atau bidang"
                className="w-full h-9 pl-8 pr-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>
          )}

          <div className="max-h-52 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900/60">
            {filteredUnits.length === 0 ? (
              <p className="p-4 text-center text-slate-500 dark:text-slate-400">
                Tidak ada unit yang sesuai pencarian.
              </p>
            ) : (
              filteredUnits.map((unit) => {
                const checked = selectedIds.includes(unit.objectId);
                return (
                  <label
                    key={unit.objectId}
                    className={`flex items-center gap-3 px-3.5 py-2.5 min-h-[44px] ${
                      unit.locked
                        ? 'opacity-60 cursor-not-allowed bg-slate-50 dark:bg-slate-900'
                        : checked
                          ? 'bg-rose-50/50 dark:bg-rose-950/20 cursor-pointer'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={unit.locked}
                      onChange={() => !unit.locked && toggleUnit(unit.objectId)}
                      className="h-4 w-4 rounded border-slate-300 text-[#C81E1E] focus:ring-[#C81E1E]"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-slate-900 dark:text-white">{unit.name}</span>
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-700 dark:text-slate-300">
                          {unit.categoryCode}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        SN: <span className="font-mono">{unit.serialNumber}</span>
                        {unit.hasSchedule
                          ? ` · ${formatDateRange(unit.activity.planned_date, unit.activity.planned_end_date)}`
                          : ' · Belum dijadwalkan'}
                      </p>
                    </div>
                    {unit.locked && (
                      <span className="px-2 py-0.5 rounded-md bg-slate-200 dark:bg-slate-700 text-[10px] font-bold text-slate-700 dark:text-slate-200 shrink-0">
                        {unit.lockReason}
                      </span>
                    )}
                  </label>
                );
              })
            )}
          </div>
        </section>

        {/* Bagian 2: Jadwal & Status Konfirmasi */}
        <section className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
            2. Tanggal Kunjungan &amp; Status
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="batch-planned-date" className="block font-semibold mb-1 text-slate-800 dark:text-slate-200">
                Tanggal Mulai
              </label>
              <input
                id="batch-planned-date"
                type="date"
                value={plannedDate}
                onChange={(e) => {
                  const next = e.target.value;
                  setPlannedDate(next);
                  if (plannedEndDate && next && plannedEndDate < next) {
                    setPlannedEndDate('');
                  }
                }}
                className="w-full h-11 sm:h-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="batch-planned-end-date" className="block font-semibold mb-1 text-slate-800 dark:text-slate-200">
                Tanggal Selesai (Opsional)
              </label>
              <input
                id="batch-planned-end-date"
                type="date"
                min={plannedDate || undefined}
                disabled={!plannedDate}
                value={plannedEndDate}
                onChange={(e) => setPlannedEndDate(e.target.value)}
                className="w-full h-11 sm:h-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs text-slate-900 dark:text-slate-100 disabled:opacity-50"
              />
            </div>
            <div>
              <label htmlFor="batch-planned-time" className="block font-semibold mb-1 text-slate-800 dark:text-slate-200">
                Jam Mulai (Opsional)
              </label>
              <input
                id="batch-planned-time"
                type="time"
                disabled={!plannedDate}
                value={plannedStartTime}
                onChange={(e) => setPlannedStartTime(e.target.value)}
                className="w-full h-11 sm:h-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs text-slate-900 dark:text-slate-100 disabled:opacity-50"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <span className="block font-semibold mb-1 text-slate-800 dark:text-slate-200">
                Status Konfirmasi Kunjungan
              </span>
              <div role="group" aria-label="Status konfirmasi kunjungan" className="flex p-1 bg-slate-100 dark:bg-slate-800 rounded-xl gap-1">
                <button
                  type="button"
                  aria-pressed={confirmationStatus === 'CONFIRMED'}
                  onClick={() => setConfirmationStatus('CONFIRMED')}
                  className={`flex-1 min-h-9 rounded-lg font-bold text-xs transition-colors cursor-pointer ${
                    confirmationStatus === 'CONFIRMED'
                      ? 'bg-amber-400 text-slate-950 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Confirmed
                </button>
                <button
                  type="button"
                  aria-pressed={confirmationStatus === 'TENTATIF'}
                  onClick={() => setConfirmationStatus('TENTATIF')}
                  className={`flex-1 min-h-9 rounded-lg font-bold text-xs transition-colors cursor-pointer ${
                    confirmationStatus === 'TENTATIF'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Tentatif (?)
                </button>
              </div>
            </div>
            <div>
              <label htmlFor="batch-notes" className="block font-semibold mb-1 text-slate-800 dark:text-slate-200">
                Catatan Kunjungan (Opsional)
              </label>
              <input
                id="batch-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Contoh: jam 9, sewa beban 3.2 ton, lanjut"
                className="w-full h-11 sm:h-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>
        </section>

        {/* Bagian 3: Tim Inspector */}
        <section className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <UsersThree size={16} className="text-[#C81E1E]" aria-hidden="true" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                3. Tim Inspector (Opsional, Bisa Lebih Dari 1)
              </h3>
            </div>
            {inspectorIds.length > 0 && (
              <button
                type="button"
                onClick={() => setInspectorIds([])}
                className="text-[11px] font-semibold text-slate-500 hover:text-[#C81E1E] cursor-pointer"
              >
                Kosongkan Tim (?)
              </button>
            )}
          </div>

          {!plannedDate && (
            <p className="text-[11px] text-amber-700 dark:text-amber-300">
              Isi tanggal mulai terlebih dahulu jika ingin langsung menugaskan tim Inspector.
            </p>
          )}

          {fieldInspectors.length > 8 && (
            <div className="relative">
              <MagnifyingGlass size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <input
                type="search"
                aria-label="Cari Inspector"
                value={inspectorSearch}
                onChange={(e) => setInspectorSearch(e.target.value)}
                placeholder="Cari nama atau inisial Inspector"
                className="w-full h-9 pl-8 pr-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {filteredInspectors.map((insp) => {
              const selected = inspectorIds.includes(insp.id);
              const initials = getInspectorInitials(insp.fullName);
              return (
                <button
                  key={insp.id}
                  type="button"
                  disabled={!plannedDate}
                  aria-pressed={selected}
                  onClick={() => toggleInspector(insp.id)}
                  className={`min-h-[44px] sm:min-h-10 px-3 py-1.5 rounded-xl border text-left inline-flex items-center gap-2 transition-colors ${
                    !plannedDate
                      ? 'opacity-50 cursor-not-allowed border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900'
                      : selected
                        ? 'border-[#C81E1E] bg-rose-50 dark:bg-rose-950/35 text-slate-900 dark:text-white cursor-pointer'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer'
                  }`}
                >
                  <span
                    className={`h-6 w-6 rounded-md inline-flex items-center justify-center text-[10px] font-bold shrink-0 ${
                      selected
                        ? 'bg-[#C81E1E] text-white'
                        : 'bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {selected ? <Check size={12} weight="bold" aria-hidden="true" /> : initials}
                  </span>
                  <span className="font-semibold text-xs whitespace-nowrap">{insp.fullName}</span>
                </button>
              );
            })}
          </div>

          {inspectorIds.length > 1 && (
            <p className="text-[11px] text-slate-600 dark:text-slate-400">
              Setiap unit ditangani satu Inspector. Anggota tim pertama yang memulai pemeriksaan atau menyiapkan BAP bertanggung jawab atas BAP dan LHPP unit itu.
            </p>
          )}

          {sameDayHints.length > 0 && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/30 p-3 text-[11px] text-amber-900 dark:text-amber-200 space-y-1">
              <div className="font-bold flex items-center gap-1.5">
                <Warning size={14} weight="bold" aria-hidden="true" />
                <span>Catatan Jadwal Tanggal Sama (tetap bisa disimpan bila beda jam)</span>
              </div>
              {sameDayHints.map((hint) => (
                <p key={hint.inspectorId}>
                  <strong>{hint.inspectorName}</strong> juga dijadwalkan di:{' '}
                  {hint.visits.map((v) => `${v.client} (${v.date}${v.time ? ` ${v.time}` : ''})`).join(', ')}.
                </p>
              ))}
            </div>
          )}
        </section>
      </form>
    </Modal>
  );
}
