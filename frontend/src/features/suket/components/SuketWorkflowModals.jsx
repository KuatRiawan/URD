import { useEffect, useState } from 'react';
import { Modal } from '../../../components/ui/Modal.jsx';
import { Button } from '../../../components/ui/Button.jsx';
import { formatBookingRef } from '../../../lib/utils/format.js';

function todayWibDateKey() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
}

function SelectedUnitsSummary({ targets }) {
  if (!targets?.length) return null;
  if (targets.length === 1) {
    const unit = targets[0];
    return (
      <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3.5 space-y-0.5 border border-slate-200 dark:border-slate-700 text-xs">
        <p className="font-bold text-slate-900 dark:text-white">{unit.client_name || '-'}</p>
        <p className="text-slate-600 dark:text-slate-300">
          {unit.object_name} · SN: {unit.serial_number || '-'}
        </p>
        <p className="[overflow-wrap:anywhere] text-[11px] font-mono text-slate-500 dark:text-slate-400">
          Booking: {formatBookingRef(unit.po_number, unit.order_no)} · LHPP: {unit.lhpp_no || '-'}
        </p>
      </div>
    );
  }
  return (
    <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3.5 space-y-1.5 border border-slate-200 dark:border-slate-700 text-xs">
      <p className="font-bold text-slate-900 dark:text-white">{targets.length} unit dipilih</p>
      <ul className="max-h-28 overflow-y-auto space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
        {targets.map((unit) => (
          <li key={unit.row_key || unit.suket_id || unit.lhpp_id} className="truncate">
            · {unit.client_name} / {unit.object_name} ({unit.serial_number || '-'})
          </li>
        ))}
      </ul>
    </div>
  );
}

export function SubmitDinasModal({ open, onClose, targets, submitting, error, onSubmit }) {
  const [submittedDate, setSubmittedDate] = useState(todayWibDateKey());
  const [issuer, setIssuer] = useState('Disnakertrans');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!open) return;
    setSubmittedDate(todayWibDateKey());
    setIssuer(targets?.[0]?.issuer || 'Disnakertrans');
    setNotes('');
  }, [open, targets]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (submitting || !targets?.length) return;
    onSubmit({
      items: targets.map((t) => ({
        lhppId: t.lhpp_id,
        objectId: t.object_id,
        suketId: t.suket_id || null
      })),
      submittedDate,
      issuer: issuer.trim() || 'Disnakertrans',
      notes: notes.trim() || undefined
    });
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      closeOnBackdrop={!submitting}
      closeOnEscape={!submitting}
      title="Catat Pengajuan ke Disnaker"
      size="md"
      footer={
        <div className="flex w-full items-center justify-end gap-2.5">
          <Button type="button" variant="secondary" disabled={submitting} onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" form="submit-dinas-form" variant="primary" loading={submitting} disabled={submitting}>
            Simpan Pengajuan
          </Button>
        </div>
      }
    >
      <form id="submit-dinas-form" onSubmit={handleSubmit} className="space-y-4 text-xs">
        {error && (
          <div role="alert" className="rounded-lg border border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-rose-800 dark:text-rose-200 font-medium">
            {error}
          </div>
        )}
        <SelectedUnitsSummary targets={targets} />
        <div>
          <label htmlFor="dinas-submitted-date" className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
            Tanggal Diajukan ke Disnaker
          </label>
          <input
            id="dinas-submitted-date"
            type="date"
            required
            max={todayWibDateKey()}
            disabled={submitting}
            value={submittedDate}
            onChange={(e) => setSubmittedDate(e.target.value)}
            className="w-full min-h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-slate-100"
          />
        </div>
        <div>
          <label htmlFor="dinas-issuer" className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
            Instansi Tujuan
          </label>
          <input
            id="dinas-issuer"
            type="text"
            disabled={submitting}
            value={issuer}
            onChange={(e) => setIssuer(e.target.value)}
            placeholder="Disnakertrans Provinsi..."
            className="w-full min-h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-slate-100"
          />
        </div>
        <div>
          <label htmlFor="dinas-notes" className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
            Catatan (Opsional)
          </label>
          <input
            id="dinas-notes"
            type="text"
            disabled={submitting}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Keterangan tambahan jika ada"
            className="w-full min-h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-slate-100"
          />
        </div>
      </form>
    </Modal>
  );
}

export function PaymentStatusModal({
  open,
  onClose,
  targets,
  targetStatus = 'SUDAH_DIBAYAR',
  submitting,
  error,
  onSubmit
}) {
  const [paymentDate, setPaymentDate] = useState(todayWibDateKey());
  const [paymentNotes, setPaymentNotes] = useState('');
  const isPaid = targetStatus === 'SUDAH_DIBAYAR';

  useEffect(() => {
    if (!open) return;
    setPaymentDate(todayWibDateKey());
    setPaymentNotes('');
  }, [open, targets]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (submitting || !targets?.length) return;
    onSubmit({
      suketIds: targets.map((t) => t.suket_id),
      paymentStatus: targetStatus,
      paymentDate: isPaid ? paymentDate : null,
      paymentNotes: paymentNotes.trim() || undefined
    });
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      closeOnBackdrop={!submitting}
      closeOnEscape={!submitting}
      title={isPaid ? 'Tandai Sudah Dibayar' : 'Ubah ke Belum Bayar'}
      size="md"
      footer={
        <div className="flex w-full items-center justify-end gap-2.5">
          <Button type="button" variant="secondary" disabled={submitting} onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" form="payment-status-form" variant="primary" loading={submitting} disabled={submitting}>
            {isPaid ? 'Simpan Sudah Dibayar' : 'Simpan Belum Bayar'}
          </Button>
        </div>
      }
    >
      <form id="payment-status-form" onSubmit={handleSubmit} className="space-y-4 text-xs">
        {error && (
          <div role="alert" className="rounded-lg border border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-rose-800 dark:text-rose-200 font-medium">
            {error}
          </div>
        )}
        <SelectedUnitsSummary targets={targets} />
        {isPaid && (
          <div>
            <label htmlFor="suket-payment-date" className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
              Tanggal Pembayaran
            </label>
            <input
              id="suket-payment-date"
              type="date"
              required
              max={todayWibDateKey()}
              disabled={submitting}
              value={paymentDate}
              onChange={(e) => setPaymentDate(e.target.value)}
              className="w-full min-h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-slate-100"
            />
          </div>
        )}
        <div>
          <label htmlFor="suket-payment-notes" className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
            Catatan Pembayaran (Opsional)
          </label>
          <input
            id="suket-payment-notes"
            type="text"
            disabled={submitting}
            value={paymentNotes}
            onChange={(e) => setPaymentNotes(e.target.value)}
            placeholder="Misal: Nomor invoice atau referensi transfer"
            className="w-full min-h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-slate-100"
          />
        </div>
        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          {isPaid
            ? 'Setelah ditandai Sudah Dibayar, Suket dapat langsung dikirim ke klien.'
            : 'Unit berstatus Belum Bayar tidak dapat dikirim ke klien sampai pembayaran dicatat.'}
        </p>
      </form>
    </Modal>
  );
}

export function DeliverClientModal({ open, onClose, targets, submitting, error, onSubmit }) {
  const [distributedDate, setDistributedDate] = useState(todayWibDateKey());
  const [recipientName, setRecipientName] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!open) return;
    setDistributedDate(todayWibDateKey());
    setRecipientName('');
    setNotes('');
  }, [open, targets]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (submitting || !targets?.length) return;
    onSubmit({
      suketIds: targets.map((t) => t.suket_id),
      distributedDate,
      recipientName: recipientName.trim() || undefined,
      dispatchMedia: 'LANGSUNG',
      notes: notes.trim() || undefined
    });
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      closeOnBackdrop={!submitting}
      closeOnEscape={!submitting}
      title="Catat Pengiriman ke Klien"
      size="md"
      footer={
        <div className="flex w-full items-center justify-end gap-2.5">
          <Button type="button" variant="secondary" disabled={submitting} onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" form="deliver-client-form" variant="primary" loading={submitting} disabled={submitting}>
            Simpan Pengiriman
          </Button>
        </div>
      }
    >
      <form id="deliver-client-form" onSubmit={handleSubmit} className="space-y-4 text-xs">
        {error && (
          <div role="alert" className="rounded-lg border border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-rose-800 dark:text-rose-200 font-medium">
            {error}
          </div>
        )}
        <SelectedUnitsSummary targets={targets} />
        <div>
          <label htmlFor="suket-delivered-date" className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
            Tanggal Kirim / Serah Terima
          </label>
          <input
            id="suket-delivered-date"
            type="date"
            required
            max={todayWibDateKey()}
            disabled={submitting}
            value={distributedDate}
            onChange={(e) => setDistributedDate(e.target.value)}
            className="w-full min-h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-slate-100"
          />
        </div>
        <div>
          <label htmlFor="suket-recipient-name" className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
            Nama Penerima (Opsional)
          </label>
          <input
            id="suket-recipient-name"
            type="text"
            disabled={submitting}
            value={recipientName}
            onChange={(e) => setRecipientName(e.target.value)}
            placeholder="Nama PIC penerima di perusahaan klien"
            className="w-full min-h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-slate-100"
          />
        </div>
        <div>
          <label htmlFor="suket-delivery-notes" className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
            Catatan Pengiriman (Opsional)
          </label>
          <input
            id="suket-delivery-notes"
            type="text"
            disabled={submitting}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Misal: Nomor resi atau diserahkan langsung"
            className="w-full min-h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-slate-100"
          />
        </div>
      </form>
    </Modal>
  );
}
