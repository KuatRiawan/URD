import { useEffect, useRef, useState } from 'react';
import { Eraser, PenNib, WarningCircle } from '@phosphor-icons/react';
import { Badge } from '../../../components/ui/Badge.jsx';
import { Button } from '../../../components/ui/Button.jsx';
import { Modal } from '../../../components/ui/Modal.jsx';
import { formatBookingRef } from '../../../lib/utils/format.js';

const FIELD_CLASS =
  'w-full h-11 sm:h-9.5 px-3 text-xs rounded-xl border border-black/[0.10] dark:border-white/[0.12] bg-white dark:bg-[#1C1F2B] text-[#1D1D1F] dark:text-[#F5F5F7] focus:outline-hidden focus:border-[#C81E1E] transition-colors';

export function BatchPicSignatureModal({
  open,
  onClose,
  targets = [],
  initialSignerName = '',
  submitting = false,
  onSubmit
}) {
  const canvasRef = useRef(null);
  const isDrawingRef = useRef(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [signerName, setSignerName] = useState(initialSignerName);
  const [signerTitle, setSignerTitle] = useState('Perwakilan Klien');
  const [hasDrawn, setHasDrawn] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setSelectedIds(targets.map((t) => t.id));
    setSignerName(initialSignerName || '');
    setSignerTitle('Perwakilan Klien');
    setHasDrawn(false);
    setError('');
  }, [open, targets, initialSignerName]);

  const bookingLabel = formatBookingRef(targets[0]?.po_number, targets[0]?.order_no);

  const toggleTarget = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
    setError('');
  };

  const getCoordinates = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY
    };
  };

  const startDrawing = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      e.target.setPointerCapture?.(e.pointerId);
    } catch {
      // ignore
    }
    const ctx = canvas.getContext('2d');
    const { x, y } = getCoordinates(e);
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    isDrawingRef.current = true;
    setHasDrawn(true);
    setError('');
  };

  const draw = (e) => {
    if (!isDrawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const { x, y } = getCoordinates(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const stopDrawing = (e) => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    try {
      e.target.releasePointerCapture?.(e.pointerId);
    } catch {
      // ignore
    }
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (selectedIds.length === 0) {
      setError('Pilih minimal 1 unit BAP yang ditandatangani PIC.');
      return;
    }
    if (!signerName.trim()) {
      setError('Nama perwakilan klien / PIC penanda tangan wajib diisi.');
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas || !hasDrawn) {
      setError('Goreskan tanda tangan digital perwakilan klien pada kotak tanda tangan.');
      return;
    }
    setError('');
    const dataUrl = canvas.toDataURL('image/png');
    const ok = await onSubmit?.({
      bapIds: selectedIds,
      signerName: signerName.trim(),
      signerTitle: signerTitle.trim() || 'Perwakilan Klien',
      dataUrl
    });
    if (ok) {
      clearCanvas();
      onClose?.();
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Tanda Tangan PIC Massal"
      size="lg"
      fullScreenMobile={true}
      footer={
        <div className="flex w-full flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
            <strong className="text-slate-900 dark:text-white tabular-nums">{selectedIds.length}</strong> unit dipilih
          </span>
          <Button
            type="submit"
            form="batch-pic-sig-form"
            variant="primary"
            size="md"
            icon={PenNib}
            disabled={submitting || !hasDrawn || selectedIds.length === 0}
            loading={submitting}
            className="w-full sm:w-auto justify-center"
          >
            {`Simpan TTD PIC (${selectedIds.length} Unit)`}
          </Button>
        </div>
      }
    >
      <form id="batch-pic-sig-form" onSubmit={handleSubmit} className="space-y-4 text-xs">
        <div className="rounded-xl border border-black/[0.06] dark:border-white/[0.08] bg-[#F5F5F7]/70 dark:bg-white/[0.03] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-slate-500 dark:text-slate-400">Booking:</span>
            <span className="font-mono font-bold text-[#C81E1E] dark:text-rose-400 break-all">
              {bookingLabel}
            </span>
          </div>
          <Badge variant="neutral">1 Unit = 1 BAP</Badge>
        </div>

        {/* Daftar unit BAP */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-slate-800 dark:text-slate-200">
              Pilih Unit yang Disaksikan PIC ({selectedIds.length}/{targets.length})
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-compact-chip="true"
                onClick={() => setSelectedIds(targets.map((t) => t.id))}
                className="min-h-8 px-2.5 rounded-full border border-black/[0.08] dark:border-white/[0.10] bg-white dark:bg-white/[0.06] text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Pilih Semua
              </button>
              <button
                type="button"
                data-compact-chip="true"
                onClick={() => setSelectedIds([])}
                className="min-h-8 px-2.5 rounded-full border border-black/[0.08] dark:border-white/[0.10] bg-white dark:bg-white/[0.06] text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Hapus Pilihan
              </button>
            </div>
          </div>

          <div className="space-y-1.5 max-h-52 overflow-y-auto pr-0.5">
            {targets.map((b) => {
              const checked = selectedIds.includes(b.id);
              const signed = Boolean(b.client_signed_at || b.client_signature_file_id);
              return (
                <label
                  key={b.id}
                  className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer transition-colors ${
                    checked
                      ? 'border-[#C81E1E]/60 bg-rose-50/40 dark:bg-rose-950/20'
                      : 'border-black/[0.08] dark:border-white/[0.10] bg-white dark:bg-[#1C1F2B]'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleTarget(b.id)}
                    className="mt-0.5 rounded text-[#C81E1E] focus:ring-[#C81E1E] shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-slate-900 dark:text-white truncate">
                      {b.object_name}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                      {b.bap_no} · SN: {b.serial_number || '-'}
                    </div>
                  </div>
                  <Badge variant={signed ? 'success' : 'warning'} className="shrink-0">
                    {signed ? 'Sudah TTD' : 'Belum TTD'}
                  </Badge>
                </label>
              );
            })}
          </div>
        </div>

        {/* Nama PIC */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="batch-pic-name" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              Nama PIC Penanda Tangan *
            </label>
            <input
              id="batch-pic-name"
              type="text"
              required
              value={signerName}
              onChange={(e) => setSignerName(e.target.value)}
              placeholder="Nama lengkap PIC klien..."
              className={FIELD_CLASS}
            />
          </div>
          <div>
            <label htmlFor="batch-pic-title" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              Jabatan / Peran
            </label>
            <input
              id="batch-pic-title"
              type="text"
              value={signerTitle}
              onChange={(e) => setSignerTitle(e.target.value)}
              placeholder="Contoh: HSE Manager"
              className={FIELD_CLASS}
            />
          </div>
        </div>

        {/* Kanvas TTD */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              Goreskan Tanda Tangan PIC (Jari / Stylus):
            </span>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              icon={Eraser}
              data-compact-chip="true"
              className="whitespace-nowrap shrink-0"
              onClick={clearCanvas}
            >
              Hapus Coretan
            </Button>
          </div>
          <div className="relative border-2 border-dashed border-slate-300 dark:border-slate-600 rounded-xl overflow-hidden bg-white shadow-inner">
            <canvas
              ref={canvasRef}
              width={400}
              height={130}
              aria-label="Kanvas tanda tangan massal PIC perusahaan"
              onPointerDown={startDrawing}
              onPointerMove={draw}
              onPointerUp={stopDrawing}
              onPointerLeave={stopDrawing}
              className="w-full h-32 touch-none cursor-crosshair block bg-white"
            />
            {!hasDrawn && (
              <div className="absolute inset-0 pointer-events-none flex items-center justify-center text-xs text-slate-400">
                Tanda tangani di sini dengan jari atau stylus
              </div>
            )}
          </div>
        </div>

        {error && (
          <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
            <WarningCircle size={15} className="shrink-0" />
            <span>{error}</span>
          </p>
        )}
      </form>
    </Modal>
  );
}
