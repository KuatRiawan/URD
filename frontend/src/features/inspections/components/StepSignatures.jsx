import { useState } from 'react';
import {
  CheckCircle,
  CircleNotch,
  FileDoc,
  GearSix,
  PenNib,
  Signature,
  WarningCircle
} from '@phosphor-icons/react';
import { Button } from '../../../components/ui/Button.jsx';

function formatSigTime(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

export function StepSignatures({
  user,
  inspection = {},
  inspectorSig,
  inspectorSigName,
  setInspectorSigName,
  inspectorSigTitle,
  setInspectorSigTitle,
  inspectorCanvasRef,
  onInspectorPointerDown,
  onInspectorPointerMove,
  onInspectorPointerUp,
  onClearInspectorCanvas,
  onConfirmSavedSignature,
  onSaveInspectorSignature,
  reSigningInspector,
  setReSigningInspector,
  savingInspector = false,
  sigErrorInspector = '',
  sigFeedbackInspector = '',
  isInspector,
  status,
  submitting,
  canSubmit,
  photosCount = 0,
  onDownloadDocx,
  downloadingDocx = false,
  onOpenLhppMenu
}) {
  const [showManualCanvas, setShowManualCanvas] = useState(false);
  const inspectorTime = formatSigTime(inspectorSig?.signed_at);
  const savedSigUrl = user?.signatureUrl || inspection?.inspector_saved_sig_url || null;
  const isDraft = status === 'DRAF';

  return (
    <div className="space-y-5">
      {/* BAGIAN III: TANDA TANGAN INSPECTOR */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4 shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-start sm:items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-100 dark:bg-red-950/60 text-[#C81E1E] dark:text-red-400 flex items-center justify-center font-bold text-base shrink-0">
              III
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <span>TANDA TANGAN INSPECTOR</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Mengambil tanda tangan tersimpan dari Pengaturan Profil untuk disematkan ke dokumen LHPP (.docx).
              </p>
            </div>
          </div>

          {inspectorSig ? (
            <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 inline-flex items-center gap-1 self-start sm:self-center shrink-0">
              <CheckCircle size={14} weight="fill" /> Terkonfirmasi
            </span>
          ) : (
            <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 self-start sm:self-center shrink-0">
              Perlu Konfirmasi TTD
            </span>
          )}
        </div>

        {/* 1. Sudah terkonfirmasi pada inspeksi ini */}
        {inspectorSig && !reSigningInspector ? (
          <div className="space-y-3 max-w-md">
            <div className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-emerald-950/20 text-center space-y-2">
              <div className="h-28 flex items-center justify-center bg-white dark:bg-slate-900 rounded-lg border border-dashed border-slate-200 dark:border-slate-700 p-2">
                <img
                  src={`/api/v1/dashboard/files/${inspectorSig.file_id}`}
                  alt="Tanda Tangan Inspector"
                  className="h-full max-h-24 object-contain mx-auto"
                />
              </div>
              <div className="text-sm font-bold text-slate-900 dark:text-white">
                {inspectorSig.signer_name}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {inspectorSig.signer_title || 'Ahli K3 Spesialis'}
              </div>
              {inspectorTime && (
                <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                  Dikonfirmasi: {inspectorTime}
                </div>
              )}
            </div>
            {isInspector && isDraft && (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setReSigningInspector(true);
                    setShowManualCanvas(false);
                  }}
                >
                  Ubah Tanda Tangan
                </Button>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4 max-w-lg">
            {/* Identitas Penandatangan */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Nama Inspector / Ahli K3 *
                </label>
                <input
                  type="text"
                  disabled={!isInspector || !isDraft}
                  value={inspectorSigName}
                  onChange={(e) => setInspectorSigName(e.target.value)}
                  placeholder="Nama lengkap Ahli K3..."
                  className="w-full min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs text-slate-900 dark:text-slate-100 font-medium"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Jabatan / Bidang K3
                </label>
                <input
                  type="text"
                  disabled={!isInspector || !isDraft}
                  value={inspectorSigTitle}
                  onChange={(e) => setInspectorSigTitle(e.target.value)}
                  placeholder="Ahli K3 Spesialis..."
                  className="w-full min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs text-slate-900 dark:text-slate-100 font-medium"
                />
              </div>
            </div>

            {/* 2. Tanda Tangan Tersimpan dari Profil */}
            {savedSigUrl && !showManualCanvas ? (
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                    <Signature size={15} className="text-[#C81E1E]" weight="bold" />
                    Pratinjau TTD Tersimpan dari Profil
                  </span>
                  <a
                    href="/app/settings?tab=signature"
                    className="text-[11px] font-semibold text-slate-500 hover:text-[#C81E1E] underline"
                  >
                    Ubah Tanda Tangan
                  </a>
                </div>
                <div className="h-28 flex items-center justify-center bg-white dark:bg-slate-900 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 p-2">
                  <img
                    src={savedSigUrl}
                    alt="Pratinjau Tanda Tangan Tersimpan"
                    className="h-full max-h-24 object-contain mx-auto"
                  />
                </div>
                {isInspector && isDraft && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowManualCanvas(true)}
                      className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 underline cursor-pointer"
                    >
                      Goreskan TTD Manual
                    </button>
                    <div className="flex items-center gap-2">
                      {reSigningInspector && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setReSigningInspector(false)}
                        >
                          Batal
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        icon={PenNib}
                        loading={savingInspector}
                        disabled={savingInspector || submitting}
                        onClick={onConfirmSavedSignature}
                      >
                        {savingInspector ? 'Menyimpan...' : 'Gunakan TTD Tersimpan'}
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            ) : !savedSigUrl && !showManualCanvas ? (
              <div className="p-4 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 space-y-3">
                <div className="flex items-start gap-2.5">
                  <WarningCircle size={20} className="text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" weight="bold" />
                  <div className="space-y-1 text-xs">
                    <p className="font-bold text-amber-950 dark:text-amber-100">
                      Tanda tangan tersimpan belum diatur di Pengaturan Profil.
                    </p>
                    <p className="text-amber-800 dark:text-amber-300">
                      Atur tanda tangan digital Anda sekali di Pengaturan Profil agar otomatis tersedia pada setiap inspeksi tanpa menggambar ulang.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href="/app/settings?tab=signature"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#C81E1E] text-white text-xs font-bold hover:bg-[#a61717] transition-colors"
                  >
                    <GearSix size={14} weight="bold" />
                    <span>Atur Tanda Tangan Digital</span>
                  </a>
                  {isInspector && isDraft && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setShowManualCanvas(true)}
                    >
                      Atau Goreskan Manual Sekarang
                    </Button>
                  )}
                </div>
              </div>
            ) : (
              /* 3. Kanvas Manual (hanya jika dipilih eksplisit) */
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Goreskan Tanda Tangan Manual:
                  </span>
                  {savedSigUrl && (
                    <button
                      type="button"
                      onClick={() => setShowManualCanvas(false)}
                      className="text-xs font-semibold text-[#C81E1E] hover:underline cursor-pointer"
                    >
                      Kembali ke TTD Tersimpan
                    </button>
                  )}
                </div>
                <div
                  style={{ touchAction: 'none' }}
                  className="rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-white overflow-hidden p-1 flex justify-center shadow-inner"
                >
                  <canvas
                    ref={inspectorCanvasRef}
                    width={340}
                    height={120}
                    onPointerDown={onInspectorPointerDown}
                    onPointerMove={onInspectorPointerMove}
                    onPointerUp={onInspectorPointerUp}
                    onPointerLeave={onInspectorPointerUp}
                    className="cursor-crosshair touch-none w-full max-w-[340px] h-[120px]"
                  />
                </div>
                {isInspector && isDraft && (
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <div className="flex items-center gap-1.5">
                      <Button type="button" variant="outline" size="sm" onClick={onClearInspectorCanvas}>
                        Bersihkan
                      </Button>
                      {reSigningInspector && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setReSigningInspector(false);
                            setShowManualCanvas(false);
                          }}
                        >
                          Batal
                        </Button>
                      )}
                    </div>
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      loading={savingInspector}
                      disabled={savingInspector || submitting}
                      onClick={onSaveInspectorSignature}
                    >
                      {savingInspector ? 'Menyimpan...' : 'Simpan TTD Inspector'}
                    </Button>
                  </div>
                )}
              </div>
            )}

            {sigErrorInspector && (
              <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs font-semibold">
                {sigErrorInspector}
              </div>
            )}
            {sigFeedbackInspector && (
              <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center gap-1.5">
                <CheckCircle size={14} weight="bold" />
                <span>{sigFeedbackInspector}</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* RINGKASAN KELENGKAPAN LAPANGAN & LANGKAH BERIKUTNYA */}
      {status === 'TERKIRIM' ? (
        <div className="p-4 sm:p-5 rounded-2xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 space-y-3">
          <div className="flex items-start gap-3">
            <CheckCircle size={22} weight="fill" className="text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <div className="space-y-1 text-xs">
              <h4 className="font-bold text-sm text-emerald-950 dark:text-emerald-100">
                Dokumentasi Lapangan Selesai — Draf LHPP Siap Diunduh
              </h4>
              <p className="text-emerald-800 dark:text-emerald-300 leading-relaxed">
                Langkah berikutnya di kantor: unduh dokumen LHPP (.docx) 8 bab lengkap, isi BAB II hingga BAB VII secara manual di Microsoft Word, lalu unggah dan ajukan ke Admin Kantor melalui menu <strong>LHPP</strong>.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {onDownloadDocx && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                icon={FileDoc}
                loading={downloadingDocx}
                disabled={downloadingDocx}
                onClick={() => onDownloadDocx()}
              >
                {downloadingDocx ? 'Menyiapkan Word...' : 'Unduh LHPP Word (.docx)'}
              </Button>
            )}
            {onOpenLhppMenu && (
              <Button type="button" variant="outline" size="sm" onClick={onOpenLhppMenu}>
                Buka Menu LHPP
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="font-extrabold text-xs uppercase tracking-wider text-slate-800 dark:text-slate-200">
              Ringkasan Kesiapan Dokumentasi Lapangan
            </span>
            <span
              className={`text-xs font-bold ${
                canSubmit ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
              }`}
            >
              {canSubmit ? 'Siap Diselesaikan' : 'Konfirmasi TTD Inspector'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <span className="text-[11px] text-slate-500 dark:text-slate-400 block">1. Data Umum (BAB I)</span>
              <span className="font-bold text-emerald-600 block mt-0.5">Terisi dari Booking</span>
            </div>
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <span className="text-[11px] text-slate-500 dark:text-slate-400 block">2. Dokumentasi (BAB VIII)</span>
              <span
                className={`font-bold block mt-0.5 ${
                  photosCount >= 1 ? 'text-emerald-600' : 'text-amber-600'
                }`}
              >
                {photosCount} Foto Terunggah
              </span>
            </div>
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <span className="text-[11px] text-slate-500 dark:text-slate-400 block">3. TTD Inspector</span>
              <span
                className={`font-bold block mt-0.5 ${
                  inspectorSig ? 'text-emerald-600' : 'text-rose-600'
                }`}
              >
                {inspectorSig ? 'Sudah Dikonfirmasi' : 'Belum Dikonfirmasi'}
              </span>
            </div>
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Catatan: BAB II sampai BAB VII (Data Teknis, Pemeriksaan Visual, Mesin Hidup, Pengujian, Kesimpulan, dan Syarat-Syarat) tidak perlu diisi di aplikasi dan akan disiapkan otomatis dalam dokumen Word (.docx) untuk dilengkapi di kantor.
          </p>
        </div>
      )}
    </div>
  );
}
