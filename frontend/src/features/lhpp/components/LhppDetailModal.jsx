import { useEffect, useRef, useState } from 'react';
import {
  ArrowCounterClockwise,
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
import { STATUS_TONE } from '../lhppConstants.js';
import { LhppPhotosSection } from './LhppPhotosSection.jsx';
import { LhppDeliverySection } from './LhppDeliverySection.jsx';

export function LhppDetailModal({
  open,
  onClose,
  detailLhpp,
  focusUpload = false,
  canManage,
  isInspector,
  isPimpinan,
  canDeliver,
  submitting,
  photoFile,
  setPhotoFile,
  photoCaption,
  setPhotoCaption,
  uploadingPhoto,
  deliveryForm,
  setDeliveryForm,
  handleFinalizeLhpp,
  handleReturnLhpp,
  handlePreviewPdf,
  handlePreviewDocx,
  handleDownloadDocx,
  handlePreviewUploadedDoc,
  handleDownloadRecommendationsPdf,
  handlePreviewBapPdf,
  handleSubmitReview,
  handleUploadPhoto,
  handleDeletePhoto,
  handleRecordDelivery,
  handleRefreshDetail
}) {
  const toast = useToast();
  const [returnMode, setReturnMode] = useState(false);
  const [returnNote, setReturnNote] = useState('');
  const [returnError, setReturnError] = useState('');
  const [validating, setValidating] = useState(false);
  const [validationResult, setValidationResult] = useState(null);
  const [sourceDocFile, setSourceDocFile] = useState(null);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const uploadSectionRef = useRef(null);
  const sourceFileInputRef = useRef(null);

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
      toast('Dokumen LHPP berhasil diunggah. Anda masih dapat memperbarui file kapan saja sebelum difinalisasi Admin Kantor.', 'success');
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
                {['FINAL', 'TERBIT'].includes(detailLhpp.status) && (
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
                    variant="primary"
                    size="sm"
                    icon={CheckCircle}
                    disabled={submitting || validating}
                    loading={submitting}
                    onClick={handleFinalizeLhpp}
                  >
                    Finalisasi LHPP
                  </Button>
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

                const isFinal = ['FINAL', 'TERBIT'].includes(detailLhpp.status);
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

          {/* Panel Khusus Inspector: Unggah Dokumen LHPP Word (.docx) Hasil Penyuntingan */}
          {!['FINAL', 'TERBIT'].includes(detailLhpp.status) && isInspector && (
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
                      <Badge tone="success">Word Terunggah</Badge>
                    ) : (
                      <Badge tone="warning">Belum Diunggah</Badge>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                    Unduh draf Word 8 bab, lengkapi BAB II–VII di kantor, lalu unggah file hasilnya di sini. File dapat diganti kapan saja sebelum difinalisasi Admin Kantor.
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
                  accept=".doc,.docx,.pdf"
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
                  {isInspector && ['DRAF', 'DIKEMBALIKAN'].includes(detailLhpp.status) && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      touchFriendly
                      icon={PaperPlaneTilt}
                      disabled={submitting || uploadingDoc}
                      loading={submitting}
                      onClick={handleSubmitReview}
                    >
                      Kirim ke QC Admin
                    </Button>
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
                  ) : ['FINAL', 'TERBIT'].includes(detailLhpp.status) ? (
                    <Badge tone="success">Arsip PDF Final</Badge>
                  ) : (
                    <Badge tone="warning">Belum Diunggah</Badge>
                  )}
                </div>
                {detailLhpp.source_file_id ? (
                  <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                    Berkas: <span className="font-mono font-semibold text-slate-900 dark:text-white">{detailLhpp.source_file_name || 'LHPP-Inspector.docx'}</span>
                  </p>
                ) : ['FINAL', 'TERBIT'].includes(detailLhpp.status) ? (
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
              ) : ['FINAL', 'TERBIT'].includes(detailLhpp.status) ? (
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
                  ['FINAL', 'TERBIT'].includes(detailLhpp.status)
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
                  {['FINAL', 'TERBIT'].includes(detailLhpp.status)
                    ? `Telah difinalisasi resmi: ${detailLhpp.lhpp_no}`
                    : canManage && !isInspector
                      ? 'Tinjau dokumen LHPP unggahan Inspector, lalu finalisasi atau kembalikan revisi.'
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
                    : 'Otomatis diterbitkan segera setelah LHPP difinalisasi.'}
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
          {isInspector && (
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

          {/* Pencatatan Distribusi Dokumen LHPP */}
          <LhppDeliverySection
            detailLhpp={detailLhpp}
            canDeliver={canDeliver}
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

