import { useEffect, useState } from 'react';
import { Modal } from '../../../components/ui/Modal.jsx';
import { Button } from '../../../components/ui/Button.jsx';

function todayWibDateKey() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
}

function addOneYear(dateKey) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey || '')) return '';
  const [y, m, d] = dateKey.split('-').map(Number);
  const next = new Date(Date.UTC(y + 1, m - 1, d));
  if (next.getUTCMonth() !== m - 1) {
    next.setUTCDate(0);
  }
  return next.toISOString().slice(0, 10);
}

export function RecordSuketModal({
  open,
  onClose,
  unit,
  submitting,
  error,
  onSubmit,
  title = 'Catat Suket Terbit',
  submitLabel = 'Simpan Suket Terbit',
  helperText = 'Menyimpan Suket Terbit otomatis mengaktifkan Pengingat Perpanjangan dan memindahkan unit ke antrean Distribusi ke Klien.'
}) {
  const [suketNo, setSuketNo] = useState('');
  const [issuedDate, setIssuedDate] = useState('');
  const [validUntil, setValidUntil] = useState('');
  const [validUntilTouched, setValidUntilTouched] = useState(false);
  const [issuer, setIssuer] = useState('Disnakertrans');
  const [notes, setNotes] = useState('');
  const [scanFile, setScanFile] = useState(null);

  useEffect(() => {
    if (!open || !unit) return;
    const defaultIssued = unit.suket?.issued_date || todayWibDateKey();
    setSuketNo(unit.suket?.suket_no || '');
    setIssuedDate(defaultIssued);
    setValidUntil(unit.suket?.valid_until || addOneYear(defaultIssued));
    setValidUntilTouched(Boolean(unit.suket?.valid_until));
    setIssuer(unit.suket?.issuer || 'Disnakertrans');
    setNotes('');
    setScanFile(null);
  }, [open, unit]);

  const handleIssuedDateChange = (nextDate) => {
    setIssuedDate(nextDate);
    if (!validUntilTouched) {
      setValidUntil(addOneYear(nextDate));
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!onSubmit || submitting) return;
    onSubmit({
      suketNo: suketNo.trim(),
      issuedDate,
      validUntil,
      issuer: issuer.trim() || 'Disnakertrans',
      notes: notes.trim() || undefined,
      scanFile
    });
  };

  const footer = (
    <div className="flex w-full items-center justify-end gap-2.5">
      <Button type="button" variant="secondary" size="md" disabled={submitting} onClick={onClose}>
        Batal
      </Button>
      <Button
        type="submit"
        form="record-suket-form"
        variant="primary"
        size="md"
        disabled={submitting}
        loading={submitting}
      >
        {submitLabel}
      </Button>
    </div>
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      closeOnBackdrop={!submitting}
      closeOnEscape={!submitting}
      title={title}
      size="md"
      footer={footer}
    >
      {unit && (
        <form id="record-suket-form" onSubmit={handleSubmit} className="space-y-4 text-xs">
          {error && (
            <div
              role="alert"
              className="rounded-lg border border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs font-medium text-rose-800 dark:text-rose-200"
            >
              {error}
            </div>
          )}

          <div className="rounded-lg bg-slate-50 dark:bg-slate-800/60 p-3.5 space-y-1 border border-slate-200 dark:border-slate-700">
            <p className="font-bold text-slate-900 dark:text-white">{unit.client_name || '-'}</p>
            <p className="text-slate-600 dark:text-slate-300">
              {unit.object_name || 'Unit Alat'}
              {unit.serial_number ? ` · SN: ${unit.serial_number}` : ''}
            </p>
            <p className="text-slate-500 dark:text-slate-400 font-mono text-[11px]">
              Booking: {unit.po_number || unit.order_no || '-'} · LHPP: {unit.lhppNo || '-'}
            </p>
          </div>

          <div>
            <label htmlFor="suket-issued-no" className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
              Nomor Sertifikat / Suket
            </label>
            <input
              id="suket-issued-no"
              type="text"
              required
              disabled={submitting}
              value={suketNo}
              onChange={(e) => setSuketNo(e.target.value)}
              placeholder="Contoh: 566/SUKET-PAA/XII/2026"
              className="w-full min-h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-slate-100 font-mono placeholder:text-slate-400 focus:ring-2 focus:ring-brand-500 disabled:opacity-60"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="suket-issued-date" className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                Tanggal Terbit
              </label>
              <input
                id="suket-issued-date"
                type="date"
                required
                disabled={submitting}
                value={issuedDate}
                onChange={(e) => handleIssuedDateChange(e.target.value)}
                className="w-full min-h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-brand-500 disabled:opacity-60"
              />
            </div>

            <div>
              <label htmlFor="suket-valid-until" className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                Berlaku Sampai
              </label>
              <input
                id="suket-valid-until"
                type="date"
                required
                disabled={submitting}
                min={issuedDate || undefined}
                value={validUntil}
                onChange={(e) => {
                  setValidUntilTouched(true);
                  setValidUntil(e.target.value);
                }}
                className="w-full min-h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-brand-500 disabled:opacity-60"
              />
            </div>
          </div>

          <div>
            <label htmlFor="suket-issuer" className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
              Instansi Penerbit
            </label>
            <input
              id="suket-issuer"
              type="text"
              disabled={submitting}
              value={issuer}
              onChange={(e) => setIssuer(e.target.value)}
              placeholder="Disnakertrans Provinsi..."
              className="w-full min-h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-brand-500 disabled:opacity-60"
            />
          </div>

          <div>
            <label htmlFor="suket-scan-file" className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
              Scan PDF Suket (Opsional)
            </label>
            <input
              id="suket-scan-file"
              type="file"
              accept=".pdf,application/pdf"
              disabled={submitting}
              onChange={(e) => setScanFile(e.target.files?.[0] || null)}
              className="w-full rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 px-3 py-2 text-[11px] text-slate-700 dark:text-slate-200 file:mr-3 file:rounded-md file:border-0 file:bg-[#C81E1E]/10 file:px-2.5 file:py-1 file:text-[11px] file:font-semibold file:text-[#C81E1E] disabled:opacity-60"
            />
          </div>

          {helperText && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {helperText}
            </p>
          )}
        </form>
      )}
    </Modal>
  );
}
