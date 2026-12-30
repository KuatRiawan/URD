import { useState } from 'react';
import {
  CaretDown,
  ChatCircleText,
  Eye,
  PaperPlaneTilt,
  SealCheck,
  UploadSimple
} from '@phosphor-icons/react';
import { Modal } from '../../../components/ui/Modal.jsx';
import { Badge } from '../../../components/ui/Badge.jsx';
import { Button } from '../../../components/ui/Button.jsx';
import { useFeedback } from '../../../components/ui/FeedbackProvider.jsx';
import { api } from '../../../lib/api/axios.js';
import {
  FOLLOWUP_STATUS_LABELS,
  formatDate,
  formatDateTime,
  SUKET_DISTRIBUTION_STATUS_LABELS,
  SUKET_STATUS_LABELS
} from '../../../lib/utils/format.js';
import { PdfPreviewModal } from '../../inspections/components/PdfPreviewModal.jsx';

const SLA_TONE = {
  green: 'success',
  yellow: 'warning',
  red: 'danger',
  neutral: 'neutral'
};

const INPUT_CLASS =
  'w-full min-h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#C81E1E]/25 focus:border-[#C81E1E]';

const SELECT_CLASS = `${INPUT_CLASS} cursor-pointer`;

const LABEL_CLASS = 'block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1';

export function SuketDetailModal({
  open,
  detailData,
  onClose,
  canManage,
  editForm,
  setEditForm,
  handleUpdateSuket,
  handleUploadScan,
  submitting,
  followupForm,
  setFollowupForm,
  handleAddFollowup,
  error
}) {
  const { toast } = useFeedback();
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [previewTitle, setPreviewTitle] = useState('');
  const [previewFilename, setPreviewFilename] = useState('');
  const [previewLoadingKey, setPreviewLoadingKey] = useState(null);

  if (!detailData?.suket) return null;

  const suket = detailData.suket;
  const showDeliveryDate =
    Boolean(editForm.distributionStatus) && editForm.distributionStatus !== 'BELUM_DIKIRIM';

  const openAuthenticatedPreview = async (key, endpoint, title, filename) => {
    setPreviewLoadingKey(key);
    try {
      const res = await api.get(endpoint, { responseType: 'blob' });
      const contentType = res.headers['content-type'] || 'application/pdf';
      const url = window.URL.createObjectURL(new Blob([res.data], { type: contentType }));
      setPreviewUrl(url);
      setPreviewTitle(title);
      setPreviewFilename(filename);
      setPreviewOpen(true);
    } catch (err) {
      toast(
        err?.response?.data?.error?.message || 'Gagal memuat pratinjau dokumen. Silakan coba lagi.',
        'error'
      );
    } finally {
      setPreviewLoadingKey(null);
    }
  };

  const closePreview = () => {
    if (previewUrl) window.URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setPreviewOpen(false);
  };

  const handleOpenScanPreview = () =>
    openAuthenticatedPreview(
      'scan',
      `/dashboard/files/${suket.scan_file_id}`,
      `Arsip Scan Suket K3: ${suket.suket_no || suket.object_name}`,
      `Scan-Suket-${(suket.suket_no || suket.id).replace(/[/\s]/g, '-')}`
    );

  return (
    <Modal
      open={open && Boolean(detailData?.suket)}
      onClose={onClose}
      title={`Detail Suket K3: ${suket.object_name} (${suket.client_name})`}
      size="xl"
    >
      <div className="space-y-5 text-sm">
        {error && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs font-medium text-rose-800 dark:text-rose-200"
          >
            {error}
          </div>
        )}

        {/* Ringkasan 4 Kolom */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 text-xs">
          <div className="min-w-0">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
              Suket / Sertifikat
            </span>
            <span className="font-mono font-bold text-slate-900 dark:text-white block truncate mt-0.5">
              {suket.suket_no || 'Belum Terbit'}
            </span>
            <div className="mt-1">
              <Badge tone={suket.status === 'TERBIT' ? 'success' : 'neutral'}>
                {SUKET_STATUS_LABELS[suket.status] || suket.status}
              </Badge>
            </div>
          </div>

          <div className="min-w-0">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
              Masa Berlaku
            </span>
            <span className="font-bold text-slate-900 dark:text-white block mt-0.5">
              {suket.valid_until ? formatDate(suket.valid_until) : '-'}
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-0.5">
              Terbit: {suket.issued_date ? formatDate(suket.issued_date) : '-'}
            </span>
          </div>

          <div className="min-w-0">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
              Proses Disnaker
            </span>
            <div className="mt-0.5">
              {suket.processDuration?.days != null ? (
                <Badge tone={SLA_TONE[suket.processDuration.color] || 'neutral'}>
                  {`${suket.processDuration.label} · ${suket.processDuration.days} hari`}
                </Badge>
              ) : (
                <span className="font-semibold text-slate-600 dark:text-slate-300">
                  Belum diajukan
                </span>
              )}
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-0.5">
              Diajukan: {suket.submitted_date ? formatDate(suket.submitted_date) : '-'}
            </span>
          </div>

          <div className="min-w-0">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
              Pembayaran &amp; Kirim
            </span>
            <span className="font-bold text-slate-900 dark:text-white block mt-0.5">
              {suket.payment_status === 'SUDAH_DIBAYAR' ? 'Sudah Dibayar' : 'Belum Bayar'}
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-0.5">
              {SUKET_DISTRIBUTION_STATUS_LABELS[suket.distribution_status] || 'Belum Dikirim'}
            </span>
          </div>
        </div>

        {/* Bar Pratinjau Scan khusus mode baca (non-admin) */}
        {!canManage && suket.scan_file_id && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 px-3.5 py-2.5">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Arsip Scan Suket
            </span>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              icon={Eye}
              loading={previewLoadingKey === 'scan'}
              disabled={Boolean(previewLoadingKey)}
              onClick={handleOpenScanPreview}
            >
              Pratinjau Scan
            </Button>
          </div>
        )}

        {/* Form Pembaruan Suket (Dikelompokkan dalam 2 blok utama + rincian opsional) */}
        {canManage && (
          <form onSubmit={handleUpdateSuket} className="space-y-4">
            {/* Blok 1: Penerbitan & Masa Berlaku */}
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 p-4 space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                <SealCheck size={16} className="text-[#C81E1E]" aria-hidden="true" />
                <span>Penerbitan &amp; Masa Berlaku</span>
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="suket-detail-status" className={LABEL_CLASS}>
                    Status Pengajuan
                  </label>
                  <select
                    id="suket-detail-status"
                    value={editForm.status}
                    onChange={(e) =>
                      setEditForm((prev) => ({ ...prev, status: e.target.value }))
                    }
                    className={SELECT_CLASS}
                  >
                    {Object.entries(SUKET_STATUS_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="suket-detail-no" className={LABEL_CLASS}>
                    Nomor Suket K3
                  </label>
                  <input
                    id="suket-detail-no"
                    type="text"
                    value={editForm.suketNo}
                    onChange={(e) =>
                      setEditForm((prev) => ({ ...prev, suketNo: e.target.value }))
                    }
                    placeholder="Contoh: 566/SUKET/2026"
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="suket-detail-issued-date" className={LABEL_CLASS}>
                    Tanggal Terbit
                  </label>
                  <input
                    id="suket-detail-issued-date"
                    type="date"
                    value={editForm.issuedDate || ''}
                    onChange={(e) =>
                      setEditForm((prev) => ({ ...prev, issuedDate: e.target.value }))
                    }
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="suket-detail-valid-until" className={LABEL_CLASS}>
                    Berlaku Sampai
                  </label>
                  <input
                    id="suket-detail-valid-until"
                    type="date"
                    value={editForm.validUntil}
                    onChange={(e) =>
                      setEditForm((prev) => ({ ...prev, validUntil: e.target.value }))
                    }
                    className={INPUT_CLASS}
                  />
                </div>
              </div>
            </section>

            {/* Blok 2: Pembayaran & Pengiriman ke Klien */}
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 p-4 space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                <PaperPlaneTilt size={16} className="text-[#C81E1E]" aria-hidden="true" />
                <span>Pembayaran &amp; Pengiriman ke Klien</span>
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="suket-detail-payment" className={LABEL_CLASS}>
                    Status Pembayaran
                  </label>
                  <select
                    id="suket-detail-payment"
                    value={editForm.paymentStatus || 'BELUM_BAYAR'}
                    onChange={(e) =>
                      setEditForm((prev) => ({ ...prev, paymentStatus: e.target.value }))
                    }
                    className={SELECT_CLASS}
                  >
                    <option value="BELUM_BAYAR">Belum Bayar</option>
                    <option value="SUDAH_DIBAYAR">Sudah Dibayar</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="suket-detail-dist-status" className={LABEL_CLASS}>
                    Status Pengiriman ke Klien
                  </label>
                  <select
                    id="suket-detail-dist-status"
                    value={editForm.distributionStatus || 'BELUM_DIKIRIM'}
                    onChange={(e) =>
                      setEditForm((prev) => ({ ...prev, distributionStatus: e.target.value }))
                    }
                    className={SELECT_CLASS}
                  >
                    {Object.entries(SUKET_DISTRIBUTION_STATUS_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                {showDeliveryDate && (
                  <div className="sm:col-span-2 sm:max-w-[calc(50%-0.375rem)]">
                    <label htmlFor="suket-detail-distributed-date" className={LABEL_CLASS}>
                      Tanggal Kirim ke Klien
                    </label>
                    <input
                      id="suket-detail-distributed-date"
                      type="date"
                      value={editForm.distributedDate || ''}
                      onChange={(e) =>
                        setEditForm((prev) => ({ ...prev, distributedDate: e.target.value }))
                      }
                      className={INPUT_CLASS}
                    />
                  </div>
                )}
                <div className="sm:col-span-2">
                  <label htmlFor="suket-detail-notes" className={LABEL_CLASS}>
                    Catatan / Keterangan
                  </label>
                  <input
                    id="suket-detail-notes"
                    type="text"
                    value={editForm.requirementNotes || ''}
                    onChange={(e) =>
                      setEditForm((prev) => ({ ...prev, requirementNotes: e.target.value }))
                    }
                    placeholder="Catatan kekurangan berkas atau keterangan tambahan..."
                    className={INPUT_CLASS}
                  />
                </div>
              </div>
            </section>

            {/* Rincian Administrasi Tambahan (collapsible) */}
            <details className="group rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40">
              <summary className="flex items-center justify-between gap-2 px-4 py-3 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer list-none select-none hover:bg-slate-50 dark:hover:bg-slate-800/50 rounded-xl">
                <span>Rincian Administrasi Tambahan (No. Pengajuan, Tgl. Diajukan &amp; Diterima)</span>
                <CaretDown
                  size={14}
                  weight="bold"
                  className="shrink-0 text-slate-400 transition-transform duration-150 group-open:rotate-180"
                  aria-hidden="true"
                />
              </summary>
              <div className="px-4 pb-4 pt-1 border-t border-slate-100 dark:border-slate-800/80 grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="suket-detail-app-no" className={LABEL_CLASS}>
                    No. Pengajuan Berkas
                  </label>
                  <input
                    id="suket-detail-app-no"
                    type="text"
                    value={editForm.applicationNo || ''}
                    onChange={(e) =>
                      setEditForm((prev) => ({ ...prev, applicationNo: e.target.value }))
                    }
                    placeholder="Nomor berkas Disnaker"
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="suket-detail-submitted-date" className={LABEL_CLASS}>
                    Tanggal Diajukan ke Disnaker
                  </label>
                  <input
                    id="suket-detail-submitted-date"
                    type="date"
                    value={editForm.submittedDate || ''}
                    onChange={(e) =>
                      setEditForm((prev) => ({ ...prev, submittedDate: e.target.value }))
                    }
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="suket-detail-received-date" className={LABEL_CLASS}>
                    Tanggal Diterima Admin
                  </label>
                  <input
                    id="suket-detail-received-date"
                    type="date"
                    value={editForm.receivedDate || ''}
                    onChange={(e) =>
                      setEditForm((prev) => ({ ...prev, receivedDate: e.target.value }))
                    }
                    className={INPUT_CLASS}
                  />
                </div>
              </div>
            </details>

            {/* Bar Aksi Form */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <label className="min-h-9 inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-700">
                  <UploadSimple size={15} aria-hidden="true" />
                  <span>Unggah Scan Suket (PDF/JPG)</span>
                  <input
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg"
                    onChange={handleUploadScan}
                    className="sr-only"
                  />
                </label>
                {suket.scan_file_id && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    icon={Eye}
                    loading={previewLoadingKey === 'scan'}
                    disabled={Boolean(previewLoadingKey)}
                    onClick={handleOpenScanPreview}
                  >
                    Pratinjau Scan
                  </Button>
                )}
              </div>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={submitting}
                loading={submitting}
              >
                Simpan Perubahan
              </Button>
            </div>
          </form>
        )}

        {/* Riwayat Perubahan Status Sertifikat */}
        {(detailData.history || []).length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
              Riwayat Perubahan Status Sertifikat ({detailData.history.length})
            </h4>
            {detailData.history.map((h) => (
              <div
                key={h.id}
                className="rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-2.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-1"
              >
                <div>
                  <span className="font-bold text-slate-800 dark:text-slate-200">
                    {h.previous_status ? `${SUKET_STATUS_LABELS[h.previous_status] || h.previous_status} → ` : ''}
                    {SUKET_STATUS_LABELS[h.new_status] || h.new_status}
                  </span>
                  {h.note && <span className="text-slate-600 dark:text-slate-300"> · {h.note}</span>}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {h.actor_name || 'Admin'} · {formatDateTime(h.created_at)}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Riwayat Tindak Lanjut Perpanjangan */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
            <ChatCircleText size={16} aria-hidden="true" />
            <span>
              Riwayat Komunikasi Follow-Up Perpanjangan ({(detailData.followups || []).length})
            </span>
          </h4>
          {(detailData.followups || []).map((f) => (
            <div
              key={f.id}
              className="rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-2.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-1"
            >
              <div>
                <span className="font-bold text-slate-600 dark:text-slate-300">
                  [{FOLLOWUP_STATUS_LABELS[f.status] || f.status}]
                </span>{' '}
                <span className="text-slate-900 dark:text-slate-100">{f.note || '-'}</span>
                {f.contact_pic && (
                  <span className="text-slate-500 dark:text-slate-400"> · PIC: {f.contact_pic}</span>
                )}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {f.recorded_by_name || f.contacted_by_name || 'Admin Kantor'} · {formatDateTime(f.created_at)}
              </div>
            </div>
          ))}
          {canManage && (
            <form
              onSubmit={handleAddFollowup}
              className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-1"
            >
              <select
                value={followupForm.status}
                onChange={(e) =>
                  setFollowupForm((prev) => ({ ...prev, status: e.target.value }))
                }
                className={SELECT_CLASS}
              >
                {Object.entries(FOLLOWUP_STATUS_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={followupForm.contactPic}
                onChange={(e) =>
                  setFollowupForm((prev) => ({ ...prev, contactPic: e.target.value }))
                }
                placeholder="Nama PIC klien..."
                className={INPUT_CLASS}
              />
              <input
                type="text"
                required
                value={followupForm.note}
                onChange={(e) =>
                  setFollowupForm((prev) => ({ ...prev, note: e.target.value }))
                }
                placeholder="Hasil konfirmasi telepon/WA..."
                className={INPUT_CLASS}
              />
              <Button
                type="submit"
                variant="secondary"
                size="sm"
                disabled={submitting}
                loading={submitting}
              >
                Catat Follow-Up
              </Button>
            </form>
          )}
        </div>
      </div>

      <PdfPreviewModal
        open={previewOpen}
        onClose={closePreview}
        pdfUrl={previewUrl}
        title={previewTitle}
        filename={previewFilename}
      />
    </Modal>
  );
}
