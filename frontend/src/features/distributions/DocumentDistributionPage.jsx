import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ArrowRight, ShareNetwork } from '@phosphor-icons/react';
import { useAuth } from '../../app/providers/AuthProvider.jsx';
import { useToast } from '../../components/ui/FeedbackProvider.jsx';
import { EmptyState, ErrorBanner, LoadingState } from '../../components/feedback/StateViews.jsx';
import { PageHeader } from '../../components/ui/PageHeader.jsx';
import { InfoHintButton } from '../../components/ui/InfoHintButton.jsx';
import { api } from '../../lib/api/axios.js';
import { useAutoSync } from '../../lib/hooks/useAutoSync.js';
import { DISTRIBUTION_STATUS_LABELS } from '../../lib/utils/format.js';
import { DistributionFilterBar } from './components/DistributionFilterBar.jsx';
import { DistributionTable } from './components/DistributionTable.jsx';
import { UpdateDistributionModal } from './components/UpdateDistributionModal.jsx';
import { PdfPreviewModal } from '../inspections/components/PdfPreviewModal.jsx';

function todayWibDateKey() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
}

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

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [targetFilter, setTargetFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState(urlStatus);

  useEffect(() => {
    setStatusFilter(urlStatus);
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
  const [dispatchMedia, setDispatchMedia] = useState('KURIR_FISIK');
  const [dispatchDate, setDispatchDate] = useState('');
  const [reason, setReason] = useState('');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [dispatchNotes, setDispatchNotes] = useState('');
  const [applyToSiblings, setApplyToSiblings] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const submitInFlightRef = useRef(false);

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

  // BAST PDF Preview Modal
  const [bastPreviewOpen, setBastPreviewOpen] = useState(false);
  const [bastPreviewUrl, setBastPreviewUrl] = useState(null);
  const [bastPreviewTitle, setBastPreviewTitle] = useState('');
  const [bastPreviewFilename, setBastPreviewFilename] = useState('');

  const loadData = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError('');

      const [listRes, summaryRes] = await Promise.all([
        api.get('/distributions', {
          params: {
            q: searchQuery || undefined,
            targetDestination: targetFilter || undefined,
            status: statusFilter || undefined,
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
  }, [searchQuery, targetFilter, statusFilter, objectIdFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useAutoSync(() => loadData(true));

  const openUpdateModal = (item) => {
    setSelectedItem(item);
    setModalError('');
    setReason('');
    setDispatchDate(
      item.dispatched_at ? String(item.dispatched_at).slice(0, 10) : todayWibDateKey()
    );
    setUpdateStatus(item.status === 'DIKIRIM' ? 'DITERIMA' : 'DIKIRIM');
    setDispatchMedia(item.dispatch_media || 'KURIR_FISIK');
    setTrackingNumber(item.tracking_reference || item.tracking_number || '');
    setDispatchNotes(item.notes || '');
    setApplyToSiblings(true);
    setModalOpen(true);
  };

  const handlePreviewBast = async (orderId, refName) => {
    try {
      const res = await api.get(`/distributions/orders/${orderId}/bast/pdf`, {
        responseType: 'blob'
      });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const filename = `BAST-${(refName || 'Booking').replace(/[/\s]/g, '-')}.pdf`;
      setBastPreviewUrl(url);
      setBastPreviewTitle(`Pratinjau BAST: ${refName || 'Booking'}`);
      setBastPreviewFilename(filename);
      setBastPreviewOpen(true);
    } catch (err) {
      setError(err?.response?.data?.error?.message || 'Gagal memuat pratinjau BAST PDF.');
    }
  };

  const closeBastPreview = () => {
    if (bastPreviewUrl) window.URL.revokeObjectURL(bastPreviewUrl);
    setBastPreviewUrl(null);
    setBastPreviewOpen(false);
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

  return (
    <div className="space-y-6">
      <PageHeader
        title={isReadOnly ? 'Monitoring Distribusi Dokumen K3' : 'Distribusi Dokumen K3'}
        subtitle="Pelacakan pengiriman BAP dan LHPP ke klien serta Disnaker."
        actions={
          canManageDistribution ? (
            <div className="ml-auto sm:ml-0">
              <InfoHintButton
                title="Panduan Distribusi & Suket"
                label="Panduan Distribusi Dokumen"
                items={[
                  'Catat pengiriman dokumen (BAP/LHPP) beserta media dan nomor resi/bukti.',
                  'Konfirmasi status Diterima setelah dokumen diterima klien atau Disnaker.',
                  'Untuk LHPP ke Disnaker yang sudah dikirim, lanjutkan pencatatan di Registri Suket.'
                ]}
                footer={
                  <Link
                    to="/app/suket?view=register"
                    className="inline-flex items-center gap-1 font-semibold text-[#C81E1E] dark:text-rose-400 hover:underline"
                  >
                    <span>Buka Suket Belum Dicatat</span>
                    <ArrowRight size={13} weight="bold" />
                  </Link>
                }
              />
            </div>
          ) : null
        }
      />

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Ringkasan status distribusi">
        {[
          { value: '', label: 'Semua', count: summary.total_records || 0 },
          { value: 'SIAP_DIKIRIM', label: 'Siap Dikirim', count: summary.ready_to_dispatch || 0, tone: 'amber' },
          { value: 'DIKIRIM', label: 'Dalam Pengiriman', count: summary.dispatched || 0, tone: 'blue' },
          { value: 'DITERIMA', label: 'Telah Diterima', count: summary.received || 0, tone: 'emerald' }
        ].map((tab) => {
          const active = statusFilter === tab.value;
          return (
            <button
              key={tab.value || 'ALL'}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => handleStatusChange(tab.value)}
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

      {loading ? (
        <LoadingState message="Memuat daftar distribusi dokumen..." />
      ) : error ? (
        <ErrorBanner message={error} onRetry={() => loadData(true)} />
      ) : distributions.length === 0 ? (
        <EmptyState
          icon={ShareNetwork}
          title="Belum Ada Dokumen Siap Kirim"
          description="Dokumen BAP dan LHPP yang telah difinalisasi akan otomatis masuk ke dalam antrean distribusi resmi ini."
        />
      ) : (
        <DistributionTable
          distributions={distributions}
          highlightObjectId={objectIdFilter}
          canManageDistribution={canManageDistribution}
          onOpenUpdateModal={openUpdateModal}
          onPreviewBast={handlePreviewBast}
          onDownloadBast={handleDownloadBast}
        />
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

      <PdfPreviewModal
        open={bastPreviewOpen}
        onClose={closeBastPreview}
        pdfUrl={bastPreviewUrl}
        title={bastPreviewTitle}
        filename={bastPreviewFilename}
      />
    </div>
  );
}
