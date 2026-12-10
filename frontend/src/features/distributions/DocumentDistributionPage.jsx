import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ArrowClockwise, ArrowRight, ShareNetwork } from '@phosphor-icons/react';
import { useAuth } from '../../app/providers/AuthProvider.jsx';
import { useToast } from '../../components/ui/FeedbackProvider.jsx';
import { EmptyState, ErrorBanner, LoadingState } from '../../components/feedback/StateViews.jsx';
import { PageHeader } from '../../components/ui/PageHeader.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { api } from '../../lib/api/axios.js';
import { DISTRIBUTION_STATUS_LABELS } from '../../lib/utils/format.js';
import { DistributionFilterBar } from './components/DistributionFilterBar.jsx';
import { DistributionTable } from './components/DistributionTable.jsx';
import { UpdateDistributionModal } from './components/UpdateDistributionModal.jsx';
import { PdfPreviewModal } from '../inspections/components/PdfPreviewModal.jsx';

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
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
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
  const [updateStatus, setUpdateStatus] = useState('DIKIRIM');
  const [dispatchMedia, setDispatchMedia] = useState('KURIR_FISIK');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [dispatchNotes, setDispatchNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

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

      const listRes = await api.get('/distributions', {
        params: {
          q: searchQuery || undefined,
          targetDestination: targetFilter || undefined,
          status: statusFilter || undefined,
          objectId: objectIdFilter || undefined
        }
      });

      setDistributions(listRes.data?.items || []);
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

  const openUpdateModal = (item) => {
    setSelectedItem(item);
    setUpdateStatus(item.status === 'DIKIRIM' ? 'DITERIMA' : 'DIKIRIM');
    setDispatchMedia(item.dispatch_media || 'KURIR_FISIK');
    setTrackingNumber(item.tracking_reference || item.tracking_number || '');
    setDispatchNotes(item.notes || '');
    setModalOpen(true);
  };

  const handlePreviewBast = async (orderId, refName) => {
    try {
      const res = await api.get(`/distributions/orders/${orderId}/bast/pdf`, {
        responseType: 'blob'
      });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const filename = `BAST-${(refName || 'PO').replace(/[/\s]/g, '-')}.pdf`;
      setBastPreviewUrl(url);
      setBastPreviewTitle(`Pratinjau BAST: ${refName || 'PO'}`);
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
      link.setAttribute('download', `BAST-${(refName || 'PO').replace(/[/\s]/g, '-')}.pdf`);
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
    if (!selectedItem) return;

    const cleanRef = trackingNumber.trim();
    const cleanNotes = dispatchNotes.trim();
    if (updateStatus === 'DITERIMA' && !cleanRef && !cleanNotes) {
      setError('Cantumkan nomor bukti serah terima / resi atau catatan penerima sebelum menandai dokumen DITERIMA.');
      return;
    }
    if (updateStatus === 'DIKIRIM' && dispatchMedia === 'KURIR_FISIK' && !cleanRef && !cleanNotes) {
      setError('Pengiriman via Kurir Fisik wajib mencantumkan nomor resi/AWB atau keterangan pengiriman.');
      return;
    }

    try {
      setSubmitting(true);
      await api.patch(`/distributions/${selectedItem.id}/status`, {
        status: updateStatus,
        dispatchMedia,
        trackingReference: cleanRef || undefined,
        notes: cleanNotes || undefined
      });

      setFeedback(`Status distribusi dokumen berhasil diperbarui menjadi ${DISTRIBUTION_STATUS_LABELS[updateStatus] || updateStatus}.`);
      setModalOpen(false);
      setSelectedItem(null);
      loadData(true);
    } catch (err) {
      setError(err?.response?.data?.error?.message || 'Gagal memperbarui status pengiriman.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={isReadOnly ? 'Monitoring Distribusi Dokumen K3' : 'Distribusi Dokumen K3'}
        subtitle="Pelacakan pengiriman BAP ke klien serta berkas LHPP ke Disnaker."
        actions={
          <Button
            type="button"
            variant="secondary"
            size="md"
            icon={ArrowClockwise}
            loading={refreshing}
            disabled={refreshing}
            onClick={() => loadData(true)}
          >
            Perbarui Data
          </Button>
        }
      />

      {/* Panduan Alur Singkat Distribusi -> Registri Suket */}
      {canManageDistribution && (
        <div className="rounded-xl border border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-[#151821] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5 text-[#6E6E73] dark:text-[#98989D]">
            <span className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">Langkah distribusi:</span>
            <span>1. Catat pengiriman dan buktinya</span>
            <span>→</span>
            <span>2. Konfirmasi diterima dengan bukti</span>
            <span>→</span>
            <span>3. LHPP ke Disnaker berstatus dikirim: lanjut Catat Suket</span>
            <span className="text-slate-400">BAST tersedia pada baris distribusi BAP.</span>
          </div>
          <Link
            to="/app/suket?view=register"
            className="inline-flex items-center gap-1 font-semibold text-[#C81E1E] dark:text-rose-400 hover:underline shrink-0"
          >
            <span>Buka Suket Belum Dicatat</span>
            <ArrowRight size={13} weight="bold" />
          </Link>
        </div>
      )}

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
          message="Dokumen BAP dan LHPP yang telah difinalisasi akan otomatis masuk ke dalam antrean distribusi resmi ini."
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
        onClose={() => setModalOpen(false)}
        selectedItem={selectedItem}
        updateStatus={updateStatus}
        setUpdateStatus={setUpdateStatus}
        dispatchMedia={dispatchMedia}
        setDispatchMedia={setDispatchMedia}
        trackingNumber={trackingNumber}
        setTrackingNumber={setTrackingNumber}
        dispatchNotes={dispatchNotes}
        setDispatchNotes={setDispatchNotes}
        submitting={submitting}
        onSubmit={handleUpdateSubmit}
      />

      <PdfPreviewModal
        open={bastPreviewOpen}
        onClose={closeBastPreview}
        pdfUrl={bastPreviewUrl}
        title={bastPreviewTitle}
        filename={bastPreviewFilename}
        onPrint={() => {
          const iframe = document.getElementById('inspection-pdf-preview-iframe');
          if (iframe?.contentWindow) {
            iframe.contentWindow.focus();
            iframe.contentWindow.print();
          }
        }}
      />
    </div>
  );
}
