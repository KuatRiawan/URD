import {
  ArrowRight,
  CalendarCheck,
  CheckCircle,
  DownloadSimple,
  Eye,
  PaperPlaneTilt,
  Printer
} from '@phosphor-icons/react';
import { Link } from 'react-router';
import { Badge } from '../../../components/ui/Badge.jsx';
import { Button } from '../../../components/ui/Button.jsx';
import { ActionMenu } from '../../../components/ui/ActionMenu.jsx';
import { formatDate } from '../../../lib/utils/format.js';

export function groupDistributionsByUnit(distributions = []) {
  const map = new Map();

  for (const item of distributions) {
    const key = `${item.order_id}::${item.object_id}`;
    const target = item.target_destination || item.recipient_target || 'KLIEN';

    if (!map.has(key)) {
      map.set(key, {
        key,
        order_id: item.order_id,
        object_id: item.object_id,
        client_name: item.client_name || '-',
        po_number: item.po_number || '',
        order_no: item.order_no || '',
        object_name: item.object_name || 'Unit Alat',
        serial_number: item.serial_number || '',
        lhppNo: null,
        lhppId: null,
        lhppSourceFileId: null,
        lhppSourceFileMime: null,
        lhppSourceFileName: null,
        dinasRow: null,
        lhppClientRow: null,
        bapClientRow: null,
        suket: null,
        stage: 'READY_CLIENT'
      });
    }

    const group = map.get(key);
    if (item.document_type === 'LHPP') {
      group.lhppId = group.lhppId || item.document_id;
      group.lhppNo = group.lhppNo || item.document_no || item.lhpp_no || null;
      group.lhppSourceFileId = group.lhppSourceFileId || item.lhpp_source_file_id || null;
      group.lhppSourceFileMime = group.lhppSourceFileMime || item.lhpp_source_file_mime || null;
      group.lhppSourceFileName = group.lhppSourceFileName || item.lhpp_source_file_name || null;

      if (item.suket_id || item.suket_status || item.suket_no) {
        group.suket = {
          id: item.suket_id || null,
          suket_no: item.suket_no || null,
          status: item.suket_status || null,
          submitted_date: item.suket_submitted_date || null,
          issued_date: item.suket_issued_date || null,
          valid_until: item.suket_valid_until || null,
          distribution_status: item.suket_distribution_status || null,
          distributed_date: item.suket_distributed_date || null,
          issuer: item.suket_issuer || null
        };
      }

      if (target === 'DISNAKER') {
        group.dinasRow = item;
      } else if (target === 'KLIEN') {
        group.lhppClientRow = item;
      }
    } else if (item.document_type === 'BAP' && target === 'KLIEN') {
      group.bapClientRow = item;
    }
  }

  const units = [];
  for (const group of map.values()) {
    const clientRows = [group.lhppClientRow, group.bapClientRow].filter(Boolean);
    if (clientRows.length === 0) continue;

    const allReceived = clientRows.every((r) => r.status === 'DITERIMA');
    const anyInTransit = clientRows.some((r) => r.status === 'DIKIRIM');
    const anySent = clientRows.some((r) => ['DIKIRIM', 'DITERIMA'].includes(r.status));
    const waitingSuket = Boolean(group.dinasRow) && group.suket?.status !== 'TERBIT';

    if (allReceived) {
      group.stage = 'COMPLETED';
    } else if (anyInTransit) {
      group.stage = 'IN_TRANSIT';
    } else if (waitingSuket && !anySent) {
      group.stage = 'WAITING_SUKET';
    } else {
      group.stage = 'READY_CLIENT';
    }

    units.push(group);
  }

  return units;
}

const STAGE_META = {
  READY_CLIENT: { label: 'Siap Kirim Klien', tone: 'warning' },
  IN_TRANSIT: { label: 'Dalam Pengiriman', tone: 'info' },
  COMPLETED: { label: 'Diterima Klien', tone: 'success' },
  WAITING_SUKET: { label: 'Tunggu Suket', tone: 'neutral' }
};

export function DistributionWorkflowList({
  units = [],
  highlightObjectId = '',
  canManageDistribution,
  onPrintLhpp,
  onEditSuketValidity,
  onSendToClient,
  onPreviewBast,
  onDownloadBast
}) {
  return (
    <div className="space-y-3">
      {units.map((unit) => {
        const meta = STAGE_META[unit.stage] || STAGE_META.READY_CLIENT;
        const isHighlighted = highlightObjectId && unit.object_id === highlightObjectId;
        const clientRows = [unit.lhppClientRow, unit.bapClientRow].filter(Boolean);
        const primaryClientRow = unit.lhppClientRow || unit.bapClientRow;
        const hasBast = Boolean(unit.order_id && unit.bapClientRow);
        const hasIssuedSuket = unit.suket?.status === 'TERBIT';
        const refName = unit.po_number || unit.order_no || unit.client_name;
        const suketManageHref = unit.lhppId
          ? `/app/suket?view=register&lhppId=${encodeURIComponent(unit.lhppId)}&objectId=${encodeURIComponent(unit.object_id)}`
          : '/app/suket';

        const menuItems = [
          unit.stage === 'WAITING_SUKET' &&
            canManageDistribution &&
            primaryClientRow &&
            onSendToClient && {
              label: 'Kirim LHPP Duluan',
              icon: PaperPlaneTilt,
              onClick: () => onSendToClient(unit)
            },
          hasIssuedSuket &&
            unit.suket?.id &&
            canManageDistribution &&
            onEditSuketValidity && {
              label: 'Ubah Masa Berlaku Suket',
              icon: CalendarCheck,
              onClick: () => onEditSuketValidity(unit)
            },
          unit.lhppId &&
            onPrintLhpp && {
              label: 'Print / Unduh LHPP',
              icon: Printer,
              onClick: () => onPrintLhpp(unit)
            },
          hasBast &&
            onDownloadBast && {
              label: 'Unduh BAST (PDF)',
              icon: DownloadSimple,
              onClick: () => onDownloadBast(unit.order_id, refName)
            }
        ].filter(Boolean);

        return (
          <div
            key={unit.key}
            data-highlighted={isHighlighted ? 'true' : undefined}
            className={`rounded-2xl border p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-colors space-y-3 ${
              isHighlighted
                ? 'border-[#C81E1E] ring-2 ring-[#C81E1E]/20 bg-rose-50/40 dark:bg-rose-950/20'
                : 'border-black/[0.08] dark:border-white/[0.10] bg-white dark:bg-[#151821]'
            }`}
          >
            {/* Header Info & Stage Badge */}
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-bold text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                    {unit.client_name}
                  </h3>
                  <Badge tone={meta.tone}>{meta.label}</Badge>
                </div>
                <p className="text-xs text-[#6E6E73] dark:text-[#98989D]">
                  <span className="font-semibold text-[#1D1D1F] dark:text-slate-200">
                    {unit.object_name}
                  </span>
                  {unit.serial_number ? ` · SN: ${unit.serial_number}` : ''}
                </p>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-mono text-[#6E6E73] dark:text-[#98989D]">
                  <span>Booking: {unit.po_number || unit.order_no || '-'}</span>
                  {unit.lhppNo && <span>LHPP: {unit.lhppNo}</span>}
                </div>
              </div>

              {/* Status Suket & Pengingat Perpanjangan */}
              {hasIssuedSuket ? (
                <div className="flex flex-col sm:items-end gap-1 rounded-xl border border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 px-3 py-2 text-[11px] shrink-0">
                  <div className="flex items-center gap-1.5 font-semibold text-emerald-800 dark:text-emerald-300">
                    <CheckCircle size={13} weight="fill" className="shrink-0" />
                    <span className="font-mono">{unit.suket.suket_no || 'Suket Terbit'}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-emerald-700 dark:text-emerald-400">
                    <span>
                      Berlaku s.d.{' '}
                      <strong>
                        {unit.suket.valid_until ? formatDate(unit.suket.valid_until) : '-'}
                      </strong>
                    </span>
                    {unit.suket.valid_until && (
                      <span className="px-1.5 py-0.5 rounded-full bg-emerald-200/70 dark:bg-emerald-900/70 text-[10px] font-bold">
                        Aktif di Pengingat
                      </span>
                    )}
                  </div>
                </div>
              ) : unit.dinasRow ? (
                <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/50 px-3 py-1.5 text-[11px] text-slate-600 dark:text-slate-300 shrink-0">
                  Suket belum terbit di Disnaker
                </div>
              ) : null}
            </div>

            {/* Footer Metadata + Contextual Client Actions */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2.5 border-t border-black/[0.05] dark:border-white/[0.07]">
              <div className="text-[11px] text-[#6E6E73] dark:text-[#98989D] space-y-0.5">
                {unit.stage === 'READY_CLIENT' && (
                  <span>
                    {clientRows.length > 1
                      ? 'Paket Suket, LHPP & BAP siap dikirim ke klien.'
                      : 'Dokumen siap dikirim ke klien.'}
                  </span>
                )}
                {unit.stage === 'IN_TRANSIT' && (
                  <span>
                    Paket sedang dikirim ke klien
                    {primaryClientRow?.dispatched_at
                      ? ` (${formatDate(primaryClientRow.dispatched_at)})`
                      : ''}
                    {primaryClientRow?.tracking_reference
                      ? ` · Resi: ${primaryClientRow.tracking_reference}`
                      : ''}.
                  </span>
                )}
                {unit.stage === 'WAITING_SUKET' && (
                  <span>Proses penerbitan dilakukan terlebih dahulu di menu Suket Disnaker.</span>
                )}
                {unit.stage === 'COMPLETED' && (
                  <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                    Seluruh dokumen telah diterima klien
                    {primaryClientRow?.dispatched_at
                      ? ` (${formatDate(primaryClientRow.dispatched_at)})`
                      : ''}.
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {unit.stage === 'READY_CLIENT' && (
                  <>
                    {hasBast && onPreviewBast && (
                      <Button
                        variant="secondary"
                        size="sm"
                        icon={Eye}
                        onClick={() => onPreviewBast(unit.order_id, refName)}
                      >
                        BAST
                      </Button>
                    )}
                    {canManageDistribution && primaryClientRow && onSendToClient && (
                      <Button
                        variant="primary"
                        size="sm"
                        icon={PaperPlaneTilt}
                        onClick={() => onSendToClient(unit)}
                      >
                        Kirim ke Klien
                      </Button>
                    )}
                  </>
                )}

                {unit.stage === 'IN_TRANSIT' && (
                  <>
                    {hasBast && onPreviewBast && (
                      <Button
                        variant="secondary"
                        size="sm"
                        icon={Eye}
                        onClick={() => onPreviewBast(unit.order_id, refName)}
                      >
                        BAST
                      </Button>
                    )}
                    {canManageDistribution && primaryClientRow && onSendToClient && (
                      <Button
                        variant="primary"
                        size="sm"
                        icon={PaperPlaneTilt}
                        onClick={() => onSendToClient(unit)}
                      >
                        Konfirmasi Diterima
                      </Button>
                    )}
                  </>
                )}

                {unit.stage === 'WAITING_SUKET' && (
                  <Link
                    to={suketManageHref}
                    className="min-h-9 px-3 inline-flex items-center gap-1.5 rounded-xl border border-black/[0.10] dark:border-white/[0.12] bg-white dark:bg-[#1E222D] text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-slate-50 dark:hover:bg-white/[0.06] transition-colors"
                  >
                    <span>Proses di Menu Suket</span>
                    <ArrowRight size={13} weight="bold" />
                  </Link>
                )}

                {unit.stage === 'COMPLETED' && hasBast && onPreviewBast && (
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={Eye}
                    onClick={() => onPreviewBast(unit.order_id, refName)}
                  >
                    BAST
                  </Button>
                )}

                {menuItems.length > 0 && (
                  <ActionMenu label="Aksi lainnya" items={menuItems} />
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
