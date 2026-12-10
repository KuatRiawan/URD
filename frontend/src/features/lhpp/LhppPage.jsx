import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { CheckCircle, Clock, FileText, WarningCircle } from '@phosphor-icons/react';
import { useAuth } from '../../app/providers/AuthProvider.jsx';
import { EmptyState, ErrorBanner, LoadingState } from '../../components/feedback/StateViews.jsx';
import { useConfirm, useToast } from '../../components/ui/FeedbackProvider.jsx';
import { PageHeader } from '../../components/ui/PageHeader.jsx';
import { api } from '../../lib/api/axios.js';
import { LHPP_STATUS_LABELS } from '../../lib/utils/format.js';
import { LhppTable } from './components/LhppTable.jsx';
import { LhppDetailModal } from './components/LhppDetailModal.jsx';
import { LhppMonitoringView } from './components/LhppMonitoringView.jsx';
import { PdfPreviewModal } from '../inspections/components/PdfPreviewModal.jsx';
import { DocxPreviewModal } from '../inspections/components/DocxPreviewModal.jsx';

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
    if (isMarketing || activeView === 'monitoring') {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/lhpp', {
        params: { status: statusFilter || undefined, limit: 50 }
      });
      setItems(res.data?.items || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Gagal memuat daftar dokumen LHPP.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, isMarketing, activeView]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const searchParam = searchParams.get('search') || searchParams.get('id');
  const openedLhppRef = useRef(null);

  useEffect(() => {
    if (!searchParam || !items.length) return;
    if (openedLhppRef.current === searchParam && detailOpen) return;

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
  }, [searchParam, items, detailOpen]);

  const openDetail = async (id) => {
    setError('');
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
      setError(err.response?.data?.message || 'Gagal memuat rincian LHPP.');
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

  const handleSubmitReview = async () => {
    if (!detailLhpp) return;
    const ok = await confirm({
      title: 'Ajukan LHPP untuk Review QC & Finalisasi',
      message: 'Pastikan hasil pemeriksaan teknis dan draf narasi sudah lengkap sebelum diajukan untuk tinjauan QC Admin Kantor dan finalisasi.',
      confirmLabel: 'Ajukan untuk Review QC'
    });
    if (!ok) return;

    setSubmitting(true);
    setError('');
    try {
      await api.post(`/lhpp/${detailLhpp.id}/submit-finalization`);
      setFeedback('LHPP berhasil diajukan untuk proses review QC dan finalisasi dokumen.');
      await openDetail(detailLhpp.id);
      await loadData();
    } catch (err) {
      setError(err.response?.data?.message || 'Gagal mengajukan LHPP untuk review QC.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFinalizeLhpp = async () => {
    if (!detailLhpp) return;
    const ok = await confirm({
      title: 'Finalisasi Dokumen LHPP',
      message: 'LHPP akan disahkan secara resmi dan nomor BAP unit akan diterbitkan secara otomatis. Tindakan ini akan mengunci dokumen.',
      confirmLabel: 'Ya, Finalisasi & Terbitkan BAP',
      tone: 'success'
    });
    if (!ok) return;

    setSubmitting(true);
    setError('');
    try {
      const res = await api.post(`/lhpp/${detailLhpp.id}/finalize`);
      setFeedback(`LHPP berhasil difinalisasi! Dokumen BAP nomor ${res.data?.bap?.bap_no || ''} telah terbit.`);
      await openDetail(detailLhpp.id);
      await loadData();
    } catch (err) {
      setError(err.response?.data?.message || 'Gagal memfinalisasi dokumen LHPP.');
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

  const handleSubmitToAdmin = async (note = '') => {
    if (!detailLhpp) return false;
    setSubmitting(true);
    setError('');
    try {
      await api.post(`/lhpp/${detailLhpp.id}/submit-to-admin`, {
        note: note || undefined
      });
      setFeedback('LHPP berhasil dikirim ke Admin Kantor untuk review. Perhitungan durasi Inspector dihentikan.');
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
        note: note || undefined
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
      await api.post(`/lhpp/${detailLhpp.id}/ak3-return`, { note });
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
      setPreviewPdfFilename(`${(lhppNo || 'LHPP').replace(/\//g, '-')}.pdf`);
      setPreviewAction({
        onDownload: () => handleDownloadPdf(id, lhppNo),
        downloadLabel: 'Unduh PDF',
        downloadTitle: 'Unduh Berkas PDF LHPP Resmi',
        downloading: false
      });
      setPdfPreviewModalOpen(true);
    } catch (err) {
      setError(err.response?.data?.message || 'Gagal memuat pratinjau PDF LHPP.');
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
        filename: `${(lhppNo || 'LHPP').replace(/\//g, '-')}.docx`,
        downloading: false
      });
    } catch (err) {
      setError(err.response?.data?.message || 'Gagal memuat pratinjau dokumen Word (.docx) LHPP.');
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
      link.setAttribute('download', filename);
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
      link.setAttribute('download', `${(lhppNo || 'LHPP').replace(/\//g, '-')}.pdf`);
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
      link.setAttribute('download', `${(lhppNo || 'LHPP').replace(/\//g, '-')}.docx`);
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
      setPreviewPdfFilename(`${(bapNo || 'BAP').replace(/\//g, '-')}.pdf`);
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
      link.setAttribute('download', `${(bapNo || 'BAP').replace(/\//g, '-')}.pdf`);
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

  const stats = useMemo(() => {
    const total = items.length;
    const waitingReview = items.filter((i) =>
      ['SIAP_PREVIEW', 'MENUNGGU_REVIEW_ADMIN', 'MENUNGGU_PENGESAHAN_AK3'].includes(i.status)
    ).length;
    const returned = items.filter((i) =>
      ['DIKEMBALIKAN', 'REVISI_INSPECTOR', 'PERLU_REVISI'].includes(i.status)
    ).length;
    const published = items.filter((i) =>
      ['FINAL', 'TERBIT', 'MENUNGGU_DISTRIBUSI_ADMIN', 'DISTRIBUSI_PROSES', 'SELESAI_DISTRIBUSI'].includes(i.status)
    ).length;
    return { total, waitingReview, returned, published };
  }, [items]);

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
          activeView === 'monitoring'
            ? 'Pantau progres menyeluruh LHPP mulai pemeriksaan Inspector, review Admin, pengesahan Ahli K3, hingga distribusi ke Klien dan Dinas.'
            : isPimpinan
              ? 'Pengawasan draf dokumen teknis, antrean kendali mutu (QC), revisi, dan pengesahan LHPP.'
              : isInspector
                ? 'Unduh draf Word (.docx) 8 bab untuk dilengkapi di kantor, unggah kembali, dan kirim ke Admin untuk review.'
                : 'Kendali mutu (QC), penunjukan Ahli K3 Spesialis, pengesahan, dan distribusi dokumen LHPP.'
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
            {activeView === 'list' && !isMarketing && (
              <select
                aria-label="Filter Status LHPP"
                value={statusFilter}
                onChange={(e) => handleStatusChange(e.target.value)}
                className="h-9 rounded-[10px] border border-black/[0.10] dark:border-white/[0.12] bg-white dark:bg-[#151821] px-3 text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] focus:outline-none focus:border-[#C81E1E] transition-colors"
              >
                <option value="">Semua Status LHPP</option>
                {Object.entries(LHPP_STATUS_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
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

      {/* Ringkasan Status Dokumen LHPP */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-2xl border border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-[#151821] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03),0_8px_24px_-4px_rgba(0,0,0,0.03)] flex items-center gap-3.5">
          <div className="p-2.5 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] text-[#1D1D1F] dark:text-[#F5F5F7]">
            <FileText size={18} weight="bold" />
          </div>
          <div>
            <div className="text-xs font-semibold text-[#6E6E73] dark:text-[#98989D]">Total Berkas LHPP</div>
            <div className="text-lg font-bold tracking-tight text-[#1D1D1F] dark:text-[#F5F5F7]">{stats.total} Dokumen</div>
          </div>
        </div>

        <div className="rounded-2xl border border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-[#151821] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03),0_8px_24px_-4px_rgba(0,0,0,0.03)] flex items-center gap-3.5">
          <div className="p-2.5 rounded-xl bg-blue-100/80 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400">
            <Clock size={18} weight="bold" />
          </div>
          <div>
            <div className="text-xs font-semibold text-[#6E6E73] dark:text-[#98989D]">Antrean Kendali Mutu</div>
            <div className="text-lg font-bold tracking-tight text-blue-700 dark:text-blue-400">{stats.waitingReview} Menunggu</div>
          </div>
        </div>

        <div className="rounded-2xl border border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-[#151821] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03),0_8px_24px_-4px_rgba(0,0,0,0.03)] flex items-center gap-3.5">
          <div className="p-2.5 rounded-xl bg-rose-100/80 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400">
            <WarningCircle size={18} weight="bold" />
          </div>
          <div>
            <div className="text-xs font-semibold text-[#6E6E73] dark:text-[#98989D]">Dalam Revisi Teknis</div>
            <div className="text-lg font-bold tracking-tight text-rose-700 dark:text-rose-400">{stats.returned} Revisi</div>
          </div>
        </div>

        <div className="rounded-2xl border border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-[#151821] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03),0_8px_24px_-4px_rgba(0,0,0,0.03)] flex items-center gap-3.5">
          <div className="p-2.5 rounded-xl bg-emerald-100/80 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400">
            <CheckCircle size={18} weight="bold" />
          </div>
          <div>
            <div className="text-xs font-semibold text-[#6E6E73] dark:text-[#98989D]">LHPP Telah Terbit</div>
            <div className="text-lg font-bold tracking-tight text-emerald-700 dark:text-emerald-400">{stats.published} Terbit</div>
          </div>
        </div>
      </div>

      {loading ? (
        <LoadingState label="Memuat dokumen LHPP..." />
      ) : error ? (
        <ErrorBanner message={error} onRetry={loadData} />
      ) : items.length === 0 ? (
        <EmptyState
          title="Belum ada dokumen LHPP"
          description="Draf LHPP dibuat otomatis setelah Inspector menyelesaikan Data Umum & Dokumentasi pada Form Lapangan."
        />
      ) : (
        <LhppTable
          items={items}
          canUpload={isInspector}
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
        </>
      )}

      {/* Modal Detail & Persetujuan LHPP */}
      <LhppDetailModal
        open={detailOpen}
        onClose={() => {
          setDetailOpen(false);
          setFocusUpload(false);
        }}
        detailLhpp={detailLhpp}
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
        handleFinalizeLhpp={handleFinalizeLhpp}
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
        handleSubmitReview={handleSubmitReview}
        handleUploadPhoto={handleUploadPhoto}
        handleDeletePhoto={handleDeletePhoto}
        handleRecordDelivery={handleRecordDelivery}
        handleRefreshDetail={async () => {
          await refreshAfterMutation(detailLhpp?.id);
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
