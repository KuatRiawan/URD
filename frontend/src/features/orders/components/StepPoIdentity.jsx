import { INSPECTION_TYPE_OPTIONS } from '../orderConstants.js';

export function StepPoIdentity({ createForm, setCreateForm }) {
  const isNonPo = createForm.bookingDocumentType === 'NON_PO';
  const requiresDocumentNumber = !isNonPo;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
        <div>
          <label htmlFor="booking-document-type" className="block font-bold text-slate-800 dark:text-slate-200 mb-1.5">
            Sumber Booking *
          </label>
          <select
            id="booking-document-type"
            required
            value={createForm.bookingDocumentType}
            onChange={(e) => setCreateForm((prev) => ({ ...prev, bookingDocumentType: e.target.value, poNumber: '' }))}
            className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs text-slate-900 dark:text-slate-100 cursor-pointer"
          >
            <option value="PO_SP">Dari PO/SPK</option>
            <option value="NON_PO">Non PO</option>
          </select>
        </div>

        <div>
          <label htmlFor="po-number" className="block font-bold text-slate-800 dark:text-slate-200 mb-1.5">
            Nomor PO/SPK{requiresDocumentNumber ? ' *' : ' (Opsional)'}
          </label>
          <input
            id="po-number"
            type="text"
            required={requiresDocumentNumber}
            value={createForm.poNumber}
            onChange={(e) => setCreateForm((prev) => ({ ...prev, poNumber: e.target.value }))}
            placeholder={requiresDocumentNumber ? 'Masukkan nomor PO/SPK' : 'Opsional'}
            className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 font-mono text-xs text-slate-900 dark:text-slate-100"
          />
        </div>

        <div>
          <label htmlFor="po-date" className="block font-bold text-slate-800 dark:text-slate-200 mb-1.5">
            Tanggal Booking *
          </label>
          <input
            id="po-date"
            type="date"
            required
            value={createForm.poDate}
            onChange={(e) => setCreateForm((prev) => ({ ...prev, poDate: e.target.value }))}
            className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs text-slate-900 dark:text-slate-100"
          />
        </div>

        <div>
          <label htmlFor="inspection-type" className="block font-bold text-slate-800 dark:text-slate-200 mb-1.5">
            Jenis Pemeriksaan *
          </label>
          <select
            id="inspection-type"
            required
            value={createForm.inspectionTypeCode}
            onChange={(e) => setCreateForm((prev) => ({ ...prev, inspectionTypeCode: e.target.value }))}
            className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs text-slate-900 dark:text-slate-100 cursor-pointer focus:outline-hidden focus:ring-1 focus:ring-slate-400"
          >
            <option value="">Pilih jenis pemeriksaan...</option>
            {INSPECTION_TYPE_OPTIONS.map(({ value, label }) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );
}
