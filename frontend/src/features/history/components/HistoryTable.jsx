import {
  Eye,
  FilePdf
} from '@phosphor-icons/react';
import { Badge } from '../../../components/ui/Badge.jsx';
import { Button } from '../../../components/ui/Button.jsx';
import {
  TableWrapper,
  TableHead,
  TableBody,
  TableRow,
  TableCell
} from '../../../components/ui/TableWrapper.jsx';
import { formatDate, SERVICE_TYPE_LABELS } from '../../../lib/utils/format.js';

function getConclusionLabel(item) {
  if (item.conclusion === 'MEMENUHI_SYARAT') return 'Memenuhi Syarat';
  if (item.conclusion === 'TIDAK_MEMENUHI_SYARAT') return 'Tidak Memenuhi';
  if (item.conclusion) return item.conclusion.replace(/_/g, ' ');
  if (item.inspection_status === 'DRAF') return 'Draf';
  if (item.inspection_status === 'TERKIRIM') return 'Terkirim';
  return item.inspection_status || '-';
}

function getConclusionTone(item) {
  if (item.conclusion === 'TIDAK_MEMENUHI_SYARAT') return 'danger';
  if (item.conclusion === 'MEMENUHI_SYARAT' || item.conclusion) return 'success';
  if (item.inspection_status === 'TERKIRIM') return 'info';
  return 'neutral';
}

export function HistoryTable({ items, downloadPdf, onSelectRecord }) {
  return (
    <div className="space-y-4">
      {/* Tampilan Mobile: Kartu Ringkas */}
      <div className="md:hidden space-y-3">
        {items.map((item) => {
          const effectiveValidity =
            item.suket_valid_until ||
            item.next_inspection_date ||
            item.recommended_valid_until;
          const inspectedDate = item.inspected_at || item.submitted_at;

          return (
            <div
              key={item.inspection_id}
              className="rounded-2xl border border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-[#151821] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2 pb-2 border-b border-black/[0.05] dark:border-white/[0.06]">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                    {item.object_name}
                  </p>
                  <p className="text-[11px] text-[#6E6E73] dark:text-[#98989D] truncate mt-0.5">
                    <span className="font-mono font-semibold text-[#C81E1E] dark:text-rose-400">
                      {item.po_number || item.order_no}
                    </span>{' '}
                    · {item.client_name}
                  </p>
                </div>
                <Badge tone={getConclusionTone(item)} size="xs" className="shrink-0">
                  {getConclusionLabel(item)}
                </Badge>
              </div>

              <div className="flex items-center justify-between text-[11px] text-[#6E6E73] dark:text-[#98989D]">
                <span className="truncate">
                  {SERVICE_TYPE_LABELS[item.service_type] || item.service_type} · {item.inspector_name}
                </span>
                {inspectedDate && (
                  <span className="tabular-nums shrink-0 ml-2">{formatDate(inspectedDate)}</span>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-black/[0.05] dark:border-white/[0.06]">
                <div className="flex items-center gap-1.5">
                  {item.bap_id && (
                    <Button
                      variant="secondary"
                      size="xs"
                      icon={FilePdf}
                      onClick={() =>
                        downloadPdf(
                          `/bap/${item.bap_id}/pdf`,
                          `${(item.bap_no || 'BAP').replace(/\//g, '-')}.pdf`
                        )
                      }
                    >
                      BAP
                    </Button>
                  )}
                  {item.lhpp_id && (
                    <Button
                      variant="secondary"
                      size="xs"
                      icon={FilePdf}
                      onClick={() =>
                        downloadPdf(
                          `/lhpp/${item.lhpp_id}/pdf`,
                          `${(item.lhpp_no || 'Draf-LHPP').replace(/\//g, '-')}.pdf`
                        )
                      }
                    >
                      LHPP
                    </Button>
                  )}
                  {!item.bap_id && !item.lhpp_id && (
                    <span className="text-[11px] text-[#86868B]">
                      {effectiveValidity ? `Berlaku s.d. ${formatDate(effectiveValidity)}` : 'Belum ada dokumen'}
                    </span>
                  )}
                </div>

                <Button
                  variant="ghost"
                  size="xs"
                  icon={Eye}
                  onClick={() => onSelectRecord(item)}
                >
                  Detail
                </Button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Tampilan Desktop: 5 Kolom Ringkas & Lega */}
      <div className="hidden md:block">
        <TableWrapper>
          <TableHead>
            <tr>
              <TableCell isHeader className="min-w-[240px]">Unit Alat &amp; Booking</TableCell>
              <TableCell isHeader className="min-w-[170px]">Pemeriksaan</TableCell>
              <TableCell isHeader className="w-[180px]">Hasil &amp; Masa Berlaku</TableCell>
              <TableCell isHeader className="w-[155px]">Dokumen</TableCell>
              <TableCell isHeader align="right" className="w-[90px]">Aksi</TableCell>
            </tr>
          </TableHead>
          <TableBody>
            {items.map((item) => {
              const effectiveValidity =
                item.suket_valid_until ||
                item.next_inspection_date ||
                item.recommended_valid_until;
              const inspectedDate = item.inspected_at || item.submitted_at;

              return (
                <TableRow
                  key={item.inspection_id}
                  isClickable
                  onClick={() => onSelectRecord(item)}
                >
                  {/* Kolom 1: Unit Alat & Booking */}
                  <TableCell className="text-xs">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] truncate max-w-[200px]">
                        {item.object_name}
                      </span>
                      {item.category_code && (
                        <span className="px-1.5 py-0.5 rounded bg-[#F5F5F7] dark:bg-white/[0.06] text-[10px] font-semibold text-[#6E6E73] dark:text-[#98989D] shrink-0">
                          {item.category_code}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[#6E6E73] dark:text-[#98989D] truncate max-w-[260px] mt-0.5">
                      <span className="font-mono font-semibold text-[#C81E1E] dark:text-rose-400">
                        {item.po_number || item.order_no}
                      </span>{' '}
                      · {item.client_name}
                    </div>
                    {item.serial_number && (
                      <div className="text-[11px] font-mono text-[#86868B] dark:text-[#8E8E93] truncate max-w-[240px]">
                        SN: {item.serial_number}
                      </div>
                    )}
                  </TableCell>

                  {/* Kolom 2: Pemeriksaan & Inspector */}
                  <TableCell className="text-xs">
                    <div className="font-medium text-[#1D1D1F] dark:text-[#F5F5F7] whitespace-nowrap">
                      {SERVICE_TYPE_LABELS[item.service_type] || item.service_type}
                    </div>
                    <div className="text-[11px] text-[#6E6E73] dark:text-[#98989D] truncate max-w-[180px] mt-0.5">
                      {item.inspector_name}
                      {inspectedDate ? ` · ${formatDate(inspectedDate)}` : ''}
                    </div>
                  </TableCell>

                  {/* Kolom 3: Hasil & Masa Berlaku */}
                  <TableCell className="text-xs whitespace-nowrap">
                    <Badge tone={getConclusionTone(item)} size="xs">
                      {getConclusionLabel(item)}
                    </Badge>
                    <div className="text-[11px] text-[#6E6E73] dark:text-[#98989D] tabular-nums mt-1">
                      {effectiveValidity ? (
                        <>
                          Berlaku: <strong className="text-[#1D1D1F] dark:text-[#F5F5F7]">{formatDate(effectiveValidity)}</strong>
                        </>
                      ) : (
                        <span className="text-[#86868B] dark:text-[#8E8E93]">Belum ada tanggal berlaku</span>
                      )}
                    </div>
                  </TableCell>

                  {/* Kolom 4: Dokumen PDF (Ringkas & Klik-Langsung) */}
                  <TableCell className="text-xs whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                    <div className="flex items-center gap-1.5">
                      {item.bap_id && (
                        <button
                          type="button"
                          title={`Pratinjau & Unduh ${item.bap_no || 'BAP'}`}
                          onClick={() =>
                            downloadPdf(
                              `/bap/${item.bap_id}/pdf`,
                              `${(item.bap_no || 'BAP').replace(/\//g, '-')}.pdf`
                            )
                          }
                          className="inline-flex items-center gap-1 h-7 px-2 rounded-lg border border-black/[0.08] dark:border-white/[0.10] bg-white dark:bg-[#1C1F2B] text-[11px] font-semibold text-[#C81E1E] dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
                        >
                          <FilePdf size={13} weight="bold" />
                          <span>BAP</span>
                        </button>
                      )}
                      {item.lhpp_id && (
                        <button
                          type="button"
                          title={`Pratinjau & Unduh ${item.lhpp_no || 'LHPP'}`}
                          onClick={() =>
                            downloadPdf(
                              `/lhpp/${item.lhpp_id}/pdf`,
                              `${(item.lhpp_no || 'Draf-LHPP').replace(/\//g, '-')}.pdf`
                            )
                          }
                          className="inline-flex items-center gap-1 h-7 px-2 rounded-lg border border-black/[0.08] dark:border-white/[0.10] bg-white dark:bg-[#1C1F2B] text-[11px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-[#F5F5F7] dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                        >
                          <FilePdf size={13} weight="bold" />
                          <span>LHPP</span>
                        </button>
                      )}
                      {!item.bap_id && !item.lhpp_id && (
                        <span className="text-[11px] text-[#86868B] dark:text-[#8E8E93]">Belum terbit</span>
                      )}
                    </div>
                  </TableCell>

                  {/* Kolom 5: Aksi */}
                  <TableCell align="right" className="whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                    <Button
                      variant="secondary"
                      size="xs"
                      icon={Eye}
                      onClick={() => onSelectRecord(item)}
                    >
                      Detail
                    </Button>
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
