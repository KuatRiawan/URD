import { useEffect, useState } from 'react';
import {
  Camera,
  Check,
  Image as ImageIcon,
  MagnifyingGlassPlus,
  NotePencil,
  Plus,
  Trash,
  X
} from '@phosphor-icons/react';
import { Modal } from '../../../components/ui/Modal.jsx';
import { Button } from '../../../components/ui/Button.jsx';
import { formatDateTime } from '../../../lib/utils/format.js';
import { saveCapturedFileToDevice } from '../../../lib/utils/image.js';

const LHPP_SECTION_TAGS = [
  { tag: '[3.1 Foto Unit]', label: 'Foto Unit' },
  { tag: '[3.2 Foto Pemeriksaan Visual]', label: 'Pemeriksaan Visual' },
  { tag: '[3.3 Foto Uji Fungsi]', label: 'Uji Fungsi' },
  { tag: '[3.4 Foto Uji Beban]', label: 'Uji Beban' },
  { tag: '[3.5 Foto Stiker]', label: 'Foto Stiker' },
  { tag: '[1. Data Umum]', label: 'Data Umum' },
  { tag: '[2. Data Teknis]', label: 'Data Teknis' }
];

export function LhppPhotosSection({
  detailLhpp,
  isInspector,
  photoFile,
  setPhotoFile,
  photoCaption,
  setPhotoCaption,
  uploadingPhoto,
  handleUploadPhoto,
  onUpdatePhotoCaption,
  handleDeletePhoto
}) {
  const [enlargedPhoto, setEnlargedPhoto] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [editingPhotoId, setEditingPhotoId] = useState(null);
  const [editingCaptionText, setEditingCaptionText] = useState('');

  useEffect(() => {
    if (!photoFile) {
      setPreviewUrl(null);
      return undefined;
    }
    const url = URL.createObjectURL(photoFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [photoFile]);

  const editableStatus = [
    'DRAF',
    'DRAFT',
    'SIAP_PREVIEW',
    'REVISI_INSPECTOR',
    'DIKEMBALIKAN',
    'PERLU_REVISI',
    'REVISION'
  ].includes(detailLhpp?.status);

  return (
    <div className="rounded-2xl border border-black/[0.06] dark:border-white/[0.08] p-4 sm:p-5 space-y-3.5 bg-white dark:bg-[#151821] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
          <ImageIcon size={16} />
          <span>
            Dokumentasi Pemeriksaan ({(detailLhpp.photos || []).length} Foto)
          </span>
        </h4>
        <span className="text-[11px] text-slate-500 dark:text-slate-400">
          Lampiran otomatis pada dokumen LHPP resmi
        </span>
      </div>

      {/* Grid Foto yang Terlampir */}
      {(detailLhpp.photos || []).length > 0 ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {detailLhpp.photos.map((ph, idx) => (
            <div
              key={ph.id}
              className="group relative border border-black/[0.06] dark:border-white/[0.08] rounded-xl overflow-hidden bg-[#F5F5F7]/60 dark:bg-slate-900 flex flex-col shadow-xs"
            >
              <button
                type="button"
                onClick={() =>
                  setEnlargedPhoto({
                    url: `/api/v1/dashboard/files/${ph.id}`,
                    caption: ph.caption || ph.originalName || `Foto Dokumentasi ${idx + 1}`
                  })
                }
                className="relative w-full aspect-video bg-slate-100 dark:bg-slate-800 flex items-center justify-center overflow-hidden cursor-pointer"
              >
                <img
                  src={`/api/v1/dashboard/files/${ph.id}`}
                  alt={ph.caption || 'Foto Dokumentasi'}
                  className="w-full h-full object-cover transition-transform group-hover:scale-105"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                />
                <span className="absolute inset-0 bg-black/25 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white pointer-events-none">
                  <MagnifyingGlassPlus size={22} weight="bold" />
                </span>
              </button>
              <div className="p-2.5 flex-1 flex flex-col justify-between gap-2">
                {editingPhotoId === ph.id ? (
                  <div className="flex items-center gap-1">
                    <input
                      type="text"
                      value={editingCaptionText}
                      onChange={(e) => setEditingCaptionText(e.target.value)}
                      placeholder="Keterangan foto..."
                      className="flex-1 min-w-0 h-8 px-2 rounded-lg border border-black/[0.10] dark:border-white/[0.12] bg-white dark:bg-[#1C1F2B] text-[11px] text-slate-900 dark:text-slate-100"
                    />
                    <button
                      type="button"
                      data-compact-chip="true"
                      onClick={async () => {
                        let ok = true;
                        if (onUpdatePhotoCaption) {
                          ok = await onUpdatePhotoCaption(ph.id, editingCaptionText);
                        }
                        if (ok !== false) {
                          setEditingPhotoId(null);
                        }
                      }}
                      title="Simpan keterangan"
                      aria-label="Simpan keterangan"
                      className="min-h-8 min-w-8 inline-flex items-center justify-center rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer shrink-0"
                    >
                      <Check size={13} weight="bold" />
                    </button>
                    <button
                      type="button"
                      data-compact-chip="true"
                      onClick={() => setEditingPhotoId(null)}
                      title="Batal"
                      aria-label="Batal"
                      className="min-h-8 min-w-8 inline-flex items-center justify-center rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer shrink-0"
                    >
                      <X size={13} weight="bold" />
                    </button>
                  </div>
                ) : (
                  <div>
                    <div className="text-[11px] font-bold text-slate-800 dark:text-slate-200 line-clamp-2">
                      {ph.caption || <span className="italic font-normal text-slate-400">Tanpa keterangan</span>}
                    </div>
                    <div className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">
                      {formatDateTime(ph.createdAt)}
                    </div>
                  </div>
                )}
                {isInspector && editableStatus && (
                  <div className="flex flex-wrap items-center justify-between gap-1 pt-1.5 border-t border-black/[0.06] dark:border-white/[0.08]">
                    {onUpdatePhotoCaption && editingPhotoId !== ph.id && (
                      <button
                        type="button"
                        data-compact-chip="true"
                        onClick={() => {
                          setEditingPhotoId(ph.id);
                          setEditingCaptionText(ph.caption || '');
                        }}
                        className="min-h-8 px-2 rounded-lg text-[10px] font-semibold text-slate-700 dark:text-slate-300 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] hover:text-[#C81E1E] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <NotePencil size={12} />
                        <span>Ubah</span>
                      </button>
                    )}
                    <button
                      type="button"
                      data-compact-chip="true"
                      onClick={() => handleDeletePhoto(ph.id)}
                      className="min-h-8 px-2 rounded-lg text-[10px] font-semibold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 dark:text-red-400 inline-flex items-center gap-1 cursor-pointer ml-auto"
                    >
                      <Trash size={12} />
                      <span>Hapus</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="p-4 bg-[#F5F5F7]/60 dark:bg-slate-900 border border-dashed border-black/[0.10] dark:border-white/[0.12] rounded-xl text-xs text-slate-500 dark:text-slate-400 text-center">
          Belum ada foto dokumentasi. Unggah di bawah ini atau melalui formulir inspeksi.
        </div>
      )}

      {/* Modal Zoom Foto Resolusi Penuh */}
      {enlargedPhoto && (
        <Modal open title="Pratinjau Foto" size="xl" onClose={() => setEnlargedPhoto(null)}>
          <img src={enlargedPhoto.url} alt={enlargedPhoto.caption} className="mx-auto max-h-[65dvh] max-w-full object-contain" />
          <p className="mt-3 break-words text-sm">{enlargedPhoto.caption}</p>
        </Modal>
      )}

      {/* Form Unggah Foto Tambahan */}
      {isInspector && editableStatus && (
        <form
          onSubmit={handleUploadPhoto}
          className="mt-2 p-3.5 bg-[#F5F5F7]/60 dark:bg-slate-900/70 border border-black/[0.06] dark:border-white/[0.08] rounded-xl space-y-2.5"
        >
          <div className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
            <Camera size={15} />
            <span>Tambah Foto Dokumentasi Lapangan</span>
          </div>
          {previewUrl && (
            <div className="flex items-center gap-3 p-2.5 rounded-xl border border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-[#1C1F2B]">
              <img
                src={previewUrl}
                alt="Pratinjau foto"
                className="w-16 h-12 object-cover rounded-lg border border-black/[0.06] dark:border-white/[0.08] shrink-0"
              />
              <div className="flex-1 min-w-0">
                <p className="text-[11px] font-bold text-slate-800 dark:text-slate-100 truncate">
                  {photoFile?.name}
                </p>
                <p className="text-[10px] text-emerald-600 font-semibold">Siap diunggah ke Dokumentasi Pemeriksaan</p>
              </div>
              <button
                type="button"
                data-compact-chip="true"
                onClick={() => setPhotoFile(null)}
                className="min-h-8 px-2.5 rounded-lg text-[11px] text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 font-bold cursor-pointer shrink-0"
              >
                Batal
              </button>
            </div>
          )}
          <div className="flex gap-1.5 overflow-x-auto scrollbar-none pb-0.5">
            {LHPP_SECTION_TAGS.map((item) => (
              <button
                key={item.tag}
                type="button"
                data-compact-chip="true"
                onClick={() => {
                  const stripped = String(photoCaption || '').replace(/^\[[^\]]+\]\s*/, '');
                  setPhotoCaption(`${item.tag} ${stripped}`.trim());
                }}
                className="min-h-8 px-2.5 rounded-full bg-white dark:bg-white/[0.06] border border-black/[0.08] dark:border-white/[0.10] text-[11px] text-slate-800 dark:text-slate-200 font-semibold hover:border-[#C81E1E] whitespace-nowrap shrink-0 cursor-pointer"
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="flex gap-1.5 overflow-x-auto scrollbar-none pb-0.5">
            {[
              'Tampak Keseluruhan',
              'Papan Nama (Nameplate)',
              'Komponen Konstruksi',
              'Pengujian NDT',
              'Uji Beban 100%',
              'Stiker Riksa Uji K3'
            ].map((tag) => (
              <button
                key={tag}
                type="button"
                data-compact-chip="true"
                onClick={() => setPhotoCaption(tag)}
                className="min-h-8 px-2.5 rounded-full bg-white/80 dark:bg-slate-800 border border-black/[0.06] dark:border-white/[0.08] text-[11px] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
              >
                + {tag}
              </button>
            ))}
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-1">
            <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0">
              <label className="inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-9.5 px-3 rounded-xl bg-[#C81E1E] text-white text-xs font-semibold cursor-pointer hover:bg-[#a11616] whitespace-nowrap">
                <Camera size={14} />
                <span>Kamera</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0] || null;
                    if (file) saveCapturedFileToDevice(file);
                    setPhotoFile(file);
                  }}
                />
              </label>
              <label className="inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-9.5 px-3 rounded-xl border border-black/[0.10] dark:border-white/[0.12] bg-white dark:bg-[#1C1F2B] text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap">
                <span>Pilih Galeri</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => setPhotoFile(e.target.files?.[0] || null)}
                />
              </label>
            </div>
            <input
              type="text"
              value={photoCaption}
              onChange={(e) => setPhotoCaption(e.target.value)}
              placeholder="Keterangan foto (mis: Uji Beban 100% kapasitas)..."
              className="flex-1 min-w-0 h-11 sm:h-9.5 rounded-xl border border-black/[0.10] dark:border-white/[0.12] px-3 text-xs bg-white dark:bg-[#1C1F2B] text-slate-900 dark:text-slate-100 focus:outline-hidden focus:border-[#C81E1E]"
            />
            <Button
              type="submit"
              variant="primary"
              size="md"
              icon={Plus}
              disabled={uploadingPhoto || !photoFile}
              loading={uploadingPhoto}
              className="w-full sm:w-auto shrink-0"
            >
              {uploadingPhoto ? 'Mengunggah...' : 'Unggah'}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
