import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { CalendarCheck, Certificate } from '@phosphor-icons/react';
import { useAuth } from '../../app/providers/AuthProvider.jsx';
import { ErrorBanner, LoadingState } from '../../components/feedback/StateViews.jsx';
import { useConfirm, useToast } from '../../components/ui/FeedbackProvider.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { PageHeader } from '../../components/ui/PageHeader.jsx';
import { api } from '../../lib/api/axios.js';
import { isConnectionFailure } from '../../lib/utils/offline-sync.js';
import { readInspectorSchedule, refreshInspectorSchedule } from '../../lib/utils/inspector-schedule-cache.js';
import { useAutoSync } from '../../lib/hooks/useAutoSync.js';
import { ScheduleAgendaSection } from './components/ScheduleAgendaSection.jsx';
import { InspectorCompetencySection } from './components/InspectorCompetencySection.jsx';
import { AddCompetencyModal } from './components/AddCompetencyModal.jsx';

export function SchedulePage() {
  const confirm = useConfirm();
  const toast = useToast();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // Hanya ADMIN_SISTEM yang boleh menambah / menghapus SKP & Lisensi AK3
  const isInspector = ['AHLI_K3', 'INSPECTOR'].includes(user?.role);
  const isMarketing = user?.role === 'MARKETING';
  const canManageSkp = user?.role === 'ADMIN_SISTEM';
  const canManageSchedule = user?.role === 'ADMIN_SISTEM';
  const isScheduleMonitor = ['ADMIN_KANTOR', 'PIMPINAN', 'MANAGER'].includes(user?.role);
  const activeTab =
    canManageSkp && (searchParams.get('tab') || '').toLowerCase() === 'skp' ? 'skp' : 'agenda';

  const [schedules, setSchedules] = useState([]);
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [inspectors, setInspectors] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [agendaCachedAt, setAgendaCachedAt] = useState(null);
  const [feedback, setFeedback] = useState('');

  // Modal Tambah SKP & Lisensi AK3 (khusus ADMIN_SISTEM)
  const [compModalOpen, setCompModalOpen] = useState(false);
  const [selectedInspector, setSelectedInspector] = useState(null);
  const [compForm, setCompForm] = useState({
    categoryId: '',
    certificateNo: '',
    validFrom: new Date().toISOString().slice(0, 10),
    validUntil: new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10),
    skpFile: null,
    licenseFile: null
  });
  const [submitting, setSubmitting] = useState(false);

  // Modal Atur Multi-Inspector per Jadwal / PO
  const [assignSchedule, setAssignSchedule] = useState(null);
  const [selectedInspectorIds, setSelectedInspectorIds] = useState([]);
  const [assignSaving, setAssignSaving] = useState(false);

  useEffect(() => {
    if (feedback) {
      toast(feedback, 'success');
      setFeedback('');
    }
  }, [feedback, toast]);

  const loadData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      if (isInspector && activeTab === 'agenda') {
        const stored = !navigator.onLine ? readInspectorSchedule(user.id) : null;
        const snapshot = stored || await refreshInspectorSchedule(api, user.id);
        setSchedules(snapshot.items);
        setAgendaCachedAt(stored?.cachedAt || null);
        return;
      }

      if (isMarketing) {
        const monthStart = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1);
        const firstWeekdayOffset = (monthStart.getDay() + 6) % 7;
        const rangeStart = new Date(monthStart.getFullYear(), monthStart.getMonth(), 1 - firstWeekdayOffset);
        const monthEnd = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 0);
        const lastWeekdayOffset = (7 - ((monthEnd.getDay() + 6) % 7) - 1 + 7) % 7;
        const rangeEnd = new Date(monthEnd.getFullYear(), monthEnd.getMonth(), monthEnd.getDate() + lastWeekdayOffset);
        const dateKey = (date) =>
          `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
        const activityRes = await api.get('/schedules/activities', {
          params: { from: dateKey(rangeStart), to: dateKey(rangeEnd) }
        });
        setSchedules(
          (activityRes.data?.items || []).map((activity) => ({
            ...activity,
            activityId: activity.id,
            activity_status: activity.status,
            start_at:
              activity.planned_start_at ||
              `${activity.planned_date}T${activity.planned_start_time || '00:00:00'}+07:00`,
            end_at: activity.planned_end_at || null,
            service_type: activity.inspection_type_name,
            assignments: activity.inspector_id
              ? [{
                  id: activity.inspector_id,
                  inspectorId: activity.inspector_id,
                  fullName: activity.inspector_name,
                  status: 'DITERIMA'
                }]
              : []
          }))
        );
        setInspectors([]);
        setCategories([]);
        return;
      }

      const [schedRes, inspRes, catRes] = await Promise.all([
        api.get('/schedules'),
        api.get('/inspectors', { params: { includeManagers: 1 } }),
        api.get('/objects/categories').catch(() => ({ data: { categories: [] } }))
      ]);
      setSchedules(schedRes.data?.items || []);
      setInspectors(inspRes.data?.items || []);
      setCategories(catRes.data?.categories || []);
    } catch (err) {
      const stored = isInspector && activeTab === 'agenda' && isConnectionFailure(err)
        ? readInspectorSchedule(user.id)
        : null;
      if (stored) {
        setSchedules(stored.items);
        setAgendaCachedAt(stored.cachedAt);
      } else {
        setError(err.response?.data?.message || 'Gagal memuat jadwal dan data lisensi Ahli K3.');
      }
    } finally {
      setLoading(false);
    }
  }, [activeTab, calendarMonth, isInspector, isMarketing, user?.id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useAutoSync(() => loadData(true));

  const setActiveTab = (nextTab) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (nextTab === 'agenda') next.delete('tab');
        else next.set('tab', nextTab);
        return next;
      },
      { replace: true }
    );
  };

  const openAddCompetency = (inspector) => {
    setSelectedInspector(inspector);
    setCompForm({
      categoryId: categories[0]?.id ? String(categories[0].id) : '',
      certificateNo: '',
      validFrom: new Date().toISOString().slice(0, 10),
      validUntil: new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10),
      skpFile: null,
      licenseFile: null
    });
    setCompModalOpen(true);
  };

  const handleAddCompetency = async (e) => {
    e.preventDefault();
    if (!selectedInspector) return;
    setSubmitting(true);
    setError('');
    try {
      const formData = new FormData();
      formData.append('categoryId', String(compForm.categoryId));
      formData.append('certificateNo', compForm.certificateNo);
      if (compForm.validFrom) formData.append('validFrom', compForm.validFrom);
      formData.append('validUntil', compForm.validUntil);
      if (compForm.skpFile) formData.append('skpFile', compForm.skpFile);
      if (compForm.licenseFile) formData.append('licenseFile', compForm.licenseFile);

      await api.post(`/inspectors/${selectedInspector.id}/competencies`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setCompModalOpen(false);
      setFeedback(`SKP & lisensi untuk ${selectedInspector.fullName} berhasil disimpan.`);
      await loadData();
    } catch (err) {
      const msg =
        err.response?.data?.error?.message ||
        err.response?.data?.message ||
        'Gagal menyimpan kompetensi Ahli K3.';
      toast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteCompetency = async (inspectorId, compId) => {
    const ok = await confirm({
      title: 'Hapus Kompetensi SKP',
      message: 'Data kompetensi ini akan dihapus dari daftar pengesah LHPP Ahli K3.',
      confirmLabel: 'Ya, Hapus',
      tone: 'danger'
    });
    if (!ok) return;
    try {
      await api.delete(`/inspectors/${inspectorId}/competencies/${compId}`);
      setFeedback('Data kompetensi SKP telah dihapus.');
      await loadData();
    } catch (err) {
      toast(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Gagal menghapus kompetensi Ahli K3.',
        'error'
      );
    }
  };

  const handlePreviewCompetencyFile = async (inspectorId, compId, fileType, fileName) => {
    try {
      const res = await api.get(
        `/inspectors/${inspectorId}/competencies/${compId}/files/${fileType}`,
        { responseType: 'blob' }
      );
      const blob = new Blob([res.data], { type: res.headers['content-type'] || 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      const win = window.open(url, '_blank', 'noopener,noreferrer');
      if (!win) {
        const link = document.createElement('a');
        link.href = url;
        link.download = fileName || `${fileType}.pdf`;
        link.click();
      }
      setTimeout(() => window.URL.revokeObjectURL(url), 60000);
    } catch (err) {
      toast(
        err.response?.data?.error?.message || 'Gagal membuka berkas kompetensi.',
        'error'
      );
    }
  };

  const openAssignInspectors = (schedule) => {
    setAssignSchedule(schedule);
    const activeIds = (schedule.assignments || [])
      .filter((a) => !['DIBATALKAN', 'DITOLAK'].includes(a.status))
      .map((a) => a.inspectorId || a.inspector_id)
      .filter(Boolean);
    setSelectedInspectorIds(activeIds);
  };

  const handleSaveMultiInspectors = async (e) => {
    e.preventDefault();
    if (!assignSchedule || selectedInspectorIds.length === 0) return;
    setAssignSaving(true);
    try {
      await api.post(`/orders/${assignSchedule.order_id}/assignments`, {
        inspectorIds: selectedInspectorIds
      });
      setAssignSchedule(null);
      setFeedback(`Penugasan ${selectedInspectorIds.length} Inspector pada ${assignSchedule.order_no} berhasil disimpan.`);
      await loadData();
    } catch (err) {
      toast(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Gagal menyimpan penugasan Inspector.',
        'error'
      );
    } finally {
      setAssignSaving(false);
    }
  };

  const fieldInspectors = inspectors.filter((i) => !['PIMPINAN', 'MANAGER'].includes(i.role));
  const skpPersonnel = canManageSkp
    ? inspectors
    : inspectors.filter(
        (i) => !['PIMPINAN', 'MANAGER'].includes(i.role) || (i.competencies || []).length > 0
      );

  const tabs = [
    { key: 'agenda', label: 'Agenda & Penugasan', icon: CalendarCheck },
    ...(canManageSkp ? [{ key: 'skp', label: 'Lisensi & SKP Ahli K3', icon: Certificate }] : [])
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title={
          isMarketing
            ? 'Kalender Jadwal Inspeksi'
            : isScheduleMonitor
              ? 'Monitoring Jadwal & Penugasan K3'
              : 'Jadwal & Penugasan K3'
        }
        subtitle={
          isMarketing
            ? 'Pilih jadwal pada kalender untuk melihat unit, aktivitas, Inspector, dan riwayat Booking.'
            : isScheduleMonitor
            ? 'Pantau agenda lapangan dan tim Inspector. Penjadwalan per unit Booking dikelola Marketing.'
            : 'Pantau agenda lapangan multi-inspector serta kelola lisensi & SKP Ahli K3 pengesah LHPP.'
        }
      />

      {/* Tab Navigasi Halaman */}
      <div className="border-b border-black/[0.08] dark:border-white/[0.08] flex items-center gap-1 overflow-x-auto">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-[13px] font-semibold whitespace-nowrap border-b-2 -mb-px transition-colors cursor-pointer ${
                isActive
                  ? 'border-[#C81E1E] text-[#C81E1E] dark:text-rose-400'
                  : 'border-transparent text-[#6E6E73] dark:text-[#98989D] hover:text-[#1D1D1F] dark:hover:text-white'
              }`}
            >
              <Icon size={16} weight={isActive ? 'duotone' : 'regular'} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <LoadingState label="Memuat jadwal dan data lisensi Ahli K3..." />
      ) : error ? (
        <ErrorBanner message={error} onRetry={loadData} />
      ) : activeTab === 'skp' ? (
        <InspectorCompetencySection
          inspectors={skpPersonnel}
          canManage={canManageSkp}
          onOpenAddCompetency={openAddCompetency}
          onDeleteCompetency={handleDeleteCompetency}
          onPreviewCompetencyFile={handlePreviewCompetencyFile}
        />
      ) : (
        <div className="space-y-5">
          {agendaCachedAt && (
            <p role="status" className="text-xs text-slate-600 dark:text-slate-300">
              Jadwal tersimpan di perangkat, diperbarui {new Date(agendaCachedAt).toLocaleString('id-ID')}.
            </p>
          )}
          <ScheduleAgendaSection
            schedules={schedules}
            canManageSchedule={canManageSchedule}
            onOpenAssignInspectors={openAssignInspectors}
            initialViewMode={isMarketing ? 'calendar' : 'list'}
            onCalendarMonthChange={setCalendarMonth}
            onSelectSchedule={(schedule) => {
              const params = new URLSearchParams({ orderId: schedule.order_id });
              if (schedule.activityId) params.set('activityId', schedule.activityId);
              navigate(`/app/orders?${params.toString()}`);
            }}
          />
        </div>
      )}

      {canManageSkp && (
        <AddCompetencyModal
          open={compModalOpen}
          onClose={() => setCompModalOpen(false)}
          selectedInspector={selectedInspector}
          compForm={compForm}
          setCompForm={setCompForm}
          categories={categories}
          submitting={submitting}
          onSubmit={handleAddCompetency}
        />
      )}

      {/* Modal Atur Multi-Inspector per Jadwal / PO */}
      <Modal
        open={Boolean(assignSchedule)}
        onClose={assignSaving ? undefined : () => setAssignSchedule(null)}
        title={
          assignSchedule
            ? `Atur Tim Inspector · ${assignSchedule.order_no}`
            : 'Atur Tim Inspector'
        }
        subtitle="Pilih satu atau beberapa Inspector untuk mengerjakan jadwal ini. Penugasan lapangan tidak wajib SKP AK3 Spesialis."
        size="md"
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={assignSaving}
              onClick={() => setAssignSchedule(null)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              form="assign-multi-inspector-form"
              variant="primary"
              size="sm"
              loading={assignSaving}
              disabled={selectedInspectorIds.length === 0}
            >
              Simpan ({selectedInspectorIds.length} Petugas)
            </Button>
          </div>
        }
      >
        <form id="assign-multi-inspector-form" onSubmit={handleSaveMultiInspectors} className="space-y-3">
          <div className="max-h-72 overflow-y-auto rounded-xl border border-black/[0.08] dark:border-white/[0.10] divide-y divide-black/[0.06] dark:divide-white/[0.07]">
            {fieldInspectors.map((insp) => {
              const checked = selectedInspectorIds.includes(insp.id);
              const validCodes = (insp.competencies || [])
                .filter((c) => c.isValid)
                .map((c) => c.categoryCode)
                .join(', ');
              return (
                <label
                  key={insp.id}
                  className="flex items-start gap-3 p-3 text-xs cursor-pointer hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => {
                      setSelectedInspectorIds((prev) =>
                        checked ? prev.filter((id) => id !== insp.id) : [...prev, insp.id]
                      );
                    }}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#C81E1E] focus:ring-[#C81E1E]"
                  />
                  <div className="min-w-0">
                    <div className="font-bold text-[#1D1D1F] dark:text-[#F5F5F7]">
                      {insp.fullName}
                    </div>
                    <div className="text-[11px] text-[#6E6E73] dark:text-[#98989D]">
                      {validCodes ? `Sertifikat AK3 Aktif: ${validCodes}` : 'Inspector Lapangan (tanpa SKP AK3)'}
                    </div>
                  </div>
                </label>
              );
            })}
          </div>
        </form>
      </Modal>
    </div>
  );
}
