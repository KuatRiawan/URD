import { Modal } from '../../../components/ui/Modal.jsx';
import { Button } from '../../../components/ui/Button.jsx';
import { SUKET_STATUS_LABELS } from '../../../lib/utils/format.js';

export function CreateSuketModal({
  open,
  onClose,
  error,
  handleCreateSuket,
  createForm,
  setCreateForm,
  objects,
  lhppList,
  submitting
}) {
  const eligibleLhpp = lhppList.filter((lhpp) =>
    ['FINAL', 'TERBIT', 'MENUNGGU_DISTRIBUSI_ADMIN', 'DISTRIBUSI_PROSES', 'SELESAI_DISTRIBUSI'].includes(lhpp.status)
  );
  const linkedLhpp = eligibleLhpp.filter(
    (lhpp) => String(lhpp.object_id || lhpp.objectId || '') === String(createForm.objectId)
  );

  const linkedReport = linkedLhpp.find((lhpp) => lhpp.id === createForm.lhppId);
  const modalFooter = (
    <div className="flex w-full items-center justify-end gap-2.5">
      <Button
        type="button"
        variant="secondary"
        size="md"
        onClick={onClose}
      >
        Batal
      </Button>
      <Button
        type="submit"
        form="create-suket-form"
        variant="primary"
        size="md"
        disabled={submitting}
        loading={submitting}
      >
        {createForm.status === 'TERBIT' ? 'Simpan Suket Terbit' : 'Simpan Pengajuan'}
      </Button>
    </div>
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={createForm.status === 'TERBIT' ? 'Catat Suket Terbit' : 'Catat Pengajuan ke Disnaker'}
      size="lg"
      footer={modalFooter}
    >
      <form id="create-suket-form" onSubmit={handleCreateSuket} className="space-y-4">
        {error && (
          <div role="alert" className="rounded-lg border border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs font-medium text-rose-800 dark:text-rose-200">
            {error}
          </div>
        )}
        <p className="text-xs text-slate-600 dark:text-slate-300">
          {linkedReport ? `Pengajuan ini tertaut ke LHPP ${linkedReport.lhpp_no}.` : 'Pilih unit yang diajukan dan tautkan LHPP yang sudah disahkan jika tersedia.'}
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="create-suket-object" className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">
              Objek Uji K3 *
            </label>
            <select
              id="create-suket-object"
              required
              value={createForm.objectId}
              onChange={(e) => {
                const objectId = e.target.value;
                setCreateForm((prev) => {
                  const currentLhpp = eligibleLhpp.find((lhpp) => lhpp.id === prev.lhppId);
                  const currentObjectId = currentLhpp?.object_id || currentLhpp?.objectId;
                  return {
                    ...prev,
                    objectId,
                    lhppId: currentObjectId && String(currentObjectId) !== String(objectId) ? '' : prev.lhppId
                  };
                });
              }}
              className="w-full min-h-11 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-800 dark:text-slate-100 cursor-pointer"
            >
              <option value="">Pilih Objek Uji...</option>
              {objects.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name} ({o.client_name} · SN: {o.serial_number})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="create-suket-lhpp" className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">
              Referensi Dokumen LHPP
            </label>
            <select
              id="create-suket-lhpp"
              value={createForm.lhppId}
              disabled={!createForm.objectId}
              onChange={(e) => setCreateForm((prev) => ({ ...prev, lhppId: e.target.value }))}
              className="w-full min-h-11 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-800 dark:text-slate-100 cursor-pointer"
            >
              <option value="">Tanpa tautan LHPP...</option>
              {linkedLhpp.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.lhpp_no} ({l.object_name})
                </option>
              ))}
            </select>
          </div>
          {createForm.status === 'TERBIT' && (
            <div>
              <label htmlFor="create-suket-number" className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">
                Nomor Suket K3 Disnaker *
              </label>
              <input
                id="create-suket-number"
                type="text"
                required
                value={createForm.suketNo}
                onChange={(e) => setCreateForm((prev) => ({ ...prev, suketNo: e.target.value }))}
                placeholder="Contoh: 560/1184/DISNAKER-K3/2026"
                className="w-full min-h-11 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-800 dark:text-slate-100"
              />
            </div>
          )}
          <div>
            <label htmlFor="create-suket-status" className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">
              Status Pengajuan *
            </label>
            <select
              id="create-suket-status"
              value={createForm.status}
              onChange={(e) => setCreateForm((prev) => ({ ...prev, status: e.target.value }))}
              className="w-full min-h-11 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-800 dark:text-slate-100 cursor-pointer"
            >
              {Object.entries(SUKET_STATUS_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          {createForm.status === 'TERBIT' && (
            <>
              <div className="sm:col-span-2 border-t border-slate-200 dark:border-slate-700 pt-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Data Suket Terbit</h3>
              </div>
              <div>
                <label htmlFor="create-suket-issued-date" className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">
                  Tanggal Terbit
                </label>
                <input
                  id="create-suket-issued-date"
                  type="date"
                  value={createForm.issuedDate}
                  onChange={(e) => setCreateForm((prev) => ({ ...prev, issuedDate: e.target.value }))}
                  className="w-full min-h-11 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-800 dark:text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="create-suket-valid-until" className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">
                  Masa Berlaku Sampai *
                </label>
                <input
                  id="create-suket-valid-until"
                  type="date"
                  required
                  value={createForm.validUntil}
                  onChange={(e) => setCreateForm((prev) => ({ ...prev, validUntil: e.target.value }))}
                  className="w-full min-h-11 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-800 dark:text-slate-100"
                />
              </div>
            </>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="create-suket-application-no" className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">
              Nomor Pengajuan Berkas
            </label>
            <input
              id="create-suket-application-no"
              type="text"
              value={createForm.applicationNo || ''}
              onChange={(e) => setCreateForm((prev) => ({ ...prev, applicationNo: e.target.value }))}
              placeholder="Contoh: REG-DISNAKER/2026/001"
              className="w-full min-h-11 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-800 dark:text-slate-100"
            />
          </div>
          <div>
            <label htmlFor="create-suket-submitted-date" className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">
              Tanggal Pengajuan
            </label>
            <input
              id="create-suket-submitted-date"
              type="date"
              value={createForm.submittedDate || ''}
              onChange={(e) => setCreateForm((prev) => ({ ...prev, submittedDate: e.target.value }))}
              className="w-full min-h-11 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-800 dark:text-slate-100"
            />
          </div>
        </div>
        <div>
          <label htmlFor="create-suket-issuer" className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">
            Instansi Dinas
          </label>
          <input
            id="create-suket-issuer"
            type="text"
            value={createForm.issuer}
            onChange={(e) => setCreateForm((prev) => ({ ...prev, issuer: e.target.value }))}
            className="w-full min-h-11 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-800 dark:text-slate-100"
          />
        </div>
        <div>
          <label htmlFor="create-suket-requirements" className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">
            Catatan Persyaratan / Kendala (opsional)
          </label>
          <textarea
            id="create-suket-requirements"
            rows={2}
            value={createForm.requirementNotes || ''}
            onChange={(e) => setCreateForm((prev) => ({ ...prev, requirementNotes: e.target.value }))}
            placeholder="Catatan kelengkapan berkas atau kendala dari Dinas..."
            className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-800 dark:text-slate-100"
          />
        </div>
      </form>
    </Modal>
  );
}

