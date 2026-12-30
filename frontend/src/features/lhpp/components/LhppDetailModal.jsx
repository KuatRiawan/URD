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
import { BAP_STATUS_LABELS, formatDate, formatDateTime, LHPP_STATUS_LABELS, ROLE_LABELS } from '../../../lib/utils/format.js';
import { SLA_TONE, STATUS_TONE } from '../lhppConstants.js';
import { LHPP_DISTRIBUTION_STATUS_LABELS } from '../../../lib/utils/format.js';
import { LhppDeliverySection } from './LhppDeliverySection.jsx';

const FIELD_CLASS =
  'w-full h-11 sm:h-9.5 px-3 text-xs rounded-xl border border-black/[0.10] dark:border-white/[0.12] bg-white dark:bg-[#1C1F2B] text-[#1D1D1F] dark:text-[#F5F5F7] focus:outline-hidden focus:border-[#C81E1E] transition-colors';
const TEXTAREA_CLASS =
  'w-full px-3 py-2.5 text-xs sm:text-sm rounded-xl border border-black/[0.10] dark:border-white/[0.12] bg-white dark:bg-[#1C1F2B] text-[#1D1D1F] dark:text-[#F5F5F7] focus:outline-hidden focus:border-[#C81E1E] transition-colors';
const SECTION_CARD =
  'rounded-2xl border border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-[#151821] p-4 sm:p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]';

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
        detailLhpp ? (
          <div className="flex w-full items-center justify-between gap-3">
            <div className="text-xs text-slate-500 dark:text-slate-400 min-w-0 truncate">
              Status: <strong className="text-slate-800 dark:text-slate-200">{LHPP_STATUS_LABELS[detailLhpp.status] || detailLhpp.status}</strong>
            </div>
          </div>
        ) : undefined
      }
    >
      {detailLhpp && (
        <div className="space-y-4 sm:space-y-5 text-sm text-slate-800 dark:text-slate-200">
          {workflowError && (
            <p role="alert" className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 p-3.5 text-xs font-medium text-rose-800 dark:text-rose-200">
              {workflowError}
            </p>
          )}
          {detailLhpp.status === 'MENUNGGU_PENGESAHAN_AK3' && detailLhpp.specialist_ak3_id !== currentUserId && (
            <p className="rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50 dark:bg-blue-950/40 p-3.5 text-xs text-blue-900 dark:text-blue-200">
              Menunggu pengesahan dari <strong>{detailLhpp.specialist_ak3_name || 'Ahli K3 yang ditunjuk'}</strong>.
            </p>
          )}
          {isPimpinan &&
            !(
              detailLhpp.status === 'MENUNGGU_PENGESAHAN_AK3' &&
              detailLhpp.specialist_ak3_id === currentUserId
            ) && (
              <div className="p-3.5 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-800/70 text-xs text-blue-900 dark:text-blue-300 flex items-start gap-2.5">
                <span className="w-2 h-2 rounded-full bg-blue-500 mt-1.5 shrink-0" />
                <span>
                  <strong>Mode Hanya Baca:</strong> Anda dapat memantau status dan mengunduh dokumen. Pengesahan aktif jika ditugaskan sebagai Ahli K3 Spesialis.
                </span>
              </div>
            )}
          {needsRevision && detailLhpp.review_notes && (
            <section className="rounded-xl border border-amber-200 dark:border-amber-800/70 border-l-4 border-l-amber-500 bg-amber-50/80 p-3.5 text-xs sm:text-sm text-amber-950 dark:bg-amber-950/40 dark:text-amber-100">
              <h3 className="font-bold">Catatan revisi</h3>
              <p className="mt-1 whitespace-pre-wrap [overflow-wrap:anywhere]">{detailLhpp.review_notes}</p>
            </section>
          )}

          {/* Kartu Ringkasan Utama LHPP */}
          <section className={`${SECTION_CARD} space-y-4`}>
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <Badge tone={STATUS_TONE[detailLhpp.status] || 'neutral'}>
                  {LHPP_STATUS_LABELS[detailLhpp.status] || detailLhpp.status}
                </Badge>
                {published && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[11px] font-semibold">
                    <LockKey size={12} weight="bold" /> Terkunci Final
                  </span>
                )}
                {detailLhpp.order_no && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-[#F5F5F7] dark:bg-white/[0.06] border border-black/[0.06] dark:border-white/[0.08] text-[11px] font-mono text-slate-700 dark:text-slate-300 break-all">
                    Booking: {detailLhpp.order_no}
                  </span>
                )}
                {detailLhpp.po_number && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-[#F5F5F7] dark:bg-white/[0.06] border border-black/[0.06] dark:border-white/[0.08] text-[11px] font-mono text-slate-700 dark:text-slate-300 break-all">
                    PO/SPK: {detailLhpp.po_number}
                  </span>
                )}
                {detailLhpp.bap_no && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-rose-50/80 dark:bg-rose-950/30 border border-rose-200/70 dark:border-rose-900/60 text-[11px] font-mono text-[#C81E1E] dark:text-rose-300 font-semibold break-all">
                    BAP: {detailLhpp.bap_no} ({BAP_STATUS_LABELS[detailLhpp.bap_status] || '—'})
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0 w-full sm:w-auto">
                {(() => {
                  // Admin & Manager hanya melihat & mengunduh via panel khusus "Dokumen LHPP Unggahan Inspector" (1 tombol saja)
                  if (((canManage || isPimpinan) && !isInspector) || (canUpload && detailLhpp.source_file_id)) {
                    return null;
                  }

                  if (detailLhpp.source_file_id && (detailLhpp.ak3_approved_at || !published)) {
                    return (
                      <Button type="button" size="md" icon={Eye} onClick={() => handlePreviewUploadedDoc(detailLhpp)} className="w-full sm:w-auto">
                        {published ? 'Buka Dokumen Disahkan' : 'Tinjau Berkas Inspector'}
                      </Button>
                    );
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
                        size="md"
                        icon={Eye}
                        onClick={primaryPreview}
                        className="flex-1 sm:flex-initial"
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

            {detailLhpp.review_notes && !needsRevision && (
              <p className="rounded-xl bg-[#F5F5F7]/70 dark:bg-white/[0.04] border border-black/[0.05] dark:border-white/[0.06] px-3 py-2 whitespace-pre-wrap break-words text-xs text-slate-700 dark:text-slate-300">
                <strong className="text-slate-900 dark:text-white">Catatan terakhir:</strong> {detailLhpp.review_notes}
              </p>
            )}

            {detailLhpp.status === 'DIKEMBALIKAN' && (
              <p className="text-xs font-semibold text-rose-700 dark:text-rose-400">
                Menunggu perbaikan Ahli K3. Dokumen tidak dapat difinalisasi sebelum diajukan ulang.
              </p>
            )}

            {/* Identitas Unit & Pemeriksaan */}
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-3 pt-3 border-t border-black/[0.06] dark:border-white/[0.08] text-xs">
              <div className="min-w-0">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Perusahaan Klien</span>
                <span className="font-semibold text-slate-900 dark:text-white break-words">{detailLhpp.client_name || '-'}</span>
              </div>
              <div className="min-w-0">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Objek Uji K3</span>
                <span className="font-semibold text-slate-900 dark:text-white break-words">
                  {detailLhpp.object_name || '-'}
                  {detailLhpp.serial_number ? ` · SN: ${detailLhpp.serial_number}` : ''}
                </span>
              </div>
              <div className="min-w-0">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Ahli K3 / Inspector</span>
                <span className="font-semibold text-slate-900 dark:text-white break-words">{detailLhpp.inspector_name || '-'}</span>
              </div>
              <div className="min-w-0">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Bidang &amp; Kapasitas</span>
                <span className="font-medium text-slate-800 dark:text-slate-200 break-words">
                  {detailLhpp.domain_name || detailLhpp.category_name || '-'}
                  {detailLhpp.capacity ? ` · ${detailLhpp.capacity}` : ''}
                </span>
              </div>
              <div className="min-w-0">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Tanggal Pemeriksaan</span>
                <span className="font-medium text-slate-800 dark:text-slate-200">
                  {detailLhpp.inspection_date ? formatDate(detailLhpp.inspection_date) : '-'}
                </span>
              </div>
              <div className="min-w-0">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Masa Berlaku Rekomendasi</span>
                <span className="font-medium text-slate-800 dark:text-slate-200">
                  {detailLhpp.recommended_valid_until ? formatDate(detailLhpp.recommended_valid_until) : '-'}
                </span>
              </div>
            </div>

            {/* Ringkasan SLA & Progres 3 Kolom */}
            <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-black/[0.06] dark:divide-white/[0.08] rounded-xl border border-black/[0.06] dark:border-white/[0.08] bg-[#F5F5F7]/60 dark:bg-white/[0.03] text-xs overflow-hidden">
              <div className="p-3 min-w-0">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Durasi Pengerjaan Inspector</span>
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
                  <span className="text-[10px] text-slate-500 block mt-1">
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
              <div className="p-3 min-w-0">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Progres Pengesahan Ahli K3</span>
                <div className="mt-1 font-semibold text-slate-900 dark:text-white break-words">
                  {detailLhpp.ak3_approver_name || detailLhpp.specialist_ak3_name || 'Belum ditunjuk'}
                </div>
                {(detailLhpp.ak3_approver_role || detailLhpp.specialist_ak3_role) && (
                  <span className="text-[10px] text-slate-500 block mt-0.5">
                    Peran: {ROLE_LABELS[detailLhpp.ak3_approver_role || detailLhpp.specialist_ak3_role] || detailLhpp.ak3_approver_role || detailLhpp.specialist_ak3_role}
                  </span>
                )}
                {detailLhpp.ak3_certificate_no && (
                  <span className="text-[10px] text-slate-600 dark:text-slate-300 block">
                    {detailLhpp.ak3_competency_category_code ? `${detailLhpp.ak3_competency_category_code} · ` : ''}SKP {detailLhpp.ak3_certificate_no}
                  </span>
                )}
                <span className="text-[10px] text-slate-500 block mt-0.5">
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
              <div className="p-3 min-w-0">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Status Distribusi LHPP</span>
                <div className="mt-1 font-semibold text-slate-900 dark:text-white">
                  {detailLhpp.distributionPhase?.label || 'Menunggu Pengesahan'}
                </div>
                <span className="text-[10px] text-slate-500 block mt-0.5">
                  Klien: {LHPP_DISTRIBUTION_STATUS_LABELS[detailLhpp.client_distribution_status] || 'Belum Dikirim'} · Dinas: {LHPP_DISTRIBUTION_STATUS_LABELS[detailLhpp.dinas_distribution_status] || 'Belum Dikirim'}
                </span>
              </div>
            </div>
          </section>

          {published && canDeliver && (
            <section aria-label="Tindak lanjut LHPP" className="rounded-2xl border border-black/[0.06] dark:border-white/[0.08] bg-[#F5F5F7]/70 p-4 sm:p-5 dark:bg-slate-800/50 space-y-3">
              <p className="text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-200">
                {bapPending ? 'BAP unit masih perlu difinalisasi.' : distributionComplete ? 'Distribusi LHPP selesai.' : 'LHPP siap didistribusikan.'}
              </p>
              <div className="grid grid-cols-1 sm:flex sm:flex-wrap gap-2">
                {detailLhpp.bap_id && (
                  <Button variant={bapPending ? 'primary' : 'outline'} size="md" className="w-full sm:w-auto" onClick={() => {
                    onClose();
                    navigate(`/app/bap?bapId=${encodeURIComponent(detailLhpp.bap_id)}`);
                  }}>
                    {detailLhpp.bap_status === 'FINAL' ? 'Lihat BAP Final' : 'Buka BAP Unit'}
                  </Button>
                )}
                {!distributionComplete && (
                  <Button variant={bapPending ? 'outline' : 'primary'} size="md" className="w-full sm:w-auto" onClick={() => {
                    distributionRef.current?.scrollIntoView({ block: 'start' });
                    distributionRef.current?.focus({ preventScroll: true });
                  }}>
                    Catat Pengiriman
                  </Button>
                )}
                {detailLhpp.object_id && (
                  <Button variant="outline" size="md" className="w-full sm:w-auto" onClick={() => {
                    onClose();
                    navigate(`/app/suket?stage=SIAP_AJUKAN&lhppId=${encodeURIComponent(detailLhpp.id)}&objectId=${encodeURIComponent(detailLhpp.object_id)}`);
                  }}>
                    Catat Pengajuan ke Disnaker
                  </Button>
                )}
              </div>
            </section>
          )}

          {/* Panel Khusus Inspector: Unggah Dokumen LHPP Word (.docx) Hasil Penyuntingan */}
          {canUpload && (
            <section
              ref={uploadSectionRef}
              className={`rounded-2xl border p-4 sm:p-5 space-y-3.5 transition-colors shadow-[0_1px_2px_rgba(0,0,0,0.03)] ${
                focusUpload
                  ? 'border-[#C81E1E]/50 bg-red-50/40 dark:bg-red-950/15 ring-2 ring-[#C81E1E]/15'
                  : 'border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-[#151821]'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                      <UploadSimple size={16} weight="bold" className="text-[#C81E1E] dark:text-red-400 shrink-0" />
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
                    size="md"
                    icon={Eye}
                    onClick={() => handlePreviewUploadedDoc?.(detailLhpp)}
                    className="w-full sm:w-auto shrink-0"
                  >
                    Lihat Berkas Terunggah
                  </Button>
                )}
              </div>

              {needsInspectionDate && (
                <div className="space-y-1">
                  <label htmlFor="lhpp-inspection-date" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Tanggal Pemeriksaan Aktual</label>
                  <input
                    id="lhpp-inspection-date"
                    type="date"
                    max={new Date().toISOString().slice(0, 10)}
                    required
                    value={inspectionDate}
                    onChange={(event) => setInspectionDate(event.target.value)}
                    className={`${FIELD_CLASS} sm:w-56`}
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
                  className="block w-full sm:flex-1 text-xs text-slate-700 dark:text-slate-300 file:mr-3 file:min-h-[44px] sm:file:min-h-[38px] file:rounded-xl file:border file:border-black/[0.10] dark:file:border-white/[0.12] file:bg-[#F5F5F7] dark:file:bg-slate-800 file:px-3.5 file:py-2 file:text-xs file:font-semibold file:text-slate-800 dark:file:text-slate-100 hover:file:bg-slate-200/70 dark:hover:file:bg-slate-700 cursor-pointer"
                />
                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  icon={UploadSimple}
                  disabled={(!sourceDocFile && !detailLhpp.source_file_id) || (needsInspectionDate && !inspectionDate) || uploadingDoc || submitting}
                  loading={uploadingDoc || submitting}
                  onClick={sourceDocFile ? uploadSourceDocument : () => handleSubmitToAdmin(needsInspectionDate ? inspectionDate : undefined)}
                  className="w-full sm:w-auto shrink-0"
                >
                  {sourceDocFile ? 'Unggah dan Kirim ke Admin' : 'Kirim ke Admin'}
                </Button>
              </div>
              {sourceDocFile && (
                <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300 break-words">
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
            <section className={`${SECTION_CARD} flex flex-col sm:flex-row sm:items-center justify-between gap-3`}>
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                    <FileDoc size={16} weight="bold" className="text-[#C81E1E] dark:text-red-400 shrink-0" />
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
                  <p className="text-xs text-slate-600 dark:text-slate-400 break-all">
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
                  size="md"
                  icon={Eye}
                  onClick={() => handlePreviewUploadedDoc?.(detailLhpp)}
                  className="w-full sm:w-auto shrink-0"
                >
                  Pratinjau &amp; Unduh LHPP
                </Button>
              ) : published ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  icon={Eye}
                  onClick={() => handlePreviewPdf(detailLhpp.id, detailLhpp.lhpp_no || 'LHPP-Final')}
                  className="w-full sm:w-auto shrink-0"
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
            <section className="rounded-2xl border border-blue-200 dark:border-blue-800 bg-blue-50/40 dark:bg-blue-950/20 p-4 sm:p-5 space-y-3.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <ShieldCheck size={16} className="text-blue-600 shrink-0" weight="bold" />
                  <span>Periksa LHPP dan Teruskan ke Ahli K3</span>
                </h4>
                {detailLhpp.source_file_name && (
                  <Button variant="outline" size="md" icon={Eye} onClick={() => handlePreviewUploadedDoc?.(detailLhpp)} className="w-full sm:w-auto shrink-0">
                    Buka Berkas untuk Diperiksa
                  </Button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label htmlFor="lhpp-approver" className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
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
                    className={FIELD_CLASS}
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
                        {ak3.full_name} · {ak3.certificate_no || ak3.category_code || 'Ahli K3'} · {ROLE_LABELS[ak3.role] || ak3.role}
                      </option>
                    ))}
                  </select>
                  {(() => {
                    const selectedAk3 = eligibleAk3.find((item) => item.id === selectedAk3Id);
                    if (!selectedAk3) return null;
                    return (
                      <div className="mt-2 rounded-xl border border-blue-200/80 dark:border-blue-900/60 bg-white/90 dark:bg-slate-900/60 px-3 py-2 text-[11px] text-slate-700 dark:text-slate-300 space-y-0.5 break-words">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {selectedAk3.full_name} · {ROLE_LABELS[selectedAk3.role] || selectedAk3.role}
                        </div>
                        <div>
                          Bidang: {selectedAk3.category_name || selectedAk3.category_code || detailLhpp.category_name || '-'} · SKP: {selectedAk3.certificate_no || '-'}
                        </div>
                        {selectedAk3.scope && <div>Ruang lingkup: {selectedAk3.scope}</div>}
                        <div className="text-emerald-700 dark:text-emerald-400">
                          Berlaku hingga {selectedAk3.valid_until ? formatDate(selectedAk3.valid_until) : '—'}
                        </div>
                      </div>
                    );
                  })()}
                </div>
                <div>
                  <label htmlFor="lhpp-admin-note" className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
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
                    className={TEXTAREA_CLASS}
                  />
                </div>
              </div>
              {ak3LoadFailed && (
                <Button type="button" variant="outline" size="md" onClick={() => setAk3Retry((attempt) => attempt + 1)} className="w-full sm:w-auto">
                  Muat Ulang Daftar Pengesah
                </Button>
              )}
              {!loadingAk3 && !ak3LoadFailed && !eligibleAk3.length && (
                <p className="text-xs text-slate-600 dark:text-slate-400">Minta Admin Sistem memperbarui SKP pengesah untuk bidang unit ini.</p>
              )}
              {!detailLhpp.source_file_name && (
                <p role="alert" className="text-xs text-rose-700 dark:text-rose-400">Berkas belum tersedia. Kembalikan ke Inspector dengan catatan agar berkas diunggah.</p>
              )}
              {adminError && <p id="lhpp-admin-note-error" role="alert" className="text-xs font-semibold text-rose-700 dark:text-rose-400">{adminError}</p>}
              <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2">
                <Button
                  type="button"
                  variant="danger"
                  size="md"
                  icon={ArrowCounterClockwise}
                  disabled={submitting}
                  className="w-full sm:w-auto"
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
                  size="md"
                  icon={CheckCircle}
                  disabled={submitting || loadingAk3 || !selectedAk3Id || !detailLhpp.source_file_name}
                  loading={submitting}
                  className="w-full sm:w-auto"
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
              <section className="rounded-2xl border border-amber-200 dark:border-amber-800 bg-amber-50/40 dark:bg-amber-950/20 p-4 sm:p-5 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <ShieldCheck size={16} className="text-amber-600 shrink-0" weight="bold" />
                    <span>Pengesahan Ahli K3 Spesialis</span>
                  </h4>
                  <Badge tone="warning">Ditugaskan ke Anda</Badge>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Bidang kompetensi: <strong>{detailLhpp.category_name || detailLhpp.category_code || '-'}</strong>. Periksa berkas sebelum mengesahkan LHPP atau mengembalikan untuk revisi.
                </p>
                <div className="space-y-1.5">
                  <label htmlFor="lhpp-ak3-note" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Catatan pengesahan atau alasan revisi</label>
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
                    className={TEXTAREA_CLASS}
                  />
                </div>
                {ak3Error && <p id="lhpp-ak3-note-error" role="alert" className="text-xs font-semibold text-rose-700 dark:text-rose-400">{ak3Error}</p>}
                <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2">
                  <Button
                    type="button"
                    variant="danger"
                    size="md"
                    icon={ArrowCounterClockwise}
                    disabled={submitting}
                    className="w-full sm:w-auto"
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
                    size="md"
                    icon={CheckCircle}
                    disabled={submitting}
                    loading={submitting}
                    className="w-full sm:w-auto"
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

          {returnMode && (
            <div className="rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/60 dark:bg-rose-950/20 p-4 sm:p-5 space-y-3">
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
                className={`${TEXTAREA_CLASS} border-rose-300 dark:border-rose-800`}
              />
              {returnError && (
                <p className="text-[11px] font-semibold text-rose-700 dark:text-rose-400">{returnError}</p>
              )}
              <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  className="w-full sm:w-auto"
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
                  size="md"
                  className="w-full sm:w-auto"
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
            <div className={`${SECTION_CARD} flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs`}>
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <span className="font-bold text-slate-900 dark:text-white">Berita Acara (BAP):</span>
                <span className="font-mono text-slate-600 dark:text-slate-300 break-all">
                  {detailLhpp.bap_no || '-'}
                </span>
                <Badge tone={detailLhpp.bap_status === 'FINAL' ? 'success' : 'warning'}>
                  {detailLhpp.bap_status === 'DRAF' ? 'Draf BAP' : `BAP ${BAP_STATUS_LABELS[detailLhpp.bap_status] || '—'}`}
                </Badge>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="md"
                icon={Eye}
                onClick={() => handlePreviewBapPdf(detailLhpp.bap_id, detailLhpp.bap_no)}
                className="w-full sm:w-auto shrink-0"
              >
                Pratinjau &amp; Unduh BAP
              </Button>
            </div>
          )}

          {/* Tahap 4 & 5: Distribusi Terpisah (Klien & Dinas) */}
          {canDeliver &&
            !isMarketing &&
            ['MENUNGGU_DISTRIBUSI_ADMIN', 'DISTRIBUSI_PROSES', 'SELESAI_DISTRIBUSI', 'FINAL', 'TERBIT'].includes(
              detailLhpp.status
            ) && (
              <section ref={distributionRef} tabIndex={-1} aria-label="Pengiriman LHPP" className={`${SECTION_CARD} space-y-4`}>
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
                  <div className="rounded-xl border border-black/[0.06] dark:border-white/[0.08] p-3.5 sm:p-4 space-y-3 bg-[#F5F5F7]/60 dark:bg-slate-800/40">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 dark:text-white">Pengiriman ke Klien</span>
                      <Badge tone={SLA_TONE[detailLhpp.clientDistributionDuration?.color] || 'neutral'}>
                        {detailLhpp.clientDistributionDuration?.days !== null &&
                        detailLhpp.clientDistributionDuration?.days !== undefined
                          ? `${detailLhpp.clientDistributionDuration.label} · ${detailLhpp.clientDistributionDuration.days} hari`
                          : LHPP_DISTRIBUTION_STATUS_LABELS[detailLhpp.client_distribution_status] || 'Belum Dikirim'}
                      </Badge>
                    </div>
                    <div className="space-y-2.5">
                      <div>
                        <label htmlFor="lhpp-client-status" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">Status</label>
                        <select id="lhpp-client-status"
                          value={clientDistForm.status}
                          onChange={(e) => setClientDistForm((p) => ({ ...p, status: e.target.value }))}
                          className={FIELD_CLASS}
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
                        <label htmlFor="lhpp-client-sentAt" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                          Tanggal Pengiriman Aktual
                        </label>
                        <input id="lhpp-client-sentAt"
                          type="date"
                          value={clientDistForm.sentAt}
                          onChange={(e) => setClientDistForm((p) => ({ ...p, sentAt: e.target.value }))}
                          className={FIELD_CLASS}
                        />
                      </div>
                      <div>
                        <label htmlFor="lhpp-client-referenceNo" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                          Nomor Surat / Resi
                        </label>
                        <input id="lhpp-client-referenceNo"
                          type="text"
                          value={clientDistForm.referenceNo}
                          onChange={(e) => setClientDistForm((p) => ({ ...p, referenceNo: e.target.value }))}
                          placeholder="No. surat pengiriman klien..."
                          className={FIELD_CLASS}
                        />
                      </div>
                      <div>
                        <label htmlFor="lhpp-client-notes" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">Catatan</label>
                        <input id="lhpp-client-notes"
                          type="text"
                          value={clientDistForm.notes}
                          onChange={(e) => setClientDistForm((p) => ({ ...p, notes: e.target.value }))}
                          placeholder="Catatan pengiriman klien..."
                          className={FIELD_CLASS}
                        />
                      </div>
                      {detailLhpp.client_sent_at &&
                        clientDistForm.sentAt !== String(detailLhpp.client_sent_at).slice(0, 10) && (
                          <div>
                            <label htmlFor="lhpp-client-reason" className="block text-[11px] font-semibold text-rose-700 mb-1">
                              Alasan Perubahan Tanggal Pengiriman *
                            </label>
                            <input id="lhpp-client-reason"
                              type="text"
                              value={clientDistForm.reason}
                              onChange={(e) => setClientDistForm((p) => ({ ...p, reason: e.target.value }))}
                              placeholder="Wajib diisi saat mengubah tanggal sebelumnya..."
                              className={`${FIELD_CLASS} border-rose-300`}
                            />
                          </div>
                        )}
                      {clientDistForm.status === 'DITERIMA' && (
                        <p className="text-[11px] text-slate-600 dark:text-slate-400">Pastikan resi atau catatan penerima sudah terisi.</p>
                      )}
                      <Button
                        type="button"
                        variant="primary"
                        size="md"
                        className="w-full"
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
                  <div className="rounded-xl border border-black/[0.06] dark:border-white/[0.08] p-3.5 sm:p-4 space-y-3 bg-[#F5F5F7]/60 dark:bg-slate-800/40">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 dark:text-white">Pengiriman ke Dinas</span>
                      <Badge tone={SLA_TONE[detailLhpp.dinasDistributionDuration?.color] || 'neutral'}>
                        {detailLhpp.dinasDistributionDuration?.days !== null &&
                        detailLhpp.dinasDistributionDuration?.days !== undefined
                          ? `${detailLhpp.dinasDistributionDuration.label} · ${detailLhpp.dinasDistributionDuration.days} hari`
                          : LHPP_DISTRIBUTION_STATUS_LABELS[detailLhpp.dinas_distribution_status] || 'Belum Dikirim'}
                      </Badge>
                    </div>
                    <div className="space-y-2.5">
                      <div>
                        <label htmlFor="lhpp-dinas-status" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">Status</label>
                        <select id="lhpp-dinas-status"
                          value={dinasDistForm.status}
                          onChange={(e) => setDinasDistForm((p) => ({ ...p, status: e.target.value }))}
                          className={FIELD_CLASS}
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
                        <label htmlFor="lhpp-dinas-sentAt" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                          Tanggal Pengiriman Aktual
                        </label>
                        <input id="lhpp-dinas-sentAt"
                          type="date"
                          value={dinasDistForm.sentAt}
                          onChange={(e) => setDinasDistForm((p) => ({ ...p, sentAt: e.target.value }))}
                          className={FIELD_CLASS}
                        />
                      </div>
                      <div>
                        <label htmlFor="lhpp-dinas-referenceNo" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                          Nomor Surat / Tanda Terima
                        </label>
                        <input id="lhpp-dinas-referenceNo"
                          type="text"
                          value={dinasDistForm.referenceNo}
                          onChange={(e) => setDinasDistForm((p) => ({ ...p, referenceNo: e.target.value }))}
                          placeholder="No. pengajuan / resi dinas..."
                          className={FIELD_CLASS}
                        />
                      </div>
                      <div>
                        <label htmlFor="lhpp-dinas-notes" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">Catatan</label>
                        <input id="lhpp-dinas-notes"
                          type="text"
                          value={dinasDistForm.notes}
                          onChange={(e) => setDinasDistForm((p) => ({ ...p, notes: e.target.value }))}
                          placeholder="Catatan pengiriman dinas..."
                          className={FIELD_CLASS}
                        />
                      </div>
                      {detailLhpp.dinas_sent_at &&
                        dinasDistForm.sentAt !== String(detailLhpp.dinas_sent_at).slice(0, 10) && (
                          <div>
                            <label htmlFor="lhpp-dinas-reason" className="block text-[11px] font-semibold text-rose-700 mb-1">
                              Alasan Perubahan Tanggal Pengiriman *
                            </label>
                            <input id="lhpp-dinas-reason"
                              type="text"
                              value={dinasDistForm.reason}
                              onChange={(e) => setDinasDistForm((p) => ({ ...p, reason: e.target.value }))}
                              placeholder="Wajib diisi saat mengubah tanggal sebelumnya..."
                              className={`${FIELD_CLASS} border-rose-300`}
                            />
                          </div>
                        )}
                      {dinasDistForm.status === 'DITERIMA' && (
                        <p className="text-[11px] text-slate-600 dark:text-slate-400">Pastikan resi atau catatan penerima sudah terisi.</p>
                      )}
                      <Button
                        type="button"
                        variant="primary"
                        size="md"
                        className="w-full"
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
                  <div className="space-y-1.5 pt-3 border-t border-black/[0.06] dark:border-white/[0.08]">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                      Riwayat Perubahan Distribusi ({detailLhpp.distributionHistory.length})
                    </span>
                    {detailLhpp.distributionHistory.map((h) => (
                      <div
                        key={h.id}
                        className="text-[11px] bg-[#F5F5F7]/70 dark:bg-slate-800 rounded-xl px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 border border-black/[0.06] dark:border-white/[0.08]"
                      >
                        <span className="min-w-0 break-words">
                          <strong>[{h.destination === 'DINAS' ? 'Disnaker' : h.destination === 'KLIEN' ? 'Klien' : h.destination}]</strong> {LHPP_DISTRIBUTION_STATUS_LABELS[h.previous_status] || h.previous_status || '-'} &rarr; {LHPP_DISTRIBUTION_STATUS_LABELS[h.new_status] || h.new_status}
                          {h.recipient_name && ` · Penerima: ${h.recipient_name}`}
                          {h.reason ? ` · Alasan: ${h.reason}` : ''}
                        </span>
                        <span className="text-slate-500 shrink-0">
                          {h.actor_name || '—'} · Dicatat {formatDateTime(h.created_at)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

          {/* Timeline Perjalanan LHPP (Hanya Tahapan Aktif) */}
          {(Array.isArray(detailLhpp.timeline) ? detailLhpp.timeline : detailLhpp.timeline?.stages || []).length > 0 && (
            <div className={`${SECTION_CARD} space-y-2.5 text-xs`}>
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
