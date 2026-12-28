import { responseFilename } from '../../lib/utils/document-filename.js';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useAuth } from '../../app/providers/AuthProvider.jsx';
import { EmptyState, ErrorBanner, LoadingState, PaginationBar } from '../../components/feedback/StateViews.jsx';
import { useConfirm, useToast } from '../../components/ui/FeedbackProvider.jsx';
import { PageHeader } from '../../components/ui/PageHeader.jsx';
import { api } from '../../lib/api/axios.js';
import { LHPP_STATUS_LABELS } from '../../lib/utils/format.js';
import { LhppTable } from './components/LhppTable.jsx';
import { LhppDetailModal } from './components/LhppDetailModal.jsx';
import { LhppMonitoringView } from './components/LhppMonitoringView.jsx';
import { PdfPreviewModal } from '../inspections/components/PdfPreviewModal.jsx';
import { DocxPreviewModal } from '../inspections/components/DocxPreviewModal.jsx';

const PAGE_SIZE = 20;

export function LhppPage({ defaultView = 'list' }) {
  const confirm = useConfirm();
  const toast = useToast();
  const { user } = useAuth();
  const isInspector = ['AHLI_K3', 'INSPECTOR'].includes(user?.role);
  const isPimpinan = ['PIMPINAN', 'MANAGER'].includes(user?.role);
  const isMarketing = user?.role === 'MARKETING';
  const canManage = ['ADMIN_SISTEM', 'ADMIN_KANTOR'].includes(user?.role);
  const canDeliver = ['ADMIN_SISTEM', 'ADMIN_KANTOR'].includes(user?.role);
  const [searchParams, setSearchParams] = useSearchParams();
  const urlStatus = searchParams.get('status') || '';
  const urlView = (searchParams.get('view') || '').toLowerCase();
  const activeView = isMarketing
    ? 'monitoring'
    : urlView === 'monitoring' || urlView === 'list'
      ? urlView
      : defaultView;
  const [monitoringRefreshKey, setMonitoringRefreshKey] = useState(0);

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

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const statusFilter = urlStatus;
  const searchParam = searchParams.get('search') || '';
  const [search, setSearch] = useState(searchParam);
  const [query, setQuery] = useState(searchParam);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const listRequest = useRef(0);

  useEffect(() => {
    setSearch(searchParam);
    setQuery(searchParam);
  }, [searchParam]);

  useEffect(() => {
    setPage(1);
  }, [searchParam, urlStatus, activeView]);

  useEffect(() => {
    if (query === search.trim()) return;
    const timer = setTimeout(() => {
      setPage(1);
      setQuery(search.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [search, query]);

  const handleStatusChange = (nextStatus) => {
    setPage(1);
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

  const [detailLhpp, setDetailLhpp] = useState(null);

  useEffect(() => {
    if (feedback) {
      toast(feedback, 'success');
      setFeedback('');
    }
  }, [feedback, toast]);
  const [detailOpen, setDetailOpen] = useState(false);
  const [focusUpload, setFocusUpload] = useState(false);
  const [draftForm, setDraftForm] = useState({
    methodSummary: '',
    technicalNotes: '',
    recommendations: '',
    technicalData: {},
    recommendedValidUntil: ''
  });

  const [deliveryForm, setDeliveryForm] = useState({
    deliveredAt: new Date().toISOString().slice(0, 16),
    channel: 'EMAIL',
    recipientName: '',
    recipientEmail: '',
    notes: ''
  });

  const [submitting, setSubmitting] = useState(false);

  // Upload Foto Dokumentasi Tambahan
  const [photoFile, setPhotoFile] = useState(null);
  const [photoCaption, setPhotoCaption] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  // Pratinjau PDF & Word (.docx)
  const [pdfPreviewModalOpen, setPdfPreviewModalOpen] = useState(false);
  const [previewPdfUrl, setPreviewPdfUrl] = useState(null);
  const [previewPdfTitle, setPreviewPdfTitle] = useState('');
  const [previewPdfFilename, setPreviewPdfFilename] = useState('');
  const [previewAction, setPreviewAction] = useState({
    onDownload: null,
    downloadLabel: 'Unduh PDF',
    downloadTitle: 'Unduh Berkas PDF Resmi',
    downloading: false
  });
  const [docxPreview, setDocxPreview] = useState({
    open: false,
    blob: null,
    title: '',
    filename: '',
    downloading: false
  });

  const loadData = useCallback(async () => {
    const request = ++listRequest.current;
    if (isMarketing || activeView === 'monitoring') {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/lhpp', {
        params: { status: statusFilter || undefined, q: query || undefined, page, limit: PAGE_SIZE }
      });
      if (request !== listRequest.current) return;
      const count = Number(res.data?.total ?? res.data?.items?.length ?? 0);
      setTotal(count);
      const last = Math.max(1, Math.ceil(count / PAGE_SIZE));
      if (page > last) setPage(last);
      setItems(res.data?.items || []);
    } catch (err) {
      if (request === listRequest.current) setError(err.response?.data?.error?.message || err.response?.data?.message || 'Gagal memuat daftar dokumen LHPP.');
    } finally {
      if (request === listRequest.current) setLoading(false);
    }
  }, [statusFilter, isMarketing, activeView, page, query]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const targetLhppId = searchParams.get('lhppId') || searchParams.get('id');
  const openedLhppRef = useRef(null);

  useEffect(() => {
    if (!targetLhppId || openedLhppRef.current === targetLhppId) return;
    openedLhppRef.current = targetLhppId;
    setFocusUpload(searchParams.get('action') === 'upload');
    openDetail(targetLhppId);
  }, [targetLhppId, searchParams]);

  useEffect(() => {
    if (targetLhppId || !searchParam || !items.length) return;
    if (openedLhppRef.current === searchParam) return;

    const matched = items.find(
      (item) =>
        item.id === searchParam ||
        item.lhpp_no?.toLowerCase().includes(searchParam.toLowerCase()) ||
        item.order_no?.toLowerCase().includes(searchParam.toLowerCase())
    );

    if (matched) {
      openedLhppRef.current = searchParam;
      openDetail(matched.id);
    }
  }, [targetLhppId, searchParam, items]);

  const openDetail = async (id, { preserveError = false } = {}) => {
    if (!preserveError) setError('');
    try {
      const res = await api.get(`/lhpp/${id}`);
      const lhpp = res.data?.lhpp;
      setDetailLhpp(lhpp);
      setDraftForm({
        methodSummary: lhpp.method_summary || '',
        technicalNotes: lhpp.technical_notes || '',
        recommendations: lhpp.recommendations || '',
        technicalData: lhpp.technical_data || {},
        recommendedValidUntil: lhpp.recommended_valid_until
          ? new Date(lhpp.recommended_valid_until).toISOString().slice(0, 10)
          : ''
      });
      setDetailOpen(true);
    } catch (err) {
      setError(err.response?.data?.error?.message || err.response?.data?.message || 'Gagal memuat rincian LHPP.');
    }
  };

  const handleSaveDraft = async (e) => {
    e.preventDefault();
    if (!detailLhpp) return;
    setSubmitting(true);
    setError('');
    try {
      await api.put(`/lhpp/${detailLhpp.id}/draft`, {
        methodSummary: draftForm.methodSummary,
        technicalNotes: draftForm.technicalNotes,
        recommendations: draftForm.recommendations,
        technicalData: draftForm.technicalData,
        recommendedValidUntil: draftForm.recommendedValidUntil || null
      });
      setFeedback('Draf narasi teknis LHPP berhasil disimpan.');
      await openDetail(detailLhpp.id);
      await loadData();
    } catch (err) {
      setError(err.response?.data?.message || 'Gagal menyimpan draf narasi teknis LHPP.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReturnLhpp = async (note) => {
    if (!detailLhpp) return false;
    setSubmitting(true);
    setError('');
    try {
      await api.post(`/lhpp/${detailLhpp.id}/return`, { note });
      setFeedback(
        'LHPP dikembalikan ke Ahli K3 untuk diperbaiki. Unit alat kembali ke tahap revisi dan catatan Anda terkirim sebagai notifikasi.'
      );
      await openDetail(detailLhpp.id);
      await loadData();
      return true;
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
        'Gagal mengembalikan dokumen LHPP untuk revisi.'
      );
      return false;
    } finally {
      setSubmitting(false);
    }
  };

  const refreshAfterMutation = async (lhppId) => {
    if (lhppId) await openDetail(lhppId);
    setMonitoringRefreshKey((k) => k + 1);
    if (activeView === 'list') await loadData();
  };

  const handleSubmitToAdmin = async (inspectionDate) => {
    if (!detailLhpp) return false;
    setSubmitting(true);
    setError('');
    try {
      await api.post(`/lhpp/${detailLhpp.id}/submit-to-admin`, {
        inspectionDate: inspectionDate || undefined
      });
      setFeedback('LHPP diterima di antrean review Admin Kantor.');
      await refreshAfterMutation(detailLhpp.id);
      return true;
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Gagal mengirim LHPP ke Admin Kantor.'
      );
      return false;
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdminReview = async ({ decision, specialistAk3Id, note }) => {
    if (!detailLhpp) return false;
    setSubmitting(true);
    setError('');
    try {
      await api.post(`/lhpp/${detailLhpp.id}/admin-review`, {
        decision,
        specialistAk3Id: specialistAk3Id || undefined,
        note: note || undefined
      });
      setFeedback(
        decision === 'APPROVE'
          ? 'Review Admin selesai. LHPP diteruskan kepada Ahli K3 Spesialis untuk pengesahan.'
          : 'LHPP dikembalikan kepada Inspector untuk revisi.'
      );
      await refreshAfterMutation(detailLhpp.id);
      return true;
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Gagal memproses review Admin LHPP.'
      );
      return false;
    } finally {
      setSubmitting(false);
    }
  };

  const handleAk3Approve = async (note = '') => {
    if (!detailLhpp) return false;
    setSubmitting(true);
    setError('');
    try {
      await api.post(`/lhpp/${detailLhpp.id}/ak3-approve`, {
        note: note || undefined,
        expectedVersion: Number(detailLhpp.version || 1)
      });
      setFeedback('LHPP berhasil disahkan Ahli K3 Spesialis dan diteruskan ke Admin untuk distribusi.');
      await refreshAfterMutation(detailLhpp.id);
      return true;
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Gagal mengesahkan LHPP.'
      );
      return false;
    } finally {
      setSubmitting(false);
    }
  };

  const handleAk3Return = async (note) => {
    if (!detailLhpp) return false;
    setSubmitting(true);
    setError('');
    try {
      await api.post(`/lhpp/${detailLhpp.id}/ak3-return`, {
        note,
        expectedVersion: Number(detailLhpp.version || 1)
      });
      setFeedback('LHPP dikembalikan oleh Ahli K3 Spesialis untuk diperbaiki.');
      await refreshAfterMutation(detailLhpp.id);
      return true;
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Gagal mengembalikan LHPP.'
      );
      return false;
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateDistribution = async (payload) => {
    if (!detailLhpp) return false;
    setSubmitting(true);
    setError('');
    try {
      await api.patch(`/lhpp/${detailLhpp.id}/distribution`, payload);
      setFeedback(`Status distribusi ${payload.destination === 'DINAS' ? 'Dinas' : 'Klien'} berhasil diperbarui.`);
      await refreshAfterMutation(detailLhpp.id);
      return true;
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Gagal memperbarui distribusi LHPP.'
      );
      return false;
    } finally {
      setSubmitting(false);
    }
  };

  const handlePreviewPdf = async (id, lhppNo) => {
    try {
      const res = await api.get(`/lhpp/${id}/pdf`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      setPreviewPdfUrl((prev) => {
        if (prev) window.URL.revokeObjectURL(prev);
        return url;
      });
      setPreviewPdfTitle(`Dokumen LHPP: ${lhppNo || 'Draf LHPP'}`);
      setPreviewPdfFilename(responseFilename(res, `${(lhppNo || 'LHPP').replace(/\//g, '-')}.pdf`));
      setPreviewAction({
        onDownload: () => handleDownloadPdf(id, lhppNo),
        downloadLabel: 'Unduh PDF',
        downloadTitle: 'Unduh Berkas PDF LHPP Resmi',
        downloading: false
      });
      setPdfPreviewModalOpen(true);
    } catch (err) {
      setError(err.response?.data?.error?.message || err.response?.data?.message || 'Gagal memuat pratinjau PDF LHPP.');
    }
  };

  const handlePreviewDocx = async (lhppId, lhppNo) => {
    try {
      const res = await api.get(`/lhpp/${lhppId}/docx`, { responseType: 'blob' });
      const blob = new Blob([res.data], {
        type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      });
      setDocxPreview({
        open: true,
        blob,
        title: `Pratinjau Dokumen LHPP (Word): ${lhppNo || 'Draf LHPP'}`,
        filename: responseFilename(res, `${(lhppNo || 'LHPP').replace(/\//g, '-')}.docx`),
        downloading: false
      });
    } catch (err) {
      setError(err.response?.data?.error?.message || err.response?.data?.message || 'Gagal memuat pratinjau dokumen Word (.docx) LHPP.');
    }
  };

  const closeDocxPreview = () => {
    setDocxPreview({ open: false, blob: null, title: '', filename: '', downloading: false });
  };

  const handleDownloadUploadedDoc = async (lhpp) => {
    if (!lhpp?.id) return;
    try {
      setPreviewAction((prev) => ({ ...prev, downloading: true }));
      const res = await api.get(`/lhpp/${lhpp.id}/uploaded-document?download=1`, {
        responseType: 'blob'
      });
      const mime =
        lhpp.source_file_mime ||
        res.headers?.['content-type'] ||
        'application/octet-stream';
      const fallbackExt = mime.includes('pdf') ? 'pdf' : 'docx';
      const filename =
        lhpp.source_file_name ||
        `${(lhpp.lhpp_no || 'LHPP-Inspector').replace(/\//g, '-')}.${fallbackExt}`;
      const url = window.URL.createObjectURL(new Blob([res.data], { type: mime }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', responseFilename(res, filename));
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Gagal mengunduh dokumen LHPP unggahan Inspector.'
      );
    } finally {
      setPreviewAction((prev) => ({ ...prev, downloading: false }));
    }
  };

  const handlePreviewUploadedDoc = async (lhpp) => {
    if (!lhpp?.id) return;
    try {
      const res = await api.get(`/lhpp/${lhpp.id}/uploaded-document`, { responseType: 'blob' });
      const mime =
        lhpp.source_file_mime ||
        res.headers?.['content-type'] ||
        'application/octet-stream';
      const filename =
        lhpp.source_file_name ||
        `${(lhpp.lhpp_no || 'LHPP-Inspector').replace(/\//g, '-')}.${mime.includes('pdf') ? 'pdf' : 'docx'}`;

      if (mime.includes('pdf') || filename.toLowerCase().endsWith('.pdf')) {
        const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
        setPreviewPdfUrl((prev) => {
          if (prev) window.URL.revokeObjectURL(prev);
          return url;
        });
        setPreviewPdfTitle(`Dokumen LHPP Unggahan Inspector: ${filename}`);
        setPreviewPdfFilename(filename);
        setPreviewAction({
          onDownload: () => handleDownloadUploadedDoc(lhpp),
          downloadLabel: 'Unduh Dokumen',
          downloadTitle: 'Unduh Dokumen LHPP Unggahan Inspector',
          downloading: false
        });
        setPdfPreviewModalOpen(true);
        return;
      }

      if (
        mime.includes('wordprocessingml') ||
        filename.toLowerCase().endsWith('.docx')
      ) {
        const blob = new Blob([res.data], {
          type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        });
        setDocxPreview({
          open: true,
          blob,
          title: `Pratinjau LHPP Unggahan Inspector: ${filename}`,
          filename,
          downloading: false
        });
        return;
      }

      // Legacy .doc fallback: direct download
      await handleDownloadUploadedDoc(lhpp);
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Gagal memuat pratinjau dokumen LHPP unggahan Inspector.'
      );
    }
  };

  const handleDownloadPdf = async (id, lhppNo) => {
    try {
      setPreviewAction((prev) => ({ ...prev, downloading: true }));
      const res = await api.get(`/lhpp/${id}/pdf`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', responseFilename(res, `${(lhppNo || 'LHPP').replace(/\//g, '-')}.pdf`));
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.response?.data?.message || 'Gagal mengunduh berkas PDF LHPP.');
    } finally {
      setPreviewAction((prev) => ({ ...prev, downloading: false }));
    }
  };

  const handleDownloadDocx = async (lhppId, lhppNo) => {
    try {
      setPreviewAction((prev) => ({ ...prev, downloading: true }));
      const res = await api.get(`/lhpp/${lhppId}/docx`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(
        new Blob([res.data], {
          type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        })
      );
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', responseFilename(res, `${(lhppNo || 'LHPP').replace(/\//g, '-')}.docx`));
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.response?.data?.message || 'Gagal mengunduh berkas Word (.docx) LHPP.');
    } finally {
      setPreviewAction((prev) => ({ ...prev, downloading: false }));
    }
  };

  const handleDownloadRecommendationsPdf = async (inspectionId, lhppNo) => {
    if (!inspectionId) return;
    try {
      const res = await api.get(`/inspections/${inspectionId}/recommendation-letter.pdf`, {
        responseType: 'blob'
      });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute(
        'download',
        `Lembar-Temuan-Rekomendasi-${(lhppNo || inspectionId).replace(/\//g, '-')}.pdf`
      );
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError(
        err.response?.data?.message || 'Gagal mengunduh Lembar Temuan & Rekomendasi K3 (PDF).'
      );
    }
  };

  const handlePreviewBapPdf = async (bapId, bapNo) => {
    try {
      const res = await api.get(`/bap/${bapId}/pdf`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      setPreviewPdfUrl((prev) => {
        if (prev) window.URL.revokeObjectURL(prev);
        return url;
      });
      setPreviewPdfTitle(`Dokumen Berita Acara: ${bapNo}`);
      setPreviewPdfFilename(responseFilename(res, `${(bapNo || 'BAP').replace(/\//g, '-')}.pdf`));
      setPreviewAction({
        onDownload: () => handleDownloadBapPdf(bapId, bapNo),
        downloadLabel: 'Unduh PDF',
        downloadTitle: 'Unduh Berkas PDF BAP Resmi',
        downloading: false
      });
      setPdfPreviewModalOpen(true);
    } catch (err) {
      setError(err.response?.data?.message || 'Gagal memuat pratinjau PDF BAP.');
    }
  };

  const handleDownloadBapPdf = async (bapId, bapNo) => {
    try {
      const res = await api.get(`/bap/${bapId}/pdf`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', responseFilename(res, `${(bapNo || 'BAP').replace(/\//g, '-')}.pdf`));
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.response?.data?.message || 'Gagal mengunduh berkas PDF BAP.');
    }
  };

  const closePdfPreview = () => {
    if (previewPdfUrl) {
      window.URL.revokeObjectURL(previewPdfUrl);
    }
    setPreviewPdfUrl(null);
    setPdfPreviewModalOpen(false);
    setPreviewAction({
      onDownload: null,
      downloadLabel: 'Unduh',
      downloadTitle: 'Unduh Berkas Resmi',
      downloading: false
    });
  };

  const handleRecordDelivery = async (e) => {
    e.preventDefault();
    if (!detailLhpp || !deliveryForm.recipientName.trim()) return;
    setSubmitting(true);
    setError('');
    try {
      await api.post(`/lhpp/${detailLhpp.id}/deliveries`, {
        deliveredAt: new Date(deliveryForm.deliveredAt).toISOString(),
        channel: deliveryForm.channel,
        recipientName: deliveryForm.recipientName,
        recipientEmail: deliveryForm.recipientEmail,
        notes: deliveryForm.notes
      });
      setDeliveryForm((prev) => ({
        ...prev,
        recipientName: '',
        recipientEmail: '',
        notes: ''
      }));
      setFeedback('Bukti pengiriman dokumen LHPP ke klien berhasil dicatat.');
      await openDetail(detailLhpp.id);
    } catch (err) {
      setError(err.response?.data?.message || 'Gagal mencatat pengiriman LHPP.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUploadPhoto = async (e) => {
    e.preventDefault();
    if (!detailLhpp || !photoFile) return;
    setUploadingPhoto(true);
    setError('');
    try {
      const fd = new FormData();
      fd.append('photo', photoFile);
      fd.append('caption', photoCaption.trim() || 'Dokumentasi Foto Riksa Uji K3');
      await api.post(`/lhpp/${detailLhpp.id}/photos`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setPhotoFile(null);
      setPhotoCaption('');
      setFeedback('Foto dokumentasi berhasil diunggah dan ditambahkan ke Bab VIII LHPP.');
      await openDetail(detailLhpp.id);
    } catch (err) {
      setError(err.response?.data?.message || 'Gagal mengunggah foto dokumentasi.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleDeletePhoto = async (photoId) => {
    if (!detailLhpp) return;
    const confirmed = await confirm({
      title: 'Hapus Foto Dokumentasi',
      message: 'Foto dokumentasi ini akan dihapus dari lampiran Bab VIII LHPP.',
      confirmLabel: 'Hapus Foto',
      tone: 'danger'
    });
    if (!confirmed) return;
    try {
      await api.delete(`/lhpp/${detailLhpp.id}/photos/${photoId}`);
      setFeedback('Foto dokumentasi berhasil dihapus.');
      await openDetail(detailLhpp.id);
    } catch (err) {
      setError(err.response?.data?.message || 'Gagal menghapus foto dokumentasi.');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={
          activeView === 'monitoring'
            ? 'Monitoring Dokumen LHPP'
            : isPimpinan
              ? 'Monitoring Dokumen LHPP'
              : 'Dokumen LHPP & BAP'
        }
        subtitle={
          activeView === 'monitoring' || isPimpinan
            ? 'Pantau progres tiap unit dari pemeriksaan hingga penerimaan dokumen.'
            : isInspector
              ? 'Kirim laporan Anda atau periksa LHPP yang ditugaskan untuk pengesahan.'
              : 'Periksa laporan, teruskan ke Ahli K3, lalu pantau distribusi.'
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {!isMarketing && (
              <div className="md:hidden inline-flex rounded-[10px] border border-black/[0.10] dark:border-white/[0.12] bg-white dark:bg-[#151821] p-0.5 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setActiveView('list')}
                  className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                    activeView === 'list'
                      ? 'bg-[#C81E1E] text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                  }`}
                >
                  Daftar LHPP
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
                  Monitoring LHPP
                </button>
              </div>
            )}
            {activeView === 'list' && canManage && (
              <button
                type="button"
                onClick={() => handleStatusChange('MENUNGGU_REVIEW_ADMIN')}
                className="min-h-9 rounded-lg bg-[#C81E1E] px-3 text-xs font-semibold text-white cursor-pointer"
              >
                LHPP Perlu Review
              </button>
            )}
            {activeView === 'list' &&
              (isInspector || isPimpinan) &&
              (items.some((i) => i.status === 'MENUNGGU_PENGESAHAN_AK3' && i.specialist_ak3_id === user?.id) ||
                statusFilter === 'MENUNGGU_PENGESAHAN_AK3') && (
              <button
                type="button"
                onClick={() =>
                  handleStatusChange(
                    statusFilter === 'MENUNGGU_PENGESAHAN_AK3' ? '' : 'MENUNGGU_PENGESAHAN_AK3'
                  )
                }
                className="min-h-9 rounded-lg bg-[#C81E1E] px-3 text-xs font-semibold text-white cursor-pointer"
              >
                Antrean Pengesahan AK3
              </button>
            )}

          </div>
        }
      />

      {activeView === 'monitoring' ? (
        <LhppMonitoringView
          key={monitoringRefreshKey}
          onOpenDetail={(id) => {
            setFocusUpload(false);
            openDetail(id);
          }}
        />
      ) : (
        <>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <input type="search" aria-label="Cari LHPP" placeholder="Cari LHPP, PO, klien, unit, atau Inspector"
          value={search} onChange={(event) => setSearch(event.target.value)}
          className="min-h-11 sm:min-h-10 min-w-0 flex-1 rounded-lg border border-slate-300 px-3 text-sm bg-white dark:bg-slate-900 dark:border-slate-700" />
              <select
                aria-label="Filter Status LHPP"
                value={statusFilter}
                onChange={(e) => handleStatusChange(e.target.value)}
                className="min-w-0 max-w-full min-h-11 sm:min-h-10 rounded-[10px] border border-black/[0.10] dark:border-white/[0.12] bg-white dark:bg-[#151821] px-3 text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] focus:outline-none focus:border-[#C81E1E] transition-colors"
              >
                <option value="">Semua Status LHPP</option>
                {Object.entries(LHPP_STATUS_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
      </div>
      {loading ? (
        <LoadingState label="Memuat dokumen LHPP..." />
      ) : error && !detailOpen ? (
        <ErrorBanner message={error} onRetry={loadData} />
      ) : items.length === 0 ? (
        <EmptyState
          title={query || statusFilter ? 'Tidak ada LHPP yang sesuai' : 'Belum ada dokumen LHPP'}
          description={query || statusFilter ? 'Ubah pencarian atau status.' : 'Draf tersedia setelah Inspector menyelesaikan formulir lapangan.'}
        />
      ) : (
        <LhppTable
          items={items}
          inspectorId={isInspector ? user.id : null}
          currentUserId={user?.id || null}
          isAdmin={canManage}
          openDetail={(id) => {
            setFocusUpload(false);
            openDetail(id);
          }}
          onOpenUpload={(id) => {
            setFocusUpload(true);
            openDetail(id);
          }}
          handlePreviewPdf={handlePreviewPdf}
          handlePreviewDocx={handlePreviewDocx}
          handlePreviewUploadedDoc={handlePreviewUploadedDoc}
        />
      )}
      {!loading && !error && total > 0 && (
        <PaginationBar page={page} total={total} limit={PAGE_SIZE} itemLabel="dokumen" onPageChange={setPage} />
      )}
        </>
      )}

      {/* Modal Detail & Persetujuan LHPP */}
      <LhppDetailModal
        open={detailOpen}
        onClose={() => {
          setDetailOpen(false);
          setFocusUpload(false);
          setError('');
          setPhotoFile(null);
          setPhotoCaption('');
          if (targetLhppId || searchParam) {
            openedLhppRef.current = null;
            setSearchParams((prev) => {
              const next = new URLSearchParams(prev);
              next.delete('lhppId');
              next.delete('search');
              next.delete('id');
              next.delete('action');
              return next;
            }, { replace: true });
          }
        }}
        detailLhpp={detailLhpp}
        workflowError={error}
        focusUpload={focusUpload}
        currentUserId={user?.id}
        canManage={canManage}
        isInspector={isInspector}
        isPimpinan={isPimpinan}
        isMarketing={isMarketing}
        canDeliver={canDeliver}
        submitting={submitting}
        draftForm={draftForm}
        setDraftForm={setDraftForm}
        photoFile={photoFile}
        setPhotoFile={setPhotoFile}
        photoCaption={photoCaption}
        setPhotoCaption={setPhotoCaption}
        uploadingPhoto={uploadingPhoto}
        deliveryForm={deliveryForm}
        setDeliveryForm={setDeliveryForm}
        handleReturnLhpp={handleReturnLhpp}
        handleSubmitToAdmin={handleSubmitToAdmin}
        handleAdminReview={handleAdminReview}
        handleAk3Approve={handleAk3Approve}
        handleAk3Return={handleAk3Return}
        handleUpdateDistribution={handleUpdateDistribution}
        handlePreviewPdf={handlePreviewPdf}
        handleDownloadPdf={handleDownloadPdf}
        handlePreviewDocx={handlePreviewDocx}
        handleDownloadDocx={handleDownloadDocx}
        handlePreviewUploadedDoc={handlePreviewUploadedDoc}
        handleDownloadRecommendationsPdf={handleDownloadRecommendationsPdf}
        handlePreviewBapPdf={handlePreviewBapPdf}
        handleDownloadBapPdf={handleDownloadBapPdf}
        handleSaveDraft={handleSaveDraft}
        handleUploadPhoto={handleUploadPhoto}
        handleDeletePhoto={handleDeletePhoto}
        handleRecordDelivery={handleRecordDelivery}
        handleRefreshDetail={async (options) => {
          if (detailLhpp?.id) await openDetail(detailLhpp.id, options);
        }}
      />

      {/* Modal Pratinjau PDF Aktual Sebelum Unduh */}
      <PdfPreviewModal
        open={pdfPreviewModalOpen}
        onClose={closePdfPreview}
        title={previewPdfTitle}
        pdfUrl={previewPdfUrl}
        filename={previewPdfFilename}
        onDownload={previewAction.onDownload}
        downloadLabel={previewAction.downloadLabel}
        downloadTitle={previewAction.downloadTitle}
        downloading={previewAction.downloading}
      />

      {/* Modal Pratinjau Word (.docx) Asli Sebelum Unduh */}
      <DocxPreviewModal
        open={docxPreview.open}
        onClose={closeDocxPreview}
        title={docxPreview.title}
        docxBlob={docxPreview.blob}
        filename={docxPreview.filename}
      />
    </div>
  );
}
