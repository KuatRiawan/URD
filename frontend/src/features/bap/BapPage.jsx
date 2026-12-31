import { responseFilename } from '../../lib/utils/document-filename.js';
import { formatBookingRef } from '../../lib/utils/format.js';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MagnifyingGlass, PenNib } from '@phosphor-icons/react';
import { useNavigate, useSearchParams } from 'react-router';
import { useAuth } from '../../app/providers/AuthProvider.jsx';
import { LoadingState, ErrorState, EmptyState, PaginationBar } from '../../components/feedback/StateViews.jsx';
import { useConfirm, useToast } from '../../components/ui/FeedbackProvider.jsx';
import { PageHeader } from '../../components/ui/PageHeader.jsx';
import { MobileFilterTabs } from '../../components/ui/MobileFilterTabs.jsx';
import { FilterResetButton, SearchInput } from '../../components/ui/SearchFilterBar.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { api } from '../../lib/api/axios.js';
import { PdfPreviewModal } from '../inspections/components/PdfPreviewModal.jsx';
import { BapTable } from './components/BapTable.jsx';
import { BapDetailModal } from './components/BapDetailModal.jsx';
import { BatchPicSignatureModal } from './components/BatchPicSignatureModal.jsx';
import { ShareBapModal } from './components/ShareBapModal.jsx';

export function BapPage() {
  const confirm = useConfirm();
  const toast = useToast();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const urlStatus = searchParams.get('status') || '';
  const canManage = ['ADMIN_SISTEM', 'ADMIN_KANTOR', 'AHLI_K3', 'INSPECTOR'].includes(user?.role);
  const canSignPic = ['AHLI_K3', 'INSPECTOR'].includes(user?.role);
  const canFinalize = ['ADMIN_SISTEM', 'ADMIN_KANTOR', 'AHLI_K3', 'INSPECTOR'].includes(user?.role);

  const [bapList, setBapList] = useState([]);
  const [scopeCatalog, setScopeCatalog] = useState([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [statusFilter, setStatusFilter] = useState(urlStatus);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const listRequest = useRef(0);

  useEffect(() => {
    setStatusFilter(urlStatus);
    setPage(1);
  }, [urlStatus]);

  const [selectedBap, setSelectedBap] = useState(null);
  const [siblingDraftBaps, setSiblingDraftBaps] = useState([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [batchSigOpen, setBatchSigOpen] = useState(false);

  const [bapEditForm, setBapEditForm] = useState(null);

  const [sigForm, setSigForm] = useState({
    signerRole: 'PERWAKILAN_KLIEN',
    signerName: '',
    signerTitle: 'Perwakilan Klien'
  });

  const [reopenReason, setReopenReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    if (feedback?.message) {
      toast(feedback.message, feedback.type === 'error' ? 'error' : 'success');
      setFeedback(null);
    }
  }, [feedback, toast]);
  const [pdfPreviewModalOpen, setPdfPreviewModalOpen] = useState(false);
  const [previewPdfUrl, setPreviewPdfUrl] = useState(null);
  const [previewPdfTitle, setPreviewPdfTitle] = useState('');
  const [previewFilename, setPreviewFilename] = useState('BAP.pdf');
  const [previewingBapId, setPreviewingBapId] = useState(null);
  const [shareBapTarget, setShareBapTarget] = useState(null);

  const handleOpenShare = (bap) => {
    if (!bap) return;
    setShareBapTarget(bap);
  };

  const scopesLoadedRef = useRef(false);

  const fetchBapList = useCallback(async () => {
    const request = ++listRequest.current;
    setLoading(true);
    setError(null);
    try {
      const params = { page, limit: 20, q: query || undefined, status: statusFilter || undefined };
      const requests = [api.get('/bap', { params })];
      if (!scopesLoadedRef.current) {
        requests.push(api.get('/bap/scopes'));
      }
      const [listRes, scopesRes] = await Promise.all(requests);
      if (request !== listRequest.current) return;
      setTotal(Number(listRes.data.total || 0));
      if (page > 1 && !listRes.data.items?.length) setPage(page - 1);
      setBapList(listRes.data.items || []);
      if (scopesRes) {
        setScopeCatalog(scopesRes.data.scopes || []);
        scopesLoadedRef.current = true;
      }
    } catch (err) {
      if (request === listRequest.current) setError(err.response?.data?.error?.message || 'Gagal memuat daftar Berita Acara Riksa Uji.');
    } finally {
      if (request === listRequest.current) setLoading(false);
    }
  }, [query, page, statusFilter]);

  useEffect(() => {
    fetchBapList();
  }, [fetchBapList]);

  useEffect(() => {
    const handleRefresh = () => fetchBapList();
    window.addEventListener('urd:refresh', handleRefresh);
    return () => window.removeEventListener('urd:refresh', handleRefresh);
  }, [fetchBapList]);

  const targetBapId = searchParams.get('bapId') || searchParams.get('id');
  const searchParam = searchParams.get('search');
  const openedBapRef = useRef(null);

  const openBapDetail = useCallback(async (id) => {
    setDetailLoading(true);
    setFeedback(null);
    try {
      const res = await api.get(`/bap/${id}`);
      const b = res.data.bap;
      setSelectedBap(b);
      setSiblingDraftBaps(Array.isArray(res.data.siblingDraftBaps) ? res.data.siblingDraftBaps : []);
      const docData = b.document_data || {};
      const autoPicName = docData.contact_name || b.contact_name || b.client_signer_name || '';
      setBapEditForm({
        object_name: docData.object_name || b.object_name || '',
        client_name: docData.client_name || b.client_name || '',
        client_address: docData.client_address || b.client_address || b.location_address || '',
        manufacturer: docData.manufacturer || b.manufacturer || b.brand || '',
        brand: docData.brand || b.brand || b.manufacturer || '',
        manufacture_year: docData.manufacture_year || b.manufacture_year || '',
        serial_number: docData.serial_number || b.serial_number || '',
        capacity: docData.capacity || b.capacity || '',
        install_location: docData.install_location || b.install_location || b.location_name || '',
        bap_no: docData.bap_no || b.bap_no || '',
        contact_name: autoPicName,
        inspection_date: b.inspection_date ? String(b.inspection_date).slice(0, 10) : '',
        scope_items: Array.isArray(b.scope_items) ? b.scope_items : [],
        is_compliant: b.is_compliant === true ? true : b.is_compliant === false ? false : null,
        inspection_notes: b.inspection_notes || ''
      });
      setSigForm({
        signerRole: 'PERWAKILAN_KLIEN',
        signerName: b.client_signer_name || autoPicName,
        signerTitle: b.client_signer_title || 'Perwakilan Klien'
      });
      setReopenReason('');
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.response?.data?.error?.message || 'Gagal memuat detail BAP.'
      });
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!targetBapId || openedBapRef.current === targetBapId) return;
    openedBapRef.current = targetBapId;
    openBapDetail(targetBapId);
  }, [targetBapId, openBapDetail]);

  useEffect(() => {
    if (targetBapId || !searchParam || !bapList.length) return;
    if (openedBapRef.current === searchParam && selectedBap) return;

    const matched = bapList.find(
      (b) =>
        b.id === searchParam ||
        b.bap_no?.toLowerCase().includes(searchParam.toLowerCase()) ||
        b.order_no?.toLowerCase().includes(searchParam.toLowerCase())
    );

    if (matched) {
      openedBapRef.current = searchParam;
      openBapDetail(matched.id);
    }
  }, [targetBapId, searchParam, bapList, selectedBap, openBapDetail]);

  const toggleScopeItem = (scopeName) => {
    setBapEditForm((prev) => {
      if (!prev) return prev;
      const current = Array.isArray(prev.scope_items) ? prev.scope_items : [];
      const exists = current.includes(scopeName);
      const next = exists ? current.filter((item) => item !== scopeName) : [...current, scopeName];
      return { ...prev, scope_items: next };
    });
  };

  const handleSaveDraft = async (e, formOverride) => {
    if (e) e.preventDefault();
    if (!selectedBap) return false;
    const formToSave = formOverride || bapEditForm;
    if (!formToSave || (formToSave.scope_items || []).length === 0) {
      setFeedback({ type: 'error', message: 'Pilih minimal 1 ruang lingkup riksa uji pada BAP.' });
      return false;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      const resolvedConclusion =
        formToSave.is_compliant === true
          ? 'MEMENUHI_SYARAT'
          : formToSave.is_compliant === false
          ? 'TIDAK_MEMENUHI_SYARAT'
          : null;
      const documentData = {
        object_name: formToSave.object_name,
        client_name: formToSave.client_name,
        client_address: formToSave.client_address,
        manufacturer: formToSave.manufacturer,
        brand: formToSave.brand,
        manufacture_year: formToSave.manufacture_year,
        serial_number: formToSave.serial_number,
        capacity: formToSave.capacity,
        install_location: formToSave.install_location,
        bap_no: formToSave.bap_no,
        contact_name: formToSave.contact_name
      };
      await api.put(`/bap/${selectedBap.id}/draft`, {
        bapNo: formToSave.bap_no || undefined,
        inspectionDate: formToSave.inspection_date || null,
        scopeItems: formToSave.scope_items,
        isCompliant: formToSave.is_compliant,
        conclusion: resolvedConclusion,
        notes: formToSave.inspection_notes ?? '',
        inspectionNotes: formToSave.inspection_notes ?? '',
        documentData
      });
      await openBapDetail(selectedBap.id);
      await fetchBapList();
      setFeedback({ type: 'success', message: 'Draf Berita Acara Riksa Uji berhasil disimpan.' });
      return true;
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.response?.data?.error?.message || 'Gagal menyimpan draf BAP.'
      });
      return false;
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveSignature = async (e, customDataUrl, additionalBapIds = []) => {
    e?.preventDefault();
    if (!selectedBap) return false;
    if (!customDataUrl) {
      setFeedback({
        type: 'error',
        message: 'Goreskan tanda tangan digital terlebih dahulu pada kotak tanda tangan.'
      });
      return false;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      const uniqueExtras = [...new Set((additionalBapIds || []).filter((id) => id && id !== selectedBap.id))];
      if (uniqueExtras.length > 0) {
        const bapIds = [selectedBap.id, ...uniqueExtras];
        const { data: batchRes } = await api.post('/bap/batch-signatures', {
          bapIds,
          signerName: sigForm.signerName,
          signerTitle: sigForm.signerTitle,
          dataUrl: customDataUrl
        });
        await openBapDetail(selectedBap.id);
        await fetchBapList();
        const signedCount = batchRes?.signedCount ?? bapIds.length;
        const finalizedCount = batchRes?.finalizedCount ?? 0;
        setFeedback({
          type: 'success',
          message: finalizedCount > 0
            ? `Tanda tangan PIC tersimpan ke ${signedCount} BAP (${finalizedCount} otomatis final).`
            : `Tanda tangan PIC tersimpan ke ${signedCount} BAP.`
        });
        return true;
      }

      const { data: sigRes } = await api.post(`/bap/${selectedBap.id}/signatures`, {
        signerRole: sigForm.signerRole,
        signerName: sigForm.signerName,
        signerTitle: sigForm.signerTitle,
        dataUrl: customDataUrl
      });
      await openBapDetail(selectedBap.id);
      await fetchBapList();
      setFeedback({
        type: 'success',
        message: sigRes?.bap?.status === 'FINAL'
          ? 'Tanda tangan PIC tersimpan dan BAP otomatis difinalisasi.'
          : `Tanda tangan digital ${sigForm.signerRole === 'AHLI_K3' ? 'Inspector (Ahli K3)' : 'Pemilik Alat / Klien'} berhasil disimpan ke BAP.`
      });
      return true;
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.response?.data?.error?.message || 'Gagal menyimpan tanda tangan BAP.'
      });
      return false;
    } finally {
      setSubmitting(false);
    }
  };

  const selectedBaps = useMemo(
    () => bapList.filter((b) => selectedIds.has(b.id) && b.status !== 'FINAL'),
    [bapList, selectedIds]
  );
  const activeOrderId = selectedBaps[0]?.order_id || null;
  const bookingEditableBaps = useMemo(
    () => (activeOrderId ? bapList.filter((b) => b.order_id === activeOrderId && b.status !== 'FINAL') : []),
    [bapList, activeOrderId]
  );

  const handleToggleSelectBap = (bap) => {
    if (!bap || bap.status === 'FINAL') return;
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(bap.id)) {
        next.delete(bap.id);
      } else if (!activeOrderId || bap.order_id === activeOrderId) {
        next.add(bap.id);
      }
      return next;
    });
  };

  const handleSelectAllBookingDrafts = () => {
    if (!activeOrderId) return;
    setSelectedIds(new Set(bookingEditableBaps.map((b) => b.id)));
  };

  const handleBatchPicSubmit = async ({ bapIds, signerName, signerTitle, dataUrl }) => {
    setSubmitting(true);
    setFeedback(null);
    try {
      const { data: batchRes } = await api.post('/bap/batch-signatures', {
        bapIds,
        signerName,
        signerTitle,
        dataUrl
      });
      setSelectedIds(new Set());
      await fetchBapList();
      const signedCount = batchRes?.signedCount ?? bapIds.length;
      const finalizedCount = batchRes?.finalizedCount ?? 0;
      setFeedback({
        type: 'success',
        message: finalizedCount > 0
          ? `Tanda tangan PIC tersimpan ke ${signedCount} BAP (${finalizedCount} otomatis final).`
          : `Tanda tangan PIC tersimpan ke ${signedCount} BAP.`
      });
      return true;
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.response?.data?.error?.message || 'Gagal menyimpan tanda tangan massal PIC.'
      });
      return false;
    } finally {
      setSubmitting(false);
    }
  };

  const handleFinalizeBap = async () => {
    if (!selectedBap) return;
    const ok = await confirm({
      title: 'Finalisasi BAP',
      message: 'BAP yang sudah final akan dikunci dan tidak dapat diubah kecuali dibuka kembali dengan alasan tertulis.',
      confirmLabel: 'Ya, Finalisasi',
      tone: 'warning'
    });
    if (!ok) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await api.post(`/bap/${selectedBap.id}/finalize`);
      await openBapDetail(selectedBap.id);
      await fetchBapList();
      setFeedback({
        type: 'success',
        message: 'BAP berhasil difinalisasi dan dikunci. PDF BAP dan draf LHPP siap diproses.'
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.response?.data?.error?.message || 'Gagal memfinalisasi BAP.'
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleReopenBap = async (e) => {
    e.preventDefault();
    if (!selectedBap) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await api.post(`/bap/${selectedBap.id}/reopen`, { reason: reopenReason });
      setReopenReason('');
      await openBapDetail(selectedBap.id);
      await fetchBapList();
      setFeedback({
        type: 'success',
        message: 'Kunci BAP berhasil dibuka untuk revisi tercatat.'
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.response?.data?.error?.message || 'Gagal membuka kunci revisi BAP.'
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadPdf = async (bapId, bapNo) => {
    try {
      const res = await api.get(`/bap/${bapId}/pdf`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', responseFilename(res, `${(bapNo || 'BAP').replace(/\//g, '-')}.pdf`));
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => window.URL.revokeObjectURL(url), 10000);
      return true;
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.response?.data?.error?.message || 'Gagal mengunduh PDF BAP.'
      });
      return false;
    }
  };

  const handleDownloadDocx = async (bapId, bapNo) => {
    try {
      const res = await api.get(`/bap/${bapId}/docx`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(
        new Blob([res.data], {
          type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        })
      );
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', responseFilename(res, `${(bapNo || 'BAP').replace(/\//g, '-')}.docx`));
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => window.URL.revokeObjectURL(url), 10000);
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.response?.data?.error?.message || 'Gagal mengunduh berkas Word (.docx) BAP.'
      });
    }
  };

  const handleDownloadBatchPoPdf = async (orderId, poNumber) => {
    try {
      const res = await api.get(`/bap/order/${orderId}/batch-pdf`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', responseFilename(res, `BAP-Gabungan-${(poNumber || orderId).replace(/\//g, '-')}.pdf`));
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => window.URL.revokeObjectURL(url), 10000);
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.response?.data?.error?.message || 'Gagal mengunduh PDF gabungan BAP Booking.'
      });
    }
  };

  const handlePreviewPdf = async (bapId, bapNo) => {
    try {
      setPreviewPdfUrl(null);
      setPreviewingBapId(bapId);
      setPreviewPdfTitle(`Pratinjau Berita Acara (BAP): ${bapNo || bapId}`);
      setPdfPreviewModalOpen(true);
      const res = await api.get(`/bap/${bapId}/pdf`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      setPreviewFilename(responseFilename(res, 'BAP.pdf'));
      setPreviewPdfUrl(url);
    } catch (err) {
      setPdfPreviewModalOpen(false);
      setPreviewingBapId(null);
      setFeedback({
        type: 'error',
        message:
          err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Gagal memuat pratinjau PDF BAP.'
      });
    }
  };

  const closePdfPreview = () => {
    if (previewPdfUrl) {
      window.URL.revokeObjectURL(previewPdfUrl);
    }
    setPreviewPdfUrl(null);
    setPreviewingBapId(null);
    setPdfPreviewModalOpen(false);
  };

  const isPimpinan = ['PIMPINAN', 'MANAGER'].includes(user?.role);

  const previewingBap = useMemo(() => {
    if (!previewingBapId) return selectedBap;
    return bapList.find((b) => b.id === previewingBapId) || selectedBap;
  }, [previewingBapId, bapList, selectedBap]);

  const FILTER_TABS = [
    { key: '', label: 'Semua BAP' },
    { key: 'BELUM_TTD_PIC', label: 'Belum TTD PIC', tone: 'amber' },
    { key: 'SUDAH_TTD_PIC', label: 'Sudah TTD PIC', tone: 'emerald' },
    { key: 'FINAL', label: 'BAP Final', tone: 'emerald' },
    { key: 'DRAF', label: 'Draf BAP', tone: 'blue' }
  ];

  const handleSelectFilterTab = (key) => {
    setPage(1);
    setStatusFilter(key);
    if (key) {
      setSearchParams({ status: key });
    } else {
      setSearchParams({});
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={isPimpinan ? 'Pemantauan Berita Acara (BAP)' : 'Berita Acara Riksa Uji (BAP)'}
        subtitle="Periksa tanda tangan PIC dan Inspector untuk setiap unit."
      />

      {/* Filter Tabs & Search Bar */}
      <div className="bg-white dark:bg-[#151821] p-3 sm:p-4 rounded-2xl border border-black/[0.06] dark:border-white/[0.08] shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-3">
        <MobileFilterTabs
          role="group"
          ariaLabel="Filter status BAP"
          value={statusFilter}
          onChange={handleSelectFilterTab}
          items={FILTER_TABS.map((tab) => {
            const active = statusFilter === tab.key;
            return {
              value: tab.key,
              label: tab.label,
              count: active && !loading && !error ? total : undefined
            };
          })}
        />

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            setQuery(search.trim());
          }}
          className="flex flex-col sm:flex-row sm:items-center gap-2"
        >
          <SearchInput
            ariaLabel="Cari Nomor BAP, Booking, Klien, Objek Alat, atau Nomor Seri"
            value={search}
            onChange={setSearch}
            placeholder="Cari BAP atau unit"
          />
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <Button
              type="submit"
              variant="primary"
              size="md"
              icon={MagnifyingGlass}
              className="flex-1 sm:flex-initial"
            >
              Cari
            </Button>
            {Boolean(search || statusFilter) && (
              <FilterResetButton
                className="flex-1 sm:flex-initial"
                onClick={() => {
                  setSearch('');
                  setQuery('');
                  handleSelectFilterTab('');
                }}
              />
            )}
          </div>
        </form>
      </div>

      {canSignPic && selectedBaps.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-2xl border border-[#C81E1E]/25 bg-rose-50/80 dark:bg-rose-950/30 px-4 py-3">
          <div className="text-xs font-bold text-[#1D1D1F] dark:text-white">
            {selectedBaps.length} BAP dipilih
            <span className="[overflow-wrap:anywhere] font-normal text-slate-600 dark:text-slate-300 ml-1.5">
              · Booking {formatBookingRef(selectedBaps[0]?.po_number, selectedBaps[0]?.order_no)}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {bookingEditableBaps.length > selectedBaps.length && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleSelectAllBookingDrafts}
              >
                Pilih semua draf Booking ini ({bookingEditableBaps.length})
              </Button>
            )}
            <Button
              type="button"
              variant="primary"
              size="sm"
              icon={PenNib}
              onClick={() => setBatchSigOpen(true)}
            >
              TTD PIC Massal ({selectedBaps.length} Unit)
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setSelectedIds(new Set())}
            >
              Batal Pilih
            </Button>
          </div>
        </div>
      )}

      {loading ? (
        <LoadingState message="Memuat dokumen Berita Acara Riksa Uji..." />
      ) : error ? (
        <ErrorState message={error} onRetry={fetchBapList} />
      ) : bapList.length === 0 ? (
        <EmptyState
          title={statusFilter || query ? 'Tidak ada BAP yang sesuai' : 'Belum Ada Berita Acara Riksa Uji'}
          description={
            statusFilter || query
              ? 'Ubah pencarian atau status.'
              : 'BAP akan muncul di sini setelah tersedia untuk unit pemeriksaan.'
          }
        />
      ) : (
        <BapTable
          bapList={bapList}
          onPreviewPdf={handlePreviewPdf}
          onDownloadPdf={handleDownloadPdf}
          onDownloadDocx={handleDownloadDocx}
          onOpenDetail={openBapDetail}
          onShareBap={canManage ? handleOpenShare : undefined}
          selectable={canSignPic}
          selectedIds={selectedIds}
          activeOrderId={activeOrderId}
          onToggleSelect={handleToggleSelectBap}
        />
      )}

      {!loading && !error && total > 20 && (
        <PaginationBar page={page} total={total} onPageChange={setPage} itemLabel="BAP" />
      )}

      <BapDetailModal
        key={selectedBap?.id ? `bap-detail-${selectedBap.id}` : 'bap-detail-closed'}
        user={user}
        selectedBap={selectedBap}
        siblingDraftBaps={siblingDraftBaps}
        onClose={() => {
          setSelectedBap(null);
          setSiblingDraftBaps([]);
          if (targetBapId || searchParam) {
            openedBapRef.current = null;
            setSearchParams(prev => {
              const next = new URLSearchParams(prev);
              ['search', 'bapId', 'id'].forEach(key => next.delete(key));
              return next;
            }, { replace: true });
          }
        }}
        detailLoading={detailLoading}
        feedback={feedback}
        canDistribute={['ADMIN_SISTEM', 'ADMIN_KANTOR'].includes(user?.role)}
        canManage={canManage}
        canSignPic={canSignPic}
        canFinalize={canFinalize}
        bapEditForm={bapEditForm}
        setBapEditForm={setBapEditForm}
        toggleScopeItem={toggleScopeItem}
        scopeCatalog={scopeCatalog}
        handleSaveDraft={handleSaveDraft}
        sigForm={sigForm}
        setSigForm={setSigForm}
        handleSaveSignature={handleSaveSignature}
        handleFinalizeBap={handleFinalizeBap}
        reopenReason={reopenReason}
        setReopenReason={setReopenReason}
        handleReopenBap={handleReopenBap}
        handlePreviewPdf={handlePreviewPdf}
        handleDownloadPdf={handleDownloadPdf}
        handleDownloadDocx={handleDownloadDocx}
        handleDownloadBatchPoPdf={handleDownloadBatchPoPdf}
        onShareBap={canManage ? handleOpenShare : undefined}
        submitting={submitting}
        navigate={navigate}
      />

      <PdfPreviewModal
        isOpen={pdfPreviewModalOpen}
        onClose={closePdfPreview}
        pdfUrl={previewPdfUrl}
        title={previewPdfTitle}
        downloadFilename={previewFilename}
        onShare={canManage && previewingBap ? () => handleOpenShare(previewingBap) : undefined}
      />

      <ShareBapModal
        key={shareBapTarget?.id ? `share-bap-${shareBapTarget.id}` : 'share-bap-closed'}
        isOpen={Boolean(shareBapTarget)}
        onClose={() => setShareBapTarget(null)}
        bap={shareBapTarget}
        onDownloadPdf={handleDownloadPdf}
      />

      {canSignPic && (
        <BatchPicSignatureModal
          open={batchSigOpen}
          onClose={() => setBatchSigOpen(false)}
          targets={selectedBaps}
          initialSignerName={selectedBaps[0]?.client_signer_name || selectedBaps[0]?.document_data?.contact_name || selectedBaps[0]?.contact_name || ''}
          submitting={submitting}
          onSubmit={handleBatchPicSubmit}
        />
      )}
    </div>
  );
}
