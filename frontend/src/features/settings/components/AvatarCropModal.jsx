import { useEffect, useRef, useState } from 'react';
import {
  ArrowCounterClockwise,
  Check,
  MagnifyingGlassMinus,
  MagnifyingGlassPlus
} from '@phosphor-icons/react';
import { Modal } from '../../../components/ui/Modal.jsx';
import { Button } from '../../../components/ui/Button.jsx';

const VIEWPORT = 264;
const OUTPUT_SIZE = 600;
const MIN_ZOOM = 1;
const MAX_ZOOM = 3;

function clamp(val, min, max) {
  return Math.min(max, Math.max(min, val));
}

export function AvatarCropModal({ file, open, loading = false, onClose, onConfirm }) {
  const [imageUrl, setImageUrl] = useState('');
  const [naturalSize, setNaturalSize] = useState({ width: 0, height: 0 });
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [processing, setProcessing] = useState(false);

  const imgRef = useRef(null);
  const dragRef = useRef({ active: false, startX: 0, startY: 0, originX: 0, originY: 0 });

  useEffect(() => {
    if (!file || !open) {
      setImageUrl('');
      setNaturalSize({ width: 0, height: 0 });
      setZoom(1);
      setOffset({ x: 0, y: 0 });
      return undefined;
    }
    const url = URL.createObjectURL(file);
    setImageUrl(url);
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    return () => URL.revokeObjectURL(url);
  }, [file, open]);

  const baseScale =
    naturalSize.width && naturalSize.height
      ? Math.max(VIEWPORT / naturalSize.width, VIEWPORT / naturalSize.height)
      : 1;
  const currentScale = baseScale * zoom;
  const dispW = naturalSize.width * currentScale;
  const dispH = naturalSize.height * currentScale;

  const clampOffset = (nextX, nextY, targetZoom = zoom) => {
    const scale = baseScale * targetZoom;
    const w = naturalSize.width * scale;
    const h = naturalSize.height * scale;
    const maxX = Math.max(0, (w - VIEWPORT) / 2);
    const maxY = Math.max(0, (h - VIEWPORT) / 2);
    return {
      x: clamp(nextX, -maxX, maxX),
      y: clamp(nextY, -maxY, maxY)
    };
  };

  const handleZoomChange = (nextZoom) => {
    const z = clamp(Number(nextZoom), MIN_ZOOM, MAX_ZOOM);
    setZoom(z);
    setOffset((prev) => clampOffset(prev.x, prev.y, z));
  };

  const handlePointerDown = (e) => {
    if (!naturalSize.width) return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      // ignore
    }
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      originX: offset.x,
      originY: offset.y
    };
  };

  const handlePointerMove = (e) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setOffset(clampOffset(dragRef.current.originX + dx, dragRef.current.originY + dy));
  };

  const handlePointerUp = (e) => {
    if (!dragRef.current.active) return;
    dragRef.current.active = false;
    try {
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.releasePointerCapture?.(e.pointerId);
      }
    } catch {
      // ignore
    }
  };

  const handleWheel = (e) => {
    if (!naturalSize.width) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.12 : -0.12;
    handleZoomChange(Number((zoom + delta).toFixed(2)));
  };

  const handleReset = () => {
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  };

  const handleSave = async () => {
    const img = imgRef.current;
    if (!img || !naturalSize.width || !onConfirm) return;
    setProcessing(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = OUTPUT_SIZE;
      canvas.height = OUTPUT_SIZE;
      const ctx = canvas.getContext('2d');

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);

      const ratio = OUTPUT_SIZE / VIEWPORT;
      const imgLeft = (VIEWPORT - dispW) / 2 + offset.x;
      const imgTop = (VIEWPORT - dispH) / 2 + offset.y;

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, imgLeft * ratio, imgTop * ratio, dispW * ratio, dispH * ratio);

      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
      if (!blob) return;

      const baseName = (file?.name || 'avatar').replace(/\.[^.]+$/, '');
      const croppedFile = new File([blob], `${baseName}-cropped.jpg`, {
        type: 'image/jpeg'
      });
      await onConfirm(croppedFile);
    } finally {
      setProcessing(false);
    }
  };

  const imgLeft = (VIEWPORT - dispW) / 2 + offset.x;
  const imgTop = (VIEWPORT - dispH) / 2 + offset.y;

  return (
    <Modal
      open={open && Boolean(file)}
      onClose={loading || processing ? undefined : onClose}
      title="Sesuaikan Foto Profil"
      subtitle="Geser dan perbesar foto agar posisi wajah pas di profil & ID Card."
      size="sm"
      footer={
        <div className="flex items-center justify-between gap-2 w-full">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            icon={ArrowCounterClockwise}
            disabled={loading || processing}
            onClick={handleReset}
          >
            Reset
          </Button>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={loading || processing}
              onClick={onClose}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              icon={Check}
              loading={loading || processing}
              disabled={!naturalSize.width}
              onClick={handleSave}
            >
              Simpan Foto
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Area Crop */}
        <div className="flex justify-center">
          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onWheel={handleWheel}
            style={{ width: VIEWPORT, height: VIEWPORT, touchAction: 'none' }}
            className="relative rounded-2xl overflow-hidden bg-slate-950 select-none cursor-grab active:cursor-grabbing ring-1 ring-black/10 dark:ring-white/15"
          >
            {imageUrl && (
              <img
                ref={imgRef}
                src={imageUrl}
                alt="Pratinjau crop"
                draggable={false}
                onLoad={(e) => {
                  setNaturalSize({
                    width: e.currentTarget.naturalWidth,
                    height: e.currentTarget.naturalHeight
                  });
                }}
                style={{
                  width: dispW || VIEWPORT,
                  height: dispH || VIEWPORT,
                  transform: `translate3d(${imgLeft}px, ${imgTop}px, 0)`,
                  maxWidth: 'none'
                }}
                className="pointer-events-none select-none will-change-transform"
              />
            )}

            {/* Panduan bingkai lingkaran & sudut ID card */}
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                boxShadow: 'inset 0 0 0 9999px rgba(15, 23, 42, 0.35)',
                borderRadius: '50%'
              }}
            />
            <div className="absolute inset-0 pointer-events-none rounded-full ring-2 ring-white/90" />
          </div>
        </div>

        {/* Kontrol Zoom */}
        <div className="flex items-center gap-3 px-2">
          <button
            type="button"
            aria-label="Perkecil"
            onClick={() => handleZoomChange(Number((zoom - 0.2).toFixed(2)))}
            disabled={zoom <= MIN_ZOOM}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-35 cursor-pointer"
          >
            <MagnifyingGlassMinus size={16} />
          </button>

          <input
            type="range"
            min={MIN_ZOOM}
            max={MAX_ZOOM}
            step={0.05}
            value={zoom}
            aria-label="Perbesar foto"
            onChange={(e) => handleZoomChange(e.target.value)}
            className="flex-1 accent-[#C81E1E] cursor-pointer"
          />

          <button
            type="button"
            aria-label="Perbesar"
            onClick={() => handleZoomChange(Number((zoom + 0.2).toFixed(2)))}
            disabled={zoom >= MAX_ZOOM}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-35 cursor-pointer"
          >
            <MagnifyingGlassPlus size={16} />
          </button>
        </div>

        <p className="text-[11px] text-center text-[#6E6E73] dark:text-[#98989D]">
          Geser foto dengan mouse atau jari untuk mengatur posisi.
        </p>
      </div>
    </Modal>
  );
}
