import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle,
  Copy,
  DownloadSimple,
  Eye,
  FileDoc,
  Trash,
  UploadSimple,
  WarningCircle
} from '@phosphor-icons/react';
import { api } from '../../../lib/api/axios.js';
import { Modal } from '../../../components/ui/Modal.jsx';
import { Button } from '../../../components/ui/Button.jsx';
import { Badge } from '../../../components/ui/Badge.jsx';
import { useConfirm, useToast } from '../../../components/ui/FeedbackProvider.jsx';
import { DocxPreviewModal } from '../../inspections/components/DocxPreviewModal.jsx';

export function TemplateDocxUploadModal({ open, onClose, template, onUpdated }) {
  const toast = useToast();
  const confirm = useConfirm();
  const fileInputRef = useRef(null);

  const [selectedFile, setSelectedFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [placeholders, setPlaceholders] = useState([]);
  const [copiedKey, setCopiedKey] = useState('');
  const [localDetected, setLocalDetected] = useState(null);
  const [localFileName, setLocalFileName] = useState('');
  const [hasCustomDocx, setHasCustomDocx] = useState(false);

  const [docxPreview, setDocxPreview] = useState({
    open: false,
    blob: null,
    title: '',
    filename: ''
  });

  useEffect(() => {
    if (!open) return;
    setSelectedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    setHasCustomDocx(Boolean(template?.active_docx_file_id));
    setLocalFileName(template?.active_docx_file_name || '');
    const rawDet = template?.active_detected_placeholders;
    if (rawDet && typeof rawDet === 'object' && !Array.isArray(rawDet)) {
      setLocalDetected(rawDet);
    } else {
      setLocalDetected(null);
    }
  }, [open, template]);

  useEffect(() => {
    if (!open || placeholders.length > 0) return;
    api
      .get('/lhpp-templates/placeholders')
      .then((res) => setPlaceholders(res.data?.placeholders || []))
      .catch(() => {});
  }, [open, placeholders.length]);

  const groupedPlaceholders = useMemo(() => {
    const map = new Map();
    for (const p of placeholders) {
      if (!map.has(p.group)) map.set(p.group, []);
      map.get(p.group).push(p);
    }
    return Array.from(map.entries());
  }, [placeholders]);

  const handleCopy = async (key) => {
    const token = `{${key}}`;
    try {
      await navigator.clipboard.writeText(token);
      setCopiedKey(key);
      toast(`Placeholder ${token} disalin.`, 'success');
      setTimeout(() => setCopiedKey((prev) => (prev === key ? '' : prev)), 1500);
    } catch {
      toast(`Salin manual: ${token}`, 'info');
    }
  };

  const handleUpload = async () => {
    if (!template?.id || !selectedFile) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', selectedFile);
      const res = await api.post(`/lhpp-templates/${template.id}/upload-docx`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      const det = res.data?.detectedPlaceholders || null;
      setLocalDetected(det);
      setLocalFileName(res.data?.file?.originalName || selectedFile.name);
      setHasCustomDocx(true);
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      toast('Template Word (.docx) berhasil diunggah dan langsung aktif.', 'success');
      if (det?.unknown?.length) {
        toast(`${det.unknown.length} placeholder belum dikenali. Periksa daftar placeholder sebelum template digunakan.`, 'warning');
      }
      await onUpdated?.();
    } catch (err) {
      toast(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Gagal mengunggah template Word (.docx).',
        'error'
      );
    } finally {
      setUploading(false);
    }
  };

  const handleRemove = async () => {
    if (!template?.id) return;
    const ok = await confirm({
      title: 'Lepaskan Template Word Kustom?',
      message:
        'Template ini akan kembali menggunakan generator Word bawaan sistem sampai Anda mengunggah file .docx kustom yang baru.',
      confirmLabel: 'Ya, Lepaskan'
    });
    if (!ok) return;
    setRemoving(true);
    try {
      await api.delete(`/lhpp-templates/${template.id}/docx`);
      setHasCustomDocx(false);
      setLocalFileName('');
      setLocalDetected(null);
      toast('Template Word kustom berhasil dilepaskan.', 'success');
      await onUpdated?.();
    } catch (err) {
      toast(err.response?.data?.error?.message || 'Gagal melepaskan template Word.', 'error');
    } finally {
      setRemoving(false);
    }
  };

  const handleDownloadRaw = async () => {
    if (!template?.id) return;
    try {
      const res = await api.get(`/lhpp-templates/${template.id}/docx-download`, {
        responseType: 'blob'
      });
      const blob = new Blob([res.data], {
        type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = localFileName || `${template.code}.docx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      toast(err.response?.data?.error?.message || 'Gagal mengunduh file template mentah.', 'error');
    }
  };

  const handlePreviewFilled = async () => {
    if (!template?.id) return;
    setPreviewing(true);
    try {
      const res = await api.post(
        `/lhpp-templates/${template.id}/preview-docx`,
        {},
        { responseType: 'blob' }
      );
      const blob = new Blob([res.data], {
        type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      });
      setDocxPreview({
        open: true,
        blob,
        title: `Pratinjau Hasil Template: ${template.name}`,
        filename: `Preview-${template.code}.docx`
      });
    } catch (err) {
      toast(err.response?.data?.error?.message || 'Gagal membuat pratinjau dokumen Word.', 'error');
    } finally {
      setPreviewing(false);
    }
  };

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title={template ? `Template Word (.docx) — ${template.name}` : 'Template Word (.docx)'}
        size="xl"
        footer={
          <div className="flex w-full items-center justify-between gap-2">
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
              {template?.code} · {template?.active_version_code || 'v1.0.0'}
            </span>
            <Button variant="secondary" size="md" onClick={onClose}>
              Tutup
            </Button>
          </div>
        }
      >
        {template && (
          <div className="space-y-5 text-sm">
            {/* Status Template Saat Ini */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <FileDoc size={18} weight="bold" className="text-[#C81E1E] dark:text-red-400" />
                  <span className="font-bold text-slate-900 dark:text-white">
                    {hasCustomDocx ? 'Template Word Kustom Aktif' : 'Menggunakan Generator Bawaan'}
                  </span>
                  <Badge tone={hasCustomDocx ? 'success' : 'neutral'}>
                    {hasCustomDocx ? 'Word Kustom' : 'Bawaan Sistem'}
                  </Badge>
                </div>
                {hasCustomDocx ? (
                  <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                    Berkas aktif:{' '}
                    <span className="font-mono font-semibold text-slate-900 dark:text-white">
                      {localFileName || `${template.code}.docx`}
                    </span>
                  </p>
                ) : (
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Unggah file Word (`.docx`) resmi milik URD agar seluruh tabel BAB II–VII, kop, dan sketsa alat ini 100% mengikuti dokumen asli.
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  touchFriendly
                  icon={Eye}
                  loading={previewing}
                  onClick={handlePreviewFilled}
                >
                  Uji Pratinjau (.docx)
                </Button>
                {hasCustomDocx && (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      touchFriendly
                      icon={DownloadSimple}
                      onClick={handleDownloadRaw}
                    >
                      Unduh Mentah
                    </Button>
                    <Button
                      type="button"
                      variant="danger"
                      size="sm"
                      touchFriendly
                      icon={Trash}
                      loading={removing}
                      onClick={handleRemove}
                    >
                      Lepaskan
                    </Button>
                  </>
                )}
              </div>
            </div>

            {/* Form Unggah File .docx */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 space-y-3">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                  {hasCustomDocx ? 'Ganti File Template Word (.docx)' : 'Unggah File Template Word (.docx)'}
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Pilih file Microsoft Word (`.docx`) yang sudah diberi penanda placeholder seperti{' '}
                  <code className="font-mono text-[#C81E1E] dark:text-red-400">{'{pemilik}'}</code>,{' '}
                  <code className="font-mono text-[#C81E1E] dark:text-red-400">{'{ttd_inspector}'}</code>, dan{' '}
                  <code className="font-mono text-[#C81E1E] dark:text-red-400">{'{dokumentasi_foto}'}</code>.
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Gunakan <code>{'{item_no}'}</code> untuk identitas unit dan <code>{'{nomor_po}'}</code> untuk nomor dokumen Booking.
                  Untuk data teknis, tambahkan awalan <code>teknis_</code> pada kunci data,
                  misalnya <code>{'{teknis_tegangan_sistem}'}</code>. Nilai yang belum diisi akan kosong.
                  Letakkan placeholder foto dan tanda tangan di isi dokumen. Gunakan paragraf tersendiri untuk tabel foto.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                <input
                  ref={fileInputRef}
                  id="lhpp-template-docx-input"
                  type="file"
                  accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  aria-label="Pilih file template Microsoft Word .docx"
                  onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                  className="block w-full sm:flex-1 text-xs text-slate-700 dark:text-slate-300 file:mr-3 file:min-h-[40px] sm:file:min-h-[36px] file:rounded-lg file:border file:border-slate-200 dark:file:border-slate-700 file:bg-slate-50 dark:file:bg-slate-800 file:px-3.5 file:py-2 file:text-xs file:font-semibold file:text-slate-800 dark:file:text-slate-100 hover:file:bg-slate-100 cursor-pointer"
                />
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  touchFriendly
                  icon={UploadSimple}
                  disabled={!selectedFile || uploading}
                  loading={uploading}
                  onClick={handleUpload}
                >
                  {uploading ? 'Memindai & Mengunggah…' : 'Unggah Template (.docx)'}
                </Button>
              </div>

              {/* Hasil Deteksi Placeholder */}
              {localDetected && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <CheckCircle size={15} weight="fill" className="text-emerald-600 dark:text-emerald-400" />
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      Placeholder Terbaca ({(localDetected.recognized || []).length}):
                    </span>
                    {(localDetected.recognized || []).length > 0 ? (
                      localDetected.recognized.map((k) => (
                        <span
                          key={k}
                          className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                        >
                          {`{${k}}`}
                        </span>
                      ))
                    ) : (
                      <span className="text-slate-500 italic">Belum ada placeholder standar yang terdeteksi.</span>
                    )}
                  </div>
                  {(localDetected.unknown || []).length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <WarningCircle size={15} weight="fill" className="text-amber-600 dark:text-amber-400" />
                      <span className="font-semibold text-amber-800 dark:text-amber-300">
                        Tidak Dikenali ({localDetected.unknown.length}):
                      </span>
                      {localDetected.unknown.map((k) => (
                        <span
                          key={k}
                          className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800"
                        >
                          {`{${k}}`}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Panduan Placeholder Siap Salin */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 space-y-3">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                  Panduan Placeholder Resmi (Klik untuk Menyalin)
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Tempelkan kode berikut di dalam file Word (`.docx`) Anda agar terisi otomatis dari Booking, Form Lapangan Inspector, Tanda Tangan, dan Foto BAB VIII.
                </p>
              </div>
              <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
                {groupedPlaceholders.map(([group, items]) => (
                  <div key={group} className="space-y-1.5">
                    <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300">{group}</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {items.map((item) => {
                        const isCopied = copiedKey === item.key;
                        return (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => handleCopy(item.key)}
                            className="flex items-center justify-between gap-2 text-left px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 hover:border-[#C81E1E]/50 hover:bg-red-50/40 dark:hover:bg-red-950/20 transition-colors cursor-pointer"
                          >
                            <div className="min-w-0">
                              <div className="font-mono text-[11px] font-bold text-[#C81E1E] dark:text-red-400 truncate">
                                {`{${item.key}}`}
                              </div>
                              <div className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
                                {item.label}
                              </div>
                            </div>
                            <span className="shrink-0 text-slate-400">
                              {isCopied ? (
                                <Check size={14} weight="bold" className="text-emerald-600" />
                              ) : (
                                <Copy size={14} />
                              )}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>

      <DocxPreviewModal
        open={docxPreview.open}
        onClose={() => setDocxPreview({ open: false, blob: null, title: '', filename: '' })}
        title={docxPreview.title}
        blob={docxPreview.blob}
        filename={docxPreview.filename}
      />
    </>
  );
}
