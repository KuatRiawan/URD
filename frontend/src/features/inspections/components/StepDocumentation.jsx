import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import {
  ArrowClockwise,
  ArrowCounterClockwise,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowsClockwise,
  ArrowUp,
  Camera,
  Check,
  CircleNotch,
  DownloadSimple,
  FolderOpen,
  FolderPlus,
  Image as ImageIcon,
  MagnifyingGlassPlus,
  PencilSimple,
  Trash,
  WarningCircle,
  X
} from '@phosphor-icons/react';
import { Modal } from '../../../components/ui/Modal.jsx';
import { Button } from '../../../components/ui/Button.jsx';
import { api } from '../../../lib/api/axios.js';
import { rotateImageFile, saveCapturedFileToDevice } from '../../../lib/utils/image.js';

export const StepDocumentation = forwardRef(function StepDocumentation({
  photos = [],
  uploadQueue = [],
  pendingPhotos = [],
  docCategories = [],
  online = true,
  readOnly = false,
  submitting = false,
  onCreateCategory,
  onRenameCategory,
  onDeleteCategory,
  onReorderCategories,
  onUploadPhotosBatch,
  onRetryUploadItem,
  onDismissUploadItem,
  onReplacePhoto,
  onUpdatePhotoCaption,
  onUpdatePhotoCategory,
  onDeletePhoto,
  onReorderPhotos
}, ref) {
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [newCategoryTitle, setNewCategoryTitle] = useState('');
  const [editingCatId, setEditingCatId] = useState('');
  const [editingCatTitle, setEditingCatTitle] = useState('');
  const [captionDrafts, setCaptionDrafts] = useState({});
  const [captionErrors, setCaptionErrors] = useState({});
  const [savingCaptionId, setSavingCaptionId] = useState('');
  const [enlargedPhoto, setEnlargedPhoto] = useState(null);
  const [replacingPhotoId, setReplacingPhotoId] = useState('');
  const [rotatingPhotoId, setRotatingPhotoId] = useState('');
  const [savingToDevice, setSavingToDevice] = useState(false);

  const targetCategoryRef = useRef(null);
  const cameraInputRef = useRef(null);
  const galleryInputRef = useRef(null);
  const replaceInputRefs = useRef({});
  const captionDraftsRef = useRef({});
  const captionTimersRef = useRef({});
  const photosRef = useRef(photos);
  photosRef.current = photos;

  useEffect(() => {
    const timers = captionTimersRef.current;
    return () => {
      Object.values(timers).forEach((t) => clearTimeout(t));
    };
  }, []);

  const activeCategoryId =
    selectedCategory !== null
      ? selectedCategory
      : docCategories.length === 1
      ? docCategories[0].id
      : '';

  const triggerUpload = (mode, catId = activeCategoryId) => {
    targetCategoryRef.current = catId ?? '';
    if (mode === 'camera') {
      cameraInputRef.current?.click();
    } else {
      galleryInputRef.current?.click();
    }
  };

  const handleFilesSelected = async (e, fromCamera = false) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length || !onUploadPhotosBatch) return;
    if (fromCamera) {
      files.forEach((f) => saveCapturedFileToDevice(f));
    }
    const resolvedCategory = targetCategoryRef.current !== null ? targetCategoryRef.current : activeCategoryId;
    targetCategoryRef.current = null;
    await onUploadPhotosBatch(resolvedCategory || null, files);
  };

  const handleRotatePhoto = async (photo) => {
    if (!photo?.id || !onReplacePhoto || !online || rotatingPhotoId) return;
    setRotatingPhotoId(photo.id);
    try {
      const res = await api.get(`/dashboard/files/${photo.id}`, {
        params: { v: photo.storageKey || photo.createdAt || undefined },
        responseType: 'blob'
      });
      const blob = res.data;
      const rotated = await rotateImageFile(blob, 90, photo.originalName || photo.original_name || `foto-${photo.id}.jpg`);
      if (!rotated) return;
      await onReplacePhoto(photo.id, rotated);
      setEnlargedPhoto((prev) =>
        prev && prev.id === photo.id
          ? { ...prev, url: `/api/v1/dashboard/files/${photo.id}?v=${Date.now()}` }
          : prev
      );
    } catch {
      // Penanganan pesan error sudah dilakukan pada hook/interceptor
    } finally {
      setRotatingPhotoId('');
    }
  };

  const handleSavePreviewToDevice = async (photoInfo) => {
    if (!photoInfo?.url || savingToDevice) return;
    setSavingToDevice(true);
    try {
      let blob = null;
      if (photoInfo.id) {
        const res = await api.get(`/dashboard/files/${photoInfo.id}`, { responseType: 'blob' });
        blob = res.data;
      } else {
        const res = await fetch(photoInfo.url);
        blob = await res.blob();
      }
      if (!blob) return;
      const ext = blob.type === 'image/png' ? 'png' : 'jpg';
      const file = new File([blob], `URD_${(photoInfo.caption || 'foto').replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 40)}.${ext}`, {
        type: blob.type || 'image/jpeg'
      });
      if (typeof navigator !== 'undefined' && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: photoInfo.caption || 'Foto Dokumentasi URD' });
        return;
      }
      saveCapturedFileToDevice(file);
    } catch {
      // User membatalkan Share Sheet atau unduhan gagal
    } finally {
      setSavingToDevice(false);
    }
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

  const handleCreateCategorySubmit = async (e) => {
    e.preventDefault();
    const clean = newCategoryTitle.trim();
    if (!clean || !onCreateCategory) return;
    const ok = await onCreateCategory(clean);
    if (ok) {
      setNewCategoryTitle('');
    }
  };

  const handleRenameSubmit = async (catId) => {
    const clean = editingCatTitle.trim();
    if (!clean || !onRenameCategory) return;
    const ok = await onRenameCategory(catId, clean);
    if (ok) {
      setEditingCatId('');
      setEditingCatTitle('');
    }
  };

  const sortedCategories = [...docCategories].sort(
    (a, b) => Number(a.display_order ?? a.displayOrder ?? 0) - Number(b.display_order ?? b.displayOrder ?? 0)
  );

  const handleMoveCategory = async (index, direction) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= sortedCategories.length || !onReorderCategories) return;
    const next = [...sortedCategories];
    const [moved] = next.splice(index, 1);
    next.splice(targetIdx, 0, moved);
    await onReorderCategories(next.map((c) => c.id));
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

  const commitCaption = async (ph, explicitValue) => {
    if (readOnly || !onUpdatePhotoCaption) return true;
    if (captionTimersRef.current[ph.id]) {
      clearTimeout(captionTimersRef.current[ph.id]);
      delete captionTimersRef.current[ph.id];
    }
    const nextCaption =
      explicitValue !== undefined ? explicitValue : captionDraftsRef.current[ph.id];
    if (nextCaption === undefined) return true;
    const trimmed = String(nextCaption).trim();
    const current = String(ph.caption || '').trim();
    if (trimmed === current) {
      delete captionDraftsRef.current[ph.id];
      setCaptionDrafts((prev) => {
        if (!(ph.id in prev)) return prev;
        const copy = { ...prev };
        delete copy[ph.id];
        return copy;
      });
      setCaptionErrors((prev) => ({ ...prev, [ph.id]: '' }));
      return true;
    }
    setSavingCaptionId(ph.id);
    setCaptionErrors((prev) => ({ ...prev, [ph.id]: '' }));
    try {
      const result = await onUpdatePhotoCaption(ph.id, trimmed);
      if (result === false) {
        setCaptionErrors((prev) => ({ ...prev, [ph.id]: 'Gagal menyimpan keterangan.' }));
        return false;
      }
      if (String(captionDraftsRef.current[ph.id] ?? '').trim() === trimmed) {
        delete captionDraftsRef.current[ph.id];
        setCaptionDrafts((prev) => {
          if (!(ph.id in prev)) return prev;
          const copy = { ...prev };
          delete copy[ph.id];
          return copy;
        });
      }
      return true;
    } catch (err) {
      setCaptionErrors((prev) => ({ ...prev, [ph.id]: err?.message || 'Gagal menyimpan keterangan.' }));
      return false;
    } finally {
      setSavingCaptionId('');
    }
  };

  useImperativeHandle(ref, () => ({
    flushPendingCaptions: async () => {
      if (readOnly || !onUpdatePhotoCaption) return true;
      const dirtyEntries = Object.entries(captionDraftsRef.current);
      if (dirtyEntries.length === 0) return true;
      Object.values(captionTimersRef.current).forEach((t) => clearTimeout(t));
      captionTimersRef.current = {};
      const results = await Promise.all(
        dirtyEntries.map(([photoId, draftValue]) => {
          const ph = photosRef.current.find((item) => item.id === photoId);
          if (!ph) return Promise.resolve(true);
          return commitCaption(ph, draftValue);
        })
      );
      return results.every(Boolean);
    }
  }));

  const renderActionButtons = (fullWidthOnMobile = true, catId = activeCategoryId) => (
    <div className={fullWidthOnMobile ? 'grid grid-cols-2 sm:flex sm:flex-wrap gap-2' : 'flex flex-wrap justify-center gap-2'}>
      <Button
        type="button"
        variant="primary"
        size="md"
        icon={Camera}
        disabled={submitting}
        onClick={() => triggerUpload('camera', catId)}
        className="w-full sm:w-auto text-xs sm:text-sm min-w-0"
      >
        Ambil Foto
      </Button>
      <Button
        type="button"
        variant="outline"
        size="md"
        icon={FolderOpen}
        disabled={submitting}
        onClick={() => triggerUpload('gallery', catId)}
        className="w-full sm:w-auto text-xs sm:text-sm min-w-0"
      >
        Pilih dari Galeri
      </Button>
    </div>
  );

  const renderPhotoCard = (ph, globalIdx) => {
    const captionVal =
      captionDrafts[ph.id] !== undefined ? captionDrafts[ph.id] : String(ph.caption || '');
    const isReplacing = replacingPhotoId === ph.id;
    const isRotating = rotatingPhotoId === ph.id;
    const isBusy = isReplacing || isRotating;
    const isSavingCap = savingCaptionId === ph.id;
    const capError = captionErrors[ph.id];
    const photoCatId = ph.docCategoryId ?? ph.doc_category_id ?? '';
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
              id: ph.id,
              photo: ph,
              url: photoUrl,
              caption: captionVal || `Foto ${globalIdx + 1}`
            })
          }
          className="relative aspect-4/3 bg-slate-200 dark:bg-slate-700 overflow-hidden cursor-pointer block w-full group"
        >
          <img
            src={photoUrl}
            alt={captionVal || `Foto ${globalIdx + 1}`}
            className="w-full h-full object-cover transition-transform group-hover:scale-105"
            loading="lazy"
          />
          <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/65 text-white text-[11px] font-bold">
            #{globalIdx + 1}
          </span>
          <span className="absolute top-2 right-2 p-1.5 rounded-lg bg-black/60 text-white opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
            <MagnifyingGlassPlus size={14} />
          </span>
        </button>

        <div className="p-2.5 space-y-2">
          {!readOnly && sortedCategories.length > 0 && onUpdatePhotoCategory && (
            <select
              aria-label={`Kategori foto ${globalIdx + 1}`}
              disabled={!online || submitting}
              value={photoCatId}
              onChange={(e) => onUpdatePhotoCategory(ph.id, e.target.value || null)}
              className="w-full h-8 px-2 text-[11px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-[#C81E1E]"
            >
              <option value="">Dokumentasi Umum</option>
              {sortedCategories.map((c) => (
                <option key={c.id} value={c.id}>{c.title}</option>
              ))}
            </select>
          )}

          <div>
            <label htmlFor={`cap-${ph.id}`} className="sr-only">
              Keterangan foto {globalIdx + 1}
            </label>
            <div className="relative">
              <input
                id={`cap-${ph.id}`}
                type="text"
                enterKeyHint="done"
                disabled={readOnly || !online}
                value={captionVal}
                onChange={(e) => {
                  const val = e.target.value;
                  captionDraftsRef.current[ph.id] = val;
                  setCaptionDrafts((prev) => ({ ...prev, [ph.id]: val }));
                  if (capError) setCaptionErrors((prev) => ({ ...prev, [ph.id]: '' }));
                  if (captionTimersRef.current[ph.id]) {
                    clearTimeout(captionTimersRef.current[ph.id]);
                  }
                  if (online && onUpdatePhotoCaption) {
                    captionTimersRef.current[ph.id] = setTimeout(() => {
                      commitCaption(ph, val);
                    }, 800);
                  }
                }}
                onBlur={() => commitCaption(ph)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    e.currentTarget.blur();
                  }
                }}
                placeholder="Tulis keterangan foto..."
                className={`w-full min-h-[38px] px-2.5 py-1.5 text-xs rounded-lg border bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#C81E1E]/30 disabled:bg-slate-100 dark:disabled:bg-slate-800 ${
                  capError ? 'border-rose-400 dark:border-rose-700' : 'border-slate-300 dark:border-slate-600'
                }`}
              />
              {isSavingCap && (
                <CircleNotch
                  size={14}
                  className="animate-spin text-slate-400 absolute right-2.5 top-3"
                />
              )}
            </div>
            {capError && (
              <p role="alert" className="text-[11px] text-rose-600 dark:text-rose-400 mt-1">
                {capError}
              </p>
            )}
          </div>

          {!readOnly && (
            <div className="flex flex-wrap items-center justify-between gap-1 pt-1 border-t border-slate-200/70 dark:border-slate-700/70">
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  disabled={globalIdx === 0 || submitting || !online}
                  onClick={() => handleMovePhoto(globalIdx, -1)}
                  title="Geser foto ke kiri/atas"
                  aria-label="Geser foto sebelumnya"
                  className="min-h-11 min-w-11 inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                >
                  <ArrowLeft size={14} weight="bold" />
                </button>
                <button
                  type="button"
                  disabled={globalIdx === sortedPhotos.length - 1 || submitting || !online}
                  onClick={() => handleMovePhoto(globalIdx, 1)}
                  title="Geser foto ke kanan/bawah"
                  aria-label="Geser foto berikutnya"
                  className="min-h-11 min-w-11 inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                >
                  <ArrowRight size={14} weight="bold" />
                </button>
              </div>

              <div className="flex items-center gap-1 ml-auto shrink-0">
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/*"
                  ref={(el) => (replaceInputRefs.current[ph.id] = el)}
                  className="hidden"
                  onChange={(e) => handleReplaceSelected(e, ph.id)}
                />
                <button
                  type="button"
                  disabled={isBusy || submitting || !online}
                  onClick={() => handleRotatePhoto(ph)}
                  title="Putar foto 90° searah jarum jam"
                  aria-label={`Putar foto ${globalIdx + 1} 90 derajat`}
                  className="min-h-11 px-2 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <ArrowClockwise size={13} className={isRotating ? 'animate-spin' : ''} />
                  <span>{isRotating ? 'Memutar...' : 'Putar'}</span>
                </button>
                <button
                  type="button"
                  disabled={isBusy || submitting || !online}
                  onClick={() => replaceInputRefs.current[ph.id]?.click()}
                  className="min-h-11 px-2 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <ArrowsClockwise size={13} className={isReplacing ? 'animate-spin' : ''} />
                  <span>{isReplacing ? 'Ganti...' : 'Ganti'}</span>
                </button>
                <button
                  type="button"
                  disabled={isBusy || submitting || !online}
                  onClick={() => onDeletePhoto && onDeletePhoto(ph.id)}
                  className="min-h-11 px-2 rounded-lg text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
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
  };

  const photoIndexMap = new Map(sortedPhotos.map((p, i) => [p.id, i]));
  const uncategorizedPhotos = sortedPhotos.filter((p) => {
    const cid = p.docCategoryId ?? p.doc_category_id ?? null;
    return !cid || !sortedCategories.some((c) => c.id === cid);
  });

  return (
    <div className="space-y-4">
      {!readOnly && (
        <>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/*"
            capture="environment"
            ref={cameraInputRef}
            className="hidden"
            onChange={(e) => handleFilesSelected(e, true)}
          />
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/*"
            multiple
            ref={galleryInputRef}
            className="hidden"
            onChange={(e) => handleFilesSelected(e, false)}
          />
        </>
      )}

      {/* Header ringkas jumlah foto dokumentasi */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Dokumentasi Pemeriksaan
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Kelompokkan foto berdasarkan kategori dan tambahkan keterangan.
          </p>
        </div>
        <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0">
          {sortedPhotos.length + pendingPhotos.length} Foto
        </span>
      </div>

      {/* Form Tambah Kategori Dokumentasi Kustom */}
      {!readOnly && onCreateCategory && (
        <form
          onSubmit={handleCreateCategorySubmit}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3 flex flex-col sm:flex-row gap-2"
        >
          <input
            type="text"
            value={newCategoryTitle}
            onChange={(e) => setNewCategoryTitle(e.target.value)}
            maxLength={160}
            disabled={!online || submitting}
            placeholder="Buat kategori dokumentasi (mis. Nameplate, Area Kerja, Pengukuran)"
            aria-label="Nama kategori dokumentasi baru"
            className="flex-1 min-w-0 min-h-[40px] px-3 text-xs rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#C81E1E]/30 disabled:opacity-60"
          />
          <Button
            type="submit"
            variant="secondary"
            size="sm"
            icon={FolderPlus}
            disabled={!online || submitting || !newCategoryTitle.trim()}
            className="min-h-[40px] shrink-0"
          >
            Tambah Kategori
          </Button>
        </form>
      )}

      {!readOnly && sortedCategories.length > 0 && (
        <div className="space-y-1">
          <label htmlFor="inspection-photo-category" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Kategori bawaan unggahan berikutnya
          </label>
          <select
            id="inspection-photo-category"
            className="block w-full min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            value={activeCategoryId}
            onChange={(event) => setSelectedCategory(event.target.value)}
          >
            <option value="">Dokumentasi Umum (Tanpa kategori)</option>
            {sortedCategories.map((category) => (
              <option key={category.id} value={category.id}>{category.title}</option>
            ))}
          </select>
        </div>
      )}

      {pendingPhotos.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">
            Menunggu sinkronisasi ({pendingPhotos.length})
          </p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3" aria-label="Foto menunggu sinkronisasi">
            {pendingPhotos.map((photo) => {
              const title = photo.caption || photo.fileName;
              const category = sortedCategories.find((item) => item.id === photo.categoryId);
              return (
                <div key={photo.id} className="overflow-hidden rounded-xl border border-amber-200 dark:border-amber-800 bg-white dark:bg-slate-900">
                  <button
                    type="button"
                    onClick={() => setEnlargedPhoto({ url: photo.previewUrl, caption: title })}
                    className="block aspect-4/3 w-full overflow-hidden bg-slate-100 dark:bg-slate-800"
                  >
                    <img src={photo.previewUrl} alt={title} className="h-full w-full object-cover" />
                  </button>
                  <div className="space-y-1 p-2 text-xs">
                    {category && <p className="font-semibold text-slate-800 dark:text-slate-200">{category.title}</p>}
                    <p className="text-amber-700 dark:text-amber-300">Tersimpan di perangkat</p>
                  </div>
                </div>
              );
            })}
          </div>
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
                    aria-label="Tutup pesan gagal unggah"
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

      {/* Tampilan Kategori Kustom & Grup Foto */}
      {sortedCategories.length > 0 && (
        <div className="space-y-3">
          {sortedCategories.map((cat, catIdx) => {
            const catPhotos = sortedPhotos.filter(
              (p) => (p.docCategoryId ?? p.doc_category_id) === cat.id
            );
            const isEditing = editingCatId === cat.id;

            return (
              <section
                key={cat.id}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden"
              >
                <div className="px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    {isEditing ? (
                      <div className="flex items-center gap-1.5 flex-1 min-w-0">
                        <input
                          type="text"
                          value={editingCatTitle}
                          onChange={(e) => setEditingCatTitle(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleRenameSubmit(cat.id);
                            } else if (e.key === 'Escape') {
                              e.preventDefault();
                              setEditingCatId('');
                              setEditingCatTitle('');
                            }
                          }}
                          maxLength={160}
                          autoFocus
                          aria-label="Ubah nama kategori"
                          className="flex-1 min-w-0 h-8 px-2 text-xs rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900"
                        />
                        <button
                          type="button"
                          disabled={submitting || !editingCatTitle.trim()}
                          onClick={() => handleRenameSubmit(cat.id)}
                          aria-label="Simpan nama kategori"
                          className="h-8 w-8 inline-flex items-center justify-center rounded-lg bg-[#C81E1E] text-white cursor-pointer disabled:opacity-50"
                        >
                          <Check size={14} weight="bold" />
                        </button>
                        <button
                          type="button"
                          onClick={() => { setEditingCatId(''); setEditingCatTitle(''); }}
                          aria-label="Batal ubah kategori"
                          className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 cursor-pointer"
                        >
                          <X size={14} />
                        </button>
                      </div>
                    ) : (
                      <>
                        <h4 className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {cat.title}
                        </h4>
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-200/70 dark:bg-slate-700 text-slate-700 dark:text-slate-200 shrink-0">
                          {catPhotos.length} Foto
                        </span>
                      </>
                    )}
                  </div>

                  {!readOnly && !isEditing && (
                    <div className="flex flex-wrap items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => triggerUpload('camera', cat.id)}
                        title={`Ambil foto untuk ${cat.title}`}
                        aria-label={`Ambil foto untuk ${cat.title}`}
                        className="h-8 px-2 rounded-lg bg-[#C81E1E] text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <Camera size={13} />
                        <span className="hidden sm:inline">Kamera</span>
                      </button>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => triggerUpload('gallery', cat.id)}
                        title={`Pilih galeri untuk ${cat.title}`}
                        aria-label={`Pilih galeri untuk ${cat.title}`}
                        className="h-8 px-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <FolderOpen size={13} />
                        <span className="hidden sm:inline">Galeri</span>
                      </button>
                      {onReorderCategories && (
                        <>
                          <button
                            type="button"
                            disabled={catIdx === 0 || submitting || !online}
                            onClick={() => handleMoveCategory(catIdx, -1)}
                            aria-label={`Naikkan kategori ${cat.title}`}
                            className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/60 dark:hover:bg-slate-700 disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowUp size={13} />
                          </button>
                          <button
                            type="button"
                            disabled={catIdx === sortedCategories.length - 1 || submitting || !online}
                            onClick={() => handleMoveCategory(catIdx, 1)}
                            aria-label={`Turunkan kategori ${cat.title}`}
                            className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/60 dark:hover:bg-slate-700 disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowDown size={13} />
                          </button>
                        </>
                      )}
                      {onRenameCategory && (
                        <button
                          type="button"
                          disabled={submitting || !online}
                          onClick={() => { setEditingCatId(cat.id); setEditingCatTitle(cat.title); }}
                          aria-label={`Ubah nama kategori ${cat.title}`}
                          className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/60 dark:hover:bg-slate-700 cursor-pointer"
                        >
                          <PencilSimple size={13} />
                        </button>
                      )}
                      {onDeleteCategory && (
                        <button
                          type="button"
                          disabled={submitting || !online}
                          onClick={() => onDeleteCategory(cat)}
                          aria-label={`Hapus kategori ${cat.title}`}
                          className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                        >
                          <Trash size={13} />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="p-3">
                  {catPhotos.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400 italic py-2">
                      Belum ada foto pada kategori ini. Gunakan tombol Kamera atau Galeri di atas.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {catPhotos.map((ph) => renderPhotoCard(ph, photoIndexMap.get(ph.id) ?? 0))}
                    </div>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Foto Tanpa Kategori / Empty State */}
      {sortedPhotos.length === 0 && sortedCategories.length === 0 && uploadQueue.length === 0 && pendingPhotos.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/40 p-8 text-center space-y-3">
          <ImageIcon size={32} className="mx-auto text-slate-400" />
          <div className="space-y-1">
            <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
              Belum ada foto dokumentasi
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Buat kategori dokumentasi (opsional) atau langsung ambil foto / pilih dari galeri.
            </p>
          </div>
          {!readOnly && <div className="pt-1">{renderActionButtons(false)}</div>}
        </div>
      ) : uncategorizedPhotos.length > 0 ? (
        <div className="space-y-2">
          {sortedCategories.length > 0 && (
            <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 px-1">
              Dokumentasi Umum ({uncategorizedPhotos.length} Foto)
            </h4>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {uncategorizedPhotos.map((ph) => renderPhotoCard(ph, photoIndexMap.get(ph.id) ?? 0))}
          </div>
        </div>
      ) : null}

      {/* Bar aksi sticky di zona ibu jari: selalu terjangkau saat daftar foto panjang di HP */}
      {!readOnly && (sortedPhotos.length > 0 || sortedCategories.length > 0 || uploadQueue.length > 0 || pendingPhotos.length > 0) && (
        <div className="sticky bottom-0 z-20 rounded-xl border border-slate-200/95 dark:border-slate-700/95 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md p-2.5 sm:p-3 shadow-[0_-6px_20px_-6px_rgba(0,0,0,0.14)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <span className="hidden sm:inline text-xs font-medium text-slate-600 dark:text-slate-300">
            {sortedPhotos.length + pendingPhotos.length} foto tersimpan
          </span>
          <div className="w-full sm:w-auto shrink-0">{renderActionButtons(true)}</div>
        </div>
      )}

      {/* Lightbox Pratinjau Foto */}
      {enlargedPhoto && (
        <Modal
          open
          title="Pratinjau Foto"
          size="xl"
          closeAriaLabel="Tutup pratinjau foto"
          onClose={() => setEnlargedPhoto(null)}
        >
          <img
            src={enlargedPhoto.url}
            alt={enlargedPhoto.caption}
            className="mx-auto max-h-[65dvh] max-w-full object-contain"
          />
          <div className="mt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <p className="break-words text-sm text-slate-800 dark:text-slate-100">{enlargedPhoto.caption}</p>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {!readOnly && enlargedPhoto.photo && onReplacePhoto && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  icon={ArrowClockwise}
                  disabled={!online || submitting || rotatingPhotoId === enlargedPhoto.id}
                  loading={rotatingPhotoId === enlargedPhoto.id}
                  onClick={() => handleRotatePhoto(enlargedPhoto.photo)}
                >
                  Putar 90°
                </Button>
              )}
              <Button
                type="button"
                variant="secondary"
                size="sm"
                icon={DownloadSimple}
                disabled={savingToDevice}
                loading={savingToDevice}
                onClick={() => handleSavePreviewToDevice(enlargedPhoto)}
              >
                Simpan ke HP
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
});
