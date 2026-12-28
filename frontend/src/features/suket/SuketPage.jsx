import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import {
  MagnifyingGlass,
  Plus,
  Printer
} from '@phosphor-icons/react';
import { useAuth } from '../../app/providers/AuthProvider.jsx';
import { useToast } from '../../components/ui/FeedbackProvider.jsx';
import { EmptyState, ErrorBanner, LoadingState, PaginationBar } from '../../components/feedback/StateViews.jsx';
import { PageHeader } from '../../components/ui/PageHeader.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { InfoHintButton } from '../../components/ui/InfoHintButton.jsx';
import { api } from '../../lib/api/axios.js';
import { SUKET_STATUS_LABELS } from '../../lib/utils/format.js';
import { SuketTable } from './components/SuketTable.jsx';
import { CreateSuketModal } from './components/CreateSuketModal.jsx';
import { SuketDetailModal } from './components/SuketDetailModal.jsx';
import { CertificateMonitoringView } from './components/CertificateMonitoringView.jsx';
import { RecordSuketModal } from '../distributions/components/RecordSuketModal.jsx';
import { PdfPreviewModal } from '../inspections/components/PdfPreviewModal.jsx';
import { DocxPreviewModal } from '../inspections/components/DocxPreviewModal.jsx';

function todayWibDateKey() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
}

const INITIAL_CREATE_FORM = {
  objectId: '',
  lhppId: '',
  applicationNo: '',
  suketNo: '',
  status: 'BERKAS_DISIAPKAN',
  submittedDate: '',
  issuedDate: '',
  validUntil: '',
  issuer: 'Disnakertrans Provinsi DKI Jakarta',
  statusNotes: '',
  requirementNotes: ''
};

export function SuketPage({ defaultView = 'list' }) {
  const { user } = useAuth();
  const toast = useToast();
  const canManage = ['ADMIN_SISTEM', 'ADMIN_KANTOR'].includes(user?.role);
  const isPimpinan = ['PIMPINAN', 'MANAGER'].includes(user?.role);
  const isMarketing = user?.role === 'MARKETING';
  const isInspector = ['AHLI_K3', 'INSPECTOR'].includes(user?.role);
  const restrictToMonitoring = isMarketing || isInspector;

  const [items, setItems] = useState([]);
  const [objects, setObjects] = useState([]);
  const [lhppList, setLhppList] = useState([]);
  const [pendingRegistrations, setPendingRegistrations] = useState([]);
  const [pendingLoading, setPendingLoading] = useState(false);
  const [pendingError, setPendingError] = useState('');
  const [pendingRefreshKey, setPendingRefreshKey] = useState(0);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    if (feedback) {
      toast(feedback, 'success');
      setFeedback('');
    }
  }, [feedback, toast]);
  const [searchParams, setSearchParams] = useSearchParams();
  const urlStatus = searchParams.get('status') || '';
  const urlView = (searchParams.get('view') || '').toLowerCase();
  const activeView = restrictToMonitoring
    ? 'monitoring'
    : urlView === 'monitoring' || urlView === 'list' || (urlView === 'register' && canManage)
      ? urlView
      : defaultView === 'register' && !canManage
        ? 'list'
        : defaultView;
  const [monitoringRefreshKey, setMonitoringRefreshKey] = useState(0);
  const [modalError, setModalError] = useState('');
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState(urlStatus);

  const setActiveView = (nextView) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set('view', nextView);
        return next;
      },
      { replace: true }
    );
  };

  useEffect(() => {
    setStatusFilter(urlStatus);
    setPage(1);
  }, [urlStatus]);

  const handleStatusChange = (nextStatus) => {
    setStatusFilter(nextStatus);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (nextStatus) next.set('status', nextStatus);
        else next.delete('status');
        return next;
      },
      { replace: true }
    );
  };

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState(INITIAL_CREATE_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [issuedTarget, setIssuedTarget] = useState(null);
  const [issuedModalOpen, setIssuedModalOpen] = useState(false);
  const [issuedError, setIssuedError] = useState('');
  const [issuedSubmitting, setIssuedSubmitting] = useState(false);
  const issuedInFlightRef = useRef(false);

  const [pdfPreview, setPdfPreview] = useState({ open: false, url: null, title: '', filename: '' });
  const [docxPreview, setDocxPreview] = useState({ open: false, blob: null, title: '', filename: '' });

  const [detailData, setDetailData] = useState(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [editForm, setEditForm] = useState({
    applicationNo: '',
    suketNo: '',
    status: 'TERBIT',
    submittedDate: '',
    issuedDate: '',
    validUntil: '',
    receivedDate: '',
    distributedDate: '',
    distributionStatus: 'BELUM_DIKIRIM',
    issuer: '',
    statusNotes: '',
    requirementNotes: ''
  });
  const [followupForm, setFollowupForm] = useState({
    status: 'SUDAH_DIHUBUNGI',
    contactPic: '',
    note: ''
  });

  const listRequest = useRef(0);
  const loadData = useCallback(async () => {
    const request = ++listRequest.current;
    if (restrictToMonitoring || activeView === 'monitoring') {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [suketRes, objRes, lhppRes] = await Promise.all([
        api.get('/suket', {
          params: {
            q: q || undefined,
            status: statusFilter || undefined,
            page, limit: 20
          }
        }),
        api.get('/objects', { params: { limit: 100 } }).catch(() => ({ data: { items: [] } })),
        api.get('/lhpp', { params: { limit: 100 } }).catch(() => ({ data: { items: [] } }))
      ]);
      if (request !== listRequest.current) return;
      setItems(suketRes.data?.items || []);
      setTotal(Number(suketRes.data?.total || 0));
      setObjects(objRes.data?.items || []);
      setLhppList(lhppRes.data?.items || []);
    } catch (err) {
      if (request !== listRequest.current) return;
      setError(err.response?.data?.message || 'Gagal memuat registri Surat Keterangan (Suket) K3.');
    } finally {
      if (request === listRequest.current) setLoading(false);
    }
  }, [q, statusFilter, restrictToMonitoring, activeView, page]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Pintasan 1-klik dari detail LHPP: buka otomatis modal registrasi Suket dengan objek & LHPP sudah terisi
  useEffect(() => {
    if (!canManage || loading) return;
    if (searchParams.get('action') !== 'create') return;
    const preObjectId = searchParams.get('objectId') || '';
    const preLhppId = searchParams.get('lhppId') || '';
    setCreateForm((prev) => ({
      ...INITIAL_CREATE_FORM,
      ...prev,
      objectId: preObjectId || prev.objectId,
      lhppId: preLhppId || prev.lhppId,
      status: 'DIAJUKAN',
      submittedDate: new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta' }).format(new Date())
    }));
    setCreateOpen(true);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('action');
        next.delete('objectId');
        next.delete('lhppId');
        return next;
      },
      { replace: true }
    );
  }, [canManage, loading, searchParams, setSearchParams]);

  useEffect(() => {
    if (!canManage || (activeView !== 'register' && activeView !== 'list')) return undefined;
    let active = true;
    if (activeView === 'register') setPendingLoading(true);
    setPendingError('');
    api
      .get('/dashboard/work-queue')
      .then((res) => {
        if (active) {
          setPendingRegistrations((res.data?.items || []).filter((item) => item.type === 'SUKET_RECORDING'));
        }
      })
      .catch((err) => {
        if (active && activeView === 'register') {
          setPendingError(err.response?.data?.error?.message || 'Gagal memuat unit yang belum dicatat Suket.');
        }
      })
      .finally(() => {
        if (active) setPendingLoading(false);
      });
    return () => {
      active = false;
    };
  }, [canManage, activeView, pendingRefreshKey]);

  const handleCreateSuket = async (e) => {
    e.preventDefault();
    if (!createForm.objectId) {
      setModalError('Pilih objek uji K3 terlebih dahulu.');
      return;
    }
    setSubmitting(true);
    setModalError('');
    try {
      await api.post('/suket', {
        objectId: createForm.objectId,
        lhppId: createForm.lhppId || null,
        applicationNo: createForm.applicationNo || null,
        suketNo: createForm.suketNo || null,
        status: createForm.status,
        submittedDate: createForm.submittedDate || null,
        issuedDate: createForm.issuedDate || null,
        validUntil: createForm.validUntil || null,
        issuer: createForm.issuer,
        statusNotes: createForm.statusNotes,
        requirementNotes: createForm.requirementNotes
      });
      setCreateOpen(false);
      setCreateForm(INITIAL_CREATE_FORM);
      setFeedback('Data pengajuan Suket K3 berhasil didaftarkan.');
      setPendingRefreshKey((k) => k + 1);
      setMonitoringRefreshKey((k) => k + 1);
      await loadData();
    } catch (err) {
      const msg = err.response?.data?.error?.message || err.response?.data?.message || 'Gagal menyimpan data Suket K3.';
      setModalError(msg);
      toast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const openDetail = async (id) => {
    setError('');
    setModalError('');
    try {
      const res = await api.get(`/suket/${id}`);
      const data = res.data;
      setDetailData(data);
      setEditForm({
        applicationNo: data.suket?.application_no || '',
        suketNo: data.suket?.suket_no || '',
        status: data.suket?.status || 'BERKAS_DISIAPKAN',
        submittedDate: data.suket?.submitted_date ? data.suket.submitted_date.slice(0, 10) : '',
        issuedDate: data.suket?.issued_date ? data.suket.issued_date.slice(0, 10) : '',
        validUntil: data.suket?.valid_until ? data.suket.valid_until.slice(0, 10) : '',
        receivedDate: data.suket?.received_date ? data.suket.received_date.slice(0, 10) : '',
        distributedDate: data.suket?.distributed_date ? data.suket.distributed_date.slice(0, 10) : '',
        distributionStatus: data.suket?.distribution_status || 'BELUM_DIKIRIM',
        issuer: data.suket?.issuer || 'Disnakertrans Provinsi DKI Jakarta',
        statusNotes: data.suket?.status_notes || '',
        requirementNotes: data.suket?.requirement_notes || ''
      });
      setFollowupForm({
        status: data.suket?.followup_status || 'SUDAH_DIHUBUNGI',
        contactPic: '',
        note: ''
      });
      setDetailOpen(true);
    } catch (err) {
      setError(err.response?.data?.message || 'Gagal memuat detail Suket K3.');
    }
  };

  const handleUpdateSuket = async (e) => {
    e.preventDefault();
    if (!detailData?.suket) return;
    setSubmitting(true);
    setModalError('');
    try {
      await api.patch(`/suket/${detailData.suket.id}`, {
        applicationNo: editForm.applicationNo || null,
        suketNo: editForm.suketNo || null,
        status: editForm.status,
        submittedDate: editForm.submittedDate || null,
        issuedDate: editForm.issuedDate || null,
        validUntil: editForm.validUntil || null,
        receivedDate: editForm.receivedDate || null,
        distributedDate: editForm.distributedDate || null,
        distributionStatus: editForm.distributionStatus || 'BELUM_DIKIRIM',
        issuer: editForm.issuer,
        statusNotes: editForm.statusNotes,
        requirementNotes: editForm.requirementNotes
      });
      setFeedback('Data Suket K3 berhasil diperbarui.');
      setMonitoringRefreshKey((k) => k + 1);
      await openDetail(detailData.suket.id);
      await loadData();
    } catch (err) {
      const msg = err.response?.data?.error?.message || err.response?.data?.message || 'Gagal memperbarui Suket K3.';
      setModalError(msg);
      toast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUploadScan = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !detailData?.suket) return;
    setSubmitting(true);
    setModalError('');
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('scan', file);
      await api.post(`/suket/${detailData.suket.id}/scan`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setFeedback('Berkas scan resmi Suket K3 berhasil diunggah.');
      await openDetail(detailData.suket.id);
      await loadData();
    } catch (err) {
      const msg = err.response?.data?.error?.message || err.response?.data?.message || 'Gagal mengunggah berkas scan Suket K3.';
      setModalError(msg);
      toast(msg, 'error');
    } finally {
      setSubmitting(false);
      e.target.value = '';
    }
  };

  const handlePrintLhpp = async ({ lhppId, lhppNo, objectName, sourceFileId, sourceFileMime, sourceFileName }) => {
    if (!lhppId) return;
    const isWordUpload =
      Boolean(sourceFileId) &&
      sourceFileMime &&
      !sourceFileMime.includes('pdf');
    try {
      if (isWordUpload) {
        const res = await api.get(`/lhpp/${lhppId}/uploaded-document`, { responseType: 'blob' });
        const blob = new Blob([res.data], {
          type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        });
        setDocxPreview({
          open: true,
          blob,
          title: `LHPP (Word): ${lhppNo || objectName || 'Dokumen'}`,
          filename: sourceFileName || `LHPP-${(lhppNo || 'Dokumen').replace(/[/\s]/g, '-')}.docx`
        });
        return;
      }
      const res = await api.get(`/lhpp/${lhppId}/pdf`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      setPdfPreview((prev) => {
        if (prev.url) window.URL.revokeObjectURL(prev.url);
        return {
          open: true,
          url,
          title: `LHPP: ${lhppNo || objectName || 'Dokumen'}`,
          filename: `LHPP-${(lhppNo || objectName || 'Dokumen').replace(/[/\s]/g, '-')}.pdf`
        };
      });
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Gagal membuka berkas LHPP untuk dicetak.');
    }
  };

  const handleOpenRecordIssued = (item) => {
    setIssuedTarget({
      id: item.id,
      client_name: item.client_name,
      object_name: item.object_name,
      serial_number: item.serial_number,
      po_number: item.po_number,
      order_no: item.order_no,
      lhppNo: item.lhpp_no,
      suket: {
        suket_no: item.suket_no,
        issued_date: item.issued_date ? String(item.issued_date).slice(0, 10) : '',
        valid_until: item.valid_until ? String(item.valid_until).slice(0, 10) : '',
        issuer: item.issuer
      }
    });
    setIssuedError('');
    setIssuedModalOpen(true);
  };

  const handleRecordIssuedSubmit = async ({ suketNo, issuedDate, validUntil, issuer, notes, scanFile }) => {
    if (!issuedTarget?.id || issuedSubmitting || issuedInFlightRef.current) return;
    issuedInFlightRef.current = true;
    setIssuedSubmitting(true);
    setIssuedError('');
    try {
      await api.patch(`/suket/${issuedTarget.id}`, {
        suketNo,
        status: 'TERBIT',
        issuedDate,
        validUntil,
        receivedDate: issuedDate,
        issuer,
        statusNotes: notes || `Suket terbit dicatat (${suketNo})`
      });
      if (scanFile) {
        const fd = new FormData();
        fd.append('file', scanFile);
        await api.post(`/suket/${issuedTarget.id}/scan`, fd, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
      }
      setIssuedModalOpen(false);
      setIssuedTarget(null);
      setFeedback(`Suket ${suketNo} terbit! Siap dikirim ke klien di menu Distribusi.`);
      setMonitoringRefreshKey((k) => k + 1);
      setPendingRefreshKey((k) => k + 1);
      await loadData();
    } catch (err) {
      const msg = err.response?.data?.error?.message || 'Gagal mencatat Suket terbit.';
      setIssuedError(msg);
      toast(msg, 'error');
    } finally {
      issuedInFlightRef.current = false;
      setIssuedSubmitting(false);
    }
  };

  const handleAddFollowup = async (e) => {
    e.preventDefault();
    if (!detailData?.suket) return;
    setSubmitting(true);
    setModalError('');
    try {
      await api.post(`/suket/${detailData.suket.id}/followups`, followupForm);
      setFollowupForm((prev) => ({ ...prev, contactPic: '', note: '' }));
      setFeedback('Log tindak lanjut perpanjangan Suket K3 berhasil dicatat.');
      await openDetail(detailData.suket.id);
      await loadData();
    } catch (err) {
      const msg = err.response?.data?.error?.message || err.response?.data?.message || 'Gagal mencatat tindak lanjut Suket K3.';
      setModalError(msg);
      toast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={
          activeView === 'register'
            ? 'Suket Belum Dicatat'
            : activeView === 'monitoring'
            ? 'Monitoring Pengajuan Sertifikat'
            : isPimpinan
              ? 'Monitoring Registri Suket K3'
              : 'Registri Suket K3'
        }
        subtitle={
          activeView === 'register'
            ? 'Pilih unit dengan LHPP yang lolos pengesahan untuk mencatat pengajuan ke Disnaker.'
            : activeView === 'monitoring'
            ? 'Pantau progres pengajuan sertifikat & Suket K3 dari Disnaker hingga penerimaan dan distribusi kepada klien.'
            : isPimpinan
              ? 'Pengawasan pengesahan Disnaker, penerbitan sertifikasi unit, dan kedaluwarsa Suket.'
              : 'Penerbitan Suket K3 di Disnaker dan pengawasan masa berlaku sertifikasi unit.'
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {!restrictToMonitoring && (
              <div className="md:hidden inline-flex rounded-[10px] border border-black/[0.10] dark:border-white/[0.12] bg-white dark:bg-[#151821] p-0.5 text-xs font-semibold">
                {canManage && (
                  <button
                    type="button"
                    onClick={() => setActiveView('register')}
                    className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                      activeView === 'register'
                        ? 'bg-[#C81E1E] text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                    }`}
                  >
                    Belum Dicatat
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setActiveView('list')}
                  className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                    activeView === 'list'
                      ? 'bg-[#C81E1E] text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                  }`}
                >
                  Registri Suket K3
                </button>
                <button
                  type="button"
                  onClick={() => setActiveView('monitoring')}
                  className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                    activeView === 'monitoring'
                      ? 'bg-[#C81E1E] text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                  }`}
                >
                  Monitoring Sertifikat
                </button>
              </div>
            )}
            {canManage && activeView !== 'register' && (
              <>
                <InfoHintButton
                  title="Panduan Registri Suket K3"
                  label="Panduan Registri Suket K3"
                  items={[
                    'Klik Daftarkan Pengajuan Suket lalu pilih unit dan LHPP yang sudah disahkan.',
                    'Perbarui status pengajuan selama proses di Disnaker.',
                    'Saat Suket terbit, input nomor Suket, masa berlaku, dan unggah berkas PDF.'
                  ]}
                />
                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  icon={Plus}
                  onClick={() => setCreateOpen(true)}
                >
                  Daftarkan Pengajuan Suket
                </Button>
              </>
            )}
          </div>
        }
      />

      {activeView === 'monitoring' ? (
        <CertificateMonitoringView canManage={canManage} key={monitoringRefreshKey} onOpenDetail={openDetail} />
      ) : activeView === 'register' ? (
        <section className="space-y-3" aria-label="Unit yang belum dicatat Suket">
          {pendingLoading ? (
            <LoadingState label="Memuat unit yang belum dicatat Suket..." />
          ) : pendingError ? (
            <ErrorBanner message={pendingError} onRetry={() => setPendingRefreshKey((key) => key + 1)} />
          ) : pendingRegistrations.length === 0 ? (
            <EmptyState
              title="Tidak ada Suket yang perlu dicatat"
              description="Semua LHPP yang lolos pengesahan sudah memiliki catatan pengajuan Suket."
            />
          ) : (
            pendingRegistrations.map((task) => {
              const isFocused = searchParams.get('lhppId') === task.lhppId;
              return (
                <article
                  key={task.id}
                  data-highlighted={isFocused ? 'true' : undefined}
                  className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border p-4 bg-white dark:bg-[#151821] ${
                    isFocused
                      ? 'border-[#C81E1E] ring-2 ring-[#C81E1E]/20 bg-rose-50/50 dark:bg-rose-950/20'
                      : 'border-black/[0.08] dark:border-white/[0.09]'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 dark:text-white">{task.title}</p>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{task.description}</p>
                    {task.lhppId && (
                      <p className="mt-1 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        LHPP: {task.lhppNo || task.lhppId}
                      </p>
                    )}
                  </div>
                  {canManage ? (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {task.lhppId && (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          icon={Printer}
                          onClick={() =>
                            handlePrintLhpp({
                              lhppId: task.lhppId,
                              lhppNo: task.lhppNo,
                              objectName: task.objectName || task.title,
                              sourceFileId: task.lhppSourceFileId,
                              sourceFileMime: task.lhppSourceFileMime,
                              sourceFileName: task.lhppSourceFileName
                            })
                          }
                        >
                          Print / Unduh LHPP
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        disabled={loading || pendingLoading}
                        onClick={() => {
                          setCreateForm({
                            ...INITIAL_CREATE_FORM,
                            objectId: task.objectId || '',
                            lhppId: task.lhppId || '',
                            status: 'DIAJUKAN',
                            submittedDate: todayWibDateKey()
                          });
                          setCreateOpen(true);
                        }}
                      >
                        Catat Suket
                      </Button>
                    </div>
                  ) : (
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      Menunggu pencatatan Admin
                    </span>
                  )}
                </article>
              );
            })
          )}
        </section>
      ) : (
        <>
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Tahap penerbitan Suket Disnaker">
        {canManage && (
          <button
            type="button"
            onClick={() => setActiveView('register')}
            className="min-h-9 px-3 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors cursor-pointer bg-amber-50 dark:bg-amber-950/40 border-amber-200/80 dark:border-amber-900/60 text-amber-800 dark:text-amber-300 hover:bg-amber-100"
          >
            <span>Siap Ajukan</span>
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums bg-amber-200/70 dark:bg-amber-900/60">
              {pendingRegistrations.length}
            </span>
          </button>
        )}
        {[
          { value: '', label: 'Semua' },
          { value: 'IN_PROGRESS', label: 'Proses Disnaker' },
          { value: 'TERBIT', label: 'Suket Terbit' },
          { value: 'EXPIRING_SOON', label: 'Segera Habis' }
        ].map((pill) => {
          const active = statusFilter === pill.value;
          return (
            <button
              key={pill.value || 'ALL'}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => handleStatusChange(pill.value)}
              className={`min-h-9 px-3 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
                active
                  ? 'bg-[#C81E1E] border-[#C81E1E] text-white shadow-xs'
                  : 'bg-white dark:bg-[#151821] border-black/[0.08] dark:border-white/[0.10] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.05]'
              }`}
            >
              {pill.label}
            </button>
          );
        })}
      </div>

      <div className="flex flex-col sm:flex-row gap-2.5 bg-white dark:bg-[#151821] p-3.5 rounded-2xl border border-black/[0.06] dark:border-white/[0.08] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div className="relative flex-1">
          <MagnifyingGlass
            size={16}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-[#86868B]"
          />
          <input
            type="search"
            value={q}
            onChange={(e) => { setPage(1); setQ(e.target.value); }}
            aria-label="Cari Suket" placeholder="Cari Suket, unit, atau klien"
            className="w-full h-9 pl-9 pr-3 text-xs rounded-[10px] border border-black/[0.10] dark:border-white/[0.12] bg-[#F5F5F7]/60 dark:bg-white/[0.04] text-[#1D1D1F] dark:text-[#F5F5F7] placeholder:text-[#86868B] focus:outline-none focus:bg-white dark:focus:bg-[#1C1F2B] focus:border-[#C81E1E] transition-colors"
          />
        </div>
        <select
          aria-label="Filter Status Suket"
          value={statusFilter}
          onChange={(e) => handleStatusChange(e.target.value)}
          className="h-9 px-3 text-xs rounded-[10px] border border-black/[0.10] dark:border-white/[0.12] bg-[#F5F5F7]/60 dark:bg-white/[0.04] text-[#1D1D1F] dark:text-[#F5F5F7] focus:outline-none focus:border-[#C81E1E] transition-colors cursor-pointer"
        >
          <option value="">Semua Status Pengajuan</option>
          <option value="IN_PROGRESS">Proses Disnaker</option>
          <option value="EXPIRING_SOON">Segera habis</option>
          {Object.entries(SUKET_STATUS_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <LoadingState label="Memuat registri Suket K3..." />
      ) : error ? (
        <ErrorBanner message={error} onRetry={loadData} />
      ) : items.length === 0 ? (
        <EmptyState
          title={q || statusFilter ? 'Tidak ada Suket yang sesuai' : 'Belum ada data Suket K3'}
          description={q || statusFilter ? 'Ubah pencarian atau status.' : 'Pengajuan dan penerbitan Suket K3 akan muncul di sini.'}
        />
      ) : (
        <SuketTable
          items={items}
          onOpenDetail={openDetail}
          canManage={canManage}
          onRecordIssued={handleOpenRecordIssued}
        />
      )}
      {!loading && !error && total > 20 && (
        <PaginationBar page={page} total={total} onPageChange={setPage} itemLabel="Suket" />
      )}
        </>
      )}

      <CreateSuketModal
        open={createOpen}
        onClose={() => {
          setModalError('');
          setCreateOpen(false);
        }}
        error={modalError}
        handleCreateSuket={handleCreateSuket}
        createForm={createForm}
        setCreateForm={setCreateForm}
        objects={objects}
        lhppList={lhppList}
        submitting={submitting}
      />

      <SuketDetailModal
        detailData={detailData}
        open={detailOpen}
        onClose={() => {
          setModalError('');
          setDetailOpen(false);
        }}
        error={modalError}
        canManage={canManage}
        editForm={editForm}
        setEditForm={setEditForm}
        handleUpdateSuket={handleUpdateSuket}
        handleUploadScan={handleUploadScan}
        submitting={submitting}
        followupForm={followupForm}
        setFollowupForm={setFollowupForm}
        handleAddFollowup={handleAddFollowup}
      />

      <RecordSuketModal
        open={issuedModalOpen}
        onClose={() => {
          setIssuedError('');
          setIssuedModalOpen(false);
        }}
        unit={issuedTarget}
        submitting={issuedSubmitting}
        error={issuedError}
        onSubmit={handleRecordIssuedSubmit}
        title="Catat Suket Terbit"
        submitLabel="Simpan Suket Terbit"
        helperText="Menyimpan Suket Terbit otomatis mengaktifkan Pengingat Perpanjangan, menandai pengiriman Dinas selesai, dan menyiapkan unit di menu Distribusi Klien."
      />

      <PdfPreviewModal
        open={pdfPreview.open}
        onClose={() => {
          if (pdfPreview.url) window.URL.revokeObjectURL(pdfPreview.url);
          setPdfPreview({ open: false, url: null, title: '', filename: '' });
        }}
        pdfUrl={pdfPreview.url}
        title={pdfPreview.title}
        filename={pdfPreview.filename}
      />

      <DocxPreviewModal
        open={docxPreview.open}
        onClose={() => setDocxPreview({ open: false, blob: null, title: '', filename: '' })}
        docxBlob={docxPreview.blob}
        title={docxPreview.title}
        filename={docxPreview.filename}
      />
    </div>
  );
}
