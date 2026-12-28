import { Modal } from '../../../components/ui/Modal.jsx';
import { Button } from '../../../components/ui/Button.jsx';
import {
  DISTRIBUTION_DOC_TYPE_LABELS,
  DISTRIBUTION_TARGET_LABELS
} from '../../../lib/utils/format.js';
import { DISPATCH_MEDIA_OPTIONS } from './DistributionTable.jsx';

export function UpdateDistributionModal({
  open,
  onClose,
  error,
  selectedItem,
  updateStatus,
  setUpdateStatus,
  dispatchMedia,
  setDispatchMedia,
  dispatchDate, setDispatchDate, reason, setReason,
  trackingNumber,
  setTrackingNumber,
  dispatchNotes,
  setDispatchNotes,
  siblingItems = [],
  applyToSiblings = false,
  setApplyToSiblings,
  submitting,
  onSubmit
}) {
  const target = selectedItem?.target_destination || selectedItem?.recipient_target;
  const isClientTarget = target === 'KLIEN';
  const isDinasTarget = target === 'DISNAKER';
  const isLhppInitialDispatch =
    selectedItem?.document_type === 'LHPP' &&
    selectedItem?.status !== 'DIKIRIM' &&
    selectedItem?.target_destination !== 'LAINNYA' &&
    !isClientTarget;
  const canDirectClientReceipt =
    isClientTarget &&
    selectedItem?.status !== 'DIKIRIM' &&
    selectedItem?.status !== 'DITERIMA';
  const isDigitalMedia = ['PORTAL', 'EMAIL', 'WHATSAPP'].includes(dispatchMedia);
  const trackingLabel =
    dispatchMedia === 'KURIR_FISIK'
      ? 'Nomor Resi / Bukti Ekspedisi (Wajib untuk Kurir)'
      : isDigitalMedia
        ? 'Nomor Resi / Referensi Pengiriman (Opsional)'
        : 'Nomor Referensi / Nama Penerima (Opsional)';
  const trackingHelper = isDigitalMedia
    ? 'Tidak wajib isi resi untuk pengiriman digital — cukup klik Simpan.'
    : dispatchMedia === 'KURIR_FISIK'
      ? 'Cantumkan nomor resi/AWB atau catatan keterangan pengiriman kurir.'
      : 'Antar langsung tidak wajib nomor resi — isi nama penerima/tanda terima bila sudah diterima.';
  const modalTitle =
    selectedItem?.status === 'DIKIRIM'
      ? 'Konfirmasi Penerimaan'
      : isDinasTarget
        ? 'Kirim LHPP ke Dinas'
        : isClientTarget
          ? 'Kirim Paket ke Klien'
          : 'Catat Pengiriman';
  const modalFooter = (
    <div className="flex w-full items-center justify-end gap-2.5">
      <Button
        type="button"
        variant="secondary"
        size="md"
        disabled={submitting}
        onClick={onClose}
      >
        Batal
      </Button>
      <Button
        type="submit"
        form="distribution-update-form"
        variant="primary"
        size="md"
        disabled={submitting}
        loading={submitting}
      >
        {updateStatus === 'DITERIMA' ? 'Simpan Penerimaan' : 'Simpan Pengiriman'}
      </Button>
    </div>
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      closeOnBackdrop={!submitting}
      closeOnEscape={!submitting}
      title={modalTitle}
      size="md"
      footer={modalFooter}
    >
      {selectedItem && (
        <form id="distribution-update-form" onSubmit={onSubmit} className="space-y-4 text-xs">
          {error && (
            <div role="alert" className="rounded-lg border border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs font-medium text-rose-800 dark:text-rose-200">
              {error}
            </div>
          )}
          <div className="rounded-lg bg-slate-50 dark:bg-slate-800/60 p-3.5 space-y-1.5 border border-slate-200 dark:border-slate-700">
            <p className="font-bold text-slate-900 dark:text-white">
              {DISTRIBUTION_DOC_TYPE_LABELS[selectedItem.document_type] || selectedItem.document_type}{' '}
              {selectedItem.document_no ? `(${selectedItem.document_no})` : ''}
            </p>
            <p className="text-slate-600 dark:text-slate-400">
              Penerima:{' '}
              <strong className="text-slate-800 dark:text-slate-200">
                {DISTRIBUTION_TARGET_LABELS[selectedItem.target_destination || selectedItem.recipient_target] ||
                  selectedItem.target_destination ||
                  selectedItem.recipient_target}
              </strong>{' '}
              ({selectedItem.recipient_name || selectedItem.client_name})
            </p>
            <p className="text-slate-500 dark:text-slate-400 font-mono">
              Booking: {selectedItem.po_number || selectedItem.order_no || '-'} | Unit: {selectedItem.object_name} (SN: {selectedItem.serial_number})
            </p>
          </div>

          {isLhppInitialDispatch ? (
            <div className="flex items-center justify-between rounded-lg border border-blue-200/80 dark:border-blue-900/60 bg-blue-50/60 dark:bg-blue-950/30 px-3 py-2">
              <span className="font-semibold text-slate-700 dark:text-slate-200">Tahap Baru</span>
              <span className="font-bold text-blue-700 dark:text-blue-300">Dalam Pengiriman (DIKIRIM)</span>
            </div>
          ) : canDirectClientReceipt ? (
            <label className="flex items-start gap-2.5 rounded-lg border border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/30 p-3 cursor-pointer">
              <input
                type="checkbox"
                disabled={submitting}
                checked={updateStatus === 'DITERIMA'}
                onChange={(e) => setUpdateStatus(e.target.checked ? 'DITERIMA' : 'DIKIRIM')}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
              />
              <span className="text-[11px] leading-snug text-slate-700 dark:text-slate-200">
                <strong className="block font-semibold text-slate-900 dark:text-white">
                  Dokumen sudah langsung diterima klien
                </strong>
                <span className="text-slate-500 dark:text-slate-400">
                  Centang bila serah terima sudah selesai. Wajib isi resi atau catatan penerima.
                </span>
              </span>
            </label>
          ) : (
            <div>
              <label htmlFor="dist-status" className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                Status Baru Pengiriman
              </label>
              <select
                id="dist-status"
                disabled={submitting}
                value={updateStatus}
                onChange={(e) => setUpdateStatus(e.target.value)}
                className="w-full min-h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-slate-100 font-medium focus:ring-2 focus:ring-brand-500 disabled:opacity-60"
              >
                <option value="DIKIRIM">Dalam Pengiriman (DIKIRIM)</option>
                <option value="DITERIMA">Telah Diterima (DITERIMA)</option>
              </select>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Pilih Diterima hanya setelah dokumen benar-benar diterima. Resi atau catatan penerima wajib dicantumkan.
              </p>
            </div>
          )}

          {['DIKIRIM', 'DITERIMA'].includes(updateStatus) && (
            <div>
              <label htmlFor="dist-date" className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                Tanggal kirim aktual (WIB)
              </label>
              <input
                id="dist-date"
                disabled={submitting}
                className="w-full min-h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-brand-500 disabled:opacity-60"
                type="date"
                required
                value={dispatchDate}
                onChange={(e) => setDispatchDate(e.target.value)}
              />
            </div>
          )}
          {['DIKIRIM', 'DITERIMA'].includes(selectedItem.status) &&
            (!['DIKIRIM', 'DITERIMA'].includes(updateStatus) || dispatchDate !== selectedItem.dispatched_at?.slice(0, 10)) && (
            <div>
              <label htmlFor="dist-reason" className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                Alasan koreksi pengiriman
              </label>
              <input
                id="dist-reason"
                disabled={submitting}
                className="w-full min-h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-brand-500 disabled:opacity-60"
                required
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </div>
          )}
          <div>
            <label htmlFor="dist-media" className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
              Media / Saluran Pengiriman
            </label>
            <select
              id="dist-media"
              disabled={submitting}
              value={dispatchMedia}
              onChange={(e) => setDispatchMedia(e.target.value)}
              className="w-full min-h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-slate-100 font-medium focus:ring-2 focus:ring-brand-500 disabled:opacity-60"
            >
              {DISPATCH_MEDIA_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="dist-tracking" className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
              {trackingLabel}
            </label>
            <input
              id="dist-tracking"
              disabled={submitting}
              type="text"
              value={trackingNumber}
              onChange={(e) => setTrackingNumber(e.target.value)}
              placeholder={
                isDigitalMedia
                  ? 'Opsional: nomor referensi email/portal/WA'
                  : 'Contoh: JNE-0291823901 atau Surat Jalan No. 102'
              }
              className="w-full min-h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-slate-100 font-mono placeholder:text-slate-400 focus:ring-2 focus:ring-brand-500 disabled:opacity-60"
            />
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              {trackingHelper}
            </p>
          </div>

          <div>
            <label htmlFor="dist-notes" className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
              Catatan Pengiriman (Opsional)
            </label>
            <textarea
              id="dist-notes"
              disabled={submitting}
              rows={2}
              value={dispatchNotes}
              onChange={(e) => setDispatchNotes(e.target.value)}
              placeholder="Nama penerima paket, foto tanda terima, atau keterangan serah terima..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 p-2.5 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:ring-2 focus:ring-brand-500 disabled:opacity-60"
            />
          </div>

          {siblingItems.length > 0 && setApplyToSiblings && (
            <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/60 p-3 cursor-pointer">
              <input
                type="checkbox"
                disabled={submitting}
                checked={Boolean(applyToSiblings)}
                onChange={(e) => setApplyToSiblings(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#C81E1E] focus:ring-[#C81E1E]"
              />
              <span className="text-[11px] leading-snug text-slate-700 dark:text-slate-200">
                <strong className="block font-semibold text-slate-900 dark:text-white">
                  Sekaligus perbarui {siblingItems.length} dokumen lain dalam paket &amp; tujuan sama
                </strong>
                <span className="text-slate-500 dark:text-slate-400 font-mono">
                  {siblingItems.map((s) => s.document_no || s.document_type).join(', ')}
                </span>
              </span>
            </label>
          )}
        </form>
      )}
    </Modal>
  );
}
