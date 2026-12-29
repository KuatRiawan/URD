import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import {
  CalendarPlus,
  CheckCircle,
  ClipboardText,
  FileText,
  Pencil,
  Plus,
  UserCheck,
  Warning,
  X
} from '@phosphor-icons/react';
import { api } from '../../../lib/api/axios.js';
import { Badge } from '../../../components/ui/Badge.jsx';
import { useToast } from '../../../components/ui/FeedbackProvider.jsx';
import { BAP_STATUS_LABELS, LHPP_STATUS_LABELS } from '../../../lib/utils/format.js';
import { formatDateRange } from '../../../lib/utils/schedule-helpers.js';
import { BatchScheduleModal } from '../../scheduling/components/BatchScheduleModal.jsx';
import { ACTIVITY_STATUS_LABELS, SCHEDULE_STATUS_LABELS } from '../orderConstants.js';

const INSPECTION_STATUS_LABELS = {
  DRAF: 'Draf',
  BERLANGSUNG: 'Sedang Berlangsung',
  SELESAI: 'Selesai',
  TERKIRIM: 'Terkirim',
  PERLU_REVISI: 'Perlu Revisi',
  REVISI_INSPECTOR: 'Revisi Inspector'
};

const SCHEDULE_TONE = {
  BELUM_DIUSULKAN: 'neutral',
  DIUSULKAN: 'warning',
  DISETUJUI: 'success',
  DITOLAK: 'danger'
};

export function InspectionActivitiesSection({
  order,
  units = [],
  activities = [],
  inspectors = [],
  user,
  initialActivityId = '',
  startAdding = false,
  onReload
}) {
  const toast = useToast();
  const navigate = useNavigate();
  const canManage = ['ADMIN_SISTEM', 'MARKETING'].includes(user?.role);
  const canAssign = ['ADMIN_SISTEM', 'MARKETING'].includes(user?.role);
  const isInspector = ['AHLI_K3', 'INSPECTOR'].includes(user?.role);

  const [types, setTypes] = useState([]);
  const [typesLoaded, setTypesLoaded] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [adding, setAdding] = useState(startAdding);
  const selectable = units.filter(unit => unit.unit_status !== 'DIBATALKAN');
  const onlyUnit = selectable.length === 1 ? selectable[0] : null;
  const defaultType = unit => unit?.inspection_type_code || order.inspection_type_code || 'BERKALA';
  const [form, setForm] = useState({
    objectId: onlyUnit?.object_id || onlyUnit?.id || '',
    inspectionTypeCode: defaultType(onlyUnit),
    plannedDate: '',
    plannedStartTime: '',
    notes: ''
  });
  const [scheduleEditor, setScheduleEditor] = useState(null);
  const [scheduleForm, setScheduleForm] = useState({ plannedDate: '', plannedStartTime: '', reason: '' });
  const [assigning, setAssigning] = useState(null);
  const [assignInspectorId, setAssignInspectorId] = useState('');
  const [cancelling, setCancelling] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [batchOpen, setBatchOpen] = useState(false);

  useEffect(() => {
    if (!initialActivityId) return;
    document.getElementById(`inspection-activity-${initialActivityId}`)?.scrollIntoView?.({
      behavior: 'smooth',
      block: 'center'
    });
  }, [initialActivityId, activities]);

  useEffect(() => {
    setScheduleEditor(null);
    setAssigning(null);
    setCancelling(null);
    setError('');
    setForm({
      objectId: onlyUnit?.object_id || onlyUnit?.id || '',
      inspectionTypeCode: defaultType(onlyUnit),
      plannedDate: '',
      plannedStartTime: '',
      notes: ''
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order?.id]);

  const loadTypes = useCallback(async () => {
    if (typesLoaded) return;
    try {
      const res = await api.get('/equipment-types/inspection-types');
      setTypes(res.data?.inspectionTypes || res.data?.items || []);
      setTypesLoaded(true);
    } catch (err) {
      setTypes([]);
      setError(err.response?.data?.error?.message || 'Jenis pemeriksaan gagal dimuat. Coba lagi sebelum menambahkan aktivitas.');
    }
  }, [typesLoaded]);

  useEffect(() => {
    if (startAdding) loadTypes();
  }, [startAdding, loadTypes]);

  const visibleActivities = useMemo(() => {
    if (!isInspector) return activities;
    return activities.filter(activity => activity.inspector_id === user?.id ||
      (!activity.inspector_id && activity.team_inspectors?.some(member => (member.inspectorId || member.id) === user?.id)));
  }, [activities, isInspector, user?.id]);

  const run = async (key, fn, message) => {
    setBusy(key);
    setError('');
    try {
      await fn();
      toast(message, 'success');
      await onReload?.();
      return true;
    } catch (err) {
      setError(err.response?.data?.error?.message || err.message || 'Tindakan gagal diproses.');
      if (isInspector && [403, 409].includes(err.response?.status)) await onReload?.();
      return false;
    } finally {
      setBusy('');
    }
  };

  const handleAddActivity = async (e) => {
    e.preventDefault();
    if (!form.objectId) {
      setError('Pilih unit alat terlebih dahulu.');
      return;
    }
    let newActivityId;
    const ok = await run(
      'create',
      async () => {
        const { data } = await api.post(`/orders/${order.id}/activities`, {
          objectId: form.objectId,
          inspectionTypeCode: form.inspectionTypeCode,
          plannedDate: form.plannedDate || null,
          plannedStartTime: form.plannedStartTime || null,
          notes: form.notes || null
        });
        newActivityId = data?.activity?.id;
      },
      'Jadwal tersimpan. Pilih Inspector untuk aktivitas ini.'
    );
    if (ok) {
      setAdding(false);
      setAssigning(newActivityId || null);
      setAssignInspectorId('');
      setForm({ objectId: onlyUnit?.object_id || onlyUnit?.id || '', inspectionTypeCode: defaultType(onlyUnit), plannedDate: '', plannedStartTime: '', notes: '' });
    }
  };

  useEffect(() => {
    if (!assigning) return;
    document.getElementById(`assign-inspector-${assigning}`)?.scrollIntoView?.({ block: 'center' });
  }, [assigning, activities]);

  const toYmd = (val) => {
    if (!val) return '';
    const match = String(val).match(/^(\d{4}-\d{2}-\d{2})/);
    if (match) return match[1];
    const parsed = new Date(val);
    return Number.isNaN(parsed.getTime()) ? '' : parsed.toISOString().slice(0, 10);
  };

  const openScheduleEditor = (activity) => {
    setScheduleEditor(activity.id);
    setScheduleForm({
      plannedDate: toYmd(activity.planned_date || activity.planned_start_at),
      plannedStartTime: activity.planned_start_time
        ? String(activity.planned_start_time).slice(0, 5)
        : '',
      reason: ''
    });
    setError('');
  };

  const submitSchedule = async (activityId) => {
    const ok = await run(
      `schedule-${activityId}`,
      () =>
        api.patch(`/orders/${order.id}/activities/${activityId}/schedule`, {
          plannedDate: scheduleForm.plannedDate,
          plannedStartTime: scheduleForm.plannedStartTime || null,
          reason: scheduleForm.reason || null
        }),
      'Jadwal aktivitas berhasil ditetapkan.'
    );
    if (ok) setScheduleEditor(null);
  };

  const assignInspector = async (activityId) => {
    if (!assignInspectorId) {
      setError('Pilih Ahli K3 yang akan ditugaskan.');
      return;
    }
    const ok = await run(
      `assign-${activityId}`,
      () => api.post(`/orders/${order.id}/activities/${activityId}/assign`, { inspectorId: assignInspectorId }),
      'Ahli K3 berhasil ditugaskan pada aktivitas ini.'
    );
    if (ok) {
      setAssigning(null);
      setAssignInspectorId('');
    }
  };

  const startInspection = (activityId) =>
    run(
      `start-${activityId}`,
      async () => {
        const res = await api.post('/inspections/start', { activityId });
        const inspectionId = res.data?.inspection?.id;
        navigate(inspectionId ? `/app/dashboard?inspectionId=${encodeURIComponent(inspectionId)}` : '/app/dashboard');
      },
      'Pemeriksaan lapangan dimulai.'
    );

  const prepareBap = (activityId) =>
    run(
      `bap-${activityId}`,
      async () => {
        const res = await api.post('/bap/prepare', { orderId: order.id, activityId });
        navigate(`/app/bap?bapId=${res.data?.bap?.id || ''}`);
      },
      'Draf BAP disiapkan. Lanjutkan tanda tangan PIC pada halaman BAP.'
    );

  const cancelActivity = async (activityId) => {
    if (cancelReason.trim().length < 5) {
      setError('Alasan pembatalan minimal 5 karakter.');
      return;
    }
    const ok = await run(
      `cancel-${activityId}`,
      () => api.post(`/orders/${order.id}/activities/${activityId}/cancel`, { reason: cancelReason.trim() }),
      'Aktivitas pemeriksaan dibatalkan.'
    );
    if (ok) {
      setCancelling(null);
      setCancelReason('');
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <ClipboardText size={16} className="text-[#C81E1E]" />
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
            Aktivitas Pemeriksaan ({visibleActivities.length})
          </h4>
        </div>
        {canManage && order.status !== 'SELESAI' && order.status !== 'DIBATALKAN' && (
          <div className="flex flex-wrap items-center gap-2">
            {selectable.length > 0 && (
              <button
                type="button"
                onClick={() => setBatchOpen(true)}
                className="h-9 px-3 inline-flex items-center gap-1.5 rounded-xl border border-[#C81E1E] text-[#C81E1E] dark:text-rose-400 bg-rose-50/70 dark:bg-rose-950/30 text-xs font-bold hover:bg-rose-100 cursor-pointer"
              >
                <CalendarPlus size={14} weight="bold" />
                <span>Jadwalkan Massal</span>
              </button>
            )}
            {!(startAdding && adding) && (
              <button
                type="button"
                onClick={() => {
                  setAdding((v) => !v);
                  setError('');
                  loadTypes();
                }}
                className="h-9 px-3 inline-flex items-center gap-1.5 rounded-xl bg-[#C81E1E] text-white text-xs font-bold hover:bg-[#a11616] cursor-pointer"
              >
                <Plus size={14} weight="bold" />
                <span>{adding ? 'Tutup' : 'Tambah Aktivitas'}</span>
              </button>
            )}
          </div>
        )}
      </div>

      {error && (
        <div className="p-3 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 text-xs text-rose-800 dark:text-rose-300">
          {error}
        </div>
      )}

      {adding && canManage && (
        <form
          onSubmit={handleAddActivity}
          className="rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/40 dark:bg-rose-950/20 p-4 space-y-3 text-xs"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="activity-objectId" className="block font-semibold mb-1 text-slate-800 dark:text-slate-200">Unit Alat *</label>
              <select
                required
                id="activity-objectId"
                value={form.objectId}
                onChange={(e) => {
                  const objectId = e.target.value;
                  const unit = selectable.find(u => (u.object_id || u.id) === objectId);
                  setForm({ ...form, objectId, inspectionTypeCode: defaultType(unit) });
                }}
                className="w-full h-9 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs cursor-pointer"
              >
                <option value="">Pilih unit alat…</option>
                {units
                  .filter((u) => u.unit_status !== 'DIBATALKAN')
                  .map((u) => (
                    <option key={u.object_id || u.id} value={u.object_id || u.id}>
                      {u.name} · {u.serial_number}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label htmlFor="activity-inspectionTypeCode" className="block font-semibold mb-1 text-slate-800 dark:text-slate-200">Jenis Pemeriksaan *</label>
              <select
                required
                id="activity-inspectionTypeCode"
                value={form.inspectionTypeCode}
                onChange={(e) => setForm({ ...form, inspectionTypeCode: e.target.value })}
                className="w-full h-9 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs cursor-pointer"
              >
                {(types.length
                  ? types.filter((type) => ['PERTAMA', 'BERKALA', 'KHUSUS'].includes(type.code))
                  : [
                      { code: 'PERTAMA', name: 'Baru' },
                      { code: 'BERKALA', name: 'Berkala' },
                      { code: 'KHUSUS', name: 'Khusus' }
                    ]
                ).map((t) => (
                  <option key={t.code} value={t.code}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="activity-plannedDate" className="block font-semibold mb-1 text-slate-800 dark:text-slate-200">Tanggal Pemeriksaan *</label>
              <input
                type="date"
                required
                id="activity-plannedDate"
                value={form.plannedDate}
                onChange={(e) => setForm({ ...form, plannedDate: e.target.value })}
                className="w-full h-9 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs"
              />
            </div>
            <div>
              <label htmlFor="activity-plannedStartTime" className="block font-semibold mb-1 text-slate-800 dark:text-slate-200">Jam Mulai (Opsional)</label>
              <input
                type="time"
                id="activity-plannedStartTime"
                value={form.plannedStartTime}
                onChange={(e) => setForm({ ...form, plannedStartTime: e.target.value })}
                className="w-full h-9 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs"
              />
            </div>
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Setelah jadwal tersimpan, pilih Inspector untuk menerima tugas.
            </p>
            <button
              type="submit"
              disabled={busy === 'create'}
              className="min-h-11 px-4 rounded-xl bg-[#C81E1E] text-xs font-bold text-white hover:bg-[#a11616] disabled:opacity-50 cursor-pointer"
            >
              {busy === 'create' ? 'Menyimpan…' : 'Simpan Aktivitas'}
            </button>
          </div>
        </form>
      )}

      {visibleActivities.length === 0 && adding ? null : visibleActivities.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400 py-3">
          Belum ada aktivitas pemeriksaan. Tambahkan aktivitas untuk menentukan jenis pemeriksaan dan jadwalnya.
        </p>
      ) : (
        <div className="space-y-2.5">
          {visibleActivities.map((activity) => {
            const activityId = activity.id;
            const hasSchedule = Boolean(activity.planned_date || activity.planned_start_at);
            const closed = ['SELESAI', 'DIBATALKAN'].includes(activity.status);
            const hasDraft = activity.inspection_status === 'DRAF';
            const shared = !activity.inspector_id && activity.team_inspectors?.length > 1;
            return (
              <div
                key={activityId}
                id={`inspection-activity-${activityId}`}
                className={`rounded-2xl border bg-white dark:bg-slate-900 p-4 shadow-xs space-y-3 ${
                  activityId === initialActivityId
                    ? 'border-[#C81E1E] ring-2 ring-[#C81E1E]/15'
                    : 'border-slate-200/90 dark:border-slate-800'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-slate-900 dark:text-white text-sm">{activity.object_name}</span>
                      <span className="px-2 py-0.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-[#C81E1E] dark:text-rose-400 font-bold text-[11px] border border-rose-200/60 dark:border-rose-900/40">
                        {activity.inspection_type_name}
                      </span>
                      <Badge tone={SCHEDULE_TONE[activity.schedule_status] || 'neutral'}>
                        {SCHEDULE_STATUS_LABELS[activity.schedule_status] || activity.schedule_status}
                      </Badge>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      SN: <span className="font-mono font-semibold">{activity.serial_number || '-'}</span> ·{' '}
                      {activity.category_name}
                    </p>
                    <p className="text-xs text-slate-700 dark:text-slate-300">
                      {hasSchedule
                        ? `${formatDateRange(activity.planned_date || activity.planned_start_at, activity.planned_end_date)}${activity.planned_start_time ? ` · ${String(activity.planned_start_time).slice(0, 5)}` : ''}`
                        : 'Belum dijadwalkan'}
                      {activity.confirmation_status === 'TENTATIF' ? ' · Tentatif (?)' : ''}
                      {' · '}Inspector:{' '}
                      {Array.isArray(activity.team_inspectors) && activity.team_inspectors.length > 0
                        ? activity.team_inspectors.map((m) => m.fullName || m.full_name).join(', ')
                        : activity.inspector_name || 'Belum ditugaskan'}
                    </p>
                    {shared && isInspector && !closed && (
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        Memulai pemeriksaan atau menyiapkan BAP menjadikan Anda penanggung jawab unit ini.
                      </p>
                    )}
                    {activity.inspector_name && activity.team_inspectors?.length > 1 && (
                      <p className="text-xs font-semibold">Penanggung jawab unit: {activity.inspector_name}</p>
                    )}
                    {activity.rejection_reason && (
                      <p className="text-[11px] text-rose-700 dark:text-rose-400 font-medium">
                        Alasan penolakan Pimpinan: {activity.rejection_reason}
                      </p>
                    )}
                    {['DIKEMBALIKAN', 'REVISI_INSPECTOR', 'PERLU_REVISI'].includes(activity.lhpp_status) && activity.lhpp_review_notes && (
                      <p className="text-[11px] text-rose-700 dark:text-rose-400 font-medium">
                        Catatan revisi Admin Kantor: {activity.lhpp_review_notes}
                      </p>
                    )}
                  </div>
                  <Badge
                    tone={
                      activity.status === 'SELESAI'
                        ? 'success'
                        : activity.status === 'DIBATALKAN'
                        ? 'danger'
                        : activity.status === 'SEDANG_DIPERIKSA'
                        ? 'warning'
                        : 'info'
                    }
                  >
                    {ACTIVITY_STATUS_LABELS[activity.status] || activity.status}
                  </Badge>
                </div>

                {(activity.inspection_status || activity.bap_id || activity.lhpp_id) && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Pemeriksaan: {INSPECTION_STATUS_LABELS[activity.inspection_status] || activity.inspection_status || 'Belum dimulai'} · BAP: {BAP_STATUS_LABELS[activity.bap_status] || activity.bap_status || 'Belum disiapkan'} · LHPP:{' '}
                    {LHPP_STATUS_LABELS[activity.lhpp_status] || activity.lhpp_status || 'Belum disusun'}
                  </p>
                )}

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center gap-2">
                  {canManage && !closed && !activity.field_work_started && activity.status !== 'SEDANG_DIPERIKSA' && (
                    <button
                      type="button"
                      onClick={() => (scheduleEditor === activityId ? setScheduleEditor(null) : openScheduleEditor(activity))}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[40px] rounded-xl text-xs font-bold border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 cursor-pointer"
                    >
                      <CalendarPlus size={13} />
                      <span>{hasSchedule ? 'Ubah Jadwal' : 'Jadwalkan Pemeriksaan'}</span>
                    </button>
                  )}

                  {/* Role Manager/Pimpinan bersifat murni monitoring lapangan tanpa aksi persetujuan jadwal */}

                  {canAssign && hasSchedule && !closed && !activity.field_work_started && (
                    <button
                      type="button"
                      onClick={() => {
                        setAssigning(assigning === activityId ? null : activityId);
                        setAssignInspectorId(activity.inspector_id || '');
                        setError('');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[40px] rounded-xl text-xs font-bold border border-blue-300 dark:border-blue-900/60 bg-blue-50 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 hover:bg-blue-100 cursor-pointer"
                    >
                      <UserCheck size={13} />
                      <span>{shared ? 'Ubah Penugasan' : activity.inspector_id ? 'Ganti Inspector' : 'Tugaskan Inspector'}</span>
                    </button>
                  )}

                  {isInspector && !closed && hasSchedule && (!activity.inspection_status || hasDraft) && (
                    <button
                      type="button"
                      disabled={busy === `start-${activityId}`}
                      onClick={() => startInspection(activityId)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[40px] rounded-xl text-xs font-bold bg-slate-800 dark:bg-slate-700 text-white hover:bg-slate-900 cursor-pointer disabled:opacity-50"
                    >
                      <ClipboardText size={13} />
                      <span>{hasDraft ? 'Lanjutkan Pemeriksaan' : 'Mulai Pemeriksaan'}</span>
                    </button>
                  )}

                  {isInspector && !closed && (
                    <button
                      type="button"
                      disabled={busy === `bap-${activityId}`}
                      onClick={() => prepareBap(activityId)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[40px] rounded-xl text-xs font-bold border border-amber-300 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 hover:bg-amber-100 cursor-pointer disabled:opacity-50"
                    >
                      <FileText size={13} />
                      <span>{activity.bap_id ? 'Buka BAP' : 'Proses BAP'}</span>
                    </button>
                  )}

                  {canManage && !closed && activity.status !== 'SEDANG_DIPERIKSA' && (
                    <button
                      type="button"
                      onClick={() => {
                        setCancelling(cancelling === activityId ? null : activityId);
                        setCancelReason('');
                        setError('');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[40px] rounded-xl text-xs font-semibold text-slate-500 hover:text-rose-700 dark:hover:text-rose-400 cursor-pointer"
                    >
                      <Pencil size={13} />
                      <span>Batalkan Aktivitas</span>
                    </button>
                  )}
                </div>

                {scheduleEditor === activityId && canManage && (
                  <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 space-y-2">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-semibold mb-1">Tanggal Pemeriksaan *</label>
                        <input
                          type="date"
                          required
                          value={scheduleForm.plannedDate}
                          onChange={(e) => setScheduleForm({ ...scheduleForm, plannedDate: e.target.value })}
                          className="w-full h-9 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold mb-1">Jam Mulai (Opsional)</label>
                        <input
                          type="time"
                          value={scheduleForm.plannedStartTime}
                          onChange={(e) => setScheduleForm({ ...scheduleForm, plannedStartTime: e.target.value })}
                          className="w-full h-9 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold mb-1">
                        Alasan perubahan jadwal {hasSchedule ? '*' : ''}
                      </label>
                      <input
                        type="text"
                        value={scheduleForm.reason}
                        onChange={(e) => setScheduleForm({ ...scheduleForm, reason: e.target.value })}
                        className="w-full h-9 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs"
                        placeholder="Contoh: permintaan perubahan jadwal dari PIC klien"
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setScheduleEditor(null)}
                        className="h-8 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        disabled={busy === `schedule-${activityId}` || !scheduleForm.plannedDate}
                        onClick={() => submitSchedule(activityId)}
                        className="h-8 px-3 rounded-lg bg-[#C81E1E] text-xs font-bold text-white hover:bg-[#a11616] disabled:opacity-50 cursor-pointer"
                      >
                        Simpan Jadwal
                      </button>
                    </div>
                    {hasSchedule && (
                      <p className="text-[11px] text-slate-500">
                        <Warning size={12} className="inline mr-1" />
                        Jadwal sebelumnya akan tersimpan pada riwayat aktivitas.
                      </p>
                    )}
                  </div>
                )}

                {assigning === activityId && canAssign && (
                  <div className="p-3 rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/50 dark:bg-blue-950/20 flex flex-wrap items-end gap-2">
                    <div className="flex-1 min-w-[220px]">
                      <label htmlFor={`assign-inspector-${activityId}`} className="block text-[11px] font-semibold mb-1">Inspector</label>
                      <select
                        id={`assign-inspector-${activityId}`}
                        value={assignInspectorId}
                        onChange={(e) => setAssignInspectorId(e.target.value)}
                        className="w-full h-9 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs cursor-pointer"
                      >
                        <option value="">Pilih Inspector…</option>
                        {inspectors.map((i) => (
                          <option key={i.id} value={i.id}>
                            {i.fullName}
                          </option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="button"
                      disabled={!assignInspectorId || Boolean(busy)}
                      onClick={() => assignInspector(activityId)}
                      className="min-h-11 px-3 rounded-xl bg-blue-700 text-xs font-bold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                    >
                      Simpan Penugasan
                    </button>
                  </div>
                )}

                {cancelling === activityId && canManage && (
                  <div className="p-3 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/60 dark:bg-rose-950/20 space-y-2">
                    <label className="block text-[11px] font-bold text-rose-800 dark:text-rose-300">Alasan pembatalan aktivitas</label>
                    <textarea
                      rows={2}
                      value={cancelReason}
                      onChange={(e) => setCancelReason(e.target.value)}
                      className="w-full rounded-xl border border-rose-300 dark:border-rose-900/60 bg-white dark:bg-slate-800 px-3 py-2 text-xs"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setCancelling(null)}
                        className="h-8 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        disabled={busy === `cancel-${activityId}`}
                        onClick={() => cancelActivity(activityId)}
                        className="h-8 px-3 rounded-lg bg-rose-700 text-xs font-bold text-white hover:bg-rose-800 disabled:opacity-50 cursor-pointer"
                      >
                        Batalkan
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {canManage && (
        <BatchScheduleModal
          open={batchOpen}
          onClose={() => setBatchOpen(false)}
          order={order}
          units={units}
          activities={activities}
          inspectors={inspectors}
          onSaved={onReload}
        />
      )}
    </div>
  );
}
