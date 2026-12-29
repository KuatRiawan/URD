import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { CalendarCheck, Certificate } from '@phosphor-icons/react';
import { useAuth } from '../../app/providers/AuthProvider.jsx';
import { ErrorBanner, LoadingState } from '../../components/feedback/StateViews.jsx';
import { useConfirm, useToast } from '../../components/ui/FeedbackProvider.jsx';
import { PageHeader } from '../../components/ui/PageHeader.jsx';
import { api } from '../../lib/api/axios.js';
import { isConnectionFailure } from '../../lib/utils/offline-sync.js';
import { loadAgenda, mergeSchedules, readInspectorSchedule, refreshInspectorSchedule } from '../../lib/utils/inspector-schedule-cache.js';
import { useAutoSync } from '../../lib/hooks/useAutoSync.js';
import { ScheduleAgendaSection } from './components/ScheduleAgendaSection.jsx';
import { ScheduleAgendaBoard } from './components/ScheduleAgendaBoard.jsx';
import { ScheduleActivityDetailModal } from './components/ScheduleActivityDetailModal.jsx';
import { BatchScheduleModal } from './components/BatchScheduleModal.jsx';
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
  const canBatchSchedule = ['MARKETING', 'ADMIN_SISTEM'].includes(user?.role);
  const isScheduleMonitor = ['ADMIN_KANTOR', 'PIMPINAN', 'MANAGER'].includes(user?.role);
  const activeTab =
    canManageSkp && (searchParams.get('tab') || '').toLowerCase() === 'skp' ? 'skp' : 'agenda';

  const [schedules, setSchedules] = useState([]);
  const [boardItems, setBoardItems] = useState([]);
  const [boardSummary, setBoardSummary] = useState(null);
  const [inspectors, setInspectors] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [agendaCachedAt, setAgendaCachedAt] = useState(null);
  const [feedback, setFeedback] = useState('');

  // Modal Penjadwalan Massal dari Papan Agenda
  const [batchModal, setBatchModal] = useState({
    open: false,
    order: null,
    units: [],
    activities: [],
    initialObjectIds: [],
    initialValues: null
  });
  const [batchLoadingKey, setBatchLoadingKey] = useState('');
  const [selectedSchedule, setSelectedSchedule] = useState(null);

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
        const [boardRes, activityRes, inspRes] = await Promise.all([
          api.get('/schedules/board'),
          api.get('/schedules/activities'),
          api.get('/inspectors').catch(() => ({ data: { items: [] } }))
        ]);
        setBoardItems(boardRes.data?.items || []);
        setBoardSummary(boardRes.data?.summary || null);
        setSchedules(mergeSchedules([], activityRes.data?.items || []));
        setInspectors(inspRes.data?.items || []);
        setCategories([]);
        return;
      }

      const [boardRes, schedRes, inspRes, catRes] = await Promise.all([
        api.get('/schedules/board'),
        loadAgenda(api),
        api.get('/inspectors', { params: { includeManagers: 1 } }),
        api.get('/objects/categories').catch(() => ({ data: { categories: [] } }))
      ]);
      setBoardItems(boardRes.data?.items || []);
      setBoardSummary(boardRes.data?.summary || null);
      setSchedules(schedRes);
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
  }, [activeTab, isInspector, isMarketing, user?.id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useAutoSync(() => loadData(true));

  const setActiveTab = (nextTab) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (nextTab === 'agenda') {
          next.delete('tab');
        } else {
          next.set('tab', nextTab);
          next.delete('status');
        }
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
    const previewWindow = window.open('', '_blank');
    try {
      const res = await api.get(
        `/inspectors/${inspectorId}/competencies/${compId}/files/${fileType}`,
        { responseType: 'blob' }
      );
      const blob = new Blob([res.data], { type: res.headers['content-type'] || 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      if (previewWindow) {
        try { previewWindow.opener = null; } catch { /* ignore */ }
        previewWindow.location.href = url;
      } else {
        const link = document.createElement('a');
        link.href = url;
        link.download = fileName || `${fileType}.pdf`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        toast('Pop-up diblokir browser. Berkas diunduh sebagai gantinya.', 'info');
      }
      setTimeout(() => window.URL.revokeObjectURL(url), 60000);
    } catch (err) {
      try { previewWindow?.close(); } catch { /* ignore */ }
      toast(
        err.response?.data?.error?.message || 'Gagal membuka berkas kompetensi.',
        'error'
      );
    }
  };

  const skpPersonnel = canManageSkp
    ? inspectors
    : inspectors.filter(
        (i) => !['PIMPINAN', 'MANAGER'].includes(i.role) || (i.competencies || []).length > 0
      );

  const tabs = [
    { key: 'agenda', label: 'Agenda & Penugasan', icon: CalendarCheck },
    ...(canManageSkp ? [{ key: 'skp', label: 'Lisensi & SKP Ahli K3', icon: Certificate }] : [])
  ];

  const openBatchFromBoardRow = async (row) => {
    if (!canBatchSchedule || !row?.orderId) return;
    setBatchLoadingKey(row.groupKey);
    try {
      const res = await api.get(`/orders/${row.orderId}`);
      setBatchModal({
        open: true,
        order: res.data?.order || { id: row.orderId, order_no: row.orderNo, po_number: row.poNumber, client_name: row.clientName },
        units: res.data?.objects || [],
        activities: res.data?.activities || [],
        initialObjectIds: row.objectIds || [],
        initialValues: {
          plannedDate: row.plannedDate || '',
          plannedEndDate: row.plannedEndDate || '',
          plannedStartTime: row.plannedStartTime || '',
          confirmationStatus: row.confirmationStatus === 'TENTATIF' ? 'TENTATIF' : 'CONFIRMED',
          inspectorIds: (row.inspectors || []).map((m) => m.id).filter(Boolean),
          notes: row.notes || ''
        }
      });
    } catch (err) {
      toast(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Gagal memuat detail unit Booking untuk penjadwalan.',
        'error'
      );
    } finally {
      setBatchLoadingKey('');
    }
  };

  const openBatchFromSchedule = async (schedule) => {
    if (!canBatchSchedule || !schedule?.order_id) return;
    const matchedRow = boardItems.find(
      (row) =>
        row.orderId === schedule.order_id &&
        ((schedule.object_id && row.objectIds?.includes(schedule.object_id)) ||
          (schedule.activityId && row.activityIds?.includes(schedule.activityId)))
    );
    const fallbackInspectors = Array.isArray(schedule.assignments) && schedule.assignments.length > 0
      ? schedule.assignments
          .filter((a) => !['DIBATALKAN', 'DITOLAK'].includes(a.status))
          .map((a) => ({ id: a.inspectorId || a.id, fullName: a.fullName || a.full_name }))
      : Array.isArray(schedule.team_inspectors)
        ? schedule.team_inspectors.map((m) => ({ id: m.inspectorId || m.id, fullName: m.fullName || m.full_name }))
        : [];
    const targetRow = matchedRow || {
      groupKey: String(schedule.activityId || schedule.id || schedule.order_id),
      orderId: schedule.order_id,
      orderNo: schedule.order_no,
      poNumber: schedule.po_number,
      clientName: schedule.client_name,
      objectIds: Array.isArray(schedule.objectIds) && schedule.objectIds.length > 0
        ? schedule.objectIds
        : schedule.object_id
          ? [schedule.object_id]
          : [],
      plannedDate: schedule.planned_date || '',
      plannedEndDate: schedule.planned_end_date || '',
      plannedStartTime: schedule.planned_start_time ? String(schedule.planned_start_time).slice(0, 5) : '',
      confirmationStatus: schedule.confirmation_status === 'TENTATIF' ? 'TENTATIF' : 'CONFIRMED',
      inspectors: fallbackInspectors,
      notes: schedule.notes || ''
    };
    setSelectedSchedule(null);
    await openBatchFromBoardRow(targetRow);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={
          isMarketing
            ? 'Papan Agenda & Jadwal Inspeksi'
            : isScheduleMonitor
              ? 'Pemantauan Jadwal & Penugasan K3'
              : 'Jadwal & Penugasan K3'
        }
        subtitle={
          isMarketing
            ? 'Atur tanggal multi-hari dan tim Inspector untuk banyak unit sekaligus per kunjungan PO.'
            : isScheduleMonitor
            ? 'Pantau agenda lapangan dan tim Inspector. Penjadwalan per unit Booking dikelola Marketing.'
            : isInspector ? 'Lihat penugasan per unit. Buka Tugas Saya untuk mulai memeriksa.' : 'Pantau jadwal dan kelola lisensi Ahli K3.'
        }
      />

      {/* Tab Navigasi Halaman */}
      {tabs.length > 1 && <div className="lg:hidden border-b border-black/[0.08] dark:border-white/[0.08] flex items-center gap-1 overflow-x-auto">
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
      </div>}

      {loading ? (
        <LoadingState label="Memuat jadwal..." />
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
          {isInspector ? (
            <ScheduleAgendaSection
              schedules={schedules}
              personal={true}
              initialViewMode="list"
              onSelectSchedule={(schedule) => setSelectedSchedule(schedule)}
            />
          ) : (
            <ScheduleAgendaBoard
              boardItems={boardItems}
              boardSummary={boardSummary}
              schedules={schedules}
              canBatchSchedule={canBatchSchedule}
              loadingRowKey={batchLoadingKey}
              onEditRow={openBatchFromBoardRow}
              onOpenOrder={(orderId) => navigate(`/app/orders?orderId=${orderId}`)}
              onSelectSchedule={(schedule) => setSelectedSchedule(schedule)}
            />
          )}
        </div>
      )}

      <ScheduleActivityDetailModal
        schedule={selectedSchedule}
        onClose={() => setSelectedSchedule(null)}
        canEdit={canBatchSchedule}
        onEdit={openBatchFromSchedule}
      />

      {canBatchSchedule && (
        <BatchScheduleModal
          open={batchModal.open}
          onClose={() => setBatchModal((prev) => ({ ...prev, open: false }))}
          order={batchModal.order}
          units={batchModal.units}
          activities={batchModal.activities}
          inspectors={inspectors}
          initialObjectIds={batchModal.initialObjectIds}
          initialValues={batchModal.initialValues}
          existingBoardRows={boardItems}
          onSaved={() => loadData(true)}
        />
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
    </div>
  );
}
