import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import {
  ArrowCounterClockwise,
  CheckCircle,
  Eye,
  FileDoc,
  FilePdf,
  LockKey,
  ShieldCheck,
  UploadSimple,
  WarningCircle,
  WarningOctagon
} from '@phosphor-icons/react';
import { api } from '../../../lib/api/axios.js';
import { useFeedback } from '../../../components/ui/FeedbackProvider.jsx';
import { Badge } from '../../../components/ui/Badge.jsx';
import { Button } from '../../../components/ui/Button.jsx';
import { ActionMenu } from '../../../components/ui/ActionMenu.jsx';
import { Modal } from '../../../components/ui/Modal.jsx';
import { formatDate, formatDateTime, LHPP_STATUS_LABELS, ROLE_LABELS } from '../../../lib/utils/format.js';
import { SLA_TONE, STATUS_TONE } from '../lhppConstants.js';
import { LHPP_DISTRIBUTION_STATUS_LABELS } from '../../../lib/utils/format.js';
import { LhppPhotosSection } from './LhppPhotosSection.jsx';
import { LhppDeliverySection } from './LhppDeliverySection.jsx';

export function LhppDetailModal({
  open,
  onClose,
  detailLhpp,
  workflowError,
  focusUpload = false,
  currentUserId,
  canManage,
  isInspector,
  isPimpinan,
  isMarketing = false,
  canDeliver,
  submitting,
  photoFile,
  setPhotoFile,
  photoCaption,
  setPhotoCaption,
  uploadingPhoto,
  deliveryForm,
  setDeliveryForm,
  handleReturnLhpp,
  handleSubmitToAdmin,
  handleAdminReview,
  handleAk3Approve,
  handleAk3Return,
  handleUpdateDistribution,
  handlePreviewPdf,
  handlePreviewDocx,
  handleDownloadDocx,
  handlePreviewUploadedDoc,
  handleDownloadRecommendationsPdf,
  handlePreviewBapPdf,
  handleUploadPhoto,
  handleDeletePhoto,
  handleRecordDelivery,
  handleRefreshDetail
}) {
  const { toast, confirm } = useFeedback();
  const navigate = useNavigate();
  const published = ['FINAL', 'TERBIT', 'MENUNGGU_DISTRIBUSI_ADMIN', 'DISTRIBUSI_PROSES', 'SELESAI_DISTRIBUSI'].includes(detailLhpp?.status);
  const bapPending = Boolean(detailLhpp?.bap_id && detailLhpp.bap_status !== 'FINAL');
  const distributionComplete = detailLhpp?.distributionPhase?.isComplete === true || detailLhpp?.status === 'SELESAI_DISTRIBUSI';
  const needsRevision = ['REVISI_INSPECTOR', 'DIKEMBALIKAN', 'PERLU_REVISI'].includes(detailLhpp?.status);
  const canUpload = (needsRevision || ['DRAF', 'SIAP_PREVIEW'].includes(detailLhpp?.status)) &&
    isInspector && currentUserId === detailLhpp?.inspector_id && !isMarketing;
  const [returnMode, setReturnMode] = useState(false);
  const [returnNote, setReturnNote] = useState('');
  const [returnError, setReturnError] = useState('');
  const [inspectionDate, setInspectionDate] = useState('');
  const needsInspectionDate = Boolean(detailLhpp && !detailLhpp.inspected_at);
  const [sourceDocFile, setSourceDocFile] = useState(null);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [eligibleAk3, setEligibleAk3] = useState([]);
  const [loadingAk3, setLoadingAk3] = useState(false);
  const [ak3LoadFailed, setAk3LoadFailed] = useState(false);
  const [ak3Retry, setAk3Retry] = useState(0);
  const [selectedAk3Id, setSelectedAk3Id] = useState('');
  const [adminNote, setAdminNote] = useState('');
  const [adminError, setAdminError] = useState('');
  const [ak3Note, setAk3Note] = useState('');
  const [ak3Error, setAk3Error] = useState('');
  const [clientDistForm, setClientDistForm] = useState({
    status: 'BELUM_DIKIRIM',
    sentAt: '',
    referenceNo: '',
    notes: '',
    reason: ''
  });
  const [dinasDistForm, setDinasDistForm] = useState({
    status: 'BELUM_DIKIRIM',
    sentAt: '',
    referenceNo: '',
    notes: '',
    reason: ''
  });
  const uploadSectionRef = useRef(null);
  const distributionRef = useRef(null);
  const sourceFileInputRef = useRef(null);

  useEffect(() => {
    setInspectionDate(detailLhpp?.inspection_date || detailLhpp?.bap_inspection_date || '');
    setSourceDocFile(null);
    if (sourceFileInputRef.current) sourceFileInputRef.current.value = '';
  }, [detailLhpp?.id, detailLhpp?.inspection_date, detailLhpp?.bap_inspection_date, open]);

  useEffect(() => {
    if (!detailLhpp) return;
    setSelectedAk3Id(detailLhpp.specialist_ak3_id || '');
    setAdminNote('');
    setAdminError('');
    setAk3Note('');
    setAk3Error('');
    setClientDistForm({
      status: detailLhpp.client_distribution_status || 'BELUM_DIKIRIM',
      sentAt: detailLhpp.client_sent_at ? String(detailLhpp.client_sent_at).slice(0, 10) : '',
      referenceNo: detailLhpp.client_reference_no || '',
      notes: detailLhpp.client_distribution_notes || '',
      reason: ''
    });
    setDinasDistForm({
      status: detailLhpp.dinas_distribution_status || 'BELUM_DIKIRIM',
      sentAt: detailLhpp.dinas_sent_at ? String(detailLhpp.dinas_sent_at).slice(0, 10) : '',
      referenceNo: detailLhpp.dinas_reference_no || '',
      notes: detailLhpp.dinas_distribution_notes || '',
      reason: ''
    });
  }, [detailLhpp]);

  useEffect(() => {
    if (
      !open ||
      !canManage ||
      !detailLhpp?.id ||
      detailLhpp.status !== 'MENUNGGU_REVIEW_ADMIN'
    ) {
      return;
    }
    let active = true;
    setLoadingAk3(true);
    setAk3LoadFailed(false);
    setEligibleAk3([]);
    api
      .get('/lhpp/eligible-ak3', { params: { lhppId: detailLhpp.id } })
      .then((res) => {
        if (!active) return;
        const list = res.data?.items || [];
        setEligibleAk3(list);
        setSelectedAk3Id((previous) =>
          list.some(({ id }) => id === previous) ? previous : list.length === 1 ? list[0].id : ''
        );
      })
      .catch(() => {
        if (active) setAk3LoadFailed(true);
      })
      .finally(() => {
        if (active) setLoadingAk3(false);
      });
    return () => {
      active = false;
    };
  }, [open, canManage, detailLhpp?.id, detailLhpp?.status, ak3Retry]);

  useEffect(() => {
    if (open && focusUpload && !needsRevision && uploadSectionRef.current) {
      const timer = setTimeout(() => {
        uploadSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [open, focusUpload, needsRevision, detailLhpp?.id]);

  const handleUpdatePhotoCaption = async (photoId, caption) => {
    if (!detailLhpp?.id || !photoId) return;
    try {
      await api.patch(`/lhpp/${detailLhpp.id}/photos/${photoId}`, {
        caption: String(caption || '').trim()
      });
      toast('Keterangan foto LHPP berhasil diperbarui.', 'success');
      if (handleRefreshDetail) {
        await handleRefreshDetail();
      }
      return true;
    } catch (err) {
      toast(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Gagal memperbarui keterangan foto LHPP.',
        'error'
      );
      return false;
    }
  };

  const uploadSourceDocument = async () => {
    if (!detailLhpp?.id || !sourceDocFile) return;
    const lowerName = String(sourceDocFile.name || '').toLowerCase();
    if (!lowerName.endsWith('.docx') && !lowerName.endsWith('.pdf')) {
      toast('Format berkas LHPP harus berupa Word (.docx) atau PDF (.pdf).', 'error');
      return;
    }
    if (sourceDocFile.size > 25 * 1024 * 1024) {
      toast('Ukuran berkas LHPP maksimal 25 MB.', 'error');
      return;
    }
    setUploadingDoc(true);
    try {
      const fd = new FormData();
      fd.append('file', sourceDocFile);
      fd.append('caption', 'Dokumen LHPP hasil penyuntingan Inspector');
      await api.post(`/lhpp/${detailLhpp.id}/document`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setSourceDocFile(null);
      if (sourceFileInputRef.current) {
        sourceFileInputRef.current.value = '';
      }
      const sent = await handleSubmitToAdmin(needsInspectionDate ? inspectionDate : undefined);
      if (!sent) await handleRefreshDetail?.({ preserveError: true });
    } catch (err) {
      toast(err.response?.data?.error?.message || 'Gagal mengunggah dokumen LHPP.', 'error');
    } finally {
      setUploadingDoc(false);
    }
  };

  const submitReturn = async () => {
    if (returnNote.trim().length < 10) {
      setReturnError('Catatan revisi minimal 10 karakter agar Ahli K3 tahu bagian yang harus diperbaiki.');
      return;
    }
    setReturnError('');
    const ok = await handleReturnLhpp(returnNote.trim());
    if (ok) {
      setReturnMode(false);
      setReturnNote('');
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={detailLhpp ? `LHPP · ${detailLhpp.object_name || detailLhpp.lhpp_no || 'Detail'}` : 'Detail LHPP'}
      size="xl"
      fullScreenMobile={true}
      footer={
        <div className="flex w-full items-center justify-between gap-3">
          <div className="text-xs text-slate-500">
            {detailLhpp && (
              <span>Status: <strong className="text-slate-800 dark:text-slate-200">{LHPP_STATUS_LABELS[detailLhpp.status] || detailLhpp.status}</strong></span>
            )}
          </div>
          <Button variant="secondary" size="md" onClick={onClose}>
            Tutup
          </Button>
        </div>
      }
    >
      {detailLhpp && (
        <div className="space-y-6 text-sm text-slate-800 dark:text-slate-200">
          {workflowError && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-rose-800 dark:bg-rose-950/40 dark:text-rose-200">{workflowError}</p>}
          {detailLhpp.status === 'MENUNGGU_PENGESAHAN_AK3' && detailLhpp.specialist_ak3_id !== currentUserId && (
            <p className="rounded-lg bg-blue-50 p-3 text-blue-900 dark:bg-blue-950/40 dark:text-blue-200">
              Menunggu pengesahan dari {detailLhpp.specialist_ak3_name || 'Ahli K3 yang ditunjuk'}.
            </p>
          )}
          {published && canDeliver && (
            <section aria-label="Tindak lanjut LHPP" className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/50">
              <p className="mb-3 text-sm">
                {bapPending ? 'BAP unit masih perlu difinalisasi.' : distributionComplete ? 'Distribusi LHPP selesai.' : 'LHPP siap didistribusikan.'}
              </p>
              <div className="flex flex-wrap gap-2">
                {detailLhpp.bap_id && (
                  <Button variant={bapPending ? 'primary' : 'outline'} touchFriendly onClick={() => {
                    onClose();
                    navigate(`/app/bap?bapId=${encodeURIComponent(detailLhpp.bap_id)}`);
                  }}>
                    {detailLhpp.bap_status === 'FINAL' ? 'Lihat BAP Final' : 'Buka BAP Unit'}
                  </Button>
                )}
                {!distributionComplete && (
                  <Button variant={bapPending ? 'outline' : 'primary'} touchFriendly onClick={() => {
                    distributionRef.current?.scrollIntoView({ block: 'start' });
                    distributionRef.current?.focus({ preventScroll: true });
                  }}>
                    Catat Pengiriman
                  </Button>
                )}
                {detailLhpp.object_id && (
                  <Button variant="outline" touchFriendly onClick={() => {
                    onClose();
                    navigate(`/app/suket?action=create&objectId=${encodeURIComponent(detailLhpp.object_id)}&lhppId=${encodeURIComponent(detailLhpp.id)}`);
                  }}>
                    Catat Pengajuan ke Disnaker
                  </Button>
                )}
              </div>
            </section>
          )}

          {needsRevision && detailLhpp.review_notes && (
            <section className="rounded-lg border-l-4 border-amber-500 bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-950/40 dark:text-amber-100">
              <h3 className="font-semibold">Catatan revisi</h3>
              <p className="mt-1 whitespace-pre-wrap [overflow-wrap:anywhere]">{detailLhpp.review_notes}</p>
            </section>
          )}

          {/* Panel Khusus Inspector: Unggah Dokumen LHPP Word (.docx) Hasil Penyuntingan */}
          {canUpload && (
            <section
              ref={uploadSectionRef}
              className={`rounded-2xl border p-4 space-y-3 transition-colors ${
                focusUpload
                  ? 'border-[#C81E1E]/50 bg-red-50/40 dark:bg-red-950/15 ring-2 ring-[#C81E1E]/15'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/60'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                      <UploadSimple size={16} weight="bold" className="text-[#C81E1E] dark:text-red-400" />
                      Siapkan LHPP untuk Admin
                    </span>
                    {detailLhpp.source_file_id ? (
                      <Badge tone="success">Dokumen Terunggah</Badge>
                    ) : (
                      <Badge tone="warning">Belum Diunggah</Badge>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                    {needsRevision
                      ? 'Pilih berkas revisi Word atau PDF. Tanpa berkas baru, dokumen sebelumnya akan dikirim lagi.'
                      : 'Pilih dokumen Word atau PDF untuk dikirim ke Admin.'}
                  </p>
                </div>
                {detailLhpp.source_file_id && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    touchFriendly
                    icon={Eye}
                    onClick={() => handlePreviewUploadedDoc?.(detailLhpp)}
                  >
                    Lihat Berkas Terunggah
                  </Button>
                )}
              </div>

              {needsInspectionDate && (
                <div className="space-y-1">
                  <label htmlFor="lhpp-inspection-date" className="block font-semibold">Tanggal Pemeriksaan Aktual</label>
                  <input
                    id="lhpp-inspection-date"
                    type="date"
                    max={new Date().toISOString().slice(0, 10)}
                    required
                    value={inspectionDate}
                    onChange={(event) => setInspectionDate(event.target.value)}
                    className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 dark:border-slate-700 dark:bg-slate-900"
                  />
                  {detailLhpp.bap_inspection_date && !detailLhpp.inspection_date && (
                    <p className="text-xs text-slate-500">Tanggal dari BAP. Periksa kesesuaiannya sebelum mengirim.</p>
                  )}
                </div>
              )}

              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 pt-1">
                <input
                  ref={sourceFileInputRef}
                  id="lhpp-source-doc-input"
                  type="file"
                  accept=".docx,.pdf"
                  aria-label="Pilih berkas LHPP (Word atau PDF)"
                  onChange={(e) => setSourceDocFile(e.target.files?.[0] || null)}
                  className="block w-full sm:flex-1 text-xs text-slate-700 dark:text-slate-300 file:mr-3 file:min-h-[44px] sm:file:min-h-[36px] file:rounded-lg file:border file:border-slate-200 dark:file:border-slate-700 file:bg-slate-50 dark:file:bg-slate-800 file:px-3.5 file:py-2 file:text-xs file:font-semibold file:text-slate-800 dark:file:text-slate-100 hover:file:bg-slate-100 dark:hover:file:bg-slate-700 cursor-pointer"
                />
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    touchFriendly
                    icon={UploadSimple}
                    disabled={(!sourceDocFile && !detailLhpp.source_file_id) || (needsInspectionDate && !inspectionDate) || uploadingDoc || submitting}
                    loading={uploadingDoc || submitting}
                    onClick={sourceDocFile ? uploadSourceDocument : () => handleSubmitToAdmin(needsInspectionDate ? inspectionDate : undefined)}
                  >
                    {sourceDocFile ? 'Unggah dan Kirim ke Admin' : 'Kirim ke Admin'}
                  </Button>
                </div>
              </div>
              {sourceDocFile && (
                <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  Berkas terpilih: <span className="font-mono font-semibold text-slate-900 dark:text-white">{sourceDocFile.name}</span> — siap dikirim ke Admin.
                </p>
              )}
            </section>
          )}

          {/* Panel Hanya-Baca untuk Admin & Ahli K3 Pengesah / Manager: Melihat & Mengunduh Dokumen LHPP Unggahan Inspector */}
          {(canManage || isPimpinan || detailLhpp.specialist_ak3_id === currentUserId) &&
            !(canManage && detailLhpp.status === 'MENUNGGU_REVIEW_ADMIN') &&
            !(
              isInspector &&
              currentUserId === detailLhpp.inspector_id &&
              ['DRAF', 'REVISI_INSPECTOR', 'DIKEMBALIKAN', 'PERLU_REVISI', 'SIAP_PREVIEW'].includes(
                detailLhpp.status
              )
            ) && (
            <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/60 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                    <FileDoc size={16} weight="bold" className="text-[#C81E1E] dark:text-red-400" />
                    Dokumen LHPP Unggahan Inspector
                  </span>
                  {detailLhpp.source_file_id ? (
                    <Badge tone="success">Tersedia</Badge>
                  ) : published ? (
                    <Badge tone="success">Arsip PDF Final</Badge>
                  ) : (
                    <Badge tone="warning">Belum Diunggah</Badge>
                  )}
                </div>
                {detailLhpp.source_file_id ? (
                  <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                    Berkas: <span className="font-mono font-semibold text-slate-900 dark:text-white">{detailLhpp.source_file_name || 'LHPP-Inspector.docx'}</span>
                  </p>
                ) : published ? (
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Dokumen final ({detailLhpp.lhpp_no}) siap ditinjau dan diunduh.
                  </p>
                ) : (
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Inspector belum mengunggah berkas LHPP.
                  </p>
                )}
              </div>
              {detailLhpp.source_file_id ? (
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  touchFriendly
                  icon={Eye}
                  onClick={() => handlePreviewUploadedDoc?.(detailLhpp)}
                >
                  Pratinjau &amp; Unduh LHPP
                </Button>
              ) : published ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  touchFriendly
                  icon={Eye}
                  onClick={() => handlePreviewPdf(detailLhpp.id, detailLhpp.lhpp_no || 'LHPP-Final')}
                >
                  Pratinjau &amp; Unduh PDF Final
                </Button>
              ) : null}
            </section>
          )}

          {/* Pemberitahuan jika dokumen masih Draf dan Admin membuka detail */}
          {canManage && ['DRAF', 'SIAP_PREVIEW'].includes(detailLhpp.status) && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 p-3.5 text-xs text-amber-900 dark:text-amber-200">
              Menunggu Inspector mengirim LHPP untuk diperiksa Admin.
            </div>
          )}

          {/* Tahap 2: Panel Review Admin Kantor & Penunjukan Ahli K3 Spesialis */}
          {canManage && !isInspector && detailLhpp.status === 'MENUNGGU_REVIEW_ADMIN' && (
            <section className="rounded-2xl border border-blue-200 dark:border-blue-800 bg-blue-50/40 dark:bg-blue-950/20 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <ShieldCheck size={16} className="text-blue-600" weight="bold" />
                  <span>Periksa LHPP dan Teruskan ke Ahli K3</span>
                </h4>
                <Badge tone="info">Menunggu Pemeriksaan Admin</Badge>
              </div>
              {detailLhpp.source_file_name && (
                <Button variant="outline" size="sm" icon={Eye} onClick={() => handlePreviewUploadedDoc?.(detailLhpp)}>
                  Buka Berkas untuk Diperiksa
                </Button>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label htmlFor="lhpp-approver" className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Pengesah LHPP
                  </label>
                  <select
                    id="lhpp-approver"
                    value={selectedAk3Id}
                    onChange={(e) => {
                      setSelectedAk3Id(e.target.value);
                      setAdminError('');
                    }}
                    disabled={loadingAk3 || submitting}
                    className="w-full h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs text-slate-900 dark:text-slate-100"
                  >
                    <option value="">
                      {ak3LoadFailed ? 'Daftar pengesah gagal dimuat' : loadingAk3
                        ? 'Memuat daftar Ahli K3 kompeten...'
                        : eligibleAk3.length === 0
                          ? 'Tidak ada Ahli K3 berlisensi aktif untuk kategori ini'
                          : 'Pilih Ahli K3 Spesialis...'}
                    </option>
                    {eligibleAk3.map((ak3) => (
                      <option key={ak3.id} value={ak3.id}>
                        {ak3.full_name} [{ROLE_LABELS[ak3.role] || ak3.role}] —{' '}
                        {ak3.category_code || detailLhpp.category_code || 'AK3'} · SKP{' '}
                        {ak3.certificate_no || 'Aktif'} (s.d.{' '}
                        {ak3.valid_until ? formatDate(ak3.valid_until) : '-'})
                      </option>
                    ))}
                  </select>
                  {(() => {
                    const selectedAk3 = eligibleAk3.find((item) => item.id === selectedAk3Id);
                    if (!selectedAk3) return null;
                    return (
                      <div className="mt-1.5 rounded-lg border border-blue-200/80 dark:border-blue-900/60 bg-white/80 dark:bg-slate-900/60 px-2.5 py-1.5 text-[11px] text-slate-700 dark:text-slate-300 space-y-0.5">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {selectedAk3.full_name} · {ROLE_LABELS[selectedAk3.role] || selectedAk3.role}
                        </div>
                        <div>
                          Bidang: {selectedAk3.category_name || selectedAk3.category_code || detailLhpp.category_name || '-'} · SKP: {selectedAk3.certificate_no || '-'}
                        </div>
                        {selectedAk3.scope && <div>Ruang lingkup: {selectedAk3.scope}</div>}
                        <div className="text-emerald-700 dark:text-emerald-400">
                          Status: Aktif s.d. {selectedAk3.valid_until ? formatDate(selectedAk3.valid_until) : '-'}
                        </div>
                      </div>
                    );
                  })()}
                </div>
                <div>
                  <label htmlFor="lhpp-admin-note" className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Catatan pemeriksaan atau alasan revisi
                  </label>
                  <textarea
                    rows={3}
                    id="lhpp-admin-note"
                    aria-invalid={Boolean(adminError)}
                    aria-describedby={adminError ? 'lhpp-admin-note-error' : undefined}
                    value={adminNote}
                    onChange={(e) => {
                      setAdminNote(e.target.value);
                      setAdminError('');
                    }}
                    placeholder="Minimal 5 karakter untuk revisi"
                    className="w-full py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>
              {ak3LoadFailed && (
                <Button type="button" variant="outline" size="sm" onClick={() => setAk3Retry((attempt) => attempt + 1)}>
                  Muat Ulang Daftar Pengesah
                </Button>
              )}
              {!loadingAk3 && !ak3LoadFailed && !eligibleAk3.length && (
                <p className="text-xs">Minta Admin Sistem memperbarui SKP pengesah untuk bidang unit ini.</p>
              )}
              {!detailLhpp.source_file_name && (
                <p role="alert" className="text-xs text-rose-700 dark:text-rose-400">Berkas belum tersedia. Kembalikan ke Inspector dengan catatan agar berkas diunggah.</p>
              )}
              {adminError && <p id="lhpp-admin-note-error" role="alert" className="text-xs font-semibold text-rose-700 dark:text-rose-400">{adminError}</p>}
              <div className="flex flex-wrap items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  icon={ArrowCounterClockwise}
                  disabled={submitting}
                  onClick={async () => {
                    if (adminNote.trim().length < 5) {
                      setAdminError('Alasan pengembalian minimal 5 karakter.');
                      return;
                    }
                    setAdminError('');
                    const ok = await confirm({
                      title: 'Kembalikan LHPP ke Inspector?',
                      message: 'LHPP akan dikembalikan ke Inspector beserta catatan revisi Anda.',
                      confirmLabel: 'Ya, Kembalikan',
                      tone: 'warning'
                    });
                    if (!ok) return;
                    await handleAdminReview?.({ decision: 'RETURN', note: adminNote.trim() });
                  }}
                >
                  Kembalikan ke Inspector
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  icon={CheckCircle}
                  disabled={submitting || loadingAk3 || !selectedAk3Id || !detailLhpp.source_file_name}
                  loading={submitting}
                  onClick={async () => {
                    if (!selectedAk3Id) {
                      setAdminError('Pilih Ahli K3 Spesialis sebelum menyetujui pemeriksaan.');
                      return;
                    }
                    setAdminError('');
                    await handleAdminReview?.({
                      decision: 'APPROVE',
                      specialistAk3Id: selectedAk3Id,
                      note: adminNote.trim() || undefined
                    });
                  }}
                >
                  Teruskan ke Ahli K3
                </Button>
              </div>
            </section>
          )}

          {/* Tahap 3: Pengesahan oleh pemegang kompetensi Ahli K3 Spesialis yang ditunjuk (INSPECTOR maupun MANAGER/PIMPINAN) */}
          {(isInspector || isPimpinan) &&
            !isMarketing &&
            detailLhpp.status === 'MENUNGGU_PENGESAHAN_AK3' &&
            detailLhpp.specialist_ak3_id === currentUserId && (
              <section className="rounded-2xl border border-amber-200 dark:border-amber-800 bg-amber-50/40 dark:bg-amber-950/20 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <ShieldCheck size={16} className="text-amber-600" weight="bold" />
                    <span>Pengesahan Ahli K3 Spesialis</span>
                  </h4>
                  <Badge tone="warning">Ditugaskan ke Anda</Badge>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Bidang kompetensi: <strong>{detailLhpp.category_name || detailLhpp.category_code || '-'}</strong>. Periksa berkas sebelum mengesahkan LHPP atau mengembalikan untuk revisi.
                </p>
                <label htmlFor="lhpp-ak3-note" className="block text-xs font-semibold">Catatan pengesahan atau alasan revisi</label>
                <textarea
                  id="lhpp-ak3-note"
                  aria-invalid={Boolean(ak3Error)}
                  aria-describedby={ak3Error ? 'lhpp-ak3-note-error' : undefined}
                  rows={3}
                  value={ak3Note}
                  onChange={(e) => {
                    setAk3Note(e.target.value);
                    setAk3Error('');
                  }}
                  placeholder="Minimal 5 karakter untuk revisi"
                  className="w-full py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-sm text-slate-900 dark:text-slate-100"
                />
                {ak3Error && <p id="lhpp-ak3-note-error" role="alert" className="text-xs font-semibold text-rose-700 dark:text-rose-400">{ak3Error}</p>}
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    icon={ArrowCounterClockwise}
                    disabled={submitting}
                    onClick={async () => {
                      if (ak3Note.trim().length < 5) {
                        setAk3Error('Alasan pengembalian minimal 5 karakter.');
                        return;
                      }
                      setAk3Error('');
                      const ok = await confirm({
                        title: 'Kembalikan LHPP untuk Perbaikan?',
                        message: 'Dokumen akan dikembalikan untuk direvisi sebelum dapat disahkan.',
                        confirmLabel: 'Ya, Kembalikan',
                        tone: 'warning'
                      });
                      if (!ok) return;
                      await handleAk3Return?.(ak3Note.trim());
                    }}
                  >
                    Kembalikan untuk Perbaikan
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    icon={CheckCircle}
                    disabled={submitting}
                    loading={submitting}
                    onClick={async () => {
                      const ok = await confirm({
                        title: 'Sahkan & Kunci LHPP Permanen?',
                        message: 'Nomor resmi LHPP akan diterbitkan dan dokumen akan dikunci.',
                        confirmLabel: 'Ya, Sahkan LHPP',
                        tone: 'warning'
                      });
                      if (!ok) return;
                      await handleAk3Approve?.(ak3Note.trim());
                    }}
                  >
                    Sahkan LHPP
                  </Button>
                </div>
              </section>
            )}

          <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 dark:bg-slate-800/40 p-3.5 rounded-md border border-slate-200 dark:border-slate-700">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={STATUS_TONE[detailLhpp.status] || 'neutral'}>
                  {LHPP_STATUS_LABELS[detailLhpp.status] || detailLhpp.status}
                </Badge>
                <span className="text-xs font-mono text-slate-700 dark:text-slate-300 font-semibold">
                  Booking: {detailLhpp.po_number || detailLhpp.order_no}
                </span>
                {detailLhpp.bap_no && (
                  <span className="text-xs font-mono text-[#C81E1E] dark:text-red-400 font-bold">
                    · BAP: {detailLhpp.bap_no} ({detailLhpp.bap_status === 'FINAL' ? 'Final' : detailLhpp.bap_status === 'REVISI' ? 'Revisi' : 'Draf'})
                  </span>
                )}
                {published && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[11px] font-semibold">
                    <LockKey size={12} weight="bold" /> Terkunci Final
                  </span>
                )}
              </div>
              {detailLhpp.review_notes && !needsRevision && (
                <p className="mt-1 whitespace-pre-wrap break-words text-sm">Catatan terakhir · {detailLhpp.review_notes}</p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {detailLhpp.status === 'DIKEMBALIKAN' && (
                <span className="text-[11px] font-semibold text-rose-700 dark:text-rose-400">
                  Menunggu perbaikan Ahli K3. Dokumen tidak dapat difinalisasi sebelum diajukan ulang.
                </span>
              )}
              {(() => {
                // Admin & Manager hanya melihat & mengunduh via panel khusus "Dokumen LHPP Unggahan Inspector" (1 tombol saja)
                if (((canManage || isPimpinan) && !isInspector) || (canUpload && detailLhpp.source_file_id)) {
                  return null;
                }

                if (detailLhpp.source_file_id && (detailLhpp.ak3_approved_at || !published)) {
                  return <Button type="button" icon={Eye} onClick={() => handlePreviewUploadedDoc(detailLhpp)}>
                    {published ? 'Buka Dokumen Disahkan' : 'Tinjau Berkas Inspector'}
                  </Button>;
                }
                const isFinal = published;
                const lhppName = detailLhpp.lhpp_no || 'Draf-LHPP';
                const primaryPreview = isFinal
                  ? () => handlePreviewPdf(detailLhpp.id, lhppName)
                  : () => (handlePreviewDocx || handleDownloadDocx || handlePreviewPdf)(detailLhpp.id, lhppName);
                const primaryLabel = isFinal ? 'Pratinjau & Unduh LHPP (PDF)' : 'Pratinjau & Unduh LHPP (.docx)';
                const altItems = [
                  !isFinal && {
                    label: 'Pratinjau Format PDF',
                    icon: FilePdf,
                    onClick: () => handlePreviewPdf(detailLhpp.id, lhppName)
                  },
                  isFinal && (handlePreviewDocx || handleDownloadDocx) && {
                    label: 'Pratinjau Format Word (.docx)',
                    icon: FileDoc,
                    onClick: () => (handlePreviewDocx || handleDownloadDocx)(detailLhpp.id, lhppName)
                  },
                  detailLhpp.inspection_id && handleDownloadRecommendationsPdf && {
                    label: 'Unduh Lembar Temuan (PDF)',
                    icon: WarningOctagon,
                    onClick: () => handleDownloadRecommendationsPdf(detailLhpp.inspection_id, detailLhpp.lhpp_no || 'LHPP')
                  }
                ].filter(Boolean);

                return (
                  <>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      touchFriendly
                      icon={Eye}
                      onClick={primaryPreview}
                    >
                      {primaryLabel}
                    </Button>
                    {altItems.length > 0 && (
                      <ActionMenu label="Format Dokumen Lain" items={altItems} />
                    )}
                  </>
                );
              })()}
            </div>
          </div>

          {/* Ringkasan SLA Durasi Inspector & Progres Distribusi */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <span className="text-[11px] text-slate-500 block">Durasi Pengerjaan Inspector</span>
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <Badge tone={SLA_TONE[detailLhpp.inspectorDuration?.color] || 'neutral'}>
                  {detailLhpp.inspectorDuration?.days !== null && detailLhpp.inspectorDuration?.days !== undefined
                    ? `${detailLhpp.inspectorDuration.label} · ${detailLhpp.inspectorDuration.days} hari`
                    : detailLhpp.inspectorDuration?.label || 'Belum Dimulai'}
                </Badge>
                {detailLhpp.inspectorDuration?.stopped && !detailLhpp.inspectorDuration?.hasOpenRevision && (
                  <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-semibold">
                    Selesai dikirim
                  </span>
                )}
                {detailLhpp.inspectorDuration?.hasOpenRevision && (
                  <span className="text-[10px] text-rose-700 dark:text-rose-400 font-semibold">
                    Revisi berjalan
                  </span>
                )}
              </div>
              {detailLhpp.first_submitted_at && (
                <span className="text-[10px] text-slate-500 block mt-0.5">
                  Kirim awal: {formatDate(detailLhpp.first_submitted_at)}
                  {detailLhpp.inspectorDuration?.initialDays ? ` (${detailLhpp.inspectorDuration.initialDays} hari)` : ''}
                </span>
              )}
              {(detailLhpp.inspectorDuration?.totalRevisionDays > 0 || detailLhpp.inspectorDuration?.hasOpenRevision) && (
                <span className="text-[10px] text-slate-600 dark:text-slate-400 block mt-0.5">
                  Total revisi: {detailLhpp.inspectorDuration?.totalRevisionDays || 0} hari
                  {detailLhpp.inspectorDuration?.openRevisionDays > 0 ? ` (revisi aktif ${detailLhpp.inspectorDuration.openRevisionDays} hari)` : ''}
                  {detailLhpp.inspectorDuration?.totalProcessDays ? ` · Total proses: ${detailLhpp.inspectorDuration.totalProcessDays} hari` : ''}
                </span>
              )}
            </div>
            <div>
              <span className="text-[11px] text-slate-500 block">Progres Pengesahan Ahli K3</span>
              <div className="mt-1 font-semibold text-slate-900 dark:text-white">
                {detailLhpp.ak3_approver_name || detailLhpp.specialist_ak3_name || 'Belum ditunjuk'}
              </div>
              {(detailLhpp.ak3_approver_role || detailLhpp.specialist_ak3_role) && (
                <span className="text-[10px] text-slate-500 block">
                  Peran: {ROLE_LABELS[detailLhpp.ak3_approver_role || detailLhpp.specialist_ak3_role] || detailLhpp.ak3_approver_role || detailLhpp.specialist_ak3_role}
                </span>
              )}
              {detailLhpp.ak3_certificate_no && (
                <span className="text-[10px] text-slate-600 dark:text-slate-300 block">
                  {detailLhpp.ak3_competency_category_code ? `${detailLhpp.ak3_competency_category_code} · ` : ''}SKP {detailLhpp.ak3_certificate_no}
                </span>
              )}
              <span className="text-[10px] text-slate-500 block">
                {detailLhpp.ak3_approved_at
                  ? `Disahkan: ${formatDate(detailLhpp.ak3_approved_at)} · v${detailLhpp.ak3_approved_version || detailLhpp.version || 1}`
                  : detailLhpp.ak3_approval_status === 'BELUM_DISAHKAN'
                    ? 'Menunggu Pengesahan'
                    : detailLhpp.ak3_approval_status === 'DISETUJUI'
                      ? 'Disahkan'
                      : detailLhpp.ak3_approval_status === 'DIKEMBALIKAN'
                        ? 'Dikembalikan'
                        : '-'}
              </span>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 block">Status Distribusi LHPP</span>
              <div className="mt-1 font-semibold text-slate-900 dark:text-white">
                {detailLhpp.distributionPhase?.label || 'Menunggu Pengesahan'}
              </div>
              <span className="text-[10px] text-slate-500 block">
                Klien: {LHPP_DISTRIBUTION_STATUS_LABELS[detailLhpp.client_distribution_status] || 'Belum Dikirim'} · Dinas: {LHPP_DISTRIBUTION_STATUS_LABELS[detailLhpp.dinas_distribution_status] || 'Belum Dikirim'}
              </span>
            </div>
          </div>

          {/* Tahap 4 & 5: Distribusi Terpisah (Klien & Dinas) */}
          {canDeliver &&
            !isMarketing &&
            ['MENUNGGU_DISTRIBUSI_ADMIN', 'DISTRIBUSI_PROSES', 'SELESAI_DISTRIBUSI', 'FINAL', 'TERBIT'].includes(
              detailLhpp.status
            ) && (
              <section ref={distributionRef} tabIndex={-1} aria-label="Pengiriman LHPP" className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/50 p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                    Pengiriman LHPP
                  </h4>
                  <Badge tone={detailLhpp.distributionPhase?.isComplete ? 'success' : 'info'}>
                    {detailLhpp.distributionPhase?.label || 'Menunggu Distribusi'}
                  </Badge>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  {/* Distribusi Klien */}
                  {detailLhpp.requires_client_distribution !== false && (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3.5 space-y-2.5 bg-slate-50/60 dark:bg-slate-800/40">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 dark:text-white">Pengiriman ke Klien</span>
                      <Badge tone={SLA_TONE[detailLhpp.clientDistributionDuration?.color] || 'neutral'}>
                        {detailLhpp.clientDistributionDuration?.days !== null &&
                        detailLhpp.clientDistributionDuration?.days !== undefined
                          ? `${detailLhpp.clientDistributionDuration.label} · ${detailLhpp.clientDistributionDuration.days} hari`
                          : LHPP_DISTRIBUTION_STATUS_LABELS[detailLhpp.client_distribution_status] || 'Belum Dikirim'}
                      </Badge>
                    </div>
                    <div className="space-y-2">
                      <div>
                        <label htmlFor="lhpp-client-status" className="block text-[11px] font-semibold text-slate-600 mb-0.5">Status</label>
                        <select id="lhpp-client-status"
                          value={clientDistForm.status}
                          onChange={(e) => setClientDistForm((p) => ({ ...p, status: e.target.value }))}
                          className="w-full h-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs"
                        >
                          {Object.entries(LHPP_DISTRIBUTION_STATUS_LABELS).map(([k, v]) => (
                            <option key={k} value={k} disabled={
                              detailLhpp.client_distribution_status === 'DITERIMA'
                                ? k !== 'DITERIMA'
                                : k === 'DITERIMA' && detailLhpp.client_distribution_status !== 'DIKIRIM'
                            }>
                              {v}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label htmlFor="lhpp-client-sentAt" className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                          Tanggal Pengiriman Aktual
                        </label>
                        <input id="lhpp-client-sentAt"
                          type="date"
                          value={clientDistForm.sentAt}
                          onChange={(e) => setClientDistForm((p) => ({ ...p, sentAt: e.target.value }))}
                          className="w-full h-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs"
                        />
                      </div>
                      <div>
                        <label htmlFor="lhpp-client-referenceNo" className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                          Nomor Surat / Resi
                        </label>
                        <input id="lhpp-client-referenceNo"
                          type="text"
                          value={clientDistForm.referenceNo}
                          onChange={(e) => setClientDistForm((p) => ({ ...p, referenceNo: e.target.value }))}
                          placeholder="No. surat pengiriman klien..."
                          className="w-full h-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs"
                        />
                      </div>
                      <div>
                        <label htmlFor="lhpp-client-notes" className="block text-[11px] font-semibold text-slate-600 mb-0.5">Catatan</label>
                        <input id="lhpp-client-notes"
                          type="text"
                          value={clientDistForm.notes}
                          onChange={(e) => setClientDistForm((p) => ({ ...p, notes: e.target.value }))}
                          placeholder="Catatan pengiriman klien..."
                          className="w-full h-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs"
                        />
                      </div>
                      {detailLhpp.client_sent_at &&
                        clientDistForm.sentAt !== String(detailLhpp.client_sent_at).slice(0, 10) && (
                          <div>
                            <label htmlFor="lhpp-client-reason" className="block text-[11px] font-semibold text-rose-700 mb-0.5">
                              Alasan Perubahan Tanggal Pengiriman *
                            </label>
                            <input id="lhpp-client-reason"
                              type="text"
                              value={clientDistForm.reason}
                              onChange={(e) => setClientDistForm((p) => ({ ...p, reason: e.target.value }))}
                              placeholder="Wajib diisi saat mengubah tanggal sebelumnya..."
                              className="w-full h-8 rounded border border-rose-300 bg-white dark:bg-slate-900 px-2 text-xs"
                            />
                          </div>
                        )}
                      {clientDistForm.status === 'DITERIMA' && (
                        <p>Pastikan resi atau catatan penerima sudah terisi.</p>
                      )}
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        disabled={submitting || (['DIKIRIM', 'DITERIMA'].includes(clientDistForm.status) && !clientDistForm.sentAt)}
                        onClick={() =>
                          handleUpdateDistribution?.({
                            destination: 'KLIEN',
                            status: clientDistForm.status,
                            sentAt: clientDistForm.sentAt || null,
                            referenceNo: clientDistForm.referenceNo || null,
                            notes: clientDistForm.notes || null,
                            reason: clientDistForm.reason || undefined
                          })
                        }
                      >
                        Simpan Distribusi Klien
                      </Button>
                    </div>
                  </div>
                  )}

                  {/* Distribusi Dinas */}
                  {detailLhpp.requires_dinas_distribution !== false && (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3.5 space-y-2.5 bg-slate-50/60 dark:bg-slate-800/40">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 dark:text-white">Pengiriman ke Dinas</span>
                      <Badge tone={SLA_TONE[detailLhpp.dinasDistributionDuration?.color] || 'neutral'}>
                        {detailLhpp.dinasDistributionDuration?.days !== null &&
                        detailLhpp.dinasDistributionDuration?.days !== undefined
                          ? `${detailLhpp.dinasDistributionDuration.label} · ${detailLhpp.dinasDistributionDuration.days} hari`
                          : LHPP_DISTRIBUTION_STATUS_LABELS[detailLhpp.dinas_distribution_status] || 'Belum Dikirim'}
                      </Badge>
                    </div>
                    <div className="space-y-2">
                      <div>
                        <label htmlFor="lhpp-dinas-status" className="block text-[11px] font-semibold text-slate-600 mb-0.5">Status</label>
                        <select id="lhpp-dinas-status"
                          value={dinasDistForm.status}
                          onChange={(e) => setDinasDistForm((p) => ({ ...p, status: e.target.value }))}
                          className="w-full h-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs"
                        >
                          {Object.entries(LHPP_DISTRIBUTION_STATUS_LABELS).map(([k, v]) => (
                            <option key={k} value={k} disabled={
                              detailLhpp.dinas_distribution_status === 'DITERIMA'
                                ? k !== 'DITERIMA'
                                : k === 'DITERIMA' && detailLhpp.dinas_distribution_status !== 'DIKIRIM'
                            }>
                              {v}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label htmlFor="lhpp-dinas-sentAt" className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                          Tanggal Pengiriman Aktual
                        </label>
                        <input id="lhpp-dinas-sentAt"
                          type="date"
                          value={dinasDistForm.sentAt}
                          onChange={(e) => setDinasDistForm((p) => ({ ...p, sentAt: e.target.value }))}
                          className="w-full h-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs"
                        />
                      </div>
                      <div>
                        <label htmlFor="lhpp-dinas-referenceNo" className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                          Nomor Surat / Tanda Terima
                        </label>
                        <input id="lhpp-dinas-referenceNo"
                          type="text"
                          value={dinasDistForm.referenceNo}
                          onChange={(e) => setDinasDistForm((p) => ({ ...p, referenceNo: e.target.value }))}
                          placeholder="No. pengajuan / resi dinas..."
                          className="w-full h-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs"
                        />
                      </div>
                      <div>
                        <label htmlFor="lhpp-dinas-notes" className="block text-[11px] font-semibold text-slate-600 mb-0.5">Catatan</label>
                        <input id="lhpp-dinas-notes"
                          type="text"
                          value={dinasDistForm.notes}
                          onChange={(e) => setDinasDistForm((p) => ({ ...p, notes: e.target.value }))}
                          placeholder="Catatan pengiriman dinas..."
                          className="w-full h-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs"
                        />
                      </div>
                      {detailLhpp.dinas_sent_at &&
                        dinasDistForm.sentAt !== String(detailLhpp.dinas_sent_at).slice(0, 10) && (
                          <div>
                            <label htmlFor="lhpp-dinas-reason" className="block text-[11px] font-semibold text-rose-700 mb-0.5">
                              Alasan Perubahan Tanggal Pengiriman *
                            </label>
                            <input id="lhpp-dinas-reason"
                              type="text"
                              value={dinasDistForm.reason}
                              onChange={(e) => setDinasDistForm((p) => ({ ...p, reason: e.target.value }))}
                              placeholder="Wajib diisi saat mengubah tanggal sebelumnya..."
                              className="w-full h-8 rounded border border-rose-300 bg-white dark:bg-slate-900 px-2 text-xs"
                            />
                          </div>
                        )}
                      {dinasDistForm.status === 'DITERIMA' && (
                        <p>Pastikan resi atau catatan penerima sudah terisi.</p>
                      )}
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        disabled={submitting || (['DIKIRIM', 'DITERIMA'].includes(dinasDistForm.status) && !dinasDistForm.sentAt)}
                        onClick={() =>
                          handleUpdateDistribution?.({
                            destination: 'DINAS',
                            status: dinasDistForm.status,
                            sentAt: dinasDistForm.sentAt || null,
                            referenceNo: dinasDistForm.referenceNo || null,
                            notes: dinasDistForm.notes || null,
                            reason: dinasDistForm.reason || undefined
                          })
                        }
                      >
                        Simpan Distribusi Dinas
                      </Button>
                    </div>
                  </div>
                  )}
                </div>

                {(detailLhpp.distributionHistory || []).length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                      Riwayat Perubahan Distribusi ({detailLhpp.distributionHistory.length})
                    </span>
                    {detailLhpp.distributionHistory.map((h) => (
                      <div
                        key={h.id}
                        className="text-[11px] bg-slate-50 dark:bg-slate-800 rounded px-2.5 py-1.5 flex flex-wrap justify-between gap-2 border border-slate-200 dark:border-slate-700"
                      >
                        <span>
                          <strong>[{h.destination === 'DINAS' ? 'Disnaker' : h.destination === 'KLIEN' ? 'Klien' : h.destination}]</strong> {LHPP_DISTRIBUTION_STATUS_LABELS[h.previous_status] || h.previous_status || '-'} &rarr; {LHPP_DISTRIBUTION_STATUS_LABELS[h.new_status] || h.new_status}
                          {h.recipient_name && ` · Penerima: ${h.recipient_name}`}
                          {h.reason ? ` · Alasan: ${h.reason}` : ''}
                        </span>
                        <span className="text-slate-500">
                          {h.actor_name || '—'} · Dicatat {formatDateTime(h.created_at)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

          {/* Ringkasan Identitas Unit & Pemeriksaan */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/40 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            <div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Perusahaan Klien</span>
              <span className="font-semibold text-slate-900 dark:text-white">{detailLhpp.client_name || '-'}</span>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Objek Uji K3</span>
              <span className="font-semibold text-slate-900 dark:text-white">
                {detailLhpp.object_name || '-'}
                {detailLhpp.serial_number ? ` · SN: ${detailLhpp.serial_number}` : ''}
              </span>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Ahli K3 / Inspector</span>
              <span className="font-semibold text-slate-900 dark:text-white">{detailLhpp.inspector_name || '-'}</span>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Bidang &amp; Kapasitas</span>
              <span className="font-medium text-slate-800 dark:text-slate-200">
                {detailLhpp.domain_name || detailLhpp.category_name || '-'}
                {detailLhpp.capacity ? ` · ${detailLhpp.capacity}` : ''}
              </span>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Tanggal Pemeriksaan</span>
              <span className="font-medium text-slate-800 dark:text-slate-200">
                {detailLhpp.inspection_date ? formatDate(detailLhpp.inspection_date) : '-'}
              </span>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Masa Berlaku Rekomendasi</span>
              <span className="font-medium text-slate-800 dark:text-slate-200">
                {detailLhpp.recommended_valid_until ? formatDate(detailLhpp.recommended_valid_until) : '-'}
              </span>
            </div>
          </div>

          {returnMode && (
            <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/60 dark:bg-rose-950/20 p-4 space-y-3">
              <div>
                <label className="block text-xs font-bold text-rose-900 dark:text-rose-300">
                  Catatan Perbaikan untuk Ahli K3 *
                </label>
                <p className="text-[11px] text-rose-800/90 dark:text-rose-400/90 mt-0.5">
                  Jelaskan data atau kesimpulan yang harus diperbaiki. Unit alat akan kembali ke tahap
                  revisi dan dokumen tidak dapat difinalisasi sampai Ahli K3 mengajukannya kembali.
                </p>
              </div>
              <textarea
                rows={3}
                value={returnNote}
                onChange={(e) => setReturnNote(e.target.value)}
                placeholder="Contoh: Kesimpulan unit Overhead Crane seharusnya TIDAK MEMENUHI SYARAT karena temuan limit switch tidak berfungsi."
                className="w-full rounded-lg border border-rose-300 dark:border-rose-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              />
              {returnError && (
                <p className="text-[11px] font-semibold text-rose-700 dark:text-rose-400">{returnError}</p>
              )}
              <div className="flex flex-wrap items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setReturnMode(false);
                    setReturnError('');
                  }}
                >
                  Batal
                </Button>
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  disabled={submitting || returnNote.trim().length < 10}
                  loading={submitting}
                  onClick={submitReturn}
                >
                  Kembalikan ke Ahli K3
                </Button>
              </div>
            </div>
          )}

          {/* Ringkasan Tautan BAP Terkait */}
          {detailLhpp.bap_id && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 px-4 py-3 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-bold text-slate-900 dark:text-white">Berita Acara (BAP):</span>
                <span className="font-mono text-slate-600 dark:text-slate-300 truncate">
                  {detailLhpp.bap_no || '-'}
                </span>
                <Badge tone={detailLhpp.bap_status === 'FINAL' ? 'success' : 'warning'}>
                  {detailLhpp.bap_status === 'FINAL' ? 'BAP Final' : 'Draf BAP'}
                </Badge>
              </div>
              <button
                type="button"
                onClick={() => handlePreviewBapPdf(detailLhpp.bap_id, detailLhpp.bap_no)}
                className="min-h-[36px] text-xs font-semibold px-3 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Eye size={14} />
                <span>Pratinjau &amp; Unduh BAP</span>
              </button>
            </div>
          )}

          {isPimpinan &&
            !(
              detailLhpp.status === 'MENUNGGU_PENGESAHAN_AK3' &&
              detailLhpp.specialist_ak3_id === currentUserId
            ) && (
              <div className="p-3.5 rounded-lg bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 text-xs text-blue-900 dark:text-blue-300 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-blue-500" />
                <span>
                  <strong>Mode Hanya Baca:</strong> Anda dapat memantau status dan mengunduh dokumen. Pengesahan aktif jika ditugaskan sebagai Ahli K3 Spesialis.
                </span>
              </div>
            )}

          {/* Dokumentasi Pemeriksaan (khusus Inspector) */}
          {isInspector && !isMarketing && (detailLhpp.inspector_id === currentUserId || detailLhpp.photos?.length > 0) && (
            <LhppPhotosSection
              key={detailLhpp.id}
              detailLhpp={detailLhpp}
              isInspector={detailLhpp.inspector_id === currentUserId}
              photoFile={photoFile}
              setPhotoFile={setPhotoFile}
              photoCaption={photoCaption}
              setPhotoCaption={setPhotoCaption}
              uploadingPhoto={uploadingPhoto}
              handleUploadPhoto={handleUploadPhoto}
              onUpdatePhotoCaption={handleUpdatePhotoCaption}
              handleDeletePhoto={handleDeletePhoto}
            />
          )}

          {/* Timeline Perjalanan LHPP (Hanya Tahapan Aktif) */}
          {(Array.isArray(detailLhpp.timeline) ? detailLhpp.timeline : detailLhpp.timeline?.stages || []).length > 0 && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/40 p-4 space-y-2.5 text-xs">
              <div className="font-bold uppercase tracking-wider text-slate-500 text-[11px]">
                Riwayat Tahapan LHPP
              </div>
              <ol className="space-y-1.5 border-l-2 border-slate-200 dark:border-slate-700 pl-3.5 ml-1.5">
                {(Array.isArray(detailLhpp.timeline) ? detailLhpp.timeline : detailLhpp.timeline?.stages || []).map((st) => (
                  <li key={`${st.key}-${st.step}`} className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {st.step}. {st.label}
                      {st.actor ? ` (${st.actor})` : ''}
                    </span>
                    <span className="text-[11px] text-slate-500">{st.at ? formatDate(st.at) : '-'}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}

          {/* Pencatatan Distribusi Dokumen LHPP (hanya setelah LHPP disahkan) */}
          {published && (
            <LhppDeliverySection
              detailLhpp={detailLhpp}
              canDeliver={canDeliver && !isPimpinan && !isMarketing}
              deliveryForm={deliveryForm}
              setDeliveryForm={setDeliveryForm}
              submitting={submitting}
              handleRecordDelivery={handleRecordDelivery}
            />
          )}
        </div>
      )}
    </Modal>
  );
}
