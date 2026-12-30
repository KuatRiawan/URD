import { CheckCircle, Eye, FileDoc, FilePdf, UploadSimple } from '@phosphor-icons/react';
import { Badge } from '../../../components/ui/Badge.jsx';
import { Button } from '../../../components/ui/Button.jsx';
import { ActionMenu } from '../../../components/ui/ActionMenu.jsx';
import {
  TableWrapper,
  TableHead,
  TableBody,
  TableRow,
  TableCell
} from '../../../components/ui/TableWrapper.jsx';
import { CONCLUSION_LABELS, LHPP_STATUS_LABELS } from '../../../lib/utils/format.js';
import { SLA_TONE, STATUS_TONE } from '../lhppConstants.js';

function LhppSlaBadge({ sla, align = 'left' }) {
  const hasDays = sla?.days !== null && sla?.days !== undefined;
  const label = hasDays
    ? `${sla.label} · ${sla.days} hari`
    : sla?.label || 'Belum Dimulai';
  const alignClass = align === 'right' ? 'items-end text-right' : 'items-start text-left';

  return (
    <div className={`flex flex-col gap-0.5 ${alignClass}`}>
      <Badge tone={SLA_TONE[sla?.color] || 'neutral'} className="whitespace-nowrap tabular-nums">
        {label}
      </Badge>
      {sla?.hasOpenRevision ? (
        <span className="text-[10px] font-semibold text-rose-700 dark:text-rose-400 whitespace-nowrap">
          Revisi berjalan
        </span>
      ) : sla?.stopped ? (
        <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
          Selesai dikirim
        </span>
      ) : null}
    </div>
  );
}

function BookingReference({ item }) {
  return (
    <span className="block font-mono break-all whitespace-normal">
      {item.order_no && <span className="block">Booking: {item.order_no}</span>}
      {item.po_number && <span className="block">PO/SPK: {item.po_number}</span>}
    </span>
  );
}

function getLhppAttention(item) {
  switch (item.status) {
    case 'MENUNGGU_REVIEW_ADMIN':
      return { tone: 'danger', label: 'Perlu diperiksa Admin' };
    case 'REVISI_INSPECTOR':
    case 'DIKEMBALIKAN':
    case 'PERLU_REVISI':
      return { tone: 'danger', label: 'Perlu revisi Inspector' };
    case 'MENUNGGU_PENGESAHAN_AK3':
      return { tone: 'danger', label: 'Perlu pengesahan Ahli K3' };
    case 'MENUNGGU_DISTRIBUSI_ADMIN':
      return { tone: 'warning', label: 'Siap didistribusikan' };
    case 'DRAF':
    case 'SIAP_PREVIEW':
      return { tone: 'warning', label: 'Perlu dilengkapi & diunggah' };
    default:
      return null;
  }
}

export function LhppTable({
  items,
  inspectorId,
  currentUserId = null,
  isAdmin = false,
  openDetail,
  onOpenUpload,
  handlePreviewPdf,
  handlePreviewDocx,
  handlePreviewUploadedDoc
}) {
  return (
    <div className="space-y-4">
      {/* Tampilan Mobile: Kartu Dokumen LHPP */}
      <div className="sm:hidden space-y-3">
        {items.map((item) => {
          const attention = getLhppAttention(item);
          const canUpload = Boolean(inspectorId && inspectorId === item.inspector_id);
          const canApproveAk3 = Boolean(
            currentUserId &&
              item.status === 'MENUNGGU_PENGESAHAN_AK3' &&
              item.specialist_ak3_id === currentUserId
          );
          return (
          <div
            key={item.id}
            className={`rounded-2xl border p-4 shadow-xs space-y-3 ${
              attention?.tone === 'danger'
                ? 'border-slate-200 dark:border-slate-800 border-l-4 border-l-[#C81E1E] bg-rose-50/35 dark:bg-rose-950/15'
                : attention?.tone === 'warning'
                  ? 'border-slate-200 dark:border-slate-800 border-l-4 border-l-amber-500 bg-amber-50/35 dark:bg-amber-950/15'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
            }`}
          >
            {/* Header: Nomor LHPP & Status */}
            <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800">
              <div className="min-w-0">
                <span className="font-mono font-bold text-sm text-[#C81E1E] dark:text-red-400 block truncate">
                  {item.lhpp_no || 'DRAF LHPP'}
                </span>
                {item.bap_no && (
                  <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 block">
                    BAP: {item.bap_no}
                  </span>
                )}
                <span className="text-[10px] text-slate-400 block mt-0.5">
                  Revisi v{item.version || 1}
                </span>
                {attention && (
                  <span className={`mt-1 inline-flex items-center gap-1.5 text-[11px] font-semibold ${attention.tone === 'danger' ? 'text-[#C81E1E] dark:text-rose-400' : 'text-amber-700 dark:text-amber-400'}`}>
                    <span className={`h-1.5 w-1.5 rounded-full ${attention.tone === 'danger' ? 'bg-[#C81E1E]' : 'bg-amber-500'}`} />
                    {attention.label}
                  </span>
                )}
              </div>
              <div className="flex flex-col items-end gap-1 shrink-0">
                <Badge tone={STATUS_TONE[item.status] || 'neutral'}>
                  {LHPP_STATUS_LABELS[item.status] || item.status}
                </Badge>
                {item.source_file_id && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                    <CheckCircle size={12} weight="fill" /> Berkas Terunggah
                  </span>
                )}
              </div>
            </div>

            {/* Info Objek Uji & Klien */}
            <div className="space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">Objek Uji:</span>
                <span className="font-bold text-slate-900 dark:text-white text-right truncate max-w-[200px]">
                  {item.object_name}
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <span>Kategori &amp; SN:</span>
                <span className="font-mono text-slate-700 dark:text-slate-300">
                  {item.category_code} · SN: {item.serial_number}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">Klien:</span>
                <span className="font-medium text-slate-800 dark:text-slate-200 text-right break-words max-w-[200px]">
                  {item.client_name}
                  <BookingReference item={item} />
                </span>
              </div>
              <div className="flex items-center justify-between pt-1 border-t border-slate-100 dark:border-slate-800/80">
                <span className="text-slate-500 dark:text-slate-400">Ahli K3:</span>
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  {item.inspector_name || '-'}
                </span>
              </div>
              {item.conclusion && (
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Hasil:</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">
                    {CONCLUSION_LABELS[item.conclusion] || item.conclusion}
                  </span>
                </div>
              )}
              <div className="flex items-start justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800/80">
                <span className="text-slate-500 dark:text-slate-400 pt-0.5">SLA:</span>
                <LhppSlaBadge sla={item.inspectorDuration} align="right" />
              </div>
            </div>

            {/* Tombol Aksi Mobile */}
            <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
              {canUpload && ['DRAF', 'REVISI_INSPECTOR', 'DIKEMBALIKAN', 'PERLU_REVISI', 'SIAP_PREVIEW'].includes(item.status) && (
                <Button
                  variant="primary"
                  size="sm"
                  touchFriendly
                  icon={UploadSimple}
                  onClick={() => (onOpenUpload ? onOpenUpload(item.id) : openDetail(item.id))}
                  className="flex-1"
                >
                  {item.source_file_id ? 'Ganti LHPP' : 'Unggah LHPP'}
                </Button>
              )}
              <Button
                variant={canApproveAk3 ? 'primary' : 'secondary'}
                size="sm"
                touchFriendly
                icon={Eye}
                onClick={() => openDetail(item.id)}
                className="flex-1"
              >
                {canApproveAk3
                  ? 'Periksa & Sahkan'
                  : isAdmin && item.status === 'MENUNGGU_REVIEW_ADMIN'
                    ? 'Periksa LHPP'
                    : 'Detail'}
              </Button>
              <ActionMenu
                label="Opsi Dokumen"
                items={
                  (isAdmin || item.ak3_approved_at || (item.source_file_id && !canUpload))
                    ? [
                        item.source_file_id && handlePreviewUploadedDoc && {
                          key: 'uploaded',
                          label: 'Pratinjau & Unduh LHPP Inspector',
                          icon: FileDoc,
                          onClick: () => handlePreviewUploadedDoc(item)
                        }
                      ].filter(Boolean)
                    : [
                        {
                          key: 'preview',
                          label: 'Pratinjau & Unduh PDF',
                          icon: FilePdf,
                          onClick: () => handlePreviewPdf(item.id, item.lhpp_no)
                        },
                        handlePreviewDocx && {
                          key: 'docx',
                          label: 'Pratinjau & Unduh Word (.docx)',
                          icon: FileDoc,
                          onClick: () => handlePreviewDocx(item.id, item.lhpp_no)
                        }
                      ].filter(Boolean)
                }
              />
            </div>
          </div>
          );
        })}
      </div>

      {/* Tampilan Desktop & Tablet: Tabel Tabular Lengkap */}
      <div className="hidden sm:block">
        <TableWrapper>
          <TableHead>
            <tr>
              <TableCell isHeader className="!px-3">Nomor LHPP</TableCell>
              <TableCell isHeader className="!px-3">Klien &amp; Booking</TableCell>
              <TableCell isHeader className="!px-3">Objek Uji K3</TableCell>
              <TableCell isHeader className="!px-3 hidden 2xl:table-cell">Ahli K3 &amp; Hasil</TableCell>
              <TableCell isHeader className="!px-3">Status</TableCell>
              <TableCell isHeader className="!px-3">SLA</TableCell>
              <TableCell isHeader align="right" className="!px-3">Aksi</TableCell>
            </tr>
          </TableHead>
          <TableBody>
            {items.map((item) => {
              const attention = getLhppAttention(item);
              const canUpload = Boolean(inspectorId && inspectorId === item.inspector_id);
              const canApproveAk3 = Boolean(
                currentUserId &&
                  item.status === 'MENUNGGU_PENGESAHAN_AK3' &&
                  item.specialist_ak3_id === currentUserId
              );
              return (
              <TableRow
                key={item.id}
                className={
                  attention?.tone === 'danger'
                    ? 'bg-rose-50/45 dark:bg-rose-950/15'
                    : attention?.tone === 'warning'
                      ? 'bg-amber-50/45 dark:bg-amber-950/15'
                      : ''
                }
              >
                <TableCell
                  className={`!px-3 font-mono text-xs font-bold text-slate-900 dark:text-slate-100 ${
                    attention?.tone === 'danger'
                      ? 'border-l-[3px] border-l-[#C81E1E]'
                      : attention?.tone === 'warning'
                        ? 'border-l-[3px] border-l-amber-500'
                        : ''
                  }`}
                >
                  <div>{item.lhpp_no || 'DRAF LHPP'}</div>
                  {item.bap_no && (
                    <div className="text-[11px] text-[#C81E1E] dark:text-red-400">BAP: {item.bap_no}</div>
                  )}
                  <div className="text-[11px] font-sans font-normal text-slate-500 dark:text-slate-400">
                    Revisi v{item.version || 1}
                  </div>
                  {attention && (
                    <div className={`mt-1 inline-flex items-center gap-1.5 font-sans text-[11px] font-semibold ${attention.tone === 'danger' ? 'text-[#C81E1E] dark:text-rose-400' : 'text-amber-700 dark:text-amber-400'}`}>
                      <span className={`h-1.5 w-1.5 rounded-full ${attention.tone === 'danger' ? 'bg-[#C81E1E]' : 'bg-amber-500'}`} />
                      {attention.label}
                    </div>
                  )}
                </TableCell>
                <TableCell className="!px-3 text-xs max-w-[165px]">
                  <div className="font-bold text-slate-900 dark:text-slate-100 truncate">{item.client_name}</div>
                  <div className="font-mono text-slate-500 dark:text-slate-400 truncate">
                    <BookingReference item={item} />
                  </div>
                </TableCell>
                <TableCell className="!px-3 text-xs max-w-[175px]">
                  <div className="font-bold text-slate-900 dark:text-slate-100 truncate">{item.object_name}</div>
                  <div className="text-slate-500 dark:text-slate-400 truncate">
                    {item.category_code} · SN: {item.serial_number}
                  </div>
                </TableCell>
                <TableCell className="!px-3 text-xs max-w-[165px] hidden 2xl:table-cell">
                  <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">{item.inspector_name}</div>
                  <div className="text-slate-500 dark:text-slate-400 truncate">
                    {CONCLUSION_LABELS[item.conclusion] || item.conclusion || '-'}
                  </div>
                </TableCell>
                <TableCell className="!px-3">
                  <div className="flex flex-col items-start gap-1">
                    <Badge tone={STATUS_TONE[item.status] || 'neutral'}>
                      {LHPP_STATUS_LABELS[item.status] || item.status}
                    </Badge>
                    {item.source_file_id && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                        <CheckCircle size={12} weight="fill" /> Berkas Terunggah
                      </span>
                    )}
                  </div>
                </TableCell>
                <TableCell className="!px-3">
                  <LhppSlaBadge sla={item.inspectorDuration} />
                </TableCell>
                <TableCell align="right" className="!px-3 whitespace-nowrap">
                  <div className="inline-flex items-center gap-1 justify-end">
                    {canUpload && ['DRAF', 'REVISI_INSPECTOR', 'DIKEMBALIKAN', 'PERLU_REVISI', 'SIAP_PREVIEW'].includes(item.status) && (
                      <Button
                        variant={item.source_file_id ? 'outline' : 'primary'}
                        size="xs"
                        icon={UploadSimple}
                        onClick={() => (onOpenUpload ? onOpenUpload(item.id) : openDetail(item.id))}
                        title="Unggah berkas LHPP (.docx atau .pdf)"
                      >
                        {item.source_file_id ? 'Ganti' : 'Unggah'}
                      </Button>
                    )}
                    <Button
                      variant={canApproveAk3 ? 'primary' : 'secondary'}
                      size="xs"
                      icon={Eye}
                      onClick={() => openDetail(item.id)}
                      title={
                        canApproveAk3
                          ? 'Periksa & sahkan dokumen LHPP sesuai kompetensi Ahli K3 Anda'
                          : 'Buka detail dan status dokumen LHPP'
                      }
                    >
                      {canApproveAk3
                        ? 'Periksa & Sahkan'
                        : isAdmin && item.status === 'MENUNGGU_REVIEW_ADMIN'
                          ? 'Periksa LHPP'
                          : 'Detail'}
                    </Button>
                    <ActionMenu
                      label="Opsi Dokumen LHPP"
                      items={
                        (isAdmin || item.ak3_approved_at || (item.source_file_id && !canUpload))
                          ? [
                              item.source_file_id && handlePreviewUploadedDoc && {
                                key: 'uploaded',
                                label: 'Pratinjau & Unduh LHPP Inspector',
                                icon: FileDoc,
                                onClick: () => handlePreviewUploadedDoc(item)
                              }
                            ].filter(Boolean)
                          : [
                              {
                                key: 'preview',
                                label: 'Pratinjau & Unduh PDF',
                                icon: FilePdf,
                                onClick: () => handlePreviewPdf(item.id, item.lhpp_no)
                              },
                              handlePreviewDocx && {
                                key: 'docx',
                                label: 'Pratinjau & Unduh Word (.docx)',
                                icon: FileDoc,
                                onClick: () => handlePreviewDocx(item.id, item.lhpp_no)
                              }
                            ].filter(Boolean)
                      }
                    />
                  </div>
                </TableCell>
              </TableRow>
              );
            })}
          </TableBody>
        </TableWrapper>
      </div>
    </div>
  );
}
