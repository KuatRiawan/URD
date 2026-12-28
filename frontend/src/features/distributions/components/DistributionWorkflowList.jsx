import {
  CheckCircle,
  DownloadSimple,
  Eye,
  PaperPlaneTilt,
  Printer,
  ShieldCheck
} from '@phosphor-icons/react';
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
        stage: 'COMPLETED'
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

  for (const group of map.values()) {
    const dinasPending =
      Boolean(group.dinasRow) &&
      ['BELUM_DIKIRIM', 'SIAP_DIKIRIM', 'PERLU_KIRIM_ULANG'].includes(group.dinasRow.status);
    const waitingSuket =
      Boolean(group.dinasRow) && group.suket?.status !== 'TERBIT';
    const clientRows = [group.lhppClientRow, group.bapClientRow].filter(Boolean);
    const clientPending = clientRows.some((r) => r.status !== 'DITERIMA');

    if (dinasPending) {
      group.stage = 'NEED_DINAS';
    } else if (waitingSuket) {
      group.stage = 'WAITING_SUKET';
    } else if (clientPending) {
      group.stage = 'NEED_CLIENT';
    } else {
      group.stage = 'COMPLETED';
    }
  }

  return [...map.values()];
}

const STAGE_META = {
  NEED_DINAS: { label: 'Kirim ke Dinas', tone: 'warning', step: 1 },
  WAITING_SUKET: { label: 'Menunggu Suket', tone: 'info', step: 2 },
  NEED_CLIENT: { label: 'Kirim ke Klien', tone: 'warning', step: 3 },
  COMPLETED: { label: 'Selesai', tone: 'success', step: 4 }
};

function StepPill({ index, label, state }) {
  const styles =
    state === 'done'
      ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900/70'
      : state === 'active'
        ? 'bg-rose-50 dark:bg-rose-950/40 text-[#C81E1E] dark:text-rose-300 border-[#C81E1E]/35 font-bold'
        : 'bg-slate-50 dark:bg-slate-800/60 text-slate-400 dark:text-slate-500 border-slate-200/80 dark:border-slate-700/60';

  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10.5px] whitespace-nowrap ${styles}`}>
      {state === 'done' ? (
        <CheckCircle size={12} weight="fill" className="shrink-0" />
      ) : (
        <span className="font-bold tabular-nums">{index}.</span>
      )}
      <span>{label}</span>
    </span>
  );
}

export function DistributionWorkflowList({
  units = [],
  highlightObjectId = '',
  canManageDistribution,
  onPrintLhpp,
  onSendToDinas,
  onRecordSuket,
  onSendToClient,
  onPreviewBast,
  onDownloadBast
}) {
  return (
    <div className="space-y-3">
      {units.map((unit) => {
        const meta = STAGE_META[unit.stage] || STAGE_META.COMPLETED;
        const isHighlighted = highlightObjectId && unit.object_id === highlightObjectId;
        const clientRows = [unit.lhppClientRow, unit.bapClientRow].filter(Boolean);
        const primaryClientRow = unit.lhppClientRow || unit.bapClientRow;
        const clientAlreadySent =
          primaryClientRow?.status === 'DIKIRIM' ||
          clientRows.some((r) => r.status === 'DIKIRIM');
        const hasBast = Boolean(unit.order_id && unit.bapClientRow);
        const refName = unit.po_number || unit.order_no || unit.client_name;

        const step1State = !unit.dinasRow
          ? 'done'
          : ['DIKIRIM', 'DITERIMA'].includes(unit.dinasRow.status)
            ? 'done'
            : 'active';
        const step2State = !unit.dinasRow
          ? 'done'
          : unit.suket?.status === 'TERBIT'
            ? 'done'
            : step1State === 'done'
              ? 'active'
              : 'pending';
        const step3State =
          clientRows.length === 0 || clientRows.every((r) => r.status === 'DITERIMA')
            ? 'done'
            : step2State === 'done'
              ? 'active'
              : 'pending';

        const menuItems = [
          unit.lhppId && onPrintLhpp && unit.stage !== 'NEED_DINAS' && unit.stage !== 'WAITING_SUKET' && {
            label: 'Print / Unduh LHPP',
            icon: Printer,
            onClick: () => onPrintLhpp(unit)
          },
          hasBast && onPreviewBast && {
            label: 'Pratinjau BAST',
            icon: Eye,
            onClick: () => onPreviewBast(unit.order_id, refName)
          },
          hasBast && onDownloadBast && {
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
                : unit.stage === 'COMPLETED'
                  ? 'border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-[#151821]'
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
                  {unit.suket?.suket_no && (
                    <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                      Suket: {unit.suket.suket_no}
                      {unit.suket.valid_until ? ` (s.d. ${formatDate(unit.suket.valid_until)})` : ''}
                    </span>
                  )}
                </div>
              </div>

              {/* Compact 3-Step Indicator */}
              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                {unit.dinasRow && (
                  <>
                    <StepPill index={1} label="LHPP ke Dinas" state={step1State} />
                    <StepPill index={2} label="Suket Terbit" state={step2State} />
                  </>
                )}
                <StepPill index={unit.dinasRow ? 3 : 1} label="Kirim ke Klien" state={step3State} />
              </div>
            </div>

            {/* Footer Metadata + Contextual Actions */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2.5 border-t border-black/[0.05] dark:border-white/[0.07]">
              <div className="text-[11px] text-[#6E6E73] dark:text-[#98989D] space-y-0.5">
                {unit.stage === 'NEED_DINAS' && (
                  <span>Cetak atau unduh LHPP yang sudah di-ACC AK3, lalu kirim ke Disnaker.</span>
                )}
                {unit.stage === 'WAITING_SUKET' && (
                  <span>
                    Dikirim ke Dinas{unit.dinasRow?.dispatched_at ? ` pada ${formatDate(unit.dinasRow.dispatched_at)}` : ''}
                    {unit.dinasRow?.tracking_reference ? ` · Ref: ${unit.dinasRow.tracking_reference}` : ''}.
                  </span>
                )}
                {unit.stage === 'NEED_CLIENT' && (
                  <span>
                    {clientAlreadySent
                      ? `Paket sudah dikirim ke klien${primaryClientRow?.dispatched_at ? ` (${formatDate(primaryClientRow.dispatched_at)})` : ''} — tinggal konfirmasi diterima.`
                      : `${clientRows.length > 1 ? 'Paket LHPP + BAP' : 'Dokumen'} siap dikirim ke klien.`}
                  </span>
                )}
                {unit.stage === 'COMPLETED' && (
                  <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                    Seluruh dokumen telah diterima klien
                    {primaryClientRow?.dispatched_at ? ` (${formatDate(primaryClientRow.dispatched_at)})` : ''}.
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {unit.stage === 'NEED_DINAS' && (
                  <>
                    {unit.lhppId && onPrintLhpp && (
                      <Button
                        variant="secondary"
                        size="sm"
                        icon={Printer}
                        onClick={() => onPrintLhpp(unit)}
                      >
                        Print / Unduh LHPP
                      </Button>
                    )}
                    {canManageDistribution && unit.dinasRow && onSendToDinas && (
                      <Button
                        variant="primary"
                        size="sm"
                        icon={PaperPlaneTilt}
                        onClick={() => onSendToDinas(unit.dinasRow)}
                      >
                        Kirim ke Dinas
                      </Button>
                    )}
                  </>
                )}

                {unit.stage === 'WAITING_SUKET' && (
                  <>
                    {unit.lhppId && onPrintLhpp && (
                      <Button
                        variant="secondary"
                        size="sm"
                        icon={Printer}
                        onClick={() => onPrintLhpp(unit)}
                      >
                        Print / Unduh LHPP
                      </Button>
                    )}
                    {canManageDistribution && unit.dinasRow && onRecordSuket && (
                      <Button
                        variant="primary"
                        size="sm"
                        icon={ShieldCheck}
                        onClick={() => onRecordSuket(unit)}
                      >
                        Catat Suket Terbit
                      </Button>
                    )}
                  </>
                )}

                {unit.stage === 'NEED_CLIENT' && (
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
                        {clientAlreadySent ? 'Konfirmasi Diterima' : 'Kirim ke Klien'}
                      </Button>
                    )}
                  </>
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
