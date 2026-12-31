import { useRef, useState } from 'react';
import {
  CaretDown,
  CheckCircle,
  Clock,
  Eraser,
  Eye,
  FileDoc,
  FilePdf,
  IdentificationBadge,
  Info,
  LockKey,
  LockKeyOpen,
  PencilSimple,
  PenNib,
  SealCheck,
  ShareNetwork,
  User,
  WarningCircle,
  Wrench
} from '@phosphor-icons/react';
import { LoadingState } from '../../../components/feedback/StateViews.jsx';
import { Badge } from '../../../components/ui/Badge.jsx';
import { Button } from '../../../components/ui/Button.jsx';
import { ActionMenu } from '../../../components/ui/ActionMenu.jsx';
import { Modal } from '../../../components/ui/Modal.jsx';
import { BAP_STATUS_LABELS, formatBookingRef, formatDateTime } from '../../../lib/utils/format.js';

const FIELD_CLASS =
  'w-full h-11 sm:h-9.5 px-3 text-xs rounded-xl border border-black/[0.10] dark:border-white/[0.12] bg-white dark:bg-[#1C1F2B] text-[#1D1D1F] dark:text-[#F5F5F7] focus:outline-hidden focus:border-[#C81E1E] transition-colors';

function formatBapDateOnly(value) {
  if (!value) return '-';
  const m = String(value).trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return String(value);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const monthLabel = months[Number(m[2]) - 1] || m[2];
  return `${Number(m[3])} ${monthLabel} ${m[1]}`;
}
const TEXTAREA_CLASS =
  'w-full px-3 py-2.5 text-xs sm:text-sm rounded-xl border border-black/[0.10] dark:border-white/[0.12] bg-white dark:bg-[#1C1F2B] text-[#1D1D1F] dark:text-[#F5F5F7] focus:outline-hidden focus:border-[#C81E1E] transition-colors';
const SECTION_CARD =
  'rounded-2xl border border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-[#151821] p-4 sm:p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]';

export function BapDetailModal({
  user,
  selectedBap,
  onClose,
  detailLoading,
  canManage,
  canSignPic,
  canDistribute,
  canFinalize,
  bapEditForm,
  setBapEditForm,
  toggleScopeItem,
  scopeCatalog = [],
  handleSaveDraft,
  sigForm,
  setSigForm,
  handleSaveSignature,
  handleFinalizeBap,
  reopenReason,
  setReopenReason,
  handleReopenBap,
  handlePreviewPdf,
  handleDownloadPdf,
  handleDownloadDocx,
  handleDownloadBatchPoPdf,
  onShareBap,
  siblingDraftBaps = [],
  submitting,
  navigate
}) {
  const canvasRef = useRef(null);
  const picNameRef = useRef(null);
  const [hasDrawn, setHasDrawn] = useState(false);
  const [sigError, setSigError] = useState('');
  const [isEditingInfo, setIsEditingInfo] = useState(false);
  const [isReSigningPic, setIsReSigningPic] = useState(false);
  const [failedSigUrl, setFailedSigUrl] = useState('');
  const [applyToSiblings, setApplyToSiblings] = useState(false);
  const [selectedSiblingIds, setSelectedSiblingIds] = useState([]);
  const isDrawingRef = useRef(false);

  const toggleApplyToSiblings = (checked) => {
    setApplyToSiblings(checked);
    if (checked) {
      const unsignedIds = siblingDraftBaps
        .filter((item) => !item.client_signed_at && !item.client_signature_file_id)
        .map((item) => item.id);
      setSelectedSiblingIds(unsignedIds.length > 0 ? unsignedIds : siblingDraftBaps.map((item) => item.id));
    } else {
      setSelectedSiblingIds([]);
    }
  };

  const toggleSiblingId = (siblingId) => {
    setSelectedSiblingIds((prev) =>
      prev.includes(siblingId) ? prev.filter((id) => id !== siblingId) : [...prev, siblingId]
    );
  };

  const handleTriggerPreview = async () => {
    if (!selectedBap) return;
    if (isEditable && handleSaveDraft && bapEditForm) {
      const saved = await handleSaveDraft(null, bapEditForm);
      if (saved === false) return;
    }
    handlePreviewPdf(selectedBap.id, bapEditForm?.bap_no || selectedBap.bap_no);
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
    setSigError('');
  };

  const onSubmitPicSignature = async (e) => {
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas || !hasDrawn) {
      setSigError('Goreskan tanda tangan digital perwakilan klien pada kotak tanda tangan.');
      return;
    }
    if (!sigForm?.signerName?.trim()) {
      setSigError('Nama perwakilan klien / PIC penanda tangan wajib diisi.');
      return;
    }
    setSigError('');
    const dataUrl = canvas.toDataURL('image/png');
    const extraIds = applyToSiblings ? selectedSiblingIds : [];
    const saved = await handleSaveSignature(e, dataUrl, extraIds);
    if (saved) {
      clearCanvas();
      setIsReSigningPic(false);
      setApplyToSiblings(false);
      setSelectedSiblingIds([]);
    }
  };

  if (!selectedBap) return null;

  const isEditable = ['DRAF', 'REVISI'].includes(selectedBap.status) && (canManage || canFinalize);
  const effectiveCanSignPic =
    typeof canSignPic === 'boolean'
      ? canSignPic
      : user
        ? ['AHLI_K3', 'INSPECTOR'].includes(user.role)
        : Boolean(canManage);
  const form = bapEditForm || {};

  const handleFieldChange = (key, value) => {
    if (setBapEditForm) {
      setBapEditForm((prev) => ({
        ...(prev || {}),
        [key]: value
      }));
    }
  };

  const equipmentTitle = String(
    form.object_name ||
    selectedBap.equipment_subtype_name ||
    selectedBap.equipment_type_name ||
    selectedBap.object_name ||
    'UNIT ALAT K3'
  ).toUpperCase();

  const isPicSigned = Boolean(
    selectedBap.client_signed_at || selectedBap.client_signature_file_id || selectedBap.client_sig_file_id
  );
  const isInspectorSigned = Boolean(
    selectedBap.inspector_signed_at ||
      selectedBap.inspector_signature_file_id ||
      selectedBap.inspector_sig_file_id ||
      selectedBap.inspector_saved_sig_file_id
  );
  const hasConclusion =
    (form.is_compliant !== null && form.is_compliant !== undefined) ||
    Boolean(selectedBap.conclusion) ||
    (selectedBap.is_compliant !== null && selectedBap.is_compliant !== undefined);
  const readyToFinalize = isPicSigned && isInspectorSigned && hasConclusion;

  return (
    <Modal
      isOpen={Boolean(selectedBap)}
      onClose={onClose}
      title={`BAP · ${form.bap_no || selectedBap.bap_no}`}
      size="xl"
      fullScreenMobile={true}
      footer={
        ['DRAF', 'REVISI'].includes(selectedBap.status) && canFinalize ? (
          <div className="flex w-full flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="min-w-0">
              <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Status: <span className="font-semibold text-slate-800 dark:text-slate-200">{BAP_STATUS_LABELS[selectedBap.status] || 'Status belum tersedia'}</span> · Versi #{selectedBap.version || 1}
              </div>
              {!readyToFinalize && (
                <p className="text-[11px] text-amber-700 dark:text-amber-400 mt-0.5 leading-snug">
                  {!isPicSigned || !isInspectorSigned
                    ? 'Lengkapi TTD Inspector & PIC untuk finalisasi.'
                    : 'Tetapkan hasil riksa uji & simpan perubahan terlebih dahulu.'}
                </p>
              )}
            </div>
            <Button
              type="button"
              variant="primary"
              size="md"
              icon={LockKey}
              disabled={submitting || !readyToFinalize}
              loading={submitting}
              onClick={handleFinalizeBap}
              className="w-full sm:w-auto justify-center shrink-0"
            >
              Finalisasi &amp; Kunci BAP
            </Button>
          </div>
        ) : (
          <div className="flex w-full items-center justify-between gap-3">
            <div className="text-xs text-slate-500 dark:text-slate-400 min-w-0 truncate">
              Status: <span className="font-semibold text-slate-800 dark:text-slate-200">{BAP_STATUS_LABELS[selectedBap.status] || 'Status belum tersedia'}</span> · Versi #{selectedBap.version || 1}
            </div>
          </div>
        )
      }
    >
      {detailLoading ? (
        <LoadingState message="Memuat lembar Berita Acara Riksa Uji..." />
      ) : (
        <div className="space-y-4 sm:space-y-5">
          {/* PANDUAN LANGKAH BERIKUTNYA & AKSI CEPAT BAP */}
          <div
            className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              selectedBap.status === 'FINAL'
                ? 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/25'
                : readyToFinalize
                  ? 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/60 dark:bg-emerald-950/20'
                  : 'border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/20'
            }`}
          >
            <div className="text-xs leading-relaxed min-w-0">
              <p className="font-bold text-slate-900 dark:text-slate-100">
                {selectedBap.status === 'FINAL'
                  ? 'BAP Sudah Final'
                  : readyToFinalize
                    ? 'Siap Difinalisasi'
                    : isPicSigned && isInspectorSigned && !hasConclusion
                      ? 'Menunggu Hasil Riksa Uji (Kesimpulan)'
                      : !isInspectorSigned
                        ? 'Menunggu Tanda Tangan Inspector'
                        : 'Menunggu Tanda Tangan PIC Perusahaan'}
              </p>
              <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                {selectedBap.status === 'FINAL'
                  ? canFinalize || canManage
                    ? 'Dokumen BAP terkunci. Untuk mengubah tanggal atau catatan, buka kembali lewat Revisi BAP di bawah.'
                    : 'Dokumen BAP sudah terkunci dan siap diunduh atau didistribusikan.'
                  : readyToFinalize
                    ? canFinalize
                      ? 'Klik Finalisasi & Kunci BAP di bagian bawah untuk mengunci dokumen.'
                      : 'TTD Inspector & PIC sudah masuk.'
                    : isPicSigned && isInspectorSigned && !hasConclusion
                      ? 'Tetapkan hasil riksa uji & simpan perubahan sebelum finalisasi.'
                      : !isInspectorSigned
                        ? 'Inspector perlu menyimpan tanda tangan digital di menu Pengaturan Akun terlebih dahulu.'
                        : 'Setelah data pemeriksaan lengkap, tanda tangan PIC akan memfinalisasi BAP.'}
              </p>
            </div>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto shrink-0">
              {!isInspectorSigned && isEditable && navigate && (
                <Button
                  type="button"
                  variant="outline"
                  size="md"
                  className="w-full sm:w-auto"
                  onClick={() => {
                    onClose?.();
                    navigate('/app/settings?tab=signature');
                  }}
                >
                  Atur TTD Profil
                </Button>
              )}
              {selectedBap.status === 'FINAL' && canDistribute && navigate && selectedBap.object_id && (
                <Button type="button" size="md" className="w-full sm:w-auto" onClick={() => {
                  onClose?.();
                  navigate(`/app/distributions?objectId=${encodeURIComponent(selectedBap.object_id)}`);
                }}>
                  Buka Distribusi
                </Button>
              )}
              {isEditable && effectiveCanSignPic && isInspectorSigned && !isPicSigned && (
                <Button type="button" size="md" className="w-full sm:w-auto" onClick={() => picNameRef.current?.focus()}>
                  Isi Tanda Tangan PIC
                </Button>
              )}
              {selectedBap.status === 'FINAL' && navigate && (selectedBap.lhpp_id || selectedBap.inspection_id) && (
                <Button
                  type="button"
                  variant="outline"
                  size="md"
                  className="w-full sm:w-auto"
                  onClick={() => {
                    onClose?.();
                    navigate(selectedBap.lhpp_id
                      ? `/app/lhpp?lhppId=${encodeURIComponent(selectedBap.lhpp_id)}`
                      : `/app/dashboard?inspectionId=${encodeURIComponent(selectedBap.inspection_id)}`);
                  }}
                >
                  {selectedBap.lhpp_id ? 'Buka LHPP Unit Ini' : 'Buka Pemeriksaan'}
                </Button>
              )}
            </div>
          </div>

          {/* AREA 1 & 2: IDENTITAS ALAT & INFORMASI DOKUMEN BAP */}
          <div className={`${SECTION_CARD} space-y-4`}>
            <div className="flex flex-wrap items-start justify-between gap-2.5">
              <div className="space-y-1.5 min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge variant={selectedBap.status === 'FINAL' ? 'success' : selectedBap.status === 'REVISI' ? 'warning' : 'neutral'}>
                    {BAP_STATUS_LABELS[selectedBap.status] || 'Status belum tersedia'}
                  </Badge>
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-[#F5F5F7] dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 border border-black/[0.06] dark:border-white/[0.08]">
                    1 Unit = 1 BAP
                  </span>
                  {selectedBap.category_code && (
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      {selectedBap.category_code}
                    </span>
                  )}
                </div>
                <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 tracking-tight leading-snug break-words">
                  {equipmentTitle}
                </h3>
                <p className="text-xs font-mono font-semibold text-slate-600 dark:text-slate-400 break-all">
                  {form.bap_no || selectedBap.bap_no}
                </p>
              </div>
              {isEditable && (
                <Button
                  type="button"
                  variant={isEditingInfo ? 'secondary' : 'outline'}
                  size="sm"
                  icon={isEditingInfo ? CheckCircle : PencilSimple}
                  onClick={() => setIsEditingInfo(!isEditingInfo)}
                  className="shrink-0 whitespace-nowrap"
                >
                  {isEditingInfo ? 'Tutup Editor' : 'Edit Informasi'}
                </Button>
              )}
            </div>

            {isEditingInfo ? (
              /* FORM EDIT INFORMASI DOKUMEN BAP */
              <div className="space-y-3.5 p-3.5 sm:p-4 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-rose-50/25 dark:bg-rose-950/20">
                <div className="text-[11px] text-rose-800 dark:text-rose-300 font-medium">
                  Perubahan data di bawah disimpan khusus pada dokumen BAP ini (snapshot dokumen) tanpa mengubah master Booking atau data peralatan klien lainnya.
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">
                      Nama / Jenis Objek Alat *
                    </label>
                    <input
                      type="text"
                      value={form.object_name || ''}
                      onChange={(e) => handleFieldChange('object_name', e.target.value)}
                      className={FIELD_CLASS}
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">
                      Nama Perusahaan / Klien *
                    </label>
                    <input
                      type="text"
                      value={form.client_name || ''}
                      onChange={(e) => handleFieldChange('client_name', e.target.value)}
                      className={FIELD_CLASS}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">
                      Alamat Perusahaan *
                    </label>
                    <input
                      type="text"
                      value={form.client_address || ''}
                      onChange={(e) => handleFieldChange('client_address', e.target.value)}
                      className={FIELD_CLASS}
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">
                      Pabrik Pembuat / Merek
                    </label>
                    <input
                      type="text"
                      value={form.manufacturer || form.brand || ''}
                      onChange={(e) => {
                        handleFieldChange('manufacturer', e.target.value);
                        handleFieldChange('brand', e.target.value);
                      }}
                      className={FIELD_CLASS}
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">
                      Tahun Pembuatan
                    </label>
                    <input
                      type="text"
                      value={form.manufacture_year || ''}
                      onChange={(e) => handleFieldChange('manufacture_year', e.target.value)}
                      className={FIELD_CLASS}
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">
                      Nomor Seri *
                    </label>
                    <input
                      type="text"
                      value={form.serial_number || ''}
                      onChange={(e) => handleFieldChange('serial_number', e.target.value)}
                      className={`${FIELD_CLASS} font-mono`}
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">
                      Kapasitas Beban / Kerja
                    </label>
                    <input
                      type="text"
                      value={form.capacity || ''}
                      onChange={(e) => handleFieldChange('capacity', e.target.value)}
                      className={FIELD_CLASS}
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">
                      Lokasi Pemeriksaan Unit
                    </label>
                    <input
                      type="text"
                      value={form.install_location || ''}
                      onChange={(e) => handleFieldChange('install_location', e.target.value)}
                      className={FIELD_CLASS}
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">
                      Nomor Dokumen BAP *
                    </label>
                    <input
                      type="text"
                      value={form.bap_no || ''}
                      onChange={(e) => handleFieldChange('bap_no', e.target.value)}
                      className={`${FIELD_CLASS} font-mono font-bold`}
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">
                      Tanggal BAP *
                    </label>
                    <input
                      type="date"
                      value={form.inspection_date || ''}
                      onChange={(e) => handleFieldChange('inspection_date', e.target.value)}
                      className={FIELD_CLASS}
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">
                      Nama PIC Perwakilan Klien (Otomatis dari Booking, dapat diedit)
                    </label>
                    <input
                      type="text"
                      value={form.contact_name || ''}
                      onChange={(e) => handleFieldChange('contact_name', e.target.value)}
                      placeholder="Nama lengkap PIC / perwakilan klien..."
                      className={`${FIELD_CLASS} font-medium`}
                    />
                  </div>
                </div>
              </div>
            ) : (
              /* READOUT INFORMASI UNIT & PERUSAHAAN */
              <div className="rounded-xl border border-black/[0.06] dark:border-white/[0.08] bg-[#F5F5F7]/60 dark:bg-white/[0.03] p-3.5 sm:p-4 text-xs divide-y divide-black/[0.06] dark:divide-white/[0.08]">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pb-3">
                  <div className="min-w-0">
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block mb-0.5">
                      Objek Alat yang Diperiksa
                    </span>
                    <span className="font-bold text-slate-900 dark:text-slate-100 text-sm break-words">
                      {form.object_name || selectedBap.object_name}
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-0.5">
                      {selectedBap.category_code} · {selectedBap.category_name}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block mb-0.5">
                      Nama Perusahaan / Klien
                    </span>
                    <span className="font-bold text-slate-900 dark:text-slate-100 text-sm break-words">
                      {form.client_name || selectedBap.client_name}
                    </span>
                    <span className="text-[11px] text-slate-600 dark:text-slate-400 block mt-0.5 break-words">
                      {form.client_address || selectedBap.client_address || selectedBap.location_address || '-'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 py-3">
                  <div className="min-w-0">
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block mb-0.5">
                      Pabrik Pembuat &amp; Tahun
                    </span>
                    <span className="font-medium text-slate-800 dark:text-slate-200 break-words">
                      {form.manufacturer || form.brand || selectedBap.manufacturer || selectedBap.brand || '-'} ({form.manufacture_year || selectedBap.manufacture_year || '-'})
                    </span>
                  </div>
                  <div className="min-w-0">
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block mb-0.5">
                      Nomor Seri &amp; Kapasitas
                    </span>
                    <span className="font-mono font-bold text-slate-900 dark:text-slate-100 break-all block">
                      {form.serial_number || selectedBap.serial_number || '-'}
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-0.5">
                      Kapasitas: {form.capacity || selectedBap.capacity || '-'}
                    </span>
                  </div>
                  <div className="col-span-2 sm:col-span-1 min-w-0">
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block mb-0.5">
                      Lokasi Pemeriksaan &amp; Booking
                    </span>
                    <span className="font-medium text-slate-800 dark:text-slate-200 break-words block">
                      {form.install_location || selectedBap.install_location || selectedBap.location_name || '-'}
                    </span>
                    <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 block mt-0.5 break-all">
                      Booking: {formatBookingRef(selectedBap.po_number, selectedBap.order_no)}
                    </span>
                  </div>
                </div>

                <div className="pt-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <Clock size={15} className="text-slate-400 shrink-0" />
                    <span className="text-slate-500 dark:text-slate-400 shrink-0">Tanggal BAP:</span>
                    <strong className="text-slate-800 dark:text-slate-200 font-semibold truncate">
                      {formatBapDateOnly(form.inspection_date || selectedBap.inspection_date)}
                    </strong>
                  </div>
                  <div className="flex items-center gap-2 min-w-0">
                    <User size={15} className="text-slate-400 shrink-0" />
                    <span className="text-slate-500 dark:text-slate-400 shrink-0">PIC Klien:</span>
                    <strong className="text-slate-800 dark:text-slate-200 font-semibold truncate">
                      {form.contact_name || selectedBap.client_signer_name || selectedBap.contact_name || '-'}
                    </strong>
                  </div>
                  <div className="flex items-center gap-2 min-w-0">
                    <SealCheck size={15} className="text-[#C81E1E] shrink-0" />
                    <span className="text-slate-500 dark:text-slate-400 shrink-0">Ahli K3 URD:</span>
                    <strong className="text-slate-800 dark:text-slate-200 font-semibold truncate">
                      {selectedBap.inspector_signer_name || selectedBap.inspector_name || 'Ahli K3 Pemeriksa'}
                    </strong>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* AREA 3: RUANG LINGKUP PEMERIKSAAN & HASIL RIKSA UJI */}
          <form onSubmit={(e) => handleSaveDraft(e, form)} className={`${SECTION_CARD} space-y-4`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Ruang Lingkup Riksa Uji
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Terpilih {form.scope_items?.length || 0} dari {scopeCatalog.length} item standar Permenaker.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2 shrink-0">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">Tanggal BAP</label>
                <input
                  type="date"
                  disabled={!isEditable}
                  value={form.inspection_date || ''}
                  onChange={(e) => handleFieldChange('inspection_date', e.target.value)}
                  className={`${FIELD_CLASS} sm:w-44`}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 bg-[#F5F5F7]/60 dark:bg-slate-800/40 p-3 rounded-xl border border-black/[0.06] dark:border-white/[0.08] sm:max-h-64 sm:overflow-y-auto">
              {scopeCatalog.map((scopeName) => {
                const checked = form.scope_items?.includes(scopeName);
                return (
                  <label
                    key={scopeName}
                    className={`flex items-center gap-2.5 min-h-[44px] sm:min-h-0 px-3 py-2 rounded-xl border text-xs cursor-pointer transition-colors ${
                      checked
                        ? 'bg-red-50/70 dark:bg-red-950/40 border-[#C81E1E] font-semibold text-slate-900 dark:text-white'
                        : 'bg-white dark:bg-[#1C1F2B] border-black/[0.08] dark:border-white/[0.10] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'
                    }`}
                  >
                    <input
                      type="checkbox"
                      disabled={!isEditable}
                      checked={checked}
                      onChange={() => toggleScopeItem(scopeName)}
                      className="rounded text-[#C81E1E] focus:ring-[#C81E1E] shrink-0"
                    />
                    <span className="min-w-0 leading-snug">{scopeName}</span>
                  </label>
                );
              })}
            </div>

            {/* Hasil Riksa Uji & Catatan Lapangan */}
            <div className="pt-4 border-t border-black/[0.06] dark:border-white/[0.08] space-y-3.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                <label className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100">
                  Hasil Riksa Uji (Pernyataan Resmi BAP)
                </label>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Pilih salah satu kesimpulan resmi
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <label
                  className={`flex items-center gap-2.5 min-h-[52px] p-3 rounded-xl border text-xs cursor-pointer transition-all ${
                    form.is_compliant === true
                      ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-950 dark:text-emerald-100 font-bold ring-1 ring-emerald-500'
                      : 'border-black/[0.08] dark:border-white/[0.10] bg-[#F5F5F7]/60 dark:bg-slate-800/40 text-slate-700 dark:text-slate-300 hover:bg-slate-100/60'
                  }`}
                >
                  <input
                    type="radio"
                    name="isCompliant"
                    disabled={!isEditable}
                    checked={form.is_compliant === true}
                    onChange={() => handleFieldChange('is_compliant', true)}
                    className="text-emerald-600 focus:ring-emerald-500 shrink-0"
                  />
                  <div className="flex flex-col min-w-0">
                    <span className="font-bold text-xs leading-tight">Memenuhi Persyaratan K3</span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 font-normal mt-0.5">Laik operasional</span>
                  </div>
                </label>

                <label
                  className={`flex items-center gap-2.5 min-h-[52px] p-3 rounded-xl border text-xs cursor-pointer transition-all ${
                    form.is_compliant === false
                      ? 'border-red-500 bg-red-50 dark:bg-red-950/40 text-red-950 dark:text-red-100 font-bold ring-1 ring-red-500'
                      : 'border-black/[0.08] dark:border-white/[0.10] bg-[#F5F5F7]/60 dark:bg-slate-800/40 text-slate-700 dark:text-slate-300 hover:bg-slate-100/60'
                  }`}
                >
                  <input
                    type="radio"
                    name="isCompliant"
                    disabled={!isEditable}
                    checked={form.is_compliant === false}
                    onChange={() => handleFieldChange('is_compliant', false)}
                    className="text-red-600 focus:ring-red-500 shrink-0"
                  />
                  <div className="flex flex-col min-w-0">
                    <span className="font-bold text-xs leading-tight">Tidak Memenuhi Persyaratan K3</span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 font-normal mt-0.5">Perlu perbaikan</span>
                  </div>
                </label>

                <label
                  className={`flex items-center gap-2.5 min-h-[52px] p-3 rounded-xl border text-xs cursor-pointer transition-all ${
                    form.is_compliant === null
                      ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/40 text-amber-950 dark:text-amber-100 font-bold ring-1 ring-amber-500'
                      : 'border-black/[0.08] dark:border-white/[0.10] bg-[#F5F5F7]/60 dark:bg-slate-800/40 text-slate-700 dark:text-slate-300 hover:bg-slate-100/60'
                  }`}
                >
                  <input
                    type="radio"
                    name="isCompliant"
                    disabled={!isEditable}
                    checked={form.is_compliant === null}
                    onChange={() => handleFieldChange('is_compliant', null)}
                    className="text-amber-600 focus:ring-amber-500 shrink-0"
                  />
                  <div className="flex flex-col min-w-0">
                    <span className="font-bold text-xs leading-tight">Belum Ditetapkan</span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 font-normal mt-0.5">TTD situasional</span>
                  </div>
                </label>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Catatan Pemeriksaan Lapangan
                </label>
                <textarea
                  rows={3}
                  disabled={!isEditable}
                  value={form.inspection_notes || ''}
                  onChange={(e) => handleFieldChange('inspection_notes', e.target.value)}
                  placeholder="Catatan hasil riksa uji, temuan penting, atau kondisi operasional unit..."
                  className={TEXTAREA_CLASS}
                />
              </div>

              {isEditable && (
                <div className="flex justify-end pt-1">
                  <Button
                    type="submit"
                    variant="primary"
                    size="md"
                    disabled={submitting}
                    loading={submitting}
                    className="w-full sm:w-auto"
                  >
                    Simpan Perubahan Dokumen BAP
                  </Button>
                </div>
              )}
            </div>
          </form>

          {/* AREA 4: TANDA TANGAN PERWAKILAN KLIEN / PEMILIK ALAT */}
          <div className={`${SECTION_CARD} space-y-3`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <PenNib size={16} weight="bold" className="text-[#C81E1E] shrink-0" />
                <span>Tanda Tangan Perwakilan Klien / Pemilik Alat</span>
              </h4>
              <Badge variant={isPicSigned ? 'success' : 'warning'}>
                {isPicSigned ? 'Sudah TTD PIC' : 'Belum TTD PIC'}
              </Badge>
            </div>

            {isPicSigned && !isReSigningPic ? (
              /* READOUT TANDA TANGAN PIC YANG SUDAH DITANDATANGANI */
              <div className="p-3 rounded-xl bg-[#F5F5F7]/70 dark:bg-slate-800/60 border border-black/[0.06] dark:border-white/[0.08] space-y-2.5">
                <div className="flex items-center justify-between text-xs flex-wrap gap-1">
                  <div>
                    <span className="text-slate-500 dark:text-slate-400">Penanda Tangan: </span>
                    <strong className="text-slate-900 dark:text-white font-semibold">
                      {selectedBap.client_signer_name || form.contact_name || 'Perwakilan Klien'}
                    </strong>
                  </div>
                  {selectedBap.client_signed_at && (
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                      {formatDateTime(selectedBap.client_signed_at)}
                    </div>
                  )}
                </div>

                <div className="h-20 w-full flex items-center justify-center rounded-xl border border-black/[0.08] dark:border-white/[0.10] bg-white p-2">
                  {selectedBap.client_signature_url && failedSigUrl !== selectedBap.client_signature_url ? (
                    <img
                      src={selectedBap.client_signature_url}
                      alt="Tanda Tangan PIC Klien"
                      className="max-h-full max-w-full object-contain"
                      onError={() => setFailedSigUrl(selectedBap.client_signature_url)}
                    />
                  ) : (
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                      <CheckCircle size={15} weight="fill" />
                      <span>Berkas Tanda Tangan Digital Tersimpan</span>
                    </div>
                  )}
                </div>

                {isEditable && effectiveCanSignPic && (
                  <div className="flex justify-end">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      icon={Eraser}
                      className="w-full sm:w-auto"
                      onClick={() => {
                        setIsReSigningPic(true);
                        setHasDrawn(false);
                        setSigError('');
                      }}
                    >
                      Tanda Tangan Ulang PIC
                    </Button>
                  </div>
                )}
              </div>
            ) : !isEditable ? (
              <div className="rounded-xl border border-dashed border-black/[0.10] dark:border-white/[0.12] bg-[#F5F5F7]/60 dark:bg-slate-800/40 px-4 py-5 text-center text-xs text-slate-500 dark:text-slate-400">
                Belum ditandatangani PIC perusahaan.
              </div>
            ) : !effectiveCanSignPic ? (
              <div className="rounded-xl border border-dashed border-amber-300/80 dark:border-amber-700/60 bg-amber-50/60 dark:bg-amber-950/20 px-4 py-5 text-center text-xs text-amber-900 dark:text-amber-200">
                Menunggu tanda tangan PIC perusahaan dari Inspector di lapangan.
              </div>
            ) : (
              /* FORM TANDA TANGAN DIGITAL KHUSUS PIC PERWAKILAN KLIEN */
              <form onSubmit={onSubmitPicSignature} className="space-y-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Nama PIC Penanda Tangan (Perwakilan Klien / Pemilik Alat) *
                  </label>
                  <input
                    type="text"
                    required
                    value={sigForm.signerName}
                    onChange={(e) => setSigForm({ ...sigForm, signerName: e.target.value })}
                    ref={picNameRef}
                    placeholder="Nama lengkap PIC klien..."
                    className={FIELD_CLASS}
                  />
                </div>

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
                      aria-label="Kanvas tanda tangan PIC perusahaan"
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

                  {sigError && (
                    <p className="text-xs font-semibold text-rose-600 dark:text-rose-400 flex items-center gap-1">
                      <WarningCircle size={14} />
                      <span>{sigError}</span>
                    </p>
                  )}
                </div>

                {siblingDraftBaps.length > 0 && (
                  <div className="rounded-xl border border-black/[0.08] dark:border-white/[0.10] bg-[#F5F5F7]/60 dark:bg-white/[0.03] p-3 space-y-2.5">
                    <label className="flex items-start gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={applyToSiblings}
                        onChange={(e) => toggleApplyToSiblings(e.target.checked)}
                        className="mt-0.5 rounded text-[#C81E1E] focus:ring-[#C81E1E] shrink-0"
                      />
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 leading-snug">
                        Terapkan juga ke unit lain dalam Booking ini ({siblingDraftBaps.length} unit)
                      </span>
                    </label>
                    {applyToSiblings && (
                      <div className="space-y-2 pl-0 sm:pl-6">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            data-compact-chip="true"
                            onClick={() => setSelectedSiblingIds(siblingDraftBaps.map((item) => item.id))}
                            className="min-h-8 px-2.5 rounded-full border border-black/[0.08] dark:border-white/[0.10] bg-white dark:bg-white/[0.06] text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                          >
                            Pilih Semua
                          </button>
                          <button
                            type="button"
                            data-compact-chip="true"
                            onClick={() => setSelectedSiblingIds([])}
                            className="min-h-8 px-2.5 rounded-full border border-black/[0.08] dark:border-white/[0.10] bg-white dark:bg-white/[0.06] text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                          >
                            Hapus Pilihan
                          </button>
                        </div>
                        <div className="space-y-1.5 max-h-44 overflow-y-auto">
                          {siblingDraftBaps.map((sib) => {
                            const checked = selectedSiblingIds.includes(sib.id);
                            const signed = Boolean(sib.client_signed_at || sib.client_signature_file_id);
                            return (
                              <label
                                key={sib.id}
                                className={`flex items-start gap-2 p-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                                  checked
                                    ? 'border-[#C81E1E]/60 bg-rose-50/50 dark:bg-rose-950/20'
                                    : 'border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-[#1C1F2B]'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleSiblingId(sib.id)}
                                  className="mt-0.5 rounded text-[#C81E1E] focus:ring-[#C81E1E] shrink-0"
                                />
                                <div className="min-w-0 flex-1">
                                  <div className="font-semibold text-slate-900 dark:text-white truncate">
                                    {sib.object_name}
                                  </div>
                                  <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                                    {sib.bap_no} · SN: {sib.serial_number || '-'}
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
                    )}
                  </div>
                )}

                <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2 pt-1">
                  {isReSigningPic ? (
                    <Button
                      type="button"
                      variant="secondary"
                      size="md"
                      className="w-full sm:w-auto"
                      onClick={() => {
                        setIsReSigningPic(false);
                        setApplyToSiblings(false);
                        setSelectedSiblingIds([]);
                        clearCanvas();
                      }}
                    >
                      Batal
                    </Button>
                  ) : <span className="hidden sm:block" />}
                  <Button
                    type="submit"
                    variant="primary"
                    size="md"
                    icon={PenNib}
                    disabled={submitting || !hasDrawn}
                    loading={submitting}
                    className="w-full sm:w-auto"
                  >
                    {applyToSiblings && selectedSiblingIds.length > 0
                      ? `Simpan Tanda Tangan PIC (${1 + selectedSiblingIds.length} Unit)`
                      : 'Simpan Tanda Tangan PIC'}
                  </Button>
                </div>
              </form>
            )}
          </div>

          {/* AREA 5: TINDAKAN DOKUMEN BAP */}
          <div className={`${SECTION_CARD} bg-[#F5F5F7]/60 dark:bg-white/[0.03] space-y-3`}>
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 block">
              Tindakan Dokumen BAP
            </span>

            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <div className="grid grid-cols-2 sm:flex sm:flex-1 gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="md"
                  icon={Eye}
                  disabled={submitting}
                  onClick={handleTriggerPreview}
                  className="w-full sm:flex-1 justify-center whitespace-nowrap"
                >
                  Pratinjau
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  icon={FilePdf}
                  disabled={submitting}
                  onClick={() => handleDownloadPdf(selectedBap.id, form.bap_no || selectedBap.bap_no)}
                  className="w-full sm:flex-1 justify-center whitespace-nowrap"
                >
                  Unduh PDF
                </Button>
              </div>
              <div className="flex items-center gap-2 sm:shrink-0">
                {onShareBap && (
                  <Button
                    type="button"
                    variant="outline"
                    size="md"
                    icon={ShareNetwork}
                    onClick={() => onShareBap(selectedBap)}
                    className="flex-1 sm:flex-initial justify-center whitespace-nowrap"
                  >
                    Bagikan
                  </Button>
                )}
                <div className="shrink-0 ml-auto sm:ml-0">
                  <ActionMenu
                    label="Aksi Lainnya"
                    size="md"
                    items={[
                      handleDownloadDocx && {
                        label: 'Unduh Word (.docx)',
                        icon: FileDoc,
                        onClick: () => handleDownloadDocx(selectedBap.id, form.bap_no || selectedBap.bap_no)
                      },
                      {
                        label: 'Cetak Gabungan BAP 1 Booking',
                        icon: FilePdf,
                        onClick: () => handleDownloadBatchPoPdf(selectedBap.order_id, selectedBap.po_number || selectedBap.order_no)
                      },
                      selectedBap.lhpp_id && {
                        label: `Buka Dokumen LHPP (${selectedBap.lhpp_status === 'FINAL' ? 'Final' : selectedBap.lhpp_status === 'TERBIT' ? 'Terbit' : selectedBap.lhpp_status === 'MENUNGGU_REVIEW_ADMIN' ? 'Menunggu Pemeriksaan Admin' : selectedBap.lhpp_status === 'MENUNGGU_PENGESAHAN_AK3' ? 'Menunggu Pengesahan Ahli K3' : selectedBap.lhpp_status === 'REVISI_INSPECTOR' ? 'Revisi Inspector' : 'Draf'})`,
                        icon: SealCheck,
                        onClick: () => {
                          onClose();
                          navigate(`/app/lhpp?lhppId=${selectedBap.lhpp_id}`);
                        }
                      }
                    ]}
                  />
                </div>
              </div>
            </div>

            {/* Buka Kunci Revisi jika Status FINAL */}
            {selectedBap.status === 'FINAL' && canFinalize && (
              <form onSubmit={handleReopenBap} className="pt-3 border-t border-black/[0.06] dark:border-white/[0.08] space-y-2">
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                  Buka Kunci BAP untuk Revisi
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    required
                    minLength={5}
                    value={reopenReason}
                    onChange={(e) => setReopenReason(e.target.value)}
                    placeholder="Alasan pembukaan revisi..."
                    className={`${FIELD_CLASS} flex-1 min-w-0`}
                  />
                  <Button
                    type="submit"
                    variant="secondary"
                    size="md"
                    icon={LockKeyOpen}
                    disabled={submitting || reopenReason.trim().length < 5}
                    className="w-full sm:w-auto shrink-0"
                  >
                    Buka Kunci
                  </Button>
                </div>
              </form>
            )}
          </div>

          {/* AREA 6: RIWAYAT REVISI BAP (COLLAPSIBLE ACCORDION AGAR HEMAT TEMPAT) */}
          {selectedBap.revisions?.length > 0 && (
            <details className="group rounded-2xl border border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-[#151821] overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
              <summary className="flex items-center justify-between px-3.5 py-2.5 cursor-pointer list-none select-none hover:bg-slate-100/60 dark:hover:bg-slate-800/60 transition-colors">
                <div className="flex items-center gap-2 min-w-0">
                  <Clock size={14} className="text-slate-400 shrink-0" />
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 truncate">
                    Riwayat Versi &amp; Revisi BAP ({selectedBap.revisions.length})
                  </span>
                  {selectedBap.revisions[0] && (
                    <span className="text-[11px] text-slate-400 hidden xs:inline truncate">
                      · Terakhir: {formatDateTime(selectedBap.revisions[0].created_at)}
                    </span>
                  )}
                </div>
                <span className="text-[11px] font-medium text-slate-500 shrink-0 flex items-center gap-1 ml-2">
                  <span className="group-open:hidden">Lihat</span>
                  <span className="hidden group-open:inline">Tutup</span>
                  <CaretDown size={13} className="text-slate-400 transition-transform duration-200 group-open:rotate-180" />
                </span>
              </summary>
              <div className="p-3 pt-1 border-t border-slate-200/60 dark:border-slate-800/60 space-y-1.5 max-h-44 overflow-y-auto">
                {selectedBap.revisions.map((rev) => (
                  <div
                    key={rev.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <span className="font-bold text-slate-900 dark:text-white">
                        Versi #{rev.version} · {({ CREATED: 'Dibuat', UPDATED: 'Diperbarui', SIGNED: 'Ditandatangani', FINALIZED: 'Difinalisasi', REOPENED: 'Dibuka Kembali' })[rev.action] || rev.action}
                      </span>
                      {rev.reason && (
                        <span className="text-slate-600 dark:text-slate-400 ml-1">
                          : {rev.reason}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono shrink-0">
                      {rev.actor_name || 'Sistem'} · {formatDateTime(rev.created_at)}
                    </div>
                  </div>
                ))}
              </div>
            </details>
          )}
        </div>
      )}
    </Modal>
  );
}
