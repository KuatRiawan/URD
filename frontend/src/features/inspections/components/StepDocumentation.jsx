import { useEffect, useRef, useState } from 'react';
import {
  ArrowCounterClockwise,
  ArrowLeft,
  ArrowRight,
  ArrowsClockwise,
  Camera,
  CircleNotch,
  FolderOpen,
  Image as ImageIcon,
  MagnifyingGlassPlus,
  Trash,
  WarningCircle,
  X
} from '@phosphor-icons/react';
import { Button } from '../../../components/ui/Button.jsx';

export function StepDocumentation({
  photos = [],
  uploadQueue = [],
  pendingPhotos = [],
  docCategories = [],
  online = true,
  readOnly = false,
  submitting = false,
  onUploadPhotosBatch,
  onRetryUploadItem,
  onDismissUploadItem,
  onReplacePhoto,
  onUpdatePhotoCaption,
  onDeletePhoto,
  onReorderPhotos
}) {
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [captionDrafts, setCaptionDrafts] = useState({});
  const [savingCaptionId, setSavingCaptionId] = useState('');
  const [enlargedPhoto, setEnlargedPhoto] = useState(null);
  const [replacingPhotoId, setReplacingPhotoId] = useState('');

  const categoryId = selectedCategory ?? (docCategories.length === 1 ? docCategories[0].id : '');

  const cameraInputRef = useRef(null);
  const galleryInputRef = useRef(null);
  const replaceInputRefs = useRef({});

  useEffect(() => {
    if (!enlargedPhoto) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setEnlargedPhoto(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enlargedPhoto]);

  const handleFilesSelected = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length || !onUploadPhotosBatch) return;
    await onUploadPhotosBatch(categoryId, files);
  };

  const handleReplaceSelected = async (e, photoId) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onReplacePhoto) return;
    setReplacingPhotoId(photoId);
    try {
      await onReplacePhoto(photoId, file);
    } finally {
      setReplacingPhotoId('');
    }
  };

  const sortedPhotos = [...photos].sort((a, b) => {
    const orderDiff =
      Number(a.displayOrder ?? a.display_order ?? 0) -
      Number(b.displayOrder ?? b.display_order ?? 0);
    if (orderDiff !== 0) return orderDiff;
    return String(a.createdAt || a.created_at || '').localeCompare(
      String(b.createdAt || b.created_at || '')
    );
  });

  const handleMovePhoto = async (index, direction) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= sortedPhotos.length || !onReorderPhotos) return;
    const next = [...sortedPhotos];
    const [moved] = next.splice(index, 1);
    next.splice(targetIdx, 0, moved);
    await onReorderPhotos(next.map((p) => p.id));
  };

  const commitCaption = async (ph) => {
    if (readOnly || !onUpdatePhotoCaption) return;
    const nextCaption = captionDrafts[ph.id];
    if (nextCaption === undefined) return;
    const trimmed = nextCaption.trim();
    const current = String(ph.caption || '').trim();
    if (trimmed === current) return;
    setSavingCaptionId(ph.id);
    try {
      await onUpdatePhotoCaption(ph.id, trimmed);
    } finally {
      setSavingCaptionId('');
    }
  };

  const renderActionButtons = (fullWidthOnMobile = true) => (
    <div className={fullWidthOnMobile ? 'grid grid-cols-2 sm:flex sm:flex-wrap gap-2' : 'flex flex-wrap justify-center gap-2'}>
      <Button
        type="button"
        variant="primary"
        size="md"
        icon={Camera}
        disabled={submitting}
        onClick={() => cameraInputRef.current?.click()}
        className="w-full sm:w-auto text-xs sm:text-sm whitespace-nowrap"
      >
        Ambil Foto
      </Button>
      <Button
        type="button"
        variant="outline"
        size="md"
        icon={FolderOpen}
        disabled={submitting}
        onClick={() => galleryInputRef.current?.click()}
        className="w-full sm:w-auto text-xs sm:text-sm whitespace-nowrap"
      >
        Unggah dari Galeri
      </Button>
    </div>
  );

  return (
    <div className="space-y-4">
      {!readOnly && (
        <>
          <input
            type="file"
            accept="image/*"
            capture="environment"
            ref={cameraInputRef}
            className="hidden"
            onChange={handleFilesSelected}
          />
          <input
            type="file"
            accept="image/*"
            multiple
            ref={galleryInputRef}
            className="hidden"
            onChange={handleFilesSelected}
          />
        </>
      )}

      {/* Header ringkas jumlah foto dokumentasi */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            DOKUMENTASI LAPANGAN (BAB VIII LHPP)
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Ambil foto langsung dari kamera atau unggah dari galeri, lalu isi keterangan masing-masing foto.
          </p>
        </div>
        <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0">
          {sortedPhotos.length + pendingPhotos.length} Foto
        </span>
      </div>

      {!readOnly && docCategories.length > 0 && (
        <div className="space-y-1">
          <label htmlFor="inspection-photo-category" className="text-xs font-semibold">Kategori foto berikutnya</label>
          <select
            id="inspection-photo-category"
            className="block w-full min-h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
            value={categoryId}
            onChange={(event) => setSelectedCategory(event.target.value)}
          >
            <option value="">Tanpa kategori</option>
            {docCategories.map((category) => <option key={category.id} value={category.id}>{category.title}</option>)}
          </select>
        </div>
      )}

      {pendingPhotos.length > 0 && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3" aria-label="Foto menunggu sinkronisasi">
          {pendingPhotos.map((photo) => {
            const title = photo.caption || photo.fileName;
            const category = docCategories.find((item) => item.id === photo.categoryId);
            return (
              <div key={photo.id} className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setEnlargedPhoto({ url: photo.previewUrl, caption: title })}
                  className="block aspect-4/3 w-full overflow-hidden bg-slate-100 dark:bg-slate-800"
                >
                  <img src={photo.previewUrl} alt={title} className="h-full w-full object-cover" />
                </button>
                <div className="space-y-1 p-2 text-xs">
                  {category && <p className="font-semibold">{category.title}</p>}
                  <p className="text-slate-600 dark:text-slate-300">Tersimpan di perangkat</p>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Antrean Unggah / Status Progres / Coba Lagi */}
      {uploadQueue.length > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 p-3 space-y-2">
          {uploadQueue.map((item) => (
            <div
              key={item.tempId}
              className={`flex items-center justify-between gap-2.5 p-2 rounded-lg border text-xs ${
                item.status === 'failed'
                  ? 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {item.previewUrl ? (
                  <img
                    src={item.previewUrl}
                    alt={item.fileName}
                    className="w-10 h-10 rounded object-cover shrink-0 border border-slate-200"
                  />
                ) : (
                  <ImageIcon size={20} className="text-slate-400 shrink-0" />
                )}
                <div className="min-w-0">
                  <p className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                    {item.fileName}
                  </p>
                  {item.status === 'uploading' && (
                    <p className="text-[11px] text-slate-500 flex items-center gap-1">
                      <CircleNotch size={12} className="animate-spin text-[#C81E1E]" />
                      Mengunggah foto...
                    </p>
                  )}
                  {item.status === 'queued' && (
                    <p className="text-[11px] text-slate-500">Menunggu giliran unggah...</p>
                  )}
                  {item.status === 'failed' && (
                    <p className="text-[11px] text-rose-700 dark:text-rose-300 flex items-center gap-1">
                      <WarningCircle size={12} />
                      {item.error || 'Gagal mengunggah foto.'}
                    </p>
                  )}
                </div>
              </div>

              {item.status === 'failed' && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    icon={ArrowCounterClockwise}
                    onClick={() => onRetryUploadItem && onRetryUploadItem(item.tempId)}
                  >
                    Coba Lagi
                  </Button>
                  <button
                    type="button"
                    onClick={() => onDismissUploadItem && onDismissUploadItem(item.tempId)}
                    aria-label="Tutup error unggah"
                    className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Empty state saat belum ada foto */}
      {sortedPhotos.length === 0 && uploadQueue.length === 0 && pendingPhotos.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/40 p-8 text-center space-y-3">
          <ImageIcon size={32} className="mx-auto text-slate-400" />
          <div className="space-y-1">
            <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
              Belum ada foto dokumentasi
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Tekan <strong>Ambil Foto</strong> untuk memotret langsung dari kamera atau <strong>Unggah dari Galeri</strong> untuk memilih beberapa foto sekaligus.
            </p>
          </div>
          {!readOnly && <div className="pt-1">{renderActionButtons(false)}</div>}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {sortedPhotos.map((ph, idx) => {
            const captionVal =
              captionDrafts[ph.id] !== undefined ? captionDrafts[ph.id] : String(ph.caption || '');
            const isReplacing = replacingPhotoId === ph.id;
            const isSavingCap = savingCaptionId === ph.id;
            const photoUrl = `/api/v1/dashboard/files/${ph.id}?v=${encodeURIComponent(
              ph.storageKey || ph.createdAt || ''
            )}`;

            return (
              <div
                key={ph.id}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden flex flex-col justify-between shadow-2xs"
              >
                <button
                  type="button"
                  onClick={() =>
                    setEnlargedPhoto({
                      url: photoUrl,
                      caption: captionVal || `Foto ${idx + 1}`
                    })
                  }
                  className="relative aspect-4/3 bg-slate-200 dark:bg-slate-700 overflow-hidden cursor-pointer block w-full group"
                >
                  <img
                    src={photoUrl}
                    alt={captionVal || `Foto ${idx + 1}`}
                    className="w-full h-full object-cover transition-transform group-hover:scale-105"
                    loading="lazy"
                  />
                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/65 text-white text-[11px] font-bold">
                    #{idx + 1}
                  </span>
                  <span className="absolute top-2 right-2 p-1.5 rounded-lg bg-black/60 text-white opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                    <MagnifyingGlassPlus size={14} />
                  </span>
                </button>

                <div className="p-2.5 space-y-2">
                  <div>
                    <label htmlFor={`cap-${ph.id}`} className="sr-only">
                      Keterangan foto {idx + 1}
                    </label>
                    <div className="relative">
                      <input
                        id={`cap-${ph.id}`}
                        type="text"
                        disabled={readOnly || !online}
                        value={captionVal}
                        onChange={(e) =>
                          setCaptionDrafts((prev) => ({ ...prev, [ph.id]: e.target.value }))
                        }
                        onBlur={() => commitCaption(ph)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            e.currentTarget.blur();
                          }
                        }}
                        placeholder="Tulis keterangan foto..."
                        className="w-full min-h-[38px] px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#C81E1E]/30 disabled:bg-slate-100 dark:disabled:bg-slate-800"
                      />
                      {isSavingCap && (
                        <CircleNotch
                          size={14}
                          className="animate-spin text-slate-400 absolute right-2.5 top-3"
                        />
                      )}
                    </div>
                  </div>

                  {!readOnly && (
                    <div className="flex items-center justify-between gap-1 pt-1 border-t border-slate-200/70 dark:border-slate-700/70">
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          disabled={idx === 0 || submitting || !online}
                          onClick={() => handleMovePhoto(idx, -1)}
                          title="Geser foto ke kiri/atas"
                          aria-label="Geser foto sebelumnya"
                          className="min-h-[36px] min-w-[32px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowLeft size={14} weight="bold" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === sortedPhotos.length - 1 || submitting || !online}
                          onClick={() => handleMovePhoto(idx, 1)}
                          title="Geser foto ke kanan/bawah"
                          aria-label="Geser foto berikutnya"
                          className="min-h-[36px] min-w-[32px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowRight size={14} weight="bold" />
                        </button>
                      </div>

                      <div className="flex items-center gap-2 ml-auto">
                        <input
                          type="file"
                          accept="image/*"
                          ref={(el) => (replaceInputRefs.current[ph.id] = el)}
                          className="hidden"
                          onChange={(e) => handleReplaceSelected(e, ph.id)}
                        />
                        <button
                          type="button"
                          disabled={isReplacing || submitting || !online}
                          onClick={() => replaceInputRefs.current[ph.id]?.click()}
                          className="min-h-[36px] px-2 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <ArrowsClockwise size={13} className={isReplacing ? 'animate-spin' : ''} />
                          <span>{isReplacing ? 'Mengganti...' : 'Ganti'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={isReplacing || submitting || !online}
                          onClick={() => onDeletePhoto && onDeletePhoto(ph.id)}
                          className="min-h-[36px] px-2 rounded-lg text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <Trash size={13} />
                          <span>Hapus</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Bar aksi sticky di zona ibu jari: selalu terjangkau saat daftar foto panjang di HP */}
      {!readOnly && (sortedPhotos.length > 0 || uploadQueue.length > 0 || pendingPhotos.length > 0) && (
        <div className="sticky bottom-0 z-20 rounded-xl border border-slate-200/95 dark:border-slate-700/95 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md p-2.5 sm:p-3 shadow-[0_-6px_20px_-6px_rgba(0,0,0,0.14)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <span className="hidden sm:inline text-xs font-medium text-slate-600 dark:text-slate-300">
            {sortedPhotos.length + pendingPhotos.length} foto tersimpan
          </span>
          <div className="w-full sm:w-auto shrink-0">{renderActionButtons(true)}</div>
        </div>
      )}

      {/* Lightbox Pratinjau Foto */}
      {enlargedPhoto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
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
                className="p-1.5 hover:text-rose-400 cursor-pointer"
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
