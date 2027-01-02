import { useRef, useState } from 'react';
import { saveCapturedFileToDevice } from '../../../lib/utils/image.js';
import {
  ArrowsClockwise,
  Camera,
  Check,
  CircleNotch,
  FolderOpen,
  Image as ImageIcon,
  MagnifyingGlassPlus,
  NotePencil,
  Trash,
  X
} from '@phosphor-icons/react';
import { Button } from '../../../components/ui/Button.jsx';

export const PHOTO_CATEGORIES = [
  {
    key: 'FOTO_UNIT',
    tag: '[8.1 Foto Unit]',
    label: 'Foto Unit',
    subtitle: 'Tampak depan, tampak samping, tampak belakang, dan keseluruhan unit',
    matcher: (p) => {
      const cat = String(p.doc_category || p.docCategory || '').toUpperCase();
      if (cat) return cat === 'FOTO_UNIT';
      const cap = String(p.caption || '').toLowerCase();
      return /8\.1|foto unit|tampak depan|tampak samping|tampak belakang|keseluruhan/i.test(cap);
    }
  },
  {
    key: 'FOTO_VISUAL',
    tag: '[8.2 Foto Pemeriksaan Visual]',
    label: 'Pemeriksaan Visual',
    subtitle: 'Kondisi fisik komponen, struktur, mast/garpu, sasis, panel, atau bagian utama',
    matcher: (p) => {
      const cat = String(p.doc_category || p.docCategory || '').toUpperCase();
      if (cat) return cat === 'FOTO_VISUAL';
      const cap = String(p.caption || '').toLowerCase();
      return /8\.2|visual|komponen|chasis|mast|garpu|fork|rangka|ban|mesin/i.test(cap);
    }
  },
  {
    key: 'FOTO_FUNGSI',
    tag: '[8.3 Foto Uji Fungsi]',
    label: 'Uji Fungsi',
    subtitle: 'Pengujian operasional, instrumen, tuas/panel kontrol, dan alat pengaman',
    matcher: (p) => {
      const cat = String(p.doc_category || p.docCategory || '').toUpperCase();
      if (cat) return cat === 'FOTO_FUNGSI';
      const cap = String(p.caption || '').toLowerCase();
      return /8\.3|uji fungsi|fungsi|operasional|indikator|lampu|klakson/i.test(cap);
    }
  },
  {
    key: 'FOTO_BEBAN',
    tag: '[8.4 Foto Uji Beban]',
    label: 'Uji Beban / Pengujian Teknis',
    subtitle: 'Pengujian beban kerja aman, defleksi, pengukuran alat ukur, atau NDT',
    matcher: (p) => {
      const cat = String(p.doc_category || p.docCategory || '').toUpperCase();
      if (cat) return cat === 'FOTO_BEBAN';
      const cap = String(p.caption || '').toLowerCase();
      return /8\.4|uji beban|beban|defleksi|load test|hydrotest|grounding|ndt/i.test(cap);
    }
  },
  {
    key: 'FOTO_STIKER',
    tag: '[8.5 Foto Stiker]',
    label: 'Foto Stiker',
    subtitle: 'Spesifikasi unit, stiker riksa uji K3, dan identifikasi alat',
    matcher: (p) => {
      const cat = String(p.doc_category || p.docCategory || '').toUpperCase();
      if (cat) return cat === 'FOTO_STIKER';
      const cap = String(p.caption || '').toLowerCase();
      return /8\.5|stiker|sticker|nameplate|plat nama/i.test(cap);
    }
  }
];

function stripCategoryTag(caption = '') {
  return String(caption || '').replace(/^\[8\.\d\s+[^\]]+\]\s*/i, '').trim();
}

export function StepPhotosFindings({
  photos = [],
  readOnly = false,
  submitting = false,
  onUploadPhotoDirect,
  onReplacePhoto,
  onUpdatePhotoCaption,
  onDeletePhoto
}) {
  const [enlargedPhoto, setEnlargedPhoto] = useState(null);
  const [editingPhotoId, setEditingPhotoId] = useState(null);
  const [editingCaptionText, setEditingCaptionText] = useState('');
  const [uploadingCategory, setUploadingCategory] = useState('');
  const [replacingPhotoId, setReplacingPhotoId] = useState('');

  const cameraInputRefs = useRef({});
  const galleryInputRefs = useRef({});
  const replaceInputRefs = useRef({});

  const handleTriggerUpload = async (e, category, fromCamera = false) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    if (fromCamera) {
      files.forEach((f) => saveCapturedFileToDevice(f));
    }
    setUploadingCategory(category.key);
    try {
      for (const f of files) {
        if (onUploadPhotoDirect) {
          const cleanName = f.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
          await onUploadPhotoDirect(f, cleanName || category.label, category.key);
        }
      }
    } finally {
      setUploadingCategory('');
      e.target.value = '';
    }
  };

  const handleTriggerReplace = async (e, photo, categoryKey) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setReplacingPhotoId(photo.id);
    try {
      const existingCaption = stripCategoryTag(photo.caption) || file.name.replace(/\.[^/.]+$/, '');
      if (onReplacePhoto) {
        await onReplacePhoto(photo.id, file, existingCaption, categoryKey);
      } else if (onUploadPhotoDirect && onDeletePhoto) {
        await onUploadPhotoDirect(file, existingCaption, categoryKey);
        await onDeletePhoto(photo.id);
      }
    } finally {
      setReplacingPhotoId('');
      e.target.value = '';
    }
  };

  const handleSaveCaption = async (photoId) => {
    if (!editingCaptionText.trim()) return;
    if (onUpdatePhotoCaption) {
      await onUpdatePhotoCaption(photoId, editingCaptionText.trim());
    }
    setEditingPhotoId(null);
  };

  const categorizedPhotos = PHOTO_CATEGORIES.map((cat) => ({
    ...cat,
    photos: photos.filter((p) => cat.matcher(p))
  }));

  const uncategorizedPhotos = photos.filter(
    (p) => !PHOTO_CATEGORIES.some((cat) => cat.matcher(p))
  );

  return (
    <div className="space-y-5">
      {/* Header Dokumentasi Pemeriksaan */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-100 dark:bg-red-950/60 text-[#C81E1E] dark:text-red-400 flex items-center justify-center font-bold text-base shrink-0">
              <Camera size={20} weight="bold" aria-hidden="true" />
            </div>
            <div>
              <h3 className="font-bold text-base text-slate-900 dark:text-white flex flex-wrap items-center gap-2">
                <span>Dokumentasi Pemeriksaan</span>
                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                  Total {photos.length} Foto
                </span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Unggah foto sesuai kategori. Foto disusun otomatis ke bagian Dokumentasi Pemeriksaan pada dokumen Word (.docx).
              </p>
            </div>
          </div>

          <span
            className={`text-xs font-bold px-3 py-1 rounded-full self-start sm:self-center shrink-0 ${
              photos.length >= 2
                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                : 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
            }`}
          >
            {photos.length >= 2 ? 'Dokumentasi Siap' : 'Disarankan Min. 2 Foto'}
          </span>
        </div>
      </div>

      {/* 5 KATEGORI FOTO DOKUMENTASI RESMI BAB VIII */}
      <div className="space-y-4">
        {categorizedPhotos.map((cat) => {
          const isUploadingHere = uploadingCategory === cat.key;
          return (
            <div
              key={cat.key}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4 shadow-2xs"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="space-y-0.5">
                  <h4 className="font-bold text-sm text-slate-900 dark:text-white flex flex-wrap items-center gap-2">
                    <span>{cat.label}</span>
                    <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                      {cat.photos.length} Foto
                    </span>
                    {isUploadingHere && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#C81E1E]">
                        <CircleNotch size={13} className="animate-spin" /> Mengunggah...
                      </span>
                    )}
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{cat.subtitle}</p>
                </div>

                {!readOnly && (
                  <div className="flex items-center gap-2 shrink-0">
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      ref={(el) => (cameraInputRefs.current[cat.key] = el)}
                      className="hidden"
                      onChange={(e) => handleTriggerUpload(e, cat, true)}
                    />
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      ref={(el) => (galleryInputRefs.current[cat.key] = el)}
                      className="hidden"
                      onChange={(e) => handleTriggerUpload(e, cat, false)}
                    />

                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      icon={Camera}
                      disabled={submitting || isUploadingHere}
                      onClick={() => cameraInputRefs.current[cat.key]?.click()}
                    >
                      Kamera
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      icon={FolderOpen}
                      disabled={submitting || isUploadingHere}
                      onClick={() => galleryInputRefs.current[cat.key]?.click()}
                    >
                      Galeri
                    </Button>
                  </div>
                )}
              </div>

              {cat.photos.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                  {cat.photos.map((ph, idx) => {
                    const isEditing = editingPhotoId === ph.id;
                    const isReplacing = replacingPhotoId === ph.id;
                    const displayCaption = stripCategoryTag(ph.caption) || ph.originalName || `Foto ${idx + 1}`;
                    return (
                      <div
                        key={ph.id}
                        className="group relative rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 overflow-hidden flex flex-col justify-between"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setEnlargedPhoto({
                              url: `/api/v1/dashboard/files/${ph.id}`,
                              caption: displayCaption
                            })
                          }
                          className="relative aspect-4/3 bg-slate-200 dark:bg-slate-700 overflow-hidden cursor-pointer block w-full text-left"
                        >
                          <img
                            src={`/api/v1/dashboard/files/${ph.id}`}
                            alt={displayCaption}
                            className="w-full h-full object-cover transition-transform group-hover:scale-105"
                            loading="lazy"
                          />
                          <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-black/65 text-white text-[10px] font-bold">
                            #{idx + 1}
                          </span>
                          <span className="absolute top-2 right-2 p-1.5 rounded-lg bg-black/60 text-white opacity-0 group-hover:opacity-100 transition-opacity">
                            <MagnifyingGlassPlus size={14} />
                          </span>
                        </button>

                        <div className="p-2.5 space-y-2">
                          {isEditing ? (
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                value={editingCaptionText}
                                onChange={(e) => setEditingCaptionText(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') handleSaveCaption(ph.id);
                                  if (e.key === 'Escape') setEditingPhotoId(null);
                                }}
                                className="w-full px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900"
                                placeholder="Keterangan foto..."
                                autoFocus
                              />
                              <Button
                                type="button"
                                variant="primary"
                                size="xs"
                                icon={Check}
                                aria-label="Simpan keterangan"
                                onClick={() => handleSaveCaption(ph.id)}
                              />
                              <Button
                                type="button"
                                variant="ghost"
                                size="xs"
                                icon={X}
                                aria-label="Batal ubah keterangan"
                                onClick={() => setEditingPhotoId(null)}
                              />
                            </div>
                          ) : (
                            <div className="flex items-start justify-between gap-1">
                              <p className="text-xs text-slate-700 dark:text-slate-300 font-medium line-clamp-2">
                                {displayCaption}
                              </p>
                              {!readOnly && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingPhotoId(ph.id);
                                    setEditingCaptionText(displayCaption);
                                  }}
                                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 shrink-0 p-1 cursor-pointer"
                                  title="Ubah keterangan foto"
                                  aria-label="Ubah keterangan foto"
                                >
                                  <NotePencil size={14} />
                                </button>
                              )}
                            </div>
                          )}

                          {!readOnly && (
                            <div className="flex items-center justify-between pt-1.5 border-t border-slate-200/60 dark:border-slate-700/60">
                              <input
                                type="file"
                                accept="image/*"
                                ref={(el) => (replaceInputRefs.current[ph.id] = el)}
                                className="hidden"
                                onChange={(e) => handleTriggerReplace(e, ph, cat.key)}
                              />
                              <button
                                type="button"
                                disabled={isReplacing || submitting}
                                onClick={() => replaceInputRefs.current[ph.id]?.click()}
                                className="text-xs text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white flex items-center gap-1 font-medium cursor-pointer disabled:opacity-50"
                              >
                                <ArrowsClockwise size={12} className={isReplacing ? 'animate-spin' : ''} />
                                <span>{isReplacing ? 'Mengganti...' : 'Ganti'}</span>
                              </button>
                              <button
                                type="button"
                                disabled={isReplacing || submitting}
                                onClick={() => onDeletePhoto && onDeletePhoto(ph.id)}
                                className="text-xs text-rose-600 dark:text-rose-400 hover:underline flex items-center gap-1 font-medium cursor-pointer disabled:opacity-50"
                              >
                                <Trash size={12} /> Hapus
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="p-4 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/20 text-center py-5">
                  <ImageIcon size={22} className="mx-auto text-slate-300 dark:text-slate-600 mb-1" />
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Belum ada foto pada {cat.label}.
                  </p>
                </div>
              )}
            </div>
          );
        })}

        {uncategorizedPhotos.length > 0 && (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <h4 className="font-bold text-xs uppercase tracking-wider text-slate-500">
              Foto Tambahan ({uncategorizedPhotos.length})
            </h4>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {uncategorizedPhotos.map((ph) => (
                <div key={ph.id} className="aspect-4/3 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700">
                  <img src={`/api/v1/dashboard/files/${ph.id}`} alt={ph.caption || ph.originalName} className="w-full h-full object-cover" />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* MODAL PREVIEW FOTO DIPERBESAR */}
      {enlargedPhoto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
          onClick={() => setEnlargedPhoto(null)}
        >
          <div
            className="relative max-w-4xl max-h-[90vh] bg-slate-900 rounded-2xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={enlargedPhoto.url}
              alt={enlargedPhoto.caption}
              className="max-w-full max-h-[80vh] object-contain mx-auto"
            />
            <div className="p-3 bg-slate-900 text-white flex items-center justify-between gap-4 text-xs">
              <span>{enlargedPhoto.caption}</span>
              <button
                type="button"
                onClick={() => setEnlargedPhoto(null)}
                className="p-1 hover:text-red-400 cursor-pointer"
                aria-label="Tutup pratinjau foto"
              >
                <X size={18} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
