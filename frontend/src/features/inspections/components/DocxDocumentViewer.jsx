import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowsIn,
  CircleNotch,
  DownloadSimple,
  MagnifyingGlassMinus,
  MagnifyingGlassPlus,
  WarningCircle
} from '@phosphor-icons/react';

/**
 * Komponen Penampil Dokumen Microsoft Word (.docx) Langsung di Browser.
 * Merender berkas .docx asli (halaman, margin, tabel, heading, bab, dan foto)
 * menggunakan docx-preview dengan tata letak yang dibaca dari berkas Word.
 */
export function DocxDocumentViewer({
  docxBlob,
  onDownload,
  downloadLabel = 'Unduh Word (.docx)',
  downloadTitle = 'Unduh Dokumen LHPP Microsoft Word (.docx)',
  downloading = false
}) {
  const viewportRef = useRef(null);
  const hostRef = useRef(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [numPages, setNumPages] = useState(0);
  const [scale, setScale] = useState(1);
  const [naturalSize, setNaturalSize] = useState({ width: 794, height: 1123 });

  const calculateAutoFitScale = useCallback((contentWidth = 794) => {
    if (!viewportRef.current || !contentWidth) return 1;
    const availW = Math.max(240, viewportRef.current.clientWidth - (window.innerWidth < 640 ? 20 : 40));
    const fitted = availW / contentWidth;
    return Math.max(0.32, Math.min(1.25, Number(fitted.toFixed(2))));
  }, []);

  const syncNaturalDimensions = useCallback(() => {
    const host = hostRef.current;
    if (!host) return { width: 794, height: 1123, pages: 0 };
    const pages = Array.from(host.querySelectorAll('section.urd-docx'));
    const wrapper = host.querySelector('.urd-docx-wrapper') || host;
    const maxPageWidth = pages.reduce((max, el) => Math.max(max, el.offsetWidth || 0), 0);
    const totalPagesHeight = pages.reduce((sum, el) => sum + (el.offsetHeight || 0) + 18, 32);
    const width = Math.max(maxPageWidth || 794, wrapper.offsetWidth || 794);
    const height = Math.max(
      pages.length > 0 ? totalPagesHeight : 0,
      wrapper.scrollHeight || 0,
      host.scrollHeight || 0,
      600
    );
    return { width, height, pages: pages.length };
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function renderDocx() {
      const host = hostRef.current;
      if (!docxBlob || !host) {
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setError('');
        const { renderAsync } = await import('docx-preview');
        if (cancelled) return;
        const staging = document.createElement('div');
        await renderAsync(docxBlob, staging, staging, {
          className: 'urd-docx',
          inWrapper: true,
          ignoreWidth: false,
          ignoreHeight: false,
          ignoreFonts: false,
          breakPages: true,
          ignoreLastRenderedPageBreak: false,
          renderHeaders: true,
          renderFooters: true,
          renderFootnotes: true,
          renderEndnotes: true,
          useBase64URL: true,
          experimental: true
        });

        if (cancelled) return;
        host.replaceChildren(...staging.childNodes);

        // Tunggu 1 frame agar browser menghitung layout halaman & tabel DOCX
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        if (cancelled) return;

        const dims = syncNaturalDimensions();
        setNaturalSize({ width: dims.width, height: dims.height });
        setNumPages(dims.pages);
        setScale(calculateAutoFitScale(dims.width));
      } catch (err) {
        console.error('Gagal merender pratinjau DOCX:', err);
        if (!cancelled) {
          setError('Gagal menampilkan pratinjau dokumen Word (.docx). Anda tetap dapat mengunduh berkas langsung.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    renderDocx();
    return () => {
      cancelled = true;
    };
  }, [docxBlob, calculateAutoFitScale, syncNaturalDimensions]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || loading || error) return undefined;

    const refresh = () => {
      const dims = syncNaturalDimensions();
      if (dims.height > 0) {
        setNaturalSize((prev) =>
          Math.abs(prev.width - dims.width) > 2 || Math.abs(prev.height - dims.height) > 2
            ? { width: dims.width, height: dims.height }
            : prev
        );
      }
    };

    const rafId = requestAnimationFrame(refresh);
    let ro = null;
    if (typeof ResizeObserver === 'function') {
      ro = new ResizeObserver(refresh);
      ro.observe(host);
    }
    window.addEventListener('resize', refresh);
    return () => {
      cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener('resize', refresh);
    };
  }, [loading, error, numPages, syncNaturalDimensions]);

  const handleFitWidth = () => {
    const dims = syncNaturalDimensions();
    const safeWidth = Math.max(dims.width, naturalSize.width || 794);
    const safeHeight = Math.max(dims.height, naturalSize.height || 600);
    setNaturalSize({ width: safeWidth, height: safeHeight });
    setScale(calculateAutoFitScale(safeWidth));
    if (viewportRef.current) {
      viewportRef.current.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
    }
  };

  const handleZoomIn = () => setScale((s) => Math.min(2.0, Number((s + 0.12).toFixed(2))));
  const handleZoomOut = () => setScale((s) => Math.max(0.3, Number((s - 0.12).toFixed(2))));

  const scaledWidth = Math.ceil(naturalSize.width * scale);
  const scaledHeight = Math.ceil(naturalSize.height * scale);

  return (
    <div className="flex flex-col h-full w-full bg-slate-900 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 shadow-inner">
      {/* Toolbar Pratinjau Word */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 px-2.5 sm:px-4 py-2 bg-slate-800 border-b border-slate-700/80 text-white shrink-0 select-none">
        <div className="flex items-center gap-1.5 shrink-0">
          {numPages > 0 ? (
            <span className="px-2 py-0.5 rounded-full bg-slate-700 text-slate-200 text-[11px] font-mono font-bold whitespace-nowrap">
              {numPages} Hlm
            </span>
          ) : (
            <span className="text-[11px] text-slate-400">
              {loading ? 'Memuat Word...' : 'Pratinjau Word'}
            </span>
          )}
        </div>

        <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
          <button
            type="button"
            onClick={handleZoomOut}
            title="Perkecil Tampilan"
            aria-label="Perkecil"
            className="inline-flex items-center justify-center min-h-8 min-w-8 sm:min-h-9 sm:min-w-9 p-1 sm:p-1.5 rounded-md hover:bg-slate-700 active:bg-slate-600 text-slate-300 hover:text-white transition-colors cursor-pointer"
          >
            <MagnifyingGlassMinus size={15} weight="bold" />
          </button>

          <button
            type="button"
            onClick={() => (scale < 0.95 ? setScale(1.0) : handleFitWidth())}
            title={scale < 0.95 ? 'Tampilkan ukuran 100%' : 'Sesuaikan lebar layar'}
            className="inline-flex items-center justify-center min-h-8 min-w-8 sm:min-h-9 sm:min-w-9 px-1 py-0.5 text-[11px] font-mono font-bold rounded hover:bg-slate-700 text-slate-200 transition-colors cursor-pointer"
          >
            {Math.round(scale * 100)}%
          </button>

          <button
            type="button"
            onClick={handleZoomIn}
            title="Perbesar Tampilan"
            aria-label="Perbesar"
            className="inline-flex items-center justify-center min-h-8 min-w-8 sm:min-h-9 sm:min-w-9 p-1 sm:p-1.5 rounded-md hover:bg-slate-700 active:bg-slate-600 text-slate-300 hover:text-white transition-colors cursor-pointer"
          >
            <MagnifyingGlassPlus size={15} weight="bold" />
          </button>

          <button
            type="button"
            onClick={handleFitWidth}
            title="Sesuaikan Lebar Layar (Pas Layar)"
            aria-label="Pas Layar"
            className="ml-0.5 min-h-8 min-w-8 sm:min-h-9 sm:min-w-9 justify-center px-1.5 py-1 text-[11px] font-bold rounded-md bg-slate-700 hover:bg-slate-600 active:bg-slate-500 text-slate-200 hover:text-white transition-colors cursor-pointer inline-flex items-center gap-1"
          >
            <ArrowsIn size={13} weight="bold" />
            <span className="hidden sm:inline">Pas Layar</span>
          </button>
        </div>

        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {onDownload && (
            <button
              type="button"
              onClick={onDownload}
              disabled={downloading}
              title={downloadTitle}
              aria-label={downloadLabel}
              className="inline-flex items-center gap-1 min-h-9 px-2.5 py-1 sm:px-3 rounded-md bg-[#C81E1E] hover:bg-[#a61717] active:bg-[#8e1414] disabled:opacity-60 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer shrink-0"
            >
              {downloading ? (
                <CircleNotch size={14} weight="bold" className="animate-spin" />
              ) : (
                <DownloadSimple size={14} weight="bold" />
              )}
              <span>{downloading ? 'Mengunduh...' : downloadLabel}</span>
            </button>
          )}
        </div>
      </div>

      {/* Kontainer Render Halaman DOCX */}
      <div
        ref={viewportRef}
        className="flex-1 min-h-0 overflow-auto p-2.5 sm:p-5 overscroll-contain touch-auto [-webkit-overflow-scrolling:touch] bg-slate-800/80"
      >
        {loading && (
          <div className="flex flex-col items-center justify-center py-20 text-slate-300 gap-3">
            <CircleNotch size={32} className="animate-spin text-[#C81E1E]" />
            <div className="text-center">
              <p className="text-xs font-semibold text-slate-100">Memuat pratinjau dokumen Word (.docx)...</p>
              <p className="text-[11px] text-slate-400 mt-0.5">Menyiapkan seluruh halaman sesuai template resmi</p>
            </div>
          </div>
        )}

        {error && !loading && (
          <div className="flex flex-col items-center justify-center py-16 text-rose-300 gap-3 text-center px-4">
            <WarningCircle size={36} weight="bold" />
            <p className="text-xs font-semibold">{error}</p>
            {onDownload && (
              <button
                type="button"
                onClick={onDownload}
                className="mt-2 px-3 py-1.5 rounded-lg bg-[#C81E1E] text-white text-xs font-bold hover:bg-[#a61717] cursor-pointer"
              >
                {downloadLabel}
              </button>
            )}
          </div>
        )}

        <div
          className={error ? 'hidden' : loading ? 'mx-auto opacity-0 pointer-events-none' : 'mx-auto'}
          style={{ width: scaledWidth, height: scaledHeight }}
        >
          <div
            ref={hostRef}
            className="urd-docx-host text-slate-900"
            style={{
              width: naturalSize.width,
              transform: `scale(${scale})`,
              transformOrigin: 'top left'
            }}
          />
        </div>
      </div>

      {/* Isolasi ringan style wrapper docx-preview dari Tailwind preflight */}
      <style>{`
        .urd-docx-host .urd-docx-wrapper {
          background: transparent !important;
          padding: 0 !important;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 16px;
        }
        .urd-docx-host section.urd-docx {
          box-shadow: 0 10px 30px rgba(0, 0, 0, 0.35) !important;
          margin-bottom: 0 !important;
          background: #ffffff !important;
          color: #000000 !important;
        }
        .urd-docx-host table {
          border-collapse: collapse;
        }
      `}</style>
    </div>
  );
}
