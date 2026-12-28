import { useState } from 'react';
import {
  ChatCircleText,
  DownloadSimple,
  Eye,
  QrCode,
  UploadSimple,
  WarningOctagon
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

  return (
    <Modal
      open={open && Boolean(detailData?.suket)}
      onClose={onClose}
      title={`Detail Suket K3: ${detailData.suket.object_name} (${detailData.suket.client_name})`}
      size="xl"
      footer={
        <div className="flex w-full items-center justify-end">
          <Button variant="secondary" size="md" onClick={onClose}>
            Tutup
          </Button>
        </div>
      }
    >
      <div className="space-y-6 text-sm">
        {error && (
          <div role="alert" className="rounded-lg border border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs font-medium text-rose-800 dark:text-rose-200">
            {error}
          </div>
        )}
        {/* Ringkasan Pengajuan & Distribusi Sertifikat */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-4 grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
          <div>
            <span className="text-[11px] text-slate-500 block">No. Pengajuan</span>
            <span className="font-mono font-bold text-slate-900 dark:text-white">
              {detailData.suket.application_no || '-'}
            </span>
          </div>
          <div>
            <span className="text-[11px] text-slate-500 block">No. Suket / Sertifikat</span>
            <span className="font-mono font-bold text-slate-900 dark:text-white">
              {detailData.suket.suket_no || 'Belum Terbit'}
            </span>
          </div>
          <div>
            <span className="text-[11px] text-slate-500 block">Diajukan / Terbit</span>
            <span className="font-semibold">
              {detailData.suket.submitted_date ? formatDate(detailData.suket.submitted_date) : '-'} /{' '}
              {detailData.suket.issued_date ? formatDate(detailData.suket.issued_date) : '-'}
            </span>
          </div>
          <div>
            <span className="text-[11px] text-slate-500 block">Durasi Terbit Disnaker</span>
            <div className="mt-0.5">
              {detailData.suket.processDuration?.days != null ? (
                <Badge tone={SLA_TONE[detailData.suket.processDuration.color] || 'neutral'}>
                  {`${detailData.suket.processDuration.label} · ${detailData.suket.processDuration.days} hari`}
                </Badge>
              ) : (
                <span className="text-slate-500">Belum diajukan</span>
              )}
            </div>
          </div>
          <div>
            <span className="text-[11px] text-slate-500 block">Diterima Admin / Distribusi</span>
            <span className="font-semibold">
              {detailData.suket.received_date ? formatDate(detailData.suket.received_date) : '-'} /{' '}
              {SUKET_DISTRIBUTION_STATUS_LABELS[detailData.suket.distribution_status] || 'Belum Dikirim'}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 px-3.5 py-2.5">
          <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Dokumen &amp; Label Resmi</span>
          <div className="flex flex-wrap items-center gap-2">
            {detailData.suket.scan_file_id && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                icon={Eye}
                loading={previewLoadingKey === 'scan'}
                disabled={Boolean(previewLoadingKey)}
                onClick={() =>
                  openAuthenticatedPreview(
                    'scan',
                    `/dashboard/files/${detailData.suket.scan_file_id}`,
                    `Arsip Scan Suket K3: ${detailData.suket.suket_no || detailData.suket.object_name}`,
                    `Scan-Suket-${(detailData.suket.suket_no || detailData.suket.id).replace(/[/\s]/g, '-')}`
                  )
                }
              >
                Pratinjau Scan Suket
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              icon={QrCode}
              loading={previewLoadingKey === 'qr'}
              disabled={Boolean(previewLoadingKey)}
              onClick={() =>
                openAuthenticatedPreview(
                  'qr',
                  `/suket/${detailData.suket.id}/qr-sticker.pdf`,
                  `Pratinjau Stiker QR Unit: ${detailData.suket.object_name}`,
                  `Stiker-QR-${(detailData.suket.serial_number || detailData.suket.id).replace(/[/\s]/g, '-')}.pdf`
                )
              }
            >
              Pratinjau Stiker QR
            </Button>
          </div>
        </div>

        {canManage && (
          <form
            onSubmit={handleUpdateSuket}
            className="border border-slate-200 dark:border-slate-800 rounded-md p-4 space-y-3 bg-slate-50/50 dark:bg-slate-800/40"
          >
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
              <WarningOctagon size={16} />
              <span>Perbarui Status &amp; Masa Berlaku Suket K3</span>
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Nomor Suket K3
                </label>
                <input
                  type="text"
                  value={editForm.suketNo}
                  onChange={(e) =>
                    setEditForm((prev) => ({ ...prev, suketNo: e.target.value }))
                  }
                  className="w-full min-h-9 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs text-slate-800 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Status Pengajuan
                </label>
                <select
                  value={editForm.status}
                  onChange={(e) =>
                    setEditForm((prev) => ({ ...prev, status: e.target.value }))
                  }
                  className="w-full min-h-9 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs text-slate-800 dark:text-slate-100 cursor-pointer"
                >
                  {Object.entries(SUKET_STATUS_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Berlaku Sampai
                </label>
                <input
                  type="date"
                  value={editForm.validUntil}
                  onChange={(e) =>
                    setEditForm((prev) => ({ ...prev, validUntil: e.target.value }))
                  }
                  className="w-full min-h-9 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs text-slate-800 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  No. Pengajuan Berkas
                </label>
                <input
                  type="text"
                  value={editForm.applicationNo || ''}
                  onChange={(e) =>
                    setEditForm((prev) => ({ ...prev, applicationNo: e.target.value }))
                  }
                  className="w-full min-h-9 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs text-slate-800 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Tanggal Terbit
                </label>
                <input
                  type="date"
                  value={editForm.issuedDate || ''}
                  onChange={(e) =>
                    setEditForm((prev) => ({ ...prev, issuedDate: e.target.value }))
                  }
                  className="w-full min-h-9 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs text-slate-800 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Tanggal Diterima Admin
                </label>
                <input
                  type="date"
                  value={editForm.receivedDate || ''}
                  onChange={(e) =>
                    setEditForm((prev) => ({ ...prev, receivedDate: e.target.value }))
                  }
                  className="w-full min-h-9 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs text-slate-800 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Status Distribusi Sertifikat
                </label>
                <select
                  value={editForm.distributionStatus || 'BELUM_DIKIRIM'}
                  onChange={(e) =>
                    setEditForm((prev) => ({ ...prev, distributionStatus: e.target.value }))
                  }
                  className="w-full min-h-9 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs text-slate-800 dark:text-slate-100 cursor-pointer"
                >
                  {Object.entries(SUKET_DISTRIBUTION_STATUS_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Tanggal Distribusi ke Klien
                </label>
                <input
                  type="date"
                  value={editForm.distributedDate || ''}
                  onChange={(e) =>
                    setEditForm((prev) => ({ ...prev, distributedDate: e.target.value }))
                  }
                  className="w-full min-h-9 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs text-slate-800 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Catatan Persyaratan / Kendala
                </label>
                <input
                  type="text"
                  value={editForm.requirementNotes || ''}
                  onChange={(e) =>
                    setEditForm((prev) => ({ ...prev, requirementNotes: e.target.value }))
                  }
                  placeholder="Catatan kekurangan berkas atau keterangan tambahan..."
                  className="w-full min-h-9 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs text-slate-800 dark:text-slate-100"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-2">
                <label className="min-h-9 inline-flex items-center gap-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-700">
                  <UploadSimple size={15} />
                  <span>Unggah Scan Suket (PDF/JPG)</span>
                  <input
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg"
                    onChange={handleUploadScan}
                    className="sr-only"
                  />
                </label>
              </div>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={submitting}
                loading={submitting}
              >
                Simpan Perubahan Suket
              </Button>
            </div>
          </form>
        )}

        {/* Riwayat Perubahan Status Sertifikat */}
        {(detailData.history || []).length > 0 && (
          <div className="border border-slate-200 dark:border-slate-800 rounded-md p-4 space-y-2.5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
              Riwayat Perubahan Status Sertifikat ({detailData.history.length})
            </h4>
            {detailData.history.map((h) => (
              <div
                key={h.id}
                className="rounded bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-2.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-1"
              >
                <div>
                  <span className="font-bold text-slate-800 dark:text-slate-200">
                    {h.previous_status ? `${SUKET_STATUS_LABELS[h.previous_status] || h.previous_status} → ` : ''}
                    {SUKET_STATUS_LABELS[h.new_status] || h.new_status}
                  </span>
                  {h.note && <span className="text-slate-600 dark:text-slate-300"> · {h.note}</span>}
                </div>
                <div className="text-[11px] text-slate-500">
                  {h.actor_name || 'Admin'} · {formatDateTime(h.created_at)}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Riwayat Tindak Lanjut Perpanjangan */}
        <div className="border border-slate-200 dark:border-slate-800 rounded-md p-4 space-y-3">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
            <ChatCircleText size={16} />
            <span>
              Riwayat Komunikasi Follow-Up Perpanjangan ({(detailData.followups || []).length})
            </span>
          </h4>
          {(detailData.followups || []).map((f) => (
            <div
              key={f.id}
              className="rounded bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-2.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-1"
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
                className="min-h-9 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs text-slate-800 dark:text-slate-100 cursor-pointer"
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
                className="min-h-9 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs text-slate-800 dark:text-slate-100"
              />
              <input
                type="text"
                required
                value={followupForm.note}
                onChange={(e) =>
                  setFollowupForm((prev) => ({ ...prev, note: e.target.value }))
                }
                placeholder="Hasil konfirmasi telepon/WA..."
                className="min-h-9 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs text-slate-800 dark:text-slate-100"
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

