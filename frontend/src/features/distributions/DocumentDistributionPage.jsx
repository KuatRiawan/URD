import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ArrowRight, ListBullets, ShareNetwork, SquaresFour } from '@phosphor-icons/react';
import { useAuth } from '../../app/providers/AuthProvider.jsx';
import { useToast } from '../../components/ui/FeedbackProvider.jsx';
import { EmptyState, ErrorBanner, LoadingState, PaginationBar } from '../../components/feedback/StateViews.jsx';
import { PageHeader } from '../../components/ui/PageHeader.jsx';
import { InfoHintButton } from '../../components/ui/InfoHintButton.jsx';
import { api } from '../../lib/api/axios.js';
import { useAutoSync } from '../../lib/hooks/useAutoSync.js';
import { useClientPagination } from '../../lib/hooks/useClientPagination.js';
import { DISTRIBUTION_STATUS_LABELS } from '../../lib/utils/format.js';
import { DistributionFilterBar } from './components/DistributionFilterBar.jsx';
import { DistributionTable } from './components/DistributionTable.jsx';
import {
  DistributionWorkflowList,
  groupDistributionsByUnit
} from './components/DistributionWorkflowList.jsx';
import { UpdateDistributionModal } from './components/UpdateDistributionModal.jsx';
import { RecordSuketModal } from './components/RecordSuketModal.jsx';
import { PdfPreviewModal } from '../inspections/components/PdfPreviewModal.jsx';
import { DocxPreviewModal } from '../inspections/components/DocxPreviewModal.jsx';

function todayWibDateKey() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
}

const STATUS_TO_STAGE = {
  SIAP_DIKIRIM: 'READY_CLIENT',
  DIKIRIM: 'IN_TRANSIT',
  DITERIMA: 'COMPLETED'
};

export function DocumentDistributionPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const rawUrlStatus = searchParams.get('status');
  const urlStatus = rawUrlStatus === 'MENUNGGU_PENGIRIMAN' ? 'SIAP_DIKIRIM' : (rawUrlStatus || '');
  const objectIdFilter = searchParams.get('objectId') || '';

  const canManageDistribution = ['ADMIN_SISTEM', 'ADMIN_KANTOR'].includes(user?.role);
  const isReadOnly = ['PIMPINAN', 'MANAGER'].includes(user?.role);

  const [distributions, setDistributions] = useState([]);
  const [summary, setSummary] = useState({
    total_records: 0,
    ready_to_dispatch: 0,
    dispatched: 0,
    received: 0
  });
  const [loading, setLoading] = useState(true);
  const [, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    if (feedback) {
      toast(feedback, 'success');
      setFeedback('');
    }
  }, [feedback, toast]);

  // View Mode & Filters
  const [viewMode, setViewMode] = useState('workflow');
  const [stageFilter, setStageFilter] = useState(() => STATUS_TO_STAGE[urlStatus] || '');
  const [searchQuery, setSearchQuery] = useState('');
  const [targetFilter, setTargetFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState(urlStatus);

  useEffect(() => {
    setStatusFilter(urlStatus);
    if (urlStatus && STATUS_TO_STAGE[urlStatus]) {
      setStageFilter(STATUS_TO_STAGE[urlStatus]);
    } else if (!urlStatus) {
      setStageFilter('');
    }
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

  // Update Status Modal
  const [selectedItem, setSelectedItem] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalError, setModalError] = useState('');
  const [updateStatus, setUpdateStatus] = useState('DIKIRIM');
  const [dispatchMedia, setDispatchMedia] = useState('PORTAL');
  const [dispatchDate, setDispatchDate] = useState('');
  const [reason, setReason] = useState('');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [dispatchNotes, setDispatchNotes] = useState('');
  const [applyToSiblings, setApplyToSiblings] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const submitInFlightRef = useRef(false);

  // Verify / Edit Suket Validity Modal
  const [suketUnit, setSuketUnit] = useState(null);
  const [suketModalOpen, setSuketModalOpen] = useState(false);
  const [suketError, setSuketError] = useState('');
  const [suketSubmitting, setSuketSubmitting] = useState(false);
  const suketInFlightRef = useRef(false);

  const siblingItems = selectedItem
    ? distributions.filter(
        (item) =>
          item.id !== selectedItem.id &&
          item.order_id === selectedItem.order_id &&
          (item.target_destination || item.recipient_target) ===
            (selectedItem.target_destination || selectedItem.recipient_target) &&
          item.status === selectedItem.status
      )
    : [];

  // PDF Preview Modal (shared for BAST & LHPP PDF)
  const [pdfPreviewOpen, setPdfPreviewOpen] = useState(false);
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState(null);
  const [pdfPreviewTitle, setPdfPreviewTitle] = useState('');
  const [pdfPreviewFilename, setPdfPreviewFilename] = useState('');

  // DOCX Preview Modal (for uploaded Word LHPP)
  const [docxPreview, setDocxPreview] = useState({
    open: false,
    blob: null,
    title: '',
    filename: ''
  });

  const loadData = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError('');

      const [listRes, summaryRes] = await Promise.all([
        api.get('/distributions', {
          params: {
            limit: 100,
            q: searchQuery || undefined,
            targetDestination: viewMode === 'table' ? (targetFilter || undefined) : undefined,
            status: viewMode === 'table' ? (statusFilter || undefined) : undefined,
            objectId: objectIdFilter || undefined
          }
        }),
        api.get('/distributions/summary').catch(() => null)
      ]);

      setDistributions(listRes.data?.items || []);
      if (summaryRes?.data?.summary) {
        setSummary(summaryRes.data.summary);
      }
    } catch (err) {
      setError(err?.response?.data?.error?.message || 'Gagal memuat data distribusi dokumen.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [searchQuery, targetFilter, statusFilter, objectIdFilter, viewMode]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useAutoSync(() => loadData(true));

  const allUnits = useMemo(() => groupDistributionsByUnit(distributions), [distributions]);

  const stageCounts = useMemo(() => {
    const counts = {
      ALL: allUnits.length,
      READY_CLIENT: 0,
      IN_TRANSIT: 0,
      COMPLETED: 0,
      WAITING_SUKET: 0
    };
    for (const u of allUnits) {
      if (counts[u.stage] !== undefined) counts[u.stage] += 1;
    }
    return counts;
  }, [allUnits]);

  const visibleUnits = useMemo(() => {
    if (!stageFilter) return allUnits;
    return allUnits.filter((u) => u.stage === stageFilter);
  }, [allUnits, stageFilter]);

  const paginationResetKey = `${viewMode}|${stageFilter}|${statusFilter}|${targetFilter}|${searchQuery}|${objectIdFilter}`;
  const workflowPagination = useClientPagination(visibleUnits, 15, paginationResetKey);
  const tablePagination = useClientPagination(distributions, 15, paginationResetKey);

  const openUpdateModal = (item) => {
    const target = item.target_destination || item.recipient_target;
    setSelectedItem(item);
    setModalError('');
    setReason('');
    setDispatchDate(
      item.dispatched_at ? String(item.dispatched_at).slice(0, 10) : todayWibDateKey()
    );
    setUpdateStatus(item.status === 'DIKIRIM' ? 'DITERIMA' : 'DIKIRIM');
    setDispatchMedia(
      item.dispatch_media || (target === 'DISNAKER' ? 'LANGSUNG' : 'PORTAL')
    );
    setTrackingNumber(item.tracking_reference || item.tracking_number || '');
    setDispatchNotes(item.notes || '');
    setApplyToSiblings(true);
    setModalOpen(true);
  };

  const handleSendToClient = (unit) => {
    const primaryClientRow = unit.lhppClientRow || unit.bapClientRow;
    if (!primaryClientRow) return;
    openUpdateModal(primaryClientRow);
  };

  const handleOpenEditSuketValidity = (unit) => {
    setSuketUnit(unit);
    setSuketError('');
    setSuketModalOpen(true);
  };

  const handleEditSuketValiditySubmit = async ({ suketNo, issuedDate, validUntil, issuer, notes, scanFile }) => {
    const suketId = suketUnit?.suket?.id;
    if (!suketId || suketSubmitting || suketInFlightRef.current) return;
    suketInFlightRef.current = true;
    setSuketSubmitting(true);
    setSuketError('');
    try {
      await api.patch(`/suket/${suketId}`, {
        suketNo,
        status: 'TERBIT',
        issuedDate,
        validUntil,
        issuer,
        statusNotes: notes || undefined
      });
      if (scanFile) {
        const fd = new FormData();
        fd.append('file', scanFile);
        await api.post(`/suket/${suketId}/scan`, fd, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
      }
      setSuketModalOpen(false);
      setSuketUnit(null);
      setFeedback(`Masa berlaku Suket ${suketNo} berhasil diperbarui dan aktif di Pengingat Perpanjangan.`);
      loadData(true);
    } catch (err) {
      const msg = err?.response?.data?.error?.message || 'Gagal memperbarui masa berlaku Suket.';
      setSuketError(msg);
      toast(msg, 'error');
    } finally {
      suketInFlightRef.current = false;
      setSuketSubmitting(false);
    }
  };

  const handlePrintLhpp = async (unit) => {
    if (!unit?.lhppId) return;
    const isWordUpload =
      Boolean(unit.lhppSourceFileId) &&
      unit.lhppSourceFileMime &&
      !unit.lhppSourceFileMime.includes('pdf');
    try {
      if (isWordUpload) {
        const res = await api.get(`/lhpp/${unit.lhppId}/uploaded-document`, {
          responseType: 'blob'
        });
        const blob = new Blob([res.data], {
          type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        });
        setDocxPreview({
          open: true,
          blob,
          title: `LHPP (Word): ${unit.lhppNo || unit.object_name}`,
          filename: unit.lhppSourceFileName || `LHPP-${(unit.lhppNo || 'Dokumen').replace(/[/\s]/g, '-')}.docx`
        });
        return;
      }

      const res = await api.get(`/lhpp/${unit.lhppId}/pdf`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      setPdfPreviewUrl((prev) => {
        if (prev) window.URL.revokeObjectURL(prev);
        return url;
      });
      setPdfPreviewTitle(`LHPP: ${unit.lhppNo || unit.object_name}`);
      setPdfPreviewFilename(`LHPP-${(unit.lhppNo || unit.object_name || 'Dokumen').replace(/[/\s]/g, '-')}.pdf`);
      setPdfPreviewOpen(true);
    } catch (err) {
      setError(err?.response?.data?.error?.message || 'Gagal membuka berkas LHPP untuk dicetak.');
    }
  };

  const handlePreviewBast = async (orderId, refName) => {
    try {
      const res = await api.get(`/distributions/orders/${orderId}/bast/pdf`, {
        responseType: 'blob'
      });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const filename = `BAST-${(refName || 'Booking').replace(/[/\s]/g, '-')}.pdf`;
      setPdfPreviewUrl((prev) => {
        if (prev) window.URL.revokeObjectURL(prev);
        return url;
      });
      setPdfPreviewTitle(`Pratinjau BAST: ${refName || 'Booking'}`);
      setPdfPreviewFilename(filename);
      setPdfPreviewOpen(true);
    } catch (err) {
      setError(err?.response?.data?.error?.message || 'Gagal memuat pratinjau BAST PDF.');
    }
  };

  const closePdfPreview = () => {
    if (pdfPreviewUrl) window.URL.revokeObjectURL(pdfPreviewUrl);
    setPdfPreviewUrl(null);
    setPdfPreviewOpen(false);
  };

  const handleDownloadBast = async (orderId, refName) => {
    try {
      const res = await api.get(`/distributions/orders/${orderId}/bast/pdf?download=1`, {
        responseType: 'blob'
      });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `BAST-${(refName || 'Booking').replace(/[/\s]/g, '-')}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError(err?.response?.data?.error?.message || 'Gagal mengunduh berkas BAST PDF.');
    }
  };

  const handleUpdateSubmit = async (e) => {
    e.preventDefault();
    if (!selectedItem || submitting || submitInFlightRef.current) return;

    const cleanRef = trackingNumber.trim();
    const cleanNotes = dispatchNotes.trim();
    setModalError('');
    if (updateStatus === 'DITERIMA' && !cleanRef && !cleanNotes) {
      setModalError('Cantumkan nomor bukti serah terima / resi atau catatan penerima sebelum menandai dokumen DITERIMA.');
      return;
    }
    if (updateStatus === 'DIKIRIM' && dispatchMedia === 'KURIR_FISIK' && !cleanRef && !cleanNotes) {
      setModalError('Pengiriman via Kurir Fisik wajib mencantumkan nomor resi/AWB atau keterangan pengiriman.');
      return;
    }

    submitInFlightRef.current = true;
    const targets = applyToSiblings && siblingItems.length > 0
      ? [selectedItem, ...siblingItems]
      : [selectedItem];
    let updatedCount = 0;
    try {
      setSubmitting(true);
      const payload = {
        status: updateStatus,
        dispatchDate: ['DIKIRIM', 'DITERIMA'].includes(updateStatus) ? dispatchDate : undefined,
        reason: reason.trim() || undefined,
        dispatchMedia,
        trackingReference: cleanRef || undefined,
        notes: cleanNotes || undefined
      };
      for (const target of targets) {
        await api.patch(`/distributions/${target.id}/status`, payload);
        updatedCount += 1;
      }

      const statusLabel = DISTRIBUTION_STATUS_LABELS[updateStatus] || updateStatus;
      setFeedback(
        updatedCount > 1
          ? `${updatedCount} dokumen berhasil diperbarui menjadi ${statusLabel}.`
          : `Status distribusi dokumen berhasil diperbarui menjadi ${statusLabel}.`
      );
      setModalError('');
      setModalOpen(false);
      setSelectedItem(null);
      loadData(true);
    } catch (err) {
      const baseMsg = err?.response?.data?.error?.message || 'Gagal memperbarui status pengiriman.';
      const msg = updatedCount > 0
        ? `${updatedCount} dari ${targets.length} dokumen berhasil disimpan, sisanya gagal: ${baseMsg}`
        : baseMsg;
      setModalError(msg);
      toast(msg, 'error');
      if (updatedCount > 0) loadData(true);
    } finally {
      submitInFlightRef.current = false;
      setSubmitting(false);
    }
  };

  const tabs = viewMode === 'workflow'
    ? [
        { value: '', label: 'Semua', count: stageCounts.ALL },
        { value: 'READY_CLIENT', label: 'Siap Kirim Klien', count: stageCounts.READY_CLIENT, tone: 'amber' },
        { value: 'IN_TRANSIT', label: 'Dalam Pengiriman', count: stageCounts.IN_TRANSIT, tone: 'blue' },
        { value: 'COMPLETED', label: 'Diterima Klien', count: stageCounts.COMPLETED, tone: 'emerald' },
        { value: 'WAITING_SUKET', label: 'Tunggu Suket', count: stageCounts.WAITING_SUKET }
      ]
    : [
        { value: '', label: 'Semua', count: summary.total_records || 0 },
        { value: 'SIAP_DIKIRIM', label: 'Siap Dikirim', count: summary.ready_to_dispatch || 0, tone: 'amber' },
        { value: 'DIKIRIM', label: 'Dalam Pengiriman', count: summary.dispatched || 0, tone: 'blue' },
        { value: 'DITERIMA', label: 'Telah Diterima', count: summary.received || 0, tone: 'emerald' }
      ];

  return (
    <div className="space-y-5">
      <PageHeader
        title={isReadOnly ? 'Pemantauan Distribusi Dokumen K3' : 'Distribusi & BAST Klien'}
        subtitle="Pantau pengiriman Suket, LHPP, dan BAP ke klien beserta bukti serah terima (BAST)."
        actions={
          <div className="flex items-center gap-2 ml-auto sm:ml-0">
            <div className="inline-flex rounded-xl border border-black/[0.08] dark:border-white/[0.10] bg-white dark:bg-[#151821] p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('workflow')}
                aria-pressed={viewMode === 'workflow'}
                className={`min-h-8 px-2.5 rounded-[10px] text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                  viewMode === 'workflow'
                    ? 'bg-[#C81E1E] text-white'
                    : 'text-[#6E6E73] dark:text-[#98989D] hover:text-[#1D1D1F] dark:hover:text-white'
                }`}
              >
                <SquaresFour size={14} weight={viewMode === 'workflow' ? 'fill' : 'regular'} />
                <span>Alur Ringkas</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                aria-pressed={viewMode === 'table'}
                className={`min-h-8 px-2.5 rounded-[10px] text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                  viewMode === 'table'
                    ? 'bg-[#C81E1E] text-white'
                    : 'text-[#6E6E73] dark:text-[#98989D] hover:text-[#1D1D1F] dark:hover:text-white'
                }`}
              >
                <ListBullets size={14} weight={viewMode === 'table' ? 'bold' : 'regular'} />
                <span>Daftar Rinci</span>
              </button>
            </div>
            {canManageDistribution && (
              <InfoHintButton
                title="Alur Distribusi Klien"
                label="Panduan Distribusi Dokumen"
                items={[
                  'Penerbitan Suket ke Disnaker diproses terlebih dahulu di menu Suket Disnaker.',
                  'Setelah Suket terbit, paket unit otomatis siap dikirim di sini beserta masa berlaku pengingatnya.',
                  'Cek/ubah masa berlaku bila diperlukan, lalu klik Kirim ke Klien (LHPP + BAP sepaket dalam 1 simpan).'
                ]}
                footer={
                  <Link
                    to="/app/suket"
                    className="inline-flex items-center gap-1 font-semibold text-[#C81E1E] dark:text-rose-400 hover:underline"
                  >
                    <span>Buka Menu Suket Disnaker</span>
                    <ArrowRight size={13} weight="bold" />
                  </Link>
                }
              />
            )}
          </div>
        }
      />

      <div className="lg:hidden flex flex-wrap gap-2" role="tablist" aria-label="Tahap distribusi klien">
        {tabs.map((tab) => {
          const active = (viewMode === 'workflow' ? stageFilter : statusFilter) === tab.value;
          return (
            <button
              key={tab.value || 'ALL'}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                if (viewMode === 'workflow') setStageFilter(tab.value);
                else handleStatusChange(tab.value);
              }}
              className={`min-h-9 px-3 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
                active
                  ? 'bg-[#C81E1E] border-[#C81E1E] text-white shadow-xs'
                  : 'bg-white dark:bg-[#151821] border-black/[0.08] dark:border-white/[0.10] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.05]'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                  active
                    ? 'bg-white/20 text-white'
                    : tab.tone === 'amber'
                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                      : tab.tone === 'blue'
                        ? 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300'
                        : tab.tone === 'emerald'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {viewMode === 'table' ? (
        <DistributionFilterBar
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          targetFilter={targetFilter}
          setTargetFilter={setTargetFilter}
          statusFilter={statusFilter}
          setStatusFilter={handleStatusChange}
          onReset={() => {
            setSearchQuery('');
            setTargetFilter('');
            setStatusFilter('');
            setStageFilter('');
            setSearchParams(
              (prev) => {
                const next = new URLSearchParams(prev);
                next.delete('status');
                next.delete('objectId');
                return next;
              },
              { replace: true }
            );
          }}
        />
      ) : (
        <div className="bg-white dark:bg-[#151821] p-3 rounded-2xl border border-black/[0.06] dark:border-white/[0.08] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Cari unit distribusi"
            placeholder="Cari klien, unit, nomor Booking/PO, Suket, LHPP, atau resi..."
            className="w-full h-9 rounded-[10px] border border-black/[0.10] dark:border-white/[0.12] bg-[#F5F5F7]/60 dark:bg-white/[0.04] px-3 text-xs text-[#1D1D1F] dark:text-[#F5F5F7] placeholder:text-[#86868B] focus:outline-none focus:bg-white dark:focus:bg-[#1C1F2B] focus:border-[#C81E1E] transition-colors"
          />
        </div>
      )}

      {loading ? (
        <LoadingState message="Memuat daftar distribusi dokumen..." />
      ) : error ? (
        <ErrorBanner message={error} onRetry={() => loadData(true)} />
      ) : viewMode === 'workflow' ? (
        visibleUnits.length === 0 ? (
          <EmptyState
            icon={ShareNetwork}
            title="Tidak Ada Paket di Tahap Ini"
            description="Setelah Suket diterbitkan di menu Suket Disnaker, paket pengiriman klien akan muncul di sini."
          />
        ) : (
          <div className="space-y-3">
            <DistributionWorkflowList
              units={workflowPagination.paginatedItems}
              highlightObjectId={objectIdFilter}
              canManageDistribution={canManageDistribution}
              onPrintLhpp={handlePrintLhpp}
              onEditSuketValidity={handleOpenEditSuketValidity}
              onSendToClient={handleSendToClient}
              onPreviewBast={handlePreviewBast}
              onDownloadBast={handleDownloadBast}
            />
            <PaginationBar
              page={workflowPagination.page}
              limit={workflowPagination.limit}
              total={workflowPagination.total}
              onPageChange={workflowPagination.setPage}
              itemLabel="paket"
            />
          </div>
        )
      ) : distributions.length === 0 ? (
        <EmptyState
          icon={ShareNetwork}
          title="Belum Ada Dokumen Siap Kirim"
          description="Dokumen BAP dan LHPP yang telah difinalisasi akan otomatis masuk ke dalam antrean distribusi resmi ini."
        />
      ) : (
        <div className="space-y-3">
          <DistributionTable
            distributions={tablePagination.paginatedItems}
            highlightObjectId={objectIdFilter}
            canManageDistribution={canManageDistribution}
            onOpenUpdateModal={openUpdateModal}
            onPreviewBast={handlePreviewBast}
            onDownloadBast={handleDownloadBast}
          />
          <PaginationBar
            page={tablePagination.page}
            limit={tablePagination.limit}
            total={tablePagination.total}
            onPageChange={tablePagination.setPage}
            itemLabel="distribusi"
          />
        </div>
      )}

      <UpdateDistributionModal
        open={modalOpen}
        onClose={() => {
          setModalError('');
          setModalOpen(false);
        }}
        error={modalError}
        selectedItem={selectedItem}
        updateStatus={updateStatus}
        setUpdateStatus={setUpdateStatus}
        dispatchMedia={dispatchMedia}
        setDispatchMedia={setDispatchMedia}
        dispatchDate={dispatchDate}
        setDispatchDate={setDispatchDate}
        reason={reason}
        setReason={setReason}
        trackingNumber={trackingNumber}
        setTrackingNumber={setTrackingNumber}
        dispatchNotes={dispatchNotes}
        setDispatchNotes={setDispatchNotes}
        siblingItems={siblingItems}
        applyToSiblings={applyToSiblings}
        setApplyToSiblings={setApplyToSiblings}
        submitting={submitting}
        onSubmit={handleUpdateSubmit}
      />

      <RecordSuketModal
        open={suketModalOpen}
        onClose={() => {
          setSuketError('');
          setSuketModalOpen(false);
        }}
        unit={suketUnit}
        submitting={suketSubmitting}
        error={suketError}
        onSubmit={handleEditSuketValiditySubmit}
        title="Cek / Ubah Masa Berlaku Suket"
        submitLabel="Simpan Perubahan"
        helperText="Tanggal Berlaku Sampai digunakan otomatis oleh sistem Pengingat Perpanjangan (H-90, H-60, H-30, H-14, H-7)."
      />

      <PdfPreviewModal
        open={pdfPreviewOpen}
        onClose={closePdfPreview}
        pdfUrl={pdfPreviewUrl}
        title={pdfPreviewTitle}
        filename={pdfPreviewFilename}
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
