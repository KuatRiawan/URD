import { WarningCircle, X } from '@phosphor-icons/react';
import { Modal } from '../../../components/ui/Modal.jsx';
import { Button } from '../../../components/ui/Button.jsx';

export function CsvImportModal({
  open,
  onClose,
  csvTargetOrderId,
  csvText,
  setCsvText,
  handleImportCsv,
  submitting,
  error,
  setError
}) {
  const modalFooter = (
    <div className="flex items-center justify-end gap-2.5 w-full">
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
        form="csv-import-form"
        variant="primary"
        size="md"
        disabled={submitting}
        loading={submitting}
      >
        Impor Data CSV
      </Button>
    </div>
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={csvTargetOrderId ? 'Impor Tambahan Unit via CSV ke Booking' : 'Impor CSV Unit ke Formulir Booking'}
      size="lg"
      closeOnBackdrop={!submitting}
      closeOnEscape={!submitting}
      footer={modalFooter}
    >
      <form id="csv-import-form" onSubmit={handleImportCsv} className="space-y-4 text-xs text-slate-800 dark:text-slate-200">
        {error && (
          <div
            role="alert"
            className="flex items-start justify-between gap-2 rounded-xl border border-rose-500/25 bg-rose-50/90 dark:bg-rose-950/30 px-3 py-2 text-xs text-rose-800 dark:text-rose-200"
          >
            <div className="flex items-start gap-2 min-w-0">
              <WarningCircle size={15} weight="fill" className="text-[#C81E1E] shrink-0 mt-0.5" />
              <span className="leading-relaxed">{error}</span>
            </div>
            {setError && (
              <button
                type="button"
                aria-label="Tutup peringatan CSV"
                onClick={() => setError('')}
                className="p-0.5 text-rose-600 hover:text-rose-900 cursor-pointer shrink-0"
              >
                <X size={13} weight="bold" />
              </button>
            )}
          </div>
        )}
        <div>
          <label htmlFor="csv-order-text" className="block font-bold text-slate-800 dark:text-slate-200 mb-1.5">
            Format CSV: <code className="bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded text-slate-800 dark:text-slate-200 font-mono text-[11px]">KODE_KATEGORI,NAMA_UNIT,MEREK,MODEL,NOMOR_SERI,TAHUN,KAPASITAS,LOKASI_PASANG,CATATAN</code>
          </label>
          <textarea
            id="csv-order-text"
            rows={8}
            required
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            className="w-full font-mono text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-3 leading-relaxed text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-1 focus:ring-slate-400"
          />
        </div>
      </form>
    </Modal>
  );
}
