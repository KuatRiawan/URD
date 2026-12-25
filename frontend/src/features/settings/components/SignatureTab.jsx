import { useEffect, useRef, useState } from 'react';
import {
  ArrowClockwise,
  Eraser,
  PenNib,
  SealCheck,
  Signature,
  Sparkle,
  Trash,
  UploadSimple,
  WarningCircle
} from '@phosphor-icons/react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../../components/ui/Card.jsx';
import { Button } from '../../../components/ui/Button.jsx';
import { Badge } from '../../../components/ui/Badge.jsx';

function hasCanvasDrawing(canvas) {
  if (!canvas) return false;
  try {
    const ctx = canvas.getContext('2d');
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imgData.data;
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] > 20) return true;
    }
  } catch {
    return false;
  }
  return false;
}

/**
 * Filter cerdas pembersih latar belakang kertas putih pada foto tanda tangan.
 * Mengubah piksel putih/abu-abu kertas menjadi transparan (Alpha 0) dengan feathering halus pada tepi goresan tinta.
 */
async function processImageToTransparentPng(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);

        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const data = imgData.data;

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const brightness = (r * 299 + g * 587 + b * 114) / 1000;
          const isNearMonochrome = Math.abs(r - g) < 30 && Math.abs(g - b) < 30 && Math.abs(r - b) < 30;

          if (brightness > 218 && isNearMonochrome) {
            data[i + 3] = 0;
          } else if (brightness > 180 && isNearMonochrome) {
            const alphaFactor = (218 - brightness) / 38;
            data[i + 3] = Math.round(data[i + 3] * Math.max(0, Math.min(1, alphaFactor)));
          }
        }

        ctx.putImageData(imgData, 0, 0);
        canvas.toBlob((blob) => {
          if (blob) {
            const cleanFile = new File(
              [blob],
              file.name.replace(/\.[^.]+$/, '') + '-transparent.png',
              { type: 'image/png' }
            );
            resolve(cleanFile);
          } else {
            resolve(file);
          }
        }, 'image/png');
      };
      img.onerror = reject;
      img.src = e.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

const CHECKERBOARD_STYLE = {
  backgroundImage:
    'linear-gradient(45deg, #e2e8f0 25%, transparent 25%), linear-gradient(-45deg, #e2e8f0 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #e2e8f0 75%), linear-gradient(-45deg, transparent 75%, #e2e8f0 75%)',
  backgroundSize: '16px 16px',
  backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px'
};

export function SignatureTab({
  user,
  profileForm,
  onSaveSignature,
  onDeleteSignature,
  signatureLoading = false,
  embedded = false
}) {
  const sigFileInputRef = useRef(null);
  const canvasRef = useRef(null);
  const isDrawingRef = useRef(false);

  const [sigMode, setSigMode] = useState('draw'); // 'draw' | 'upload'
  const [hasDrawn, setHasDrawn] = useState(false);
  const [uploadedSigFile, setUploadedSigFile] = useState(null);
  const [uploadedSigPreview, setUploadedSigPreview] = useState(null);
  const [autoCleanBg, setAutoCleanBg] = useState(true);
  const [cleaningBg, setCleaningBg] = useState(false);
  const [saveSigError, setSaveSigError] = useState('');
  const [signerTitleInput, setSignerTitleInput] = useState(
    user?.signerTitle || profileForm?.signerTitle || ''
  );
  const [showEditSig, setShowEditSig] = useState(!user?.signatureUrl);
  const [userClickedEdit, setUserClickedEdit] = useState(false);
  const [savedImgError, setSavedImgError] = useState(false);
  const prevSigUrlRef = useRef(user?.signatureUrl || '');

  const currentSignatureUrl = user?.signatureUrl;
  const resolvedTitle = user?.signerTitle || profileForm?.signerTitle || '';
  const isSignatureReady = Boolean(currentSignatureUrl && resolvedTitle);
  const isSignatureNeedUpdate = Boolean(currentSignatureUrl && !resolvedTitle);
  const isSignatureEmpty = !currentSignatureUrl;

  useEffect(() => {
    const nextTitle = profileForm?.signerTitle ?? user?.signerTitle ?? '';
    if (nextTitle) {
      setSignerTitleInput(nextTitle);
    }
  }, [profileForm?.signerTitle, user?.signerTitle]);

  useEffect(() => {
    const prev = prevSigUrlRef.current;
    prevSigUrlRef.current = user?.signatureUrl || '';
    setSavedImgError(false);
    if (!user?.signatureUrl) {
      setShowEditSig(true);
      setUserClickedEdit(false);
    } else if (!prev && user?.signatureUrl && !userClickedEdit) {
      setShowEditSig(false);
    }
  }, [user?.signatureUrl, userClickedEdit]);

  useEffect(() => {
    return () => {
      if (uploadedSigPreview) {
        URL.revokeObjectURL(uploadedSigPreview);
      }
    };
  }, [uploadedSigPreview]);

  const handleSigFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const ALLOWED = new Set(['image/png', 'image/jpeg', 'image/webp']);
    if (!ALLOWED.has(file.type)) {
      setSaveSigError('Format tanda tangan harus PNG, JPG, atau WEBP.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setSaveSigError('Ukuran berkas tanda tangan maksimal 5 MB.');
      return;
    }

    setSaveSigError('');
    if (uploadedSigPreview) {
      URL.revokeObjectURL(uploadedSigPreview);
    }
    if (autoCleanBg) {
      try {
        setCleaningBg(true);
        const processedFile = await processImageToTransparentPng(file);
        setUploadedSigFile(processedFile);
        setUploadedSigPreview(URL.createObjectURL(processedFile));
      } catch (err) {
        console.warn('Gagal memproses transparansi otomatis:', err);
        setUploadedSigFile(file);
        setUploadedSigPreview(URL.createObjectURL(file));
      } finally {
        setCleaningBg(false);
      }
    } else {
      setUploadedSigFile(file);
      setUploadedSigPreview(URL.createObjectURL(file));
    }
  };

  const handlePointerDown = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      e.target.setPointerCapture?.(e.pointerId);
    } catch {
      // ignore
    }
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / (rect.width || 1);
    const scaleY = canvas.height / (rect.height || 1);
    const ctx = canvas.getContext('2d');
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo((e.clientX - rect.left) * scaleX, (e.clientY - rect.top) * scaleY);
    isDrawingRef.current = true;
    setHasDrawn(true);
  };

  const handlePointerMove = (e) => {
    if (!isDrawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / (rect.width || 1);
    const scaleY = canvas.height / (rect.height || 1);
    const ctx = canvas.getContext('2d');
    ctx.lineTo((e.clientX - rect.left) * scaleX, (e.clientY - rect.top) * scaleY);
    ctx.stroke();
  };

  const handlePointerUp = (e) => {
    if (isDrawingRef.current) {
      isDrawingRef.current = false;
      try {
        if (e.target.hasPointerCapture?.(e.pointerId)) {
          e.target.releasePointerCapture?.(e.pointerId);
        }
      } catch {
        // ignore
      }
      const canvas = canvasRef.current;
      if (canvas && hasCanvasDrawing(canvas)) {
        setHasDrawn(true);
      }
    }
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
    setSaveSigError('');
  };

  const handleSubmitSignature = async (e) => {
    e.preventDefault();
    setSaveSigError('');
    if (!onSaveSignature) return;

    const effectiveTitle = (embedded ? (profileForm?.signerTitle || user?.signerTitle || signerTitleInput) : signerTitleInput).trim();
    if (!effectiveTitle) {
      setSaveSigError(
        embedded
          ? 'Isi kolom Jabatan di atas terlebih dahulu sebelum menyimpan tanda tangan.'
          : 'Gelar atau spesialisasi penandatangan wajib diisi untuk pencantuman pada dokumen BAP & LHPP.'
      );
      return;
    }

    if (sigMode === 'draw') {
      const canvas = canvasRef.current;
      if (!canvas || !hasDrawn) {
        setSaveSigError('Silakan goreskan tanda tangan pada kanvas terlebih dahulu.');
        return;
      }
      const dataUrl = canvas.toDataURL('image/png');
      const ok = await onSaveSignature({
        dataUrl,
        signerTitle: effectiveTitle
      });
      if (ok) {
        setShowEditSig(false);
        clearCanvas();
      } else {
        setSaveSigError('Gagal menyimpan tanda tangan digital ke server.');
      }
    } else {
      if (!uploadedSigFile) {
        setSaveSigError('Silakan pilih berkas gambar tanda tangan terlebih dahulu.');
        return;
      }
      const ok = await onSaveSignature({
        file: uploadedSigFile,
        signerTitle: effectiveTitle
      });
      if (ok) {
        setShowEditSig(false);
        setUploadedSigFile(null);
        setUploadedSigPreview(null);
      } else {
        setSaveSigError('Gagal menyimpan berkas tanda tangan digital ke server.');
      }
    }
  };

  const contentBody = (
    <div className="space-y-3">
      {saveSigError && (
        <div className="flex items-center gap-2 p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 text-xs text-rose-700 dark:text-rose-400 font-medium">
          <WarningCircle size={15} className="shrink-0 text-[#C81E1E]" weight="bold" />
          <span>{saveSigError}</span>
        </div>
      )}

      {currentSignatureUrl && !showEditSig && (
        <div className="p-3.5 rounded-xl border border-black/[0.08] dark:border-white/[0.10] bg-[#F5F5F7]/60 dark:bg-white/[0.03] space-y-2.5">
          <div
            style={CHECKERBOARD_STYLE}
            className="h-24 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-white flex items-center justify-center p-2.5 overflow-hidden"
          >
            {savedImgError ? (
              <span className="text-xs text-rose-600 font-medium">
                Gambar tanda tangan gagal dimuat. Klik Ganti untuk mengunggah ulang.
              </span>
            ) : (
              <img
                src={currentSignatureUrl}
                alt="Tanda Tangan Tersimpan"
                onError={() => setSavedImgError(true)}
                className="max-h-20 max-w-full object-contain filter drop-shadow-xs"
              />
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-[11px] text-[#6E6E73] dark:text-[#98989D]">
              Otomatis disematkan pada dokumen BAP dan LHPP.
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setUserClickedEdit(true);
                  setShowEditSig(true);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-black/[0.10] dark:border-white/[0.12] bg-white dark:bg-[#1C1F2B] text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-slate-50 dark:hover:bg-white/[0.06] cursor-pointer transition-colors"
              >
                <ArrowClockwise size={13} weight="bold" aria-hidden="true" />
                Ganti
              </button>
              {onDeleteSignature && (
                <button
                  type="button"
                  onClick={onDeleteSignature}
                  disabled={signatureLoading}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer transition-colors disabled:opacity-50"
                >
                  <Trash size={13} weight="bold" aria-hidden="true" />
                  Hapus
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {showEditSig && (
        <form onSubmit={handleSubmitSignature} className="space-y-3 pt-1">
          {!embedded && (
            <div>
              <label
                htmlFor="signerTitleInput"
                className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
              >
                Gelar / Spesialisasi Penandatangan Standar *
              </label>
              <input
                id="signerTitleInput"
                type="text"
                required
                value={signerTitleInput}
                onChange={(e) => setSignerTitleInput(e.target.value)}
                placeholder="Contoh: Ahli K3 Spesialis Pesawat Angkat dan Angkut"
                className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>
          )}

          <div>
            <div className="flex border-b border-slate-200 dark:border-slate-700 mb-2.5">
              <button
                type="button"
                onClick={() => setSigMode('draw')}
                className={`pb-2 px-3 text-xs font-semibold border-b-2 flex items-center gap-1.5 cursor-pointer ${
                  sigMode === 'draw'
                    ? 'border-[#C81E1E] text-[#C81E1E]'
                    : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400'
                }`}
              >
                <PenNib size={14} weight="bold" />
                Gores di Layar
              </button>
              <button
                type="button"
                onClick={() => setSigMode('upload')}
                className={`pb-2 px-3 text-xs font-semibold border-b-2 flex items-center gap-1.5 cursor-pointer ${
                  sigMode === 'upload'
                    ? 'border-[#C81E1E] text-[#C81E1E]'
                    : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400'
                }`}
              >
                <UploadSimple size={14} weight="bold" />
                Unggah Gambar
              </button>
            </div>

            {sigMode === 'draw' ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[#6E6E73] dark:text-[#98989D]">
                    Goreskan tanda tangan pada kotak berikut:
                  </span>
                  <button
                    type="button"
                    onClick={clearCanvas}
                    className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-400 hover:text-[#C81E1E] cursor-pointer font-semibold"
                  >
                    <Eraser size={13} weight="bold" />
                    Bersihkan
                  </button>
                </div>

                <div
                  style={{ touchAction: 'none' }}
                  className="rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-white overflow-hidden p-1 flex justify-center relative"
                >
                  <canvas
                    ref={canvasRef}
                    width={440}
                    height={130}
                    onPointerDown={handlePointerDown}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    onPointerLeave={handlePointerUp}
                    onPointerCancel={handlePointerUp}
                    className="cursor-crosshair touch-none w-full max-w-[440px] h-[130px]"
                  />
                  {!hasDrawn && (
                    <div className="absolute inset-0 pointer-events-none flex items-center justify-center text-xs text-slate-400">
                      Tanda tangani di sini dengan jari, stylus, atau mouse
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                <label className="flex items-center gap-2 p-2.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900/40 text-xs text-amber-900 dark:text-amber-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={autoCleanBg}
                    onChange={(e) => setAutoCleanBg(e.target.checked)}
                    className="rounded border-amber-300 text-[#C81E1E] focus:ring-[#C81E1E]"
                  />
                  <div className="flex items-center gap-1.5 font-semibold">
                    <Sparkle size={14} className="text-amber-600 dark:text-amber-400" weight="fill" />
                    <span>Hapus latar kertas putih otomatis</span>
                  </div>
                </label>

                <div className="p-3.5 border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-xl bg-slate-50 dark:bg-slate-800/40 text-center space-y-2">
                  {cleaningBg ? (
                    <div className="py-4 text-center text-xs text-slate-500">
                      Memproses transparansi tanda tangan...
                    </div>
                  ) : uploadedSigPreview ? (
                    <div className="space-y-1.5">
                      <div
                        style={CHECKERBOARD_STYLE}
                        className="h-24 flex items-center justify-center rounded-lg bg-white p-2 border border-slate-200 dark:border-slate-700 overflow-hidden"
                      >
                        <img
                          src={uploadedSigPreview}
                          alt="Pratinjau Berkas"
                          className="max-h-20 max-w-full object-contain mx-auto"
                        />
                      </div>
                      <p className="text-xs text-emerald-600 font-semibold">
                        Berkas siap: {uploadedSigFile?.name}
                      </p>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
                      Pilih foto tanda tangan di kertas putih atau PNG transparan
                    </p>
                  )}

                  <button
                    type="button"
                    onClick={() => sigFileInputRef.current?.click()}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    {uploadedSigFile ? 'Pilih Berkas Lain' : 'Pilih Berkas'}
                  </button>
                  <input
                    type="file"
                    ref={sigFileInputRef}
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleSigFileChange}
                    className="hidden"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2">
            {currentSignatureUrl && (
              <button
                type="button"
                onClick={() => setShowEditSig(false)}
                disabled={signatureLoading}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Batal
              </button>
            )}
            <Button
              type="submit"
              variant="secondary"
              size="sm"
              loading={signatureLoading}
              icon={PenNib}
            >
              Simpan Tanda Tangan
            </Button>
          </div>
        </form>
      )}
    </div>
  );

  if (embedded) {
    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
            Tanda Tangan Digital
          </span>
          {isSignatureReady && (
            <Badge variant="success" className="gap-1 py-0.5 px-2 text-[10px]">
              <SealCheck size={12} weight="fill" />
              <span>Tersimpan</span>
            </Badge>
          )}
          {isSignatureNeedUpdate && (
            <Badge variant="warning" className="gap-1 py-0.5 px-2 text-[10px]">
              <WarningCircle size={12} weight="fill" />
              <span>Jabatan belum diisi</span>
            </Badge>
          )}
          {isSignatureEmpty && (
            <Badge variant="neutral" className="gap-1 py-0.5 px-2 text-[10px]">
              <span>Belum tersedia</span>
            </Badge>
          )}
        </div>
        {contentBody}
      </div>
    );
  }

  return (
    <div>
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-[#C81E1E]">
                <Signature size={20} weight="bold" />
              </div>
              <div>
                <CardTitle>Tanda Tangan Digital</CardTitle>
                <CardDescription>
                  Disematkan otomatis pada dokumen BAP dan LHPP.
                </CardDescription>
              </div>
            </div>

            <div>
              {isSignatureReady && (
                <Badge variant="success" className="gap-1 py-1 px-2.5">
                  <SealCheck size={14} weight="fill" />
                  <span>Tersimpan &amp; Siap Digunakan</span>
                </Badge>
              )}
              {isSignatureNeedUpdate && (
                <Badge variant="warning" className="gap-1 py-1 px-2.5">
                  <WarningCircle size={14} weight="fill" />
                  <span>Perlu Diperbarui (Gelar Belum Diisi)</span>
                </Badge>
              )}
              {isSignatureEmpty && (
                <Badge variant="neutral" className="gap-1 py-1 px-2.5">
                  <WarningCircle size={14} weight="bold" />
                  <span>Belum Tersedia</span>
                </Badge>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent>{contentBody}</CardContent>
      </Card>
    </div>
  );
}
