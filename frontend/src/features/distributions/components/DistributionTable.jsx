import { Buildings, DownloadSimple, Eye, PaperPlaneTilt } from '@phosphor-icons/react';
import { Link } from 'react-router';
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
import {
  formatDate,
  DISTRIBUTION_DOC_TYPE_LABELS,
  DISTRIBUTION_STATUS_LABELS,
  DISTRIBUTION_TARGET_LABELS
} from '../../../lib/utils/format.js';

const STATUS_TONES = {
  MENUNGGU_DOKUMEN: 'neutral',
  SIAP_DIKIRIM: 'warning',
  DIKIRIM: 'info',
  DITERIMA: 'success',
  PERLU_KIRIM_ULANG: 'danger'
};

export const DISPATCH_MEDIA_OPTIONS = [
  { value: 'KURIR_FISIK', label: 'Kurir / Ekspedisi (JNE, TIKI, dsb)' },
  { value: 'LANGSUNG', label: 'Serah Terima Langsung di Lokasi' },
  { value: 'EMAIL', label: 'Email Resmi Perusahaan' },
  { value: 'WHATSAPP', label: 'WhatsApp / WABA Resmi' },
  { value: 'PORTAL', label: 'Unduhan Portal Klien' }
];

function getSuketRegistrationPath(item, target) {
  if (
    item.document_type !== 'LHPP' ||
    target !== 'DISNAKER' ||
    !['DIKIRIM', 'DITERIMA'].includes(item.status) ||
    item.suket_registered ||
    !item.document_id ||
    !item.object_id
  ) {
    return null;
  }
  return `/app/suket?view=register&lhppId=${encodeURIComponent(item.document_id)}&objectId=${encodeURIComponent(item.object_id)}`;
}

function getDistributionAttention(item, suketRegistrationPath) {
  if (item.status === 'PERLU_KIRIM_ULANG') {
    return { tone: 'danger', label: 'Perlu kirim ulang' };
  }
  if (['BELUM_DIKIRIM', 'SIAP_DIKIRIM'].includes(item.status)) {
    return { tone: 'warning', label: 'Perlu dikirim' };
  }
  if (suketRegistrationPath) {
    return { tone: 'warning', label: 'Siap catat Suket' };
  }
  return null;
}

export function DistributionTable({
  distributions,
  highlightObjectId = '',
  canManageDistribution,
  onOpenUpdateModal,
  onPreviewBast,
  onDownloadBast
}) {
  return (
    <div className="space-y-4">
      {/* Tampilan Mobile: Kartu Distribusi Touch-Friendly */}
      <div className="sm:hidden space-y-3">
        {distributions.map((item) => {
          const target = item.target_destination || item.recipient_target || 'KLIEN';
          const docNo = item.document_no || item.bap_no || item.lhpp_no;
          const trackingRef = item.tracking_reference || item.tracking_number;
          const suketRegistrationPath = getSuketRegistrationPath(item, target);
          const isHighlighted = highlightObjectId && item.object_id === highlightObjectId;
          const attention = getDistributionAttention(item, suketRegistrationPath);
          const hasBastAction = item.document_type === 'BAP';
          return (
            <div
              key={item.id}
              data-highlighted={isHighlighted ? 'true' : undefined}
              className={`rounded-2xl border p-4 shadow-xs space-y-3 ${
                isHighlighted
                  ? 'border-[#C81E1E] ring-2 ring-[#C81E1E]/20 bg-rose-50/50 dark:bg-rose-950/20'
                  : attention?.tone === 'danger'
                    ? 'border-slate-200 dark:border-slate-800 border-l-4 border-l-[#C81E1E] bg-rose-50/35 dark:bg-rose-950/15'
                    : attention?.tone === 'warning'
                      ? 'border-slate-200 dark:border-slate-800 border-l-4 border-l-amber-500 bg-amber-50/35 dark:bg-amber-950/15'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
              }`}
            >
              {/* Header: Dokumen & Status */}
              <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800">
                <div className="min-w-0">
                  <span className="font-bold text-sm text-slate-900 dark:text-white block">
                    {DISTRIBUTION_DOC_TYPE_LABELS[item.document_type] || item.document_type}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-extrabold mt-1 ${
                      target === 'DISNAKER'
                        ? 'bg-rose-100 dark:bg-rose-950/60 text-[#C81E1E] dark:text-rose-400 border border-rose-200 dark:border-rose-900'
                        : 'bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-900'
                    }`}
                  >
                    <Buildings size={12} weight="bold" />
                    <span>Penerima: {DISTRIBUTION_TARGET_LABELS[target] || target}</span>
                  </span>
                </div>
                <Badge tone={STATUS_TONES[item.status] || 'neutral'}>
                  {DISTRIBUTION_STATUS_LABELS[item.status] || item.status}
                </Badge>
              </div>

              {/* Info Klien, Unit, dan Dokumen */}
              <div className="space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Klien / Booking:</span>
                  <span className="font-bold text-slate-900 dark:text-white text-right truncate max-w-[200px]">
                    {item.client_name || '-'} ({item.po_number || item.order_no || '-'})
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>Unit Objek:</span>
                  <span className="font-medium text-slate-800 dark:text-slate-200 text-right truncate max-w-[200px]">
                    {item.object_name || 'Unit Alat'} (SN: {item.serial_number || '-'})
                  </span>
                </div>
                {docNo && (
                  <div className="flex items-center justify-between text-[11px] font-mono text-slate-600 dark:text-slate-400">
                    <span>No. Dokumen:</span>
                    <span className="font-bold text-slate-900 dark:text-white">{docNo}</span>
                  </div>
                )}
                {item.dispatch_media && (
                  <div className="flex items-center justify-between pt-1 border-t border-slate-100 dark:border-slate-800/80 text-[11px]">
                    <span className="text-slate-500 dark:text-slate-400">Pengiriman:</span>
                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                      {DISPATCH_MEDIA_OPTIONS.find((o) => o.value === item.dispatch_media)?.label || item.dispatch_media}
                      {trackingRef ? ` (Resi: ${trackingRef})` : ''}
                    </span>
                  </div>
                )}
              </div>

              {/* Tombol Aksi Mobile: Aksi Operasional + Pratinjau & ActionMenu */}
              {(
                (canManageDistribution && ['BELUM_DIKIRIM', 'SIAP_DIKIRIM', 'PERLU_KIRIM_ULANG', 'DIKIRIM'].includes(item.status)) ||
                (item.order_id && hasBastAction && (onPreviewBast || onDownloadBast)) ||
                (canManageDistribution && suketRegistrationPath)
              ) && (
              <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                {canManageDistribution && ['BELUM_DIKIRIM', 'SIAP_DIKIRIM', 'PERLU_KIRIM_ULANG', 'DIKIRIM'].includes(item.status) && (
                  <Button
                    variant="primary"
                    size="sm"
                    touchFriendly
                    icon={PaperPlaneTilt}
                    onClick={() => onOpenUpdateModal(item)}
                    className="flex-1"
                  >
                    {item.status === 'DIKIRIM' ? 'Konfirmasi Penerimaan' : 'Catat Pengiriman'}
                  </Button>
                )}
                {item.order_id && hasBastAction && onPreviewBast && (
                  <Button
                    variant="secondary"
                    size="sm"
                    touchFriendly
                    icon={Eye}
                    onClick={() => onPreviewBast(item.order_id, item.po_number || item.order_no || item.client_name)}
                    className="flex-1"
                  >
                    Pratinjau BAST
                  </Button>
                )}
                {item.order_id && hasBastAction && onDownloadBast && (
                  <ActionMenu
                    label="Dokumen BAST"
                    items={[
                      {
                        label: 'Unduh BAST (PDF)',
                        icon: DownloadSimple,
                        onClick: () => onDownloadBast(item.order_id, item.po_number || item.order_no || item.client_name)
                      }
                    ]}
                  />
                )}
                {canManageDistribution && suketRegistrationPath && (
                  <Link
                    to={suketRegistrationPath}
                    className="min-h-11 px-3 inline-flex items-center justify-center rounded-xl bg-[#C81E1E] text-white text-xs font-bold hover:bg-[#a11616] transition-colors"
                  >
                    Catat Suket
                  </Link>
                )}
              </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Tampilan Desktop & Tablet: 5 Kolom Ringkas & Lega */}
      <div className="hidden sm:block">
        <TableWrapper>
          <TableHead>
            <tr>
              <TableCell isHeader>Dokumen &amp; Target</TableCell>
              <TableCell isHeader>Klien &amp; Unit Alat</TableCell>
              <TableCell isHeader>Ekspedisi &amp; Resi</TableCell>
              <TableCell isHeader>Status</TableCell>
              <TableCell isHeader align="right">Aksi</TableCell>
            </tr>
          </TableHead>
          <TableBody>
            {distributions.map((item) => {
              const target = item.target_destination || item.recipient_target || 'KLIEN';
              const docNo = item.document_no || item.bap_no || item.lhpp_no;
              const trackingRef = item.tracking_reference || item.tracking_number;
              const dispatchDate = item.dispatched_at || item.dispatch_date;
              const suketRegistrationPath = getSuketRegistrationPath(item, target);
              const isHighlighted = highlightObjectId && item.object_id === highlightObjectId;
              const attention = getDistributionAttention(item, suketRegistrationPath);
              const hasBastAction = item.document_type === 'BAP';
              return (
                <TableRow
                  key={item.id}
                  data-highlighted={isHighlighted ? 'true' : undefined}
                  className={
                    isHighlighted
                      ? 'bg-rose-50/80 dark:bg-rose-950/30 ring-1 ring-inset ring-[#C81E1E]/40'
                      : attention?.tone === 'danger'
                        ? 'bg-rose-50/45 dark:bg-rose-950/15'
                        : attention?.tone === 'warning'
                          ? 'bg-amber-50/45 dark:bg-amber-950/15'
                          : undefined
                  }
                >
                  <TableCell
                    className={
                      !isHighlighted && attention?.tone === 'danger'
                        ? 'border-l-[3px] border-l-[#C81E1E]'
                        : !isHighlighted && attention?.tone === 'warning'
                          ? 'border-l-[3px] border-l-amber-500'
                          : ''
                    }
                  >
                    <div className="space-y-1">
                      <span className="font-bold text-slate-900 dark:text-white block">
                        {DISTRIBUTION_DOC_TYPE_LABELS[item.document_type] || item.document_type}
                      </span>
                      {docNo && (
                        <span className="block text-[11px] font-mono text-slate-600 dark:text-slate-300">
                          {docNo}
                        </span>
                      )}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-extrabold ${
                            target === 'DISNAKER'
                              ? 'bg-rose-100 dark:bg-rose-950/60 text-[#C81E1E] dark:text-rose-400 border border-rose-200 dark:border-rose-900'
                              : 'bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-900'
                          }`}
                        >
                          <Buildings size={12} weight="bold" />
                          <span>{DISTRIBUTION_TARGET_LABELS[target] || target}</span>
                        </span>
                        {attention && (
                          <span className={`inline-flex items-center gap-1 text-[11px] font-semibold ${attention.tone === 'danger' ? 'text-[#C81E1E] dark:text-rose-400' : 'text-amber-700 dark:text-amber-400'}`}>
                            <span className={`h-1.5 w-1.5 rounded-full ${attention.tone === 'danger' ? 'bg-[#C81E1E]' : 'bg-amber-500'}`} />
                            {attention.label}
                          </span>
                        )}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="space-y-0.5">
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {item.client_name || '-'}
                      </p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300">
                        {item.object_name || 'Unit Alat'}
                        {item.serial_number ? ` · SN: ${item.serial_number}` : ''}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                        {item.po_number || item.order_no || '-'}
                      </p>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="space-y-0.5">
                      <p className="font-medium text-slate-800 dark:text-slate-200">
                        {item.dispatch_media ? (
                          DISPATCH_MEDIA_OPTIONS.find((o) => o.value === item.dispatch_media)?.label || item.dispatch_media
                        ) : (
                          <span className="text-slate-400 italic">Belum dikirim</span>
                        )}
                      </p>
                      {trackingRef && (
                        <p className="text-[11px] text-slate-600 dark:text-slate-400 font-mono">
                          Resi: {trackingRef}
                        </p>
                      )}
                      {dispatchDate && (
                        <p className="text-[10px] text-slate-400 dark:text-slate-500">
                          {formatDate(dispatchDate)}
                        </p>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge tone={STATUS_TONES[item.status] || 'neutral'}>
                      {DISTRIBUTION_STATUS_LABELS[item.status] || item.status}
                    </Badge>
                  </TableCell>
                  <TableCell align="right">
                    <div className="inline-flex items-center justify-end gap-1.5 whitespace-nowrap">
                      {canManageDistribution && ['BELUM_DIKIRIM', 'SIAP_DIKIRIM', 'PERLU_KIRIM_ULANG', 'DIKIRIM'].includes(item.status) ? (
                        <Button
                          variant="secondary"
                          size="xs"
                          icon={PaperPlaneTilt}
                          onClick={() => onOpenUpdateModal(item)}
                        >
                          {item.status === 'DIKIRIM' ? 'Konfirmasi Penerimaan' : 'Catat Pengiriman'}
                        </Button>
                      ) : (
                        <span className="text-[11px] text-[#86868B] dark:text-[#8E8E93] font-medium px-1.5">
                          {item.status === 'DITERIMA' ? 'Tuntas' : 'Monitoring'}
                        </span>
                      )}
                      {canManageDistribution && suketRegistrationPath && (
                        <Link
                          to={suketRegistrationPath}
                          className="min-h-8 px-2.5 inline-flex items-center justify-center rounded-lg bg-[#C81E1E] text-white text-[11px] font-bold hover:bg-[#a11616] transition-colors"
                        >
                          Catat Suket
                        </Link>
                      )}
                      {item.order_id && hasBastAction && (onPreviewBast || onDownloadBast) && (
                        <ActionMenu
                          label="Dokumen BAST"
                          items={[
                            onPreviewBast && {
                              label: 'Pratinjau BAST',
                              icon: Eye,
                              onClick: () => onPreviewBast(item.order_id, item.po_number || item.order_no || item.client_name)
                            },
                            onDownloadBast && {
                              label: 'Unduh BAST (PDF)',
                              icon: DownloadSimple,
                              onClick: () => onDownloadBast(item.order_id, item.po_number || item.order_no || item.client_name)
                            }
                          ]}
                        />
                      )}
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
