import { Modal } from '../../../components/ui/Modal.jsx';
import { DocxDocumentViewer } from './DocxDocumentViewer.jsx';

export function DocxPreviewModal({
  open,
  isOpen,
  onClose,
  title = 'Pratinjau Dokumen LHPP (.docx)',
  docxBlob,
  blob,
  filename = 'LHPP.docx',
  onDownload,
  downloadLabel = 'Unduh Word (.docx)',
  downloadTitle = 'Unduh Dokumen LHPP Microsoft Word (.docx)',
  downloading = false
}) {
  const visible = Boolean(open ?? isOpen);
  const resolvedBlob = docxBlob ?? blob ?? null;

  const handleDownload = () => {
    if (onDownload) {
      onDownload();
      return;
    }
    if (!resolvedBlob) return;
    const url = URL.createObjectURL(resolvedBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <Modal
      open={visible}
      isOpen={visible}
      onClose={onClose}
      title={title}
      size="xl"
      fullScreenMobile={true}
      noBodyScroll={true}
    >
      <div className="w-full flex-1 min-h-0 h-[calc(100dvh-5.5rem)] sm:h-[78vh] flex flex-col rounded-xl overflow-hidden">
        <DocxDocumentViewer
          docxBlob={resolvedBlob}
          onDownload={handleDownload}
          downloadLabel={downloadLabel}
          downloadTitle={downloadTitle}
          downloading={downloading}
        />
      </div>
    </Modal>
  );
}
