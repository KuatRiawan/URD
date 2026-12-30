import { responseFilename } from '../../../lib/utils/document-filename.js';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import {
  ArrowLeft,
  Eye,
  FloppyDisk,
  PaperPlaneTilt,
  Signature,
  WarningCircle
} from '@phosphor-icons/react';
import { Modal } from '../../../components/ui/Modal.jsx';
import { Button } from '../../../components/ui/Button.jsx';
import { useConfirm, useToast } from '../../../components/ui/FeedbackProvider.jsx';
import { api, extractBlobErrorMessage } from '../../../lib/api/axios.js';
import { useInspectionDetailForm } from '../hooks/useInspectionDetailForm.js';
import { InspectionHeaderSection } from './InspectionHeaderSection.jsx';
import { InspectionStepNav } from './InspectionStepNav.jsx';
import { StepDataUmum } from './StepDataUmum.jsx';
import { StepDocumentation } from './StepDocumentation.jsx';
import { DocxPreviewModal } from './DocxPreviewModal.jsx';

export function InspectionDetailModal({
  inspectionId,
  onClose,
  isInspector: propIsInspector,
  user,
  onSaved
}) {
  const navigate = useNavigate();
  const confirm = useConfirm();
  const toast = useToast();
  const stepDocRef = useRef(null);
  const [downloadingDocx, setDownloadingDocx] = useState(false);
  const [lhppPreview, setLhppPreview] = useState({
    open: false,
    blob: null,
    title: '',
    filename: '',
    loading: false
  });

  const isInspector = Boolean(
    propIsInspector || ['AHLI_K3', 'INSPECTOR', 'ADMIN_SISTEM'].includes(user?.role)
  );

  const {
    activeDetail,
    loading,
    openDetail,
    uploadQueue,
    pendingPhotos,
    docCategories,
    online,
    error,
    setError,
    feedback,
    setFeedback,
    submitting,
    draftObjectAttributes,
    setDraftObjectAttributes,
    formStep,
    setFormStep,
    lastSavedAt,
    flushDraftToServer,
    handleSaveDraft,
    handleCreateCategory,
    handleRenameCategory,
    handleDeleteCategory,
    handleReorderCategories,
    handleUploadPhotosBatch,
    handleRetryUploadItem,
    handleDismissUploadItem,
    handleReorderPhotos,
    handleReplacePhoto,
    handleUpdatePhotoCaption,
    handleUpdatePhotoCategory,
    handleDeletePhoto,
    handleSubmitFinal,
    handleReopenInspection,
    photosCount,
    hasSavedSignature,
    canSubmit
  } = useInspectionDetailForm({ inspectionId, user, onSaved, confirm });

  useEffect(() => {
    if (feedback && !feedback.includes('dipulihkan')) {
      toast(feedback, 'success');
      setFeedback('');
    }
  }, [feedback, toast, setFeedback]);

  if (!inspectionId) return null;

  if (loading || !activeDetail?.inspection || activeDetail.inspection.id !== inspectionId) {
    return (
      <Modal open onClose={onClose} title="Lembar Pemeriksaan" size="sm">
        {error && !loading ? (
          <div className="space-y-3">
            <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{error}</p>
            <Button type="button" variant="outline" onClick={() => openDetail(inspectionId)}>Coba Lagi</Button>
          </div>
        ) : <p role="status" className="text-sm">Memuat lembar pemeriksaan…</p>}
      </Modal>
    );
  }

  const inspection = activeDetail.inspection;
  const isDraftStatus = inspection.status === 'DRAF';
  const currentStep = formStep === 2 ? 2 : 1;
  const effectiveSerial =
    draftObjectAttributes && Object.hasOwn(draftObjectAttributes, 'serial_number')
      ? String(draftObjectAttributes.serial_number || '').trim() || '-'
      : inspection.serial_number || '-';

  const handleCloseModal = async () => {
    if (isDraftStatus && isInspector && online) {
      await stepDocRef.current?.flushPendingCaptions?.();
      if (flushDraftToServer) {
        try {
          await flushDraftToServer();
          onSaved?.();
        } catch {
          // Keep offline queue intact so user can close without losing data
        }
      }
    }
    onClose();
  };

  const handleCloseLhppPreview = () => {
    setLhppPreview({ open: false, blob: null, title: '', filename: '', loading: false });
  };

  const handlePreviewLhppDocx = async () => {
    const safeName = (inspection.object_name || 'Alat').replace(/\s+/g, '-');
    const safeSerial = (effectiveSerial === '-' ? 'Unit' : effectiveSerial).replace(/\//g, '-');
    const filename = `LHPP-${safeName}-${safeSerial}.docx`;
    setLhppPreview({
      open: false,
      blob: null,
      title: `Pratinjau Dokumen LHPP: ${inspection.object_name} (${effectiveSerial !== '-' ? effectiveSerial : inspection.order_no})`,
      filename,
      loading: true
    });
    setError('');
    try {
      if (isDraftStatus && isInspector && online) {
        await stepDocRef.current?.flushPendingCaptions?.();
        if (flushDraftToServer) {
          await flushDraftToServer().catch(() => {});
        }
      }
      const response = await api.get(`/inspections/${inspection.id}/lhpp/docx`, {
        responseType: 'blob'
      });
      const blob = new Blob([response.data], {
        type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      });
      setLhppPreview({
        open: true,
        blob,
        title: `Pratinjau Dokumen LHPP: ${inspection.object_name} (${effectiveSerial !== '-' ? effectiveSerial : inspection.order_no})`,
        filename: responseFilename(response, filename),
        loading: false
      });
    } catch (err) {
      const msg = await extractBlobErrorMessage(err, 'Gagal memuat pratinjau dokumen LHPP (.docx).');
      setLhppPreview({ open: false, blob: null, title: '', filename: '', loading: false });
      setError(msg);
      toast(msg, 'error');
    }
  };

  const handleDownloadLhppDocx = async () => {
    setDownloadingDocx(true);
    setError('');
    try {
      let blob = lhppPreview.blob;
      let filename = lhppPreview.filename;
      if (!blob) {
        const response = await api.get(`/inspections/${inspection.id}/lhpp/docx`, {
          responseType: 'blob'
        });
        filename = responseFilename(response, filename);
        blob = new Blob([response.data], {
          type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        });
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const safeName = (inspection.object_name || 'Alat').replace(/\s+/g, '-');
      const safeSerial = (effectiveSerial === '-' ? 'Unit' : effectiveSerial).replace(/\//g, '-');
      link.href = url;
      link.download = filename || `LHPP-${safeName}-${safeSerial}.docx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast('Dokumen LHPP (.docx) berhasil diunduh.', 'success');
    } catch (err) {
      const msg = await extractBlobErrorMessage(err, 'Gagal mengunduh berkas LHPP (.docx).');
      setError(msg);
      toast(msg, 'error');
    } finally {
      setDownloadingDocx(false);
    }
  };

  const submitLabel = submitting
    ? 'Menyelesaikan...'
    : !hasSavedSignature
    ? 'Lengkapi TTD di Profil Dahulu'
    : 'Selesaikan Dokumentasi Lapangan';
  const submitDisabledReason = !online
    ? 'Sambungkan internet untuk menyelesaikan dokumentasi.'
    : uploadQueue.length > 0
    ? 'Tunggu hingga seluruh foto selesai diunggah.'
    : pendingPhotos.length > 0
    ? 'Sinkronkan foto tertunda terlebih dahulu.'
    : !hasSavedSignature
    ? 'Simpan tanda tangan digital di Pengaturan Profil.'
    : '';

  const modalFooter = (
    <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2 w-full">
      <div className="flex flex-wrap items-center justify-between sm:justify-start gap-2 w-full sm:w-auto">
        {currentStep === 2 && (
          <Button
            type="button"
            variant="secondary"
            size="md"
            icon={ArrowLeft}
            onClick={async () => {
              await stepDocRef.current?.flushPendingCaptions?.();
              setFormStep(1);
            }}
          >
            Data Umum
          </Button>
        )}
        {isInspector && isDraftStatus && (
          <Button
            type="button"
            variant="ghost"
            size="md"
            icon={FloppyDisk}
            disabled={submitting}
            loading={submitting}
            onClick={async () => {
              await stepDocRef.current?.flushPendingCaptions?.();
              await handleSaveDraft();
            }}
          >
            Simpan Draf
          </Button>
        )}
        <span className="text-xs text-slate-500 dark:text-slate-400 hidden sm:inline font-medium">
          {lastSavedAt
            ? `Tersimpan ${lastSavedAt.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}`
            : 'Simpan otomatis aktif'}
        </span>
      </div>

      <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2 w-full sm:w-auto justify-end">
        {currentStep === 1 && (
          <Button
            type="button"
            variant="primary"
            size="md"
            className="w-full sm:w-auto"
            onClick={async () => {
              if (isDraftStatus && isInspector && online && flushDraftToServer) {
                try {
                  await flushDraftToServer();
                  onSaved?.();
                } catch {
                  // Offline queue keeps edits safe
                }
              }
              setFormStep(2);
            }}
          >
            Dokumentasi
          </Button>
        )}
        {currentStep === 2 && (
          <>
            {isInspector && isDraftStatus ? (
              <div className="flex flex-col items-stretch sm:items-end gap-1 w-full sm:w-auto">
                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  icon={PaperPlaneTilt}
                  disabled={!canSubmit}
                  loading={submitting}
                  title={submitDisabledReason || undefined}
                  className="w-full sm:w-auto"
                  onClick={async () => {
                    const ok = (await stepDocRef.current?.flushPendingCaptions?.()) ?? true;
                    if (!ok) {
                      toast('Ada keterangan foto yang gagal disimpan. Periksa terlebih dahulu.', 'error');
                      return;
                    }
                    await handleSubmitFinal();
                  }}
                >
                  {submitLabel}
                </Button>
                {!canSubmit && submitDisabledReason && (
                  <span className="text-[11px] text-amber-700 dark:text-amber-300 text-center sm:text-right">
                    {submitDisabledReason}
                  </span>
                )}
              </div>
            ) : (
              <>
                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  icon={Eye}
                  loading={lhppPreview.loading || downloadingDocx}
                  className="w-full sm:w-auto"
                  onClick={handlePreviewLhppDocx}
                >
                  Pratinjau &amp; Unduh LHPP (.docx)
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  className="w-full sm:w-auto"
                  onClick={handleCloseModal}
                >
                  Tutup Formulir
                </Button>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );

  return (
    <>
    <Modal
      open={Boolean(inspectionId)}
      onClose={handleCloseModal}
      title={`Formulir Lapangan · ${inspection.order_no}`}
      size="xl"
      closeOnBackdrop={false}
      closeOnEscape={false}
      fullScreenMobile={true}
      footer={modalFooter}
    >
      <div className="space-y-4 text-sm">
        {error && (
          <div className="p-3 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center justify-between gap-2">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError('')}
              className="text-rose-500 hover:text-rose-700 font-bold cursor-pointer"
            >
              Tutup
            </button>
          </div>
        )}

        <InspectionHeaderSection
          actions={isInspector && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              icon={WarningCircle}
              onClick={() => {
                const issueUrl = `/app/issues?action=create&orderId=${encodeURIComponent(
                  inspection.order_id
                )}&objectId=${encodeURIComponent(inspection.object_id)}&inspectionId=${encodeURIComponent(
                  inspection.id
                )}`;
                onClose();
                navigate(issueUrl);
              }}
            >
              Laporkan Kendala
            </Button>
          )}
          activeDetail={activeDetail}
          draftGeneralData={draftObjectAttributes}
          user={user}
          onDownloadDocx={handlePreviewLhppDocx}
          downloadingDocx={lhppPreview.loading || downloadingDocx}
          onReopenInspection={handleReopenInspection}
        />

        {/* Peringatan hanya tampil jika Inspector belum menyimpan tanda tangan di Profil */}
        {isInspector && isDraftStatus && !hasSavedSignature && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100 px-3.5 py-2.5 text-xs">
            <div className="flex items-center gap-2">
              <Signature size={16} weight="bold" className="text-amber-600 shrink-0" />
              <span>
                Lengkapi tanda tangan sebelum menyelesaikan dokumentasi.
              </span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => {
                onClose();
                navigate('/app/settings?tab=signature');
              }}
              className="shrink-0"
            >
              Atur Tanda Tangan
            </Button>
          </div>
        )}

        {/* Banner tindak lanjut setelah dokumentasi lapangan selesai */}
        {inspection.status === 'TERKIRIM' && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50/80 dark:border-blue-900/60 dark:bg-blue-950/30 px-4 py-3 text-xs text-blue-950 dark:text-blue-100">
            <div className="space-y-0.5">
              <p className="font-bold text-sm">Dokumentasi Lapangan Selesai</p>
              <p>
                Lengkapi draf Word dan kirim LHPP ke Admin. BAP unit dapat dilengkapi secara terpisah.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {inspection.bap_id && (
                <Button type="button" variant="outline" size="sm" onClick={() => {
                  onClose();
                  navigate(`/app/bap?bapId=${encodeURIComponent(inspection.bap_id)}`);
                }}>
                  {inspection.bap_status === 'FINAL' ? 'Lihat BAP Final' : 'Lengkapi BAP'}
                </Button>
              )}
              {inspection.lhpp_id && (
                <Button type="button" variant="primary" size="sm" onClick={() => {
                  onClose();
                  navigate(`/app/lhpp?lhppId=${encodeURIComponent(inspection.lhpp_id)}&action=upload`);
                }}>
                  Buka LHPP Unit Ini
                </Button>
              )}
            </div>
          </div>
        )}

        <InspectionStepNav
          formStep={currentStep}
          setFormStep={async (nextStep) => {
            if (currentStep === 2 && nextStep !== 2) {
              await stepDocRef.current?.flushPendingCaptions?.();
            }
            setFormStep(nextStep);
          }}
          photosCount={photosCount}
        />

        {currentStep === 1 && (
          <div key={`section-1-${inspection.id}`} className="animate-section-in">
            <StepDataUmum
              key={inspection.id}
              inspection={inspection}
              draftGeneralData={draftObjectAttributes}
              setDraftGeneralData={setDraftObjectAttributes}
              readOnly={!isInspector || !isDraftStatus}
            />
          </div>
        )}

        {currentStep === 2 && (
          <div key={`section-2-${inspection.id}`} className="animate-section-in">
            <StepDocumentation
              ref={stepDocRef}
              key={inspection.id}
              photos={activeDetail.photos || []}
              uploadQueue={uploadQueue}
              pendingPhotos={pendingPhotos}
              docCategories={docCategories}
              online={online}
              readOnly={!isInspector || !isDraftStatus}
              submitting={submitting}
              onCreateCategory={handleCreateCategory}
              onRenameCategory={handleRenameCategory}
              onDeleteCategory={handleDeleteCategory}
              onReorderCategories={handleReorderCategories}
              onUploadPhotosBatch={handleUploadPhotosBatch}
              onRetryUploadItem={handleRetryUploadItem}
              onDismissUploadItem={handleDismissUploadItem}
              onReplacePhoto={handleReplacePhoto}
              onUpdatePhotoCaption={handleUpdatePhotoCaption}
              onUpdatePhotoCategory={handleUpdatePhotoCategory}
              onDeletePhoto={handleDeletePhoto}
              onReorderPhotos={handleReorderPhotos}
            />
          </div>
        )}
      </div>
    </Modal>

    <DocxPreviewModal
      open={lhppPreview.open}
      onClose={handleCloseLhppPreview}
      title={lhppPreview.title}
      docxBlob={lhppPreview.blob}
      filename={lhppPreview.filename}
      onDownload={handleDownloadLhppDocx}
      downloadLabel="Unduh Word (.docx)"
      downloadTitle="Unduh dokumen LHPP (.docx)"
      downloading={downloadingDocx}
    />
    </>
  );
}
