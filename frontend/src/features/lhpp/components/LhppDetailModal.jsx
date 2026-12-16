import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import {
  ArrowCounterClockwise,
  ArrowRight,
  CheckCircle,
  Eye,
  FileDoc,
  FilePdf,
  LockKey,
  PaperPlaneTilt,
  ShieldCheck,
  UploadSimple,
  WarningCircle,
  WarningOctagon
} from '@phosphor-icons/react';
import { api } from '../../../lib/api/axios.js';
import { useToast } from '../../../components/ui/FeedbackProvider.jsx';
import { Badge } from '../../../components/ui/Badge.jsx';
import { Button } from '../../../components/ui/Button.jsx';
import { ActionMenu } from '../../../components/ui/ActionMenu.jsx';
import { Modal } from '../../../components/ui/Modal.jsx';
import { formatDate, LHPP_STATUS_LABELS } from '../../../lib/utils/format.js';
import { SLA_TONE, STATUS_TONE } from '../lhppConstants.js';
import { LHPP_DISTRIBUTION_STATUS_LABELS } from '../../../lib/utils/format.js';
import { LhppPhotosSection } from './LhppPhotosSection.jsx';
import { LhppDeliverySection } from './LhppDeliverySection.jsx';

export function LhppDetailModal({
  open,
  onClose,
  detailLhpp,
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
  const toast = useToast();
  const navigate = useNavigate();
  const published = ['FINAL', 'TERBIT', 'MENUNGGU_DISTRIBUSI_ADMIN', 'DISTRIBUSI_PROSES', 'SELESAI_DISTRIBUSI'].includes(detailLhpp?.status);
  const [returnMode, setReturnMode] = useState(false);
  const [returnNote, setReturnNote] = useState('');
  const [returnError, setReturnError] = useState('');
  const [validating, setValidating] = useState(false);
  const [validationResult, setValidationResult] = useState(null);
  const [sourceDocFile, setSourceDocFile] = useState(null);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [eligibleAk3, setEligibleAk3] = useState([]);
  const [loadingAk3, setLoadingAk3] = useState(false);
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
  const sourceFileInputRef = useRef(null);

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
    api
      .get('/lhpp/eligible-ak3', { params: { lhppId: detailLhpp.id } })
      .then((res) => {
        if (!active) return;
        const list = res.data?.items || [];
        setEligibleAk3(list);
        if (!selectedAk3Id && list.length === 1) {
          setSelectedAk3Id(list[0].id);
        }
      })
      .catch(() => {
        if (active) setEligibleAk3([]);
      })
      .finally(() => {
        if (active) setLoadingAk3(false);
      });
    return () => {
      active = false;
    };
  }, [open, canManage, detailLhpp?.id, detailLhpp?.status, selectedAk3Id]);

  useEffect(() => {
    if (open && focusUpload && uploadSectionRef.current) {
      const timer = setTimeout(() => {
        uploadSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [open, focusUpload, detailLhpp?.id]);

  const handleValidate = async () => {
    if (!detailLhpp?.id) return;
    setValidating(true);
    try {
      const res = await api.post(`/lhpp/${detailLhpp.id}/validate`);
      const val = res.data?.data || res.data;
      setValidationResult(val);
      if (val.valid) {
        toast('Semua persyaratan teknis dan dokumen LHPP lengkap. Siap difinalisasi.', 'success');
      } else {
        toast(`Ditemukan ${val.missingCount || (val.missingFields || []).length} butir data belum lengkap.`, 'warning');
      }
    } catch (err) {
      toast(err.response?.data?.error?.message || 'Gagal memvalidasi kelengkapan LHPP.', 'error');
    } finally {
      setValidating(false);
    }
  };

  const handleUpdatePhotoCaption = async (photoId, caption) => {
    if (!detailLhpp?.id || !photoId) return;
    try {
      await api.patch(`/lhpp/${detailLhpp.id}/photos/${photoId}`, {
        caption: String(caption || '').trim()
      });
      toast('Keterangan foto LHPP berhasil diperbarui.', 'success');
      if (handleRefreshDetail) {
        await handleRefreshDetail(detailLhpp.id);
      }
    } catch (err) {
      toast(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Gagal memperbarui keterangan foto LHPP.',
        'error'
      );
    }
  };

  const uploadSourceDocument = async () => {
    if (!detailLhpp?.id || !sourceDocFile) return;
    setUploadingDoc(true);
    try {
      const fd = new FormData();
      fd.append('file', sourceDocFile);
      fd.append('caption', 'Dokumen LHPP hasil penyuntingan Inspector');
      await api.post(`/lhpp/${detailLhpp.id}/document`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      toast('Dokumen LHPP berhasil diunggah. Anda masih dapat memperbarui file kapan saja sebelum dikirim ke Admin Kantor.', 'success');
      setSourceDocFile(null);
      if (sourceFileInputRef.current) {
        sourceFileInputRef.current.value = '';
      }
      await handleRefreshDetail?.();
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
      title={detailLhpp ? `Dokumen LHPP ${detailLhpp.lhpp_no || '(Draf Menunggu QC)'}` : 'Detail LHPP'}
      size="xl"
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
          {/* Progress 5 Tahap & Panduan Langkah Berikutnya */}
          {(() => {
            const st = detailLhpp.status;
            const stageIdx =
              st === 'SELESAI_DISTRIBUSI'
                ? 4
                : ['MENUNGGU_DISTRIBUSI_ADMIN', 'DISTRIBUSI_PROSES', 'FINAL', 'TERBIT'].includes(st)
                  ? 3
                  : st === 'MENUNGGU_PENGESAHAN_AK3'
                    ? 2
                    : st === 'MENUNGGU_REVIEW_ADMIN'
                      ? 1
                      : 0;
            const steps = [
              '1. Kirim LHPP',
              '2. Review Admin',
              '3. Sahkan AK3',
              '4. Distribusi',
              '5. Suket Disnaker'
            ];
            const nextHint =
              stageIdx === 0
                ? 'Langkah berikutnya (Inspector): Unduh draf Word, lengkapi Bab II–VII, unggah kembali berkasnya, lalu klik "Kirim ke Admin".'
                : stageIdx === 1
                  ? 'Langkah berikutnya (Admin Kantor): Periksa berkas unggahan Inspector, lalu setujui & teruskan ke Ahli K3 Spesialis (atau kembalikan revisi).'
                  : stageIdx === 2
                    ? 'Langkah berikutnya (Ahli K3 Spesialis): Tinjau berkas hasil review Admin lalu klik "Sahkan LHPP" untuk menerbitkan nomor resmi.'
                    : stageIdx === 3
                      ? 'LHPP sudah disahkan AK3. Langkah berikutnya (Admin Kantor): Catat pengiriman ke Klien & Dinas di bawah, lalu lanjut daftarkan pengajuan Suket Disnaker.'
                      : 'Distribusi LHPP selesai. Pastikan pengajuan Suket Disnaker sudah terdaftar & diperbarui hingga terbit.';

            return (
              <div className="rounded-xl border border-black/[0.08] dark:border-white/[0.09] bg-white dark:bg-[#151821] p-3.5 space-y-2.5 shadow-2xs">
                <div className="grid grid-cols-5 gap-1.5">
                  {steps.map((label, idx) => {
                    const isDone = idx < stageIdx;
                    const isCurrent = idx === stageIdx;
                    return (
                      <div
                        key={label}
                        className={`rounded-lg px-2 py-1.5 text-center text-[10px] sm:text-[11px] font-semibold truncate border ${
                          isDone
                            ? 'bg-emerald-50 dark:bg-emerald-950/35 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                            : isCurrent
                              ? 'bg-[#C81E1E] text-white border-[#C81E1E]'
                              : 'bg-slate-50 dark:bg-slate-800/50 text-slate-400 dark:text-slate-500 border-slate-200/80 dark:border-slate-700/70'
                        }`}
                        title={label}
                      >
                        {label}
                      </div>
                    );
                  })}
                </div>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-0.5">
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{nextHint}</p>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {canManage && published && detailLhpp.object_id && (
                      <Button
                        type="button"
                        variant="primary"
                        size="xs"
                        icon={ArrowRight}
                        onClick={() => {
                          onClose?.();
                          navigate(
                            `/app/suket?action=create&objectId=${encodeURIComponent(detailLhpp.object_id)}&lhppId=${encodeURIComponent(detailLhpp.id)}`
                          );
                        }}
                      >
                        Ajukan Suket Disnaker
                      </Button>
                    )}
                    {canManage && detailLhpp.bap_id && detailLhpp.bap_status !== 'FINAL' && (
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        onClick={() => {
                          onClose?.();
                          navigate(`/app/bap?bapId=${encodeURIComponent(detailLhpp.bap_id)}`);
                        }}
                      >
                        Buka BAP ({detailLhpp.bap_status || 'DRAF'})
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            );
          })()}

          <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 dark:bg-slate-800/40 p-3.5 rounded-md border border-slate-200 dark:border-slate-700">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={STATUS_TONE[detailLhpp.status] || 'neutral'}>
                  {LHPP_STATUS_LABELS[detailLhpp.status] || detailLhpp.status}
                </Badge>
                <span className="text-xs font-mono text-slate-700 dark:text-slate-300 font-semibold">
                  PO: {detailLhpp.po_number || detailLhpp.order_no}
                </span>
                {detailLhpp.bap_no && (
                  <span className="text-xs font-mono text-[#C81E1E] dark:text-red-400 font-bold">
                    · BAP: {detailLhpp.bap_no} ({detailLhpp.bap_status})
                  </span>
                )}
                {detailLhpp.verification_code && (
                  <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                    · Kode QR: {detailLhpp.verification_code}
                  </span>
                )}
                {published && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[11px] font-semibold">
                    <LockKey size={12} weight="bold" /> Terkunci (SHA-256)
                  </span>
                )}
              </div>
              {detailLhpp.review_notes && (
                <p className="mt-1 text-xs text-red-700 dark:text-red-400 font-semibold">
                  Catatan Review Terakhir: {detailLhpp.review_notes}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {canManage && detailLhpp.status === 'SIAP_PREVIEW' && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  icon={ShieldCheck}
                  disabled={validating || submitting}
                  loading={validating}
                  onClick={handleValidate}
                >
                  Validasi Kelengkapan
                </Button>
              )}
              {detailLhpp.status === 'SIAP_PREVIEW' && canManage && (
                <>
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    icon={ArrowCounterClockwise}
                    disabled={submitting}
                    onClick={() => {
                      setReturnError('');
                      setReturnMode((v) => !v);
                    }}
                  >
                    Kembalikan
                  </Button>
                </>
              )}
              {detailLhpp.status === 'DIKEMBALIKAN' && (
                <span className="text-[11px] font-semibold text-rose-700 dark:text-rose-400">
                  Menunggu perbaikan Ahli K3. Dokumen tidak dapat difinalisasi sebelum diajukan ulang.
                </span>
              )}
              {(() => {
                // Admin hanya melihat & mengunduh via panel khusus "Dokumen LHPP Unggahan Inspector" (1 tombol saja)
                if (canManage && !isInspector) {
                  return null;
                }

                if (detailLhpp.source_file_id && (detailLhpp.ak3_approved_at || !published)) {
                  return <Button type="button" icon={Eye} onClick={() => handlePreviewUploadedDoc(detailLhpp)}>
                    {published ? 'Buka dokumen yang disahkan' : 'Tinjau berkas Inspector'}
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
                {detailLhpp.inspectorDuration?.stopped && (
                  <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-semibold">
                    (Berhenti saat dikirim)
                  </span>
                )}
              </div>
              {detailLhpp.first_submitted_at && (
                <span className="text-[10px] text-slate-500 block mt-0.5">
                  Kirim awal: {formatDate(detailLhpp.first_submitted_at)}
                </span>
              )}
            </div>
            <div>
              <span className="text-[11px] text-slate-500 block">Progres Pengesahan Ahli K3</span>
              <div className="mt-1 font-semibold text-slate-900 dark:text-white">
                {detailLhpp.specialist_ak3_name || 'Belum ditunjuk'}
              </div>
              <span className="text-[10px] text-slate-500 block">
                {detailLhpp.ak3_approved_at
                  ? `Disahkan: ${formatDate(detailLhpp.ak3_approved_at)}`
                  : detailLhpp.ak3_approval_status || '-'}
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

          {/* Panel Khusus Inspector: Unggah Dokumen LHPP Word (.docx) Hasil Penyuntingan */}
          {['DRAF', 'REVISI_INSPECTOR', 'DIKEMBALIKAN', 'PERLU_REVISI', 'SIAP_PREVIEW'].includes(detailLhpp.status) && isInspector && currentUserId === detailLhpp.inspector_id && !isMarketing && (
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
                      Unggah Dokumen LHPP (.docx / .pdf)
                    </span>
                    {detailLhpp.source_file_id ? (
                      <Badge tone="success">Dokumen Terunggah</Badge>
                    ) : (
                      <Badge tone="warning">Belum Diunggah</Badge>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                    Unduh draf Word 8 bab, lengkapi BAB II–VII di kantor, lalu unggah file hasilnya di sini. Berkas dapat diganti sebelum dikirim untuk review atau saat revisi.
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
                    Pratinjau File Terunggah
                  </Button>
                )}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 pt-1">
                <input
                  ref={sourceFileInputRef}
                  id="lhpp-source-doc-input"
                  type="file"
                  accept=".docx,.pdf"
                  aria-label="Pilih file dokumen LHPP Word atau PDF"
                  onChange={(e) => setSourceDocFile(e.target.files?.[0] || null)}
                  className="block w-full sm:flex-1 text-xs text-slate-700 dark:text-slate-300 file:mr-3 file:min-h-[40px] sm:file:min-h-[36px] file:rounded-lg file:border file:border-slate-200 dark:file:border-slate-700 file:bg-slate-50 dark:file:bg-slate-800 file:px-3.5 file:py-2 file:text-xs file:font-semibold file:text-slate-800 dark:file:text-slate-100 hover:file:bg-slate-100 dark:hover:file:bg-slate-700 cursor-pointer"
                />
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    touchFriendly
                    icon={UploadSimple}
                    disabled={!sourceDocFile || uploadingDoc}
                    loading={uploadingDoc}
                    onClick={uploadSourceDocument}
                  >
                    {uploadingDoc ? 'Mengunggah…' : detailLhpp.source_file_id ? 'Unggah Ulang LHPP' : 'Unggah LHPP'}
                  </Button>
                  {detailLhpp.source_file_id && (
                    <>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        touchFriendly
                        icon={PaperPlaneTilt}
                        disabled={submitting || uploadingDoc}
                        loading={submitting}
                        onClick={() => handleSubmitToAdmin()}
                      >
                        Kirim ke Review Admin
                      </Button>
                    </>
                  )}
                </div>
              </div>
              {sourceDocFile && (
                <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  File terpilih: <span className="font-mono font-semibold text-slate-900 dark:text-white">{sourceDocFile.name}</span> — klik tombol <strong>{detailLhpp.source_file_id ? 'Unggah Ulang LHPP' : 'Unggah LHPP'}</strong> untuk menyimpan.
                </p>
              )}
            </section>
          )}

          {/* Panel Hanya-Baca untuk Admin: Melihat & Mengunduh Dokumen LHPP Unggahan Inspector */}
          {canManage && !isInspector && (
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
                    Dokumen telah difinalisasi resmi ({detailLhpp.lhpp_no}). Tersedia untuk pratinjau dan unduh.
                  </p>
                ) : (
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Inspector belum mengunggah dokumen LHPP hasil penyuntingan. Admin hanya dapat melihat dan mengunduh setelah Inspector mengunggahnya.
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
          {canManage && !isInspector && detailLhpp.status === 'DRAF' && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 p-3.5 text-xs text-amber-900 dark:text-amber-200">
              Dokumen masih dikerjakan oleh Inspector (status Draf). Admin Kantor baru dapat melakukan review dan menunjuk Ahli K3 Spesialis setelah Inspector mengirim LHPP ke Admin.
            </div>
          )}

          {/* Tahap 2: Panel Review Admin Kantor & Penunjukan Ahli K3 Spesialis */}
          {canManage && !isInspector && detailLhpp.status === 'MENUNGGU_REVIEW_ADMIN' && (
            <section className="rounded-2xl border border-blue-200 dark:border-blue-800 bg-blue-50/40 dark:bg-blue-950/20 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <ShieldCheck size={16} className="text-blue-600" weight="bold" />
                  <span>Tahap 2: Review Admin Kantor &amp; Penunjukan Ahli K3 Spesialis</span>
                </h4>
                <Badge tone="info">Menunggu Review Admin</Badge>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Ahli K3 Spesialis Pengesah (Kompetensi Sesuai Unit) *
                  </label>
                  <select
                    value={selectedAk3Id}
                    onChange={(e) => {
                      setSelectedAk3Id(e.target.value);
                      setAdminError('');
                    }}
                    disabled={loadingAk3 || submitting}
                    className="w-full h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs text-slate-900 dark:text-slate-100"
                  >
                    <option value="">
                      {loadingAk3
                        ? 'Memuat daftar Ahli K3 kompeten...'
                        : eligibleAk3.length === 0
                          ? 'Tidak ada Ahli K3 berlisensi aktif untuk kategori ini'
                          : 'Pilih Ahli K3 Spesialis...'}
                    </option>
                    {eligibleAk3.map((ak3) => (
                      <option key={ak3.id} value={ak3.id}>
                        {ak3.full_name} ({ak3.certificate_no || 'SKP Aktif'} · s/d{' '}
                        {ak3.valid_until ? formatDate(ak3.valid_until) : '-'})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Catatan Review / Alasan Pengembalian
                  </label>
                  <input
                    type="text"
                    value={adminNote}
                    onChange={(e) => {
                      setAdminNote(e.target.value);
                      setAdminError('');
                    }}
                    placeholder="Opsional untuk lolos review; wajib minimal 5 karakter jika dikembalikan"
                    className="w-full h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>
              {adminError && <p className="text-xs font-semibold text-rose-700 dark:text-rose-400">{adminError}</p>}
              <div className="flex flex-wrap items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  icon={ArrowCounterClockwise}
                  disabled={submitting}
                  onClick={async () => {
                    if (adminNote.trim().length < 5) {
                      setAdminError('Alasan pengembalian minimal 5 karakter agar Inspector mengetahui revisi yang dibutuhkan.');
                      return;
                    }
                    setAdminError('');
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
                  disabled={submitting || !selectedAk3Id}
                  loading={submitting}
                  onClick={async () => {
                    if (!selectedAk3Id) {
                      setAdminError('Pilih Ahli K3 Spesialis yang kompeten sebelum meloloskan review.');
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
                  Lolos Review &amp; Teruskan ke Ahli K3
                </Button>
              </div>
            </section>
          )}

          {/* Tahap 3: Pengesahan Ahli K3 Spesialis */}
          {isInspector &&
            !isMarketing &&
            detailLhpp.status === 'MENUNGGU_PENGESAHAN_AK3' &&
            detailLhpp.specialist_ak3_id === currentUserId && (
              <section className="rounded-2xl border border-amber-200 dark:border-amber-800 bg-amber-50/40 dark:bg-amber-950/20 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <ShieldCheck size={16} className="text-amber-600" weight="bold" />
                    <span>Tahap 3: Pengesahan Ahli K3 Spesialis</span>
                  </h4>
                  <Badge tone="warning">Kewenangan Anda</Badge>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Periksa kesesuaian isi dokumen LHPP sebelum memberikan pengesahan resmi atau mengembalikan dokumen untuk perbaikan.
                </p>
                <input
                  type="text"
                  value={ak3Note}
                  onChange={(e) => {
                    setAk3Note(e.target.value);
                    setAk3Error('');
                  }}
                  placeholder="Catatan pengesahan atau alasan perbaikan (wajib minimal 5 karakter jika dikembalikan)..."
                  className="w-full h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs text-slate-900 dark:text-slate-100"
                />
                {ak3Error && <p className="text-xs font-semibold text-rose-700 dark:text-rose-400">{ak3Error}</p>}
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
                    onClick={() => handleAk3Approve?.(ak3Note.trim())}
                  >
                    Sahkan LHPP
                  </Button>
                </div>
              </section>
            )}

          {/* Tahap 4 & 5: Distribusi Terpisah (Klien & Dinas) */}
          {canDeliver &&
            !isMarketing &&
            ['MENUNGGU_DISTRIBUSI_ADMIN', 'DISTRIBUSI_PROSES', 'SELESAI_DISTRIBUSI', 'FINAL', 'TERBIT'].includes(
              detailLhpp.status
            ) && (
              <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/50 p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                    Tahap 4 &amp; 5: Distribusi LHPP Terpisah (Klien &amp; Dinas)
                  </h4>
                  <Badge tone={detailLhpp.distributionPhase?.isComplete ? 'success' : 'info'}>
                    {detailLhpp.distributionPhase?.label || 'Menunggu Distribusi'}
                  </Badge>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  {/* Distribusi Klien */}
                  <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3.5 space-y-2.5 bg-slate-50/60 dark:bg-slate-800/40">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 dark:text-white">Pengiriman ke Klien</span>
                      <Badge tone={SLA_TONE[detailLhpp.clientDistributionDuration?.color] || 'neutral'}>
                        {detailLhpp.clientDistributionDuration?.days !== null &&
                        detailLhpp.clientDistributionDuration?.days !== undefined
                          ? `${detailLhpp.clientDistributionDuration.label} · ${detailLhpp.clientDistributionDuration.days} hari`
                          : 'Belum Dikirim'}
                      </Badge>
                    </div>
                    <div className="space-y-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Status</label>
                        <select
                          value={clientDistForm.status}
                          onChange={(e) => setClientDistForm((p) => ({ ...p, status: e.target.value }))}
                          className="w-full h-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs"
                        >
                          {Object.entries(LHPP_DISTRIBUTION_STATUS_LABELS).map(([k, v]) => (
                            <option key={k} value={k}>
                              {v}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                          Tanggal Pengiriman Aktual
                        </label>
                        <input
                          type="date"
                          value={clientDistForm.sentAt}
                          onChange={(e) => setClientDistForm((p) => ({ ...p, sentAt: e.target.value }))}
                          className="w-full h-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                          Nomor Surat / Resi
                        </label>
                        <input
                          type="text"
                          value={clientDistForm.referenceNo}
                          onChange={(e) => setClientDistForm((p) => ({ ...p, referenceNo: e.target.value }))}
                          placeholder="No. surat pengiriman klien..."
                          className="w-full h-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Catatan</label>
                        <input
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
                            <label className="block text-[11px] font-semibold text-rose-700 mb-0.5">
                              Alasan Perubahan Tanggal Pengiriman *
                            </label>
                            <input
                              type="text"
                              value={clientDistForm.reason}
                              onChange={(e) => setClientDistForm((p) => ({ ...p, reason: e.target.value }))}
                              placeholder="Wajib diisi saat mengubah tanggal sebelumnya..."
                              className="w-full h-8 rounded border border-rose-300 bg-white dark:bg-slate-900 px-2 text-xs"
                            />
                          </div>
                        )}
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        disabled={submitting}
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

                  {/* Distribusi Dinas */}
                  <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3.5 space-y-2.5 bg-slate-50/60 dark:bg-slate-800/40">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 dark:text-white">Pengiriman ke Dinas</span>
                      <Badge tone={SLA_TONE[detailLhpp.dinasDistributionDuration?.color] || 'neutral'}>
                        {detailLhpp.dinasDistributionDuration?.days !== null &&
                        detailLhpp.dinasDistributionDuration?.days !== undefined
                          ? `${detailLhpp.dinasDistributionDuration.label} · ${detailLhpp.dinasDistributionDuration.days} hari`
                          : 'Belum Dikirim'}
                      </Badge>
                    </div>
                    <div className="space-y-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Status</label>
                        <select
                          value={dinasDistForm.status}
                          onChange={(e) => setDinasDistForm((p) => ({ ...p, status: e.target.value }))}
                          className="w-full h-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs"
                        >
                          {Object.entries(LHPP_DISTRIBUTION_STATUS_LABELS).map(([k, v]) => (
                            <option key={k} value={k}>
                              {v}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                          Tanggal Pengiriman Aktual
                        </label>
                        <input
                          type="date"
                          value={dinasDistForm.sentAt}
                          onChange={(e) => setDinasDistForm((p) => ({ ...p, sentAt: e.target.value }))}
                          className="w-full h-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                          Nomor Surat / Tanda Terima
                        </label>
                        <input
                          type="text"
                          value={dinasDistForm.referenceNo}
                          onChange={(e) => setDinasDistForm((p) => ({ ...p, referenceNo: e.target.value }))}
                          placeholder="No. pengajuan / resi dinas..."
                          className="w-full h-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Catatan</label>
                        <input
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
                            <label className="block text-[11px] font-semibold text-rose-700 mb-0.5">
                              Alasan Perubahan Tanggal Pengiriman *
                            </label>
                            <input
                              type="text"
                              value={dinasDistForm.reason}
                              onChange={(e) => setDinasDistForm((p) => ({ ...p, reason: e.target.value }))}
                              placeholder="Wajib diisi saat mengubah tanggal sebelumnya..."
                              className="w-full h-8 rounded border border-rose-300 bg-white dark:bg-slate-900 px-2 text-xs"
                            />
                          </div>
                        )}
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        disabled={submitting}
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
                </div>

                {(detailLhpp.distributionHistory || []).length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                      Audit Perubahan Distribusi ({detailLhpp.distributionHistory.length})
                    </span>
                    {detailLhpp.distributionHistory.map((h) => (
                      <div
                        key={h.id}
                        className="text-[11px] bg-slate-50 dark:bg-slate-800 rounded px-2.5 py-1.5 flex flex-wrap justify-between gap-2 border border-slate-200 dark:border-slate-700"
                      >
                        <span>
                          <strong>[{h.destination}]</strong> {h.previous_status || '-'} &rarr; {h.new_status}
                          {h.change_reason ? ` · Alasan: ${h.change_reason}` : ''}
                        </span>
                        <span className="text-slate-500">
                          {h.actor_name || 'Admin'} · {formatDate(h.created_at)}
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

          {/* Hasil Validasi Kelengkapan Dokumen */}
          {validationResult && (
            <div
              className={`rounded-2xl p-4 text-xs space-y-2 border ${
                validationResult.valid
                  ? 'bg-emerald-50/70 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                  : 'bg-amber-50/70 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-bold">
                  {validationResult.valid ? (
                    <CheckCircle size={16} className="text-emerald-600 dark:text-emerald-400" weight="fill" />
                  ) : (
                    <WarningCircle size={16} className="text-amber-600 dark:text-amber-400" weight="fill" />
                  )}
                  <span>
                    {validationResult.valid
                      ? 'Validasi Berhasil: Dokumen LHPP Lengkap & Memenuhi Standar Kemnaker'
                      : `Validasi Kelengkapan: Ditemukan ${validationResult.missingFields?.length || 0} Data Belum Lengkap`}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setValidationResult(null)}
                  className="text-[11px] opacity-70 hover:opacity-100 cursor-pointer"
                >
                  Tutup
                </button>
              </div>

              {!validationResult.valid && (validationResult.missingFields || []).length > 0 && (
                <ul className="list-disc list-inside space-y-0.5 text-[11px] opacity-90 pl-1">
                  {validationResult.missingFields.map((field, idx) => (
                    <li key={idx}>{field}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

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

          {/* Visual Stepper: Pipeline Penerbitan Dokumen (LHPP -> BAP -> Distribusi) */}
          <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-xl border border-slate-200 dark:border-slate-700">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">
              Alur Penerbitan Dokumen K3 Terpadu
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {/* Tahap 1: LHPP */}
              <div
                className={`p-3 rounded-lg border ${
                  published
                    ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/20'
                    : 'border-blue-300 dark:border-blue-800 bg-blue-50/50 dark:bg-blue-950/20'
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <span className="w-5 h-5 rounded-full bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 inline-flex items-center justify-center text-[11px] font-bold">
                      1
                    </span>
                    <span>Laporan LHPP</span>
                  </span>
                  <Badge tone={STATUS_TONE[detailLhpp.status] || 'neutral'}>
                    {LHPP_STATUS_LABELS[detailLhpp.status] || detailLhpp.status}
                  </Badge>
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-400">
                  {published
                    ? `Telah difinalisasi resmi: ${detailLhpp.lhpp_no}`
                    : canManage && !isInspector
                      ? 'Setelah Inspector mengirim berkas, teruskan ke Ahli K3 atau minta revisi.'
                      : 'Unduh draf Word 8 bab di atas, lengkapi BAB II–VII di kantor, lalu unggah kembali untuk QC.'}
                </div>
              </div>

              {/* Tahap 2: BAP */}
              <div
                className={`p-3 rounded-lg border ${
                  detailLhpp.bap_no
                    ? detailLhpp.bap_status === 'FINAL'
                      ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/20'
                      : 'border-amber-300 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/20'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 opacity-75'
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <span className="w-5 h-5 rounded-full bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 inline-flex items-center justify-center text-[11px] font-bold">
                      2
                    </span>
                    <span>Berita Acara (BAP)</span>
                  </span>
                  {detailLhpp.bap_no ? (
                    <Badge tone={detailLhpp.bap_status === 'FINAL' ? 'success' : 'warning'}>
                      {detailLhpp.bap_status === 'FINAL' ? 'BAP Final' : 'Draf BAP'}
                    </Badge>
                  ) : (
                    <Badge tone="neutral">Menunggu LHPP</Badge>
                  )}
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-400">
                  {detailLhpp.bap_no
                    ? `Nomor BAP: ${detailLhpp.bap_no}`
                    : 'Periksa tanda tangan dan status BAP di menu Berita Acara.'}
                </div>
                {detailLhpp.bap_id && (
                  <div className="mt-2.5">
                    <button
                      type="button"
                      onClick={() => handlePreviewBapPdf(detailLhpp.bap_id, detailLhpp.bap_no)}
                      className="min-h-[36px] sm:min-h-[30px] text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Eye size={13} />
                      <span>Pratinjau &amp; Unduh BAP</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Tahap 3: Distribusi Dokumen */}
              <div
                className={`p-3 rounded-lg border ${
                  (detailLhpp.deliveries || []).length > 0
                    ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/20'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40'
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <span className="w-5 h-5 rounded-full bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 inline-flex items-center justify-center text-[11px] font-bold">
                      3
                    </span>
                    <span>Distribusi & Serah Terima</span>
                  </span>
                  <Badge tone={(detailLhpp.deliveries || []).length > 0 ? 'success' : 'neutral'}>
                    {(detailLhpp.deliveries || []).length > 0
                      ? `${detailLhpp.deliveries.length} Log Terkirim`
                      : 'Belum Dikirim'}
                  </Badge>
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-400">
                  {(detailLhpp.deliveries || []).length > 0
                    ? 'Tercatat pengiriman ke Klien & tembusan Disnaker.'
                    : 'Kirimkan berkas final ke Klien & laporkan ke Disnaker.'}
                </div>
              </div>
            </div>
          </div>

          {isPimpinan && (
            <div className="p-3.5 rounded-lg bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 text-xs text-blue-900 dark:text-blue-300 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-blue-500" />
              <span>
                <strong>Mode Pantau Eksekutif (Hanya Baca):</strong> Pimpinan dapat memantau status dokumen dan mengunduh berkas PDF resmi ber-QR verifikasi tanpa memerlukan proses persetujuan administratif.
              </span>
            </div>
          )}

          {/* Bab VIII: Lampiran Dokumentasi Foto Riksa Uji (khusus Inspector) */}
          {isInspector && !isMarketing && (
            <LhppPhotosSection
              detailLhpp={detailLhpp}
              isInspector={isInspector}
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
                Timeline Perjalanan LHPP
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

          {/* Pencatatan Distribusi Dokumen LHPP */}
          <LhppDeliverySection
            detailLhpp={detailLhpp}
            canDeliver={canDeliver && !isPimpinan && !isMarketing}
            deliveryForm={deliveryForm}
            setDeliveryForm={setDeliveryForm}
            submitting={submitting}
            handleRecordDelivery={handleRecordDelivery}
          />
        </div>
      )}
    </Modal>
  );
}

