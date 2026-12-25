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
import { formatDateTime } from '../../../lib/utils/format.js';

const LHPP_SECTION_TAGS = [
  { tag: '[3.1 Foto Unit]', label: '3.1 Foto Unit' },
  { tag: '[3.2 Foto Pemeriksaan Visual]', label: '3.2 Pemeriksaan Visual' },
  { tag: '[3.3 Foto Uji Fungsi]', label: '3.3 Uji Fungsi' },
  { tag: '[3.4 Foto Uji Beban]', label: '3.4 Uji Beban' },
  { tag: '[3.5 Foto Stiker]', label: '3.5 Foto Stiker' },
  { tag: '[1. Data Umum]', label: '1. Data Umum' },
  { tag: '[2. Data Teknis]', label: '2. Data Teknis' }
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
    <div className="border border-slate-200 dark:border-slate-700 rounded-md p-4 space-y-3 bg-white dark:bg-slate-800">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
          <ImageIcon size={16} />
          <span>
            Bab VIII: Lampiran Dokumentasi Foto Riksa Uji ({(detailLhpp.photos || []).length} Foto)
          </span>
        </h4>
        <span className="text-[11px] text-slate-500 dark:text-slate-400">
          Tercetak otomatis pada halaman lampiran LHPP resmi
        </span>
      </div>

      {/* Grid Foto yang Terlampir */}
      {(detailLhpp.photos || []).length > 0 ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {detailLhpp.photos.map((ph, idx) => (
            <div
              key={ph.id}
              className="group relative border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden bg-slate-50 dark:bg-slate-900 flex flex-col shadow-xs"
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
              <div className="p-2 flex-1 flex flex-col justify-between gap-1.5">
                {editingPhotoId === ph.id ? (
                  <div className="flex items-center gap-1">
                    <input
                      type="text"
                      value={editingCaptionText}
                      onChange={(e) => setEditingCaptionText(e.target.value)}
                      placeholder="Keterangan foto..."
                      className="flex-1 min-w-0 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] text-slate-900 dark:text-slate-100"
                    />
                    <button
                      type="button"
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
                      className="p-1 rounded bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                    >
                      <Check size={12} weight="bold" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingPhotoId(null)}
                      title="Batal"
                      className="p-1 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      <X size={12} weight="bold" />
                    </button>
                  </div>
                ) : (
                  <div>
                    <div className="text-[11px] font-bold text-slate-800 dark:text-slate-200 line-clamp-2">
                      {ph.caption || <span className="italic font-normal text-slate-400">Tanpa keterangan</span>}
                    </div>
                    <div className="text-[10px] text-slate-400 dark:text-slate-500">
                      {formatDateTime(ph.createdAt)}
                    </div>
                  </div>
                )}
                {isInspector && editableStatus && (
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200/70 dark:border-slate-800">
                    {onUpdatePhotoCaption && editingPhotoId !== ph.id && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPhotoId(ph.id);
                          setEditingCaptionText(ph.caption || '');
                        }}
                        className="text-[10px] font-semibold text-slate-700 dark:text-slate-300 hover:text-[#C81E1E] flex items-center gap-1 cursor-pointer"
                      >
                        <NotePencil size={12} />
                        <span>Edit Label</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDeletePhoto(ph.id)}
                      className="text-[10px] font-semibold text-red-600 hover:text-red-700 dark:text-red-400 flex items-center gap-1 cursor-pointer ml-auto"
                    >
                      <Trash size={12} />
                      <span>Hapus Foto</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="p-3 bg-slate-50 dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-md text-xs text-slate-500 dark:text-slate-400 text-center">
          Belum ada foto dokumentasi terlampir. Foto dapat diunggah melalui formulir di bawah ini atau secara otomatis terintegrasi dari lembar kerja inspeksi lapangan.
        </div>
      )}

      {/* Modal Zoom Foto Resolusi Penuh */}
      {enlargedPhoto && (
        <Modal open title="Pratinjau foto" size="xl" onClose={() => setEnlargedPhoto(null)}>
          <img src={enlargedPhoto.url} alt={enlargedPhoto.caption} className="mx-auto max-h-[65dvh] max-w-full object-contain" />
          <p className="mt-3 break-words text-sm">{enlargedPhoto.caption}</p>
        </Modal>
      )}

      {/* Form Unggah Foto Tambahan */}
      {isInspector && editableStatus && (
        <form
          onSubmit={handleUploadPhoto}
          className="mt-3 p-3 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md space-y-2.5"
        >
          <div className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
            <Camera size={15} />
            <span>Tambah Foto Dokumentasi Lapangan</span>
          </div>
          {previewUrl && (
            <div className="flex items-center gap-3 p-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
              <img
                src={previewUrl}
                alt="Pratinjau foto"
                className="w-16 h-12 object-cover rounded border border-slate-200 dark:border-slate-700"
              />
              <div className="flex-1 min-w-0">
                <p className="text-[11px] font-bold text-slate-800 dark:text-slate-100 truncate">
                  {photoFile?.name}
                </p>
                <p className="text-[10px] text-emerald-600 font-semibold">Siap diunggah ke Bab VIII</p>
              </div>
              <button
                type="button"
                onClick={() => setPhotoFile(null)}
                className="text-[11px] text-rose-600 hover:underline font-bold cursor-pointer"
              >
                Batal
              </button>
            </div>
          )}
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {LHPP_SECTION_TAGS.map((item) => (
              <button
                key={item.tag}
                type="button"
                onClick={() => {
                  const stripped = String(photoCaption || '').replace(/^\[[^\]]+\]\s*/, '');
                  setPhotoCaption(`${item.tag} ${stripped}`.trim());
                }}
                className="text-[10px] px-2 py-0.5 rounded bg-slate-900/5 dark:bg-white/10 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-bold hover:border-[#C81E1E] cursor-pointer"
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5">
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
                onClick={() => setPhotoCaption(tag)}
                className="text-[10px] px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
              >
                + {tag}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1">
            <div className="sm:col-span-5 flex flex-col gap-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <label className="inline-flex items-center gap-1 min-h-8 px-2.5 rounded-lg bg-[#C81E1E] text-white text-[11px] font-semibold cursor-pointer hover:bg-[#a11616]">
                  <Camera size={13} />
                  <span>Kamera</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    capture="environment"
                    className="hidden"
                    onChange={(e) => setPhotoFile(e.target.files?.[0] || null)}
                  />
                </label>
                <label className="inline-flex items-center gap-1 min-h-8 px-2.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-semibold cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-700">
                  <span>Pilih Galeri</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => setPhotoFile(e.target.files?.[0] || null)}
                  />
                </label>
              </div>
            </div>
            <div className="sm:col-span-5">
              <input
                type="text"
                value={photoCaption}
                onChange={(e) => setPhotoCaption(e.target.value)}
                placeholder="Keterangan foto (mis: Uji Beban 100% kapasitas)..."
                className="w-full rounded border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-xs bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={uploadingPhoto || !photoFile}
                className="w-full min-h-8 inline-flex items-center justify-center gap-1 rounded bg-slate-900 dark:bg-slate-700 px-2 py-1 text-xs font-bold text-white hover:bg-slate-800 dark:hover:bg-slate-600 disabled:opacity-50 cursor-pointer"
              >
                <Plus size={13} />
                <span>{uploadingPhoto ? 'Mengunggah...' : 'Unggah'}</span>
              </button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
