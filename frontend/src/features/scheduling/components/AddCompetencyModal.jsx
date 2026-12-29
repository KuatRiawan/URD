import { FilePdf, UploadSimple } from '@phosphor-icons/react';
import { Modal } from '../../../components/ui/Modal.jsx';
import { Button } from '../../../components/ui/Button.jsx';

export function AddCompetencyModal({
  open,
  onClose,
  selectedInspector,
  compForm,
  setCompForm,
  categories,
  submitting,
  onSubmit
}) {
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
        form="add-competency-form"
        variant="primary"
        size="md"
        disabled={submitting}
        loading={submitting}
      >
        Simpan SKP &amp; Lisensi
      </Button>
    </div>
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        selectedInspector
          ? `Tambah SKP & Lisensi Ahli K3: ${selectedInspector.fullName}`
          : 'Tambah SKP & Lisensi Ahli K3'
      }
      subtitle="Hanya Admin Sistem yang dapat menambahkan kompetensi untuk pengesahan LHPP."
      size="md"
      footer={modalFooter}
    >
      <form id="add-competency-form" onSubmit={onSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] mb-1.5">
            Bidang Kompetensi K3 *
          </label>
          <select
            required
            value={compForm.categoryId}
            onChange={(e) => setCompForm((prev) => ({ ...prev, categoryId: e.target.value }))}
            className="w-full h-10 rounded-xl border border-black/[0.10] dark:border-white/[0.12] bg-white dark:bg-[#1C1F2B] px-3 text-sm text-[#1D1D1F] dark:text-[#F5F5F7] focus:outline-none focus:border-[#C81E1E]"
          >
            <option value="">Pilih bidang</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.code} ({cat.name})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] mb-1.5">
            Nomor SKP / Lisensi Kemnaker *
          </label>
          <input
            type="text"
            required
            value={compForm.certificateNo}
            onChange={(e) => setCompForm((prev) => ({ ...prev, certificateNo: e.target.value }))}
            placeholder="Contoh: KEP.412/NAKER-BINWASK3/2026"
            className="w-full h-10 rounded-xl border border-black/[0.10] dark:border-white/[0.12] bg-white dark:bg-[#1C1F2B] px-3 text-sm text-[#1D1D1F] dark:text-[#F5F5F7] focus:outline-none focus:border-[#C81E1E]"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] mb-1.5">
              Tanggal Terbit
            </label>
            <input
              type="date"
              value={compForm.validFrom}
              onChange={(e) => setCompForm((prev) => ({ ...prev, validFrom: e.target.value }))}
              className="w-full h-10 rounded-xl border border-black/[0.10] dark:border-white/[0.12] bg-white dark:bg-[#1C1F2B] px-3 text-sm text-[#1D1D1F] dark:text-[#F5F5F7] focus:outline-none focus:border-[#C81E1E]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] mb-1.5">
              Berlaku Sampai *
            </label>
            <input
              type="date"
              required
              value={compForm.validUntil}
              onChange={(e) => setCompForm((prev) => ({ ...prev, validUntil: e.target.value }))}
              className="w-full h-10 rounded-xl border border-black/[0.10] dark:border-white/[0.12] bg-white dark:bg-[#1C1F2B] px-3 text-sm text-[#1D1D1F] dark:text-[#F5F5F7] focus:outline-none focus:border-[#C81E1E]"
            />
          </div>
        </div>

        {/* Unggah Berkas SKP & Sertifikat / Lisensi AK3 */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <div className="rounded-xl border border-dashed border-black/[0.14] dark:border-white/[0.16] bg-[#F5F5F7]/60 dark:bg-white/[0.03] p-3 space-y-1.5">
            <label className="block text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
              Berkas SKP (PDF / Gambar)
            </label>
            <label className="flex items-center gap-2 text-xs text-[#6E6E73] dark:text-[#98989D] cursor-pointer hover:text-[#C81E1E] transition-colors">
              <UploadSimple size={15} weight="bold" className="shrink-0" />
              <span className="truncate">
                {compForm.skpFile ? compForm.skpFile.name : 'Pilih berkas SKP...'}
              </span>
              <input
                type="file"
                accept="application/pdf,image/jpeg,image/png,image/webp"
                onChange={(e) =>
                  setCompForm((prev) => ({ ...prev, skpFile: e.target.files?.[0] || null }))
                }
                className="hidden"
              />
            </label>
            {compForm.skpFile && (
              <div className="flex items-center justify-between text-[11px] text-emerald-700 dark:text-emerald-400">
                <span className="inline-flex items-center gap-1 truncate">
                  <FilePdf size={13} />
                  Siap diunggah
                </span>
                <button
                  type="button"
                  onClick={() => setCompForm((prev) => ({ ...prev, skpFile: null }))}
                  className="text-rose-600 hover:underline cursor-pointer"
                >
                  Hapus
                </button>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-dashed border-black/[0.14] dark:border-white/[0.16] bg-[#F5F5F7]/60 dark:bg-white/[0.03] p-3 space-y-1.5">
            <label className="block text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
              Sertifikat / Lisensi Ahli K3
            </label>
            <label className="flex items-center gap-2 text-xs text-[#6E6E73] dark:text-[#98989D] cursor-pointer hover:text-[#C81E1E] transition-colors">
              <UploadSimple size={15} weight="bold" className="shrink-0" />
              <span className="truncate">
                {compForm.licenseFile ? compForm.licenseFile.name : 'Pilih berkas lisensi...'}
              </span>
              <input
                type="file"
                accept="application/pdf,image/jpeg,image/png,image/webp"
                onChange={(e) =>
                  setCompForm((prev) => ({ ...prev, licenseFile: e.target.files?.[0] || null }))
                }
                className="hidden"
              />
            </label>
            {compForm.licenseFile && (
              <div className="flex items-center justify-between text-[11px] text-emerald-700 dark:text-emerald-400">
                <span className="inline-flex items-center gap-1 truncate">
                  <FilePdf size={13} />
                  Siap diunggah
                </span>
                <button
                  type="button"
                  onClick={() => setCompForm((prev) => ({ ...prev, licenseFile: null }))}
                  className="text-rose-600 hover:underline cursor-pointer"
                >
                  Hapus
                </button>
              </div>
            )}
          </div>
        </div>
      </form>
    </Modal>
  );
}
