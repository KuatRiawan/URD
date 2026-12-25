import { INSPECTION_TYPE_OPTIONS } from '../orderConstants.js';

export function StepPoReview({
  createForm,
  setCreateForm,
  clientMode,
  clientObjects = [],
  clients
}) {
  const inspectionTypeLabel =
    INSPECTION_TYPE_OPTIONS.find(({ value }) => value === createForm.inspectionTypeCode)?.label || '-';

  return (
    <div className="space-y-4 text-xs">
      <div className="bg-slate-50/70 dark:bg-slate-800/40 p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
        <div className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
          Ringkasan Booking
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs space-y-1">
            <div className="text-slate-400 text-[11px] font-semibold uppercase">Identitas Dokumen</div>
            <div className="font-mono font-bold text-slate-900 dark:text-white">
              {createForm.poNumber || 'Tanpa nomor PO/SPK'}
            </div>
            <div className="text-slate-600 dark:text-slate-300">
              Sumber: {createForm.bookingDocumentType === 'NON_PO' ? 'Non PO' : 'PO/SPK'}
            </div>
            <div className="text-slate-600 dark:text-slate-300">
              Jenis Pemeriksaan: {inspectionTypeLabel}
            </div>
            <div className="text-slate-600 dark:text-slate-300">
              Tanggal Booking: {createForm.poDate || '-'}
            </div>
          </div>

          <div className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs space-y-1">
            <div className="text-slate-400 text-[11px] font-semibold uppercase">Perusahaan Klien &amp; Lokasi</div>
            <div className="font-bold text-slate-900 dark:text-white">
              {clientMode === 'NEW'
                ? `${createForm.newClientName} (Klien Baru)`
                : clients.find((c) => c.id === createForm.clientId)?.name || '-'}
            </div>
            <div className="text-slate-600 dark:text-slate-300">
              Lokasi: {createForm.locationName || createForm.locationAddress || '-'}
            </div>
            <div className="text-slate-600 dark:text-slate-300">
              PIC: {createForm.contactName || '-'} ({createForm.contactPhone || '-'})
            </div>
          </div>
        </div>

        <div className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs text-xs space-y-1.5">
          <div className="text-slate-400 text-[11px] font-semibold uppercase">
            Unit pemeriksaan ({createForm.objectIds.length + createForm.units.reduce((count, u) => count + Number(u.quantity || 1), 0)})
          </div>
          <div className="space-y-1">
            {createForm.objectIds.map((id, index) => {
              const unit = clientObjects.find(obj => obj.id === id);
              return <div key={id} className="break-words text-slate-700 dark:text-slate-300">
                {unit?.name || `Unit terdaftar ${index + 1}`}{unit?.serial_number && ` · ${unit.serial_number}`}
              </div>;
            })}
            {createForm.units.map((u, i) => (
              <div key={i} className="text-slate-700 dark:text-slate-300">
                • <strong>{u.name}</strong> (SN: {u.serialNumber || '-'}) · Kapasitas: {u.capacity || '-'} · Jumlah: {u.quantity} unit
              </div>
            ))}
          </div>
        </div>

        <div className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs space-y-1.5">
          <label
            htmlFor="po-notes"
            className="block text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400"
          >
            Catatan Booking / Instruksi Pelaksanaan (Opsional)
          </label>
          <textarea
            id="po-notes"
            rows={3}
            value={createForm.notes || ''}
            onChange={(e) =>
              setCreateForm &&
              setCreateForm((prev) => ({ ...prev, notes: e.target.value }))
            }
            placeholder="Instruksi khusus terkait APD wajib, izin safety induction, jam operasional pabrik, akses alat, PIC pendamping, dsb..."
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-hidden focus:ring-1 focus:ring-slate-400"
          />
        </div>
      </div>
    </div>
  );
}
