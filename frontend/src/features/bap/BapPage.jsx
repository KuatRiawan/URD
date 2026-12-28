import { responseFilename } from '../../lib/utils/document-filename.js';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MagnifyingGlass, ArrowClockwise } from '@phosphor-icons/react';
import { useNavigate, useSearchParams } from 'react-router';
import { useAuth } from '../../app/providers/AuthProvider.jsx';
import { LoadingState, ErrorState, EmptyState, PaginationBar } from '../../components/feedback/StateViews.jsx';
import { useConfirm, useToast } from '../../components/ui/FeedbackProvider.jsx';
import { PageHeader } from '../../components/ui/PageHeader.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { api } from '../../lib/api/axios.js';
import { PdfPreviewModal } from '../inspections/components/PdfPreviewModal.jsx';
import { BapTable } from './components/BapTable.jsx';
import { BapDetailModal } from './components/BapDetailModal.jsx';
import { ShareBapModal } from './components/ShareBapModal.jsx';

export function BapPage() {
  const confirm = useConfirm();
  const toast = useToast();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const urlStatus = searchParams.get('status') || '';
  const canManage = ['ADMIN_SISTEM', 'ADMIN_KANTOR', 'AHLI_K3', 'INSPECTOR'].includes(user?.role);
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
  const [detailLoading, setDetailLoading] = useState(false);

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
        inspectionNotes: formToSave.inspection_notes,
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

  const handleSaveSignature = async (e, customDataUrl) => {
    e?.preventDefault();
    if (!selectedBap) return;
    if (!customDataUrl) {
      setFeedback({
        type: 'error',
        message: 'Goreskan tanda tangan digital terlebih dahulu pada kotak tanda tangan.'
      });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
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
          ? 'Tanda tangan PIC berhasil disimpan dan BAP otomatis difinalisasi (FINAL).'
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
        message: 'BAP berhasil difinalisasi, dikunci, dan dokumen PDF resmi serta draf LHPP siap diproses.'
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
        title={isPimpinan ? 'Monitoring Berita Acara (BAP)' : 'Berita Acara Riksa Uji (BAP)'}
        subtitle="Periksa tanda tangan PIC dan Inspector untuk setiap unit."
      />

      {/* Filter Tabs & Search Bar */}
      <div className="bg-white dark:bg-[#151821] p-4 rounded-2xl border border-black/[0.06] dark:border-white/[0.08] shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-3.5">
        <div className="flex flex-wrap items-center gap-2">
          {FILTER_TABS.map((tab) => {
            const active = statusFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                aria-pressed={active}
                onClick={() => handleSelectFilterTab(tab.key)}
                className={`inline-flex shrink-0 items-center gap-2 px-3 py-1.5 min-h-[44px] rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                  active
                    ? 'bg-[#C81E1E] text-white shadow-[0_2px_8px_-2px_rgba(200,30,30,0.4)]'
                    : 'bg-black/[0.04] dark:bg-white/[0.06] text-[#6E6E73] dark:text-[#98989D] hover:bg-black/[0.08] dark:hover:bg-white/[0.10]'
                }`}
              >
                <span>{tab.label}</span>
                {active && !loading && !error && <span>{total}</span>}
              </button>
            );
          })}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            setQuery(search.trim());
          }}
          className="flex flex-wrap sm:flex-nowrap items-center gap-2"
        >
          <div className="relative min-w-0 w-full sm:flex-1">
            <MagnifyingGlass
              size={16}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#86868B]"
            />
            <input
              type="search"
              aria-label="Cari Nomor BAP, Booking, Klien, Objek Alat, atau Nomor Seri"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari BAP atau unit"
              className="w-full h-11 sm:h-10 pl-10 pr-3.5 text-xs border border-black/[0.10] dark:border-white/[0.12] bg-[#F5F5F7]/60 dark:bg-white/[0.04] text-[#1D1D1F] dark:text-[#F5F5F7] placeholder:text-[#86868B] rounded-xl focus:outline-none focus:bg-white dark:focus:bg-[#1C1F2B] focus:border-[#C81E1E] transition-colors"
            />
          </div>
          <button
            type="submit"
            className="h-11 sm:h-10 px-4 text-xs font-semibold bg-[#C81E1E] hover:bg-[#AD1919] text-white rounded-xl shadow-[0_1px_2px_rgba(200,30,30,0.2)] transition-colors cursor-pointer inline-flex items-center gap-1.5"
          >
            <MagnifyingGlass size={14} weight="bold" />
            <span>Cari</span>
          </button>
          {Boolean(search || statusFilter) && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setQuery('');
                handleSelectFilterTab('');
              }}
              className="h-11 sm:h-10 px-3 text-xs font-semibold text-[#6E6E73] dark:text-[#98989D] hover:bg-black/[0.05] dark:hover:bg-white/[0.06] rounded-xl transition-colors cursor-pointer inline-flex items-center gap-1"
            >
              <ArrowClockwise size={14} />
              <span>Reset</span>
            </button>
          )}
        </form>
      </div>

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
        />
      )}

      {!loading && !error && total > 20 && (
        <PaginationBar page={page} total={total} onPageChange={setPage} itemLabel="BAP" />
      )}

      <BapDetailModal
        key={selectedBap?.id ? `bap-detail-${selectedBap.id}` : 'bap-detail-closed'}
        user={user}
        selectedBap={selectedBap}
        onClose={() => {
          setSelectedBap(null);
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
    </div>
  );
}
