import { DownloadSimple, Eye } from '@phosphor-icons/react';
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
import { PaginationBar } from '../../../components/feedback/StateViews.jsx';
import { formatBookingRef, formatDate, formatDateTime, ORDER_STATUS_LABELS, SERVICE_TYPE_LABELS } from '../../../lib/utils/format.js';
import { STATUS_TONE } from '../orderConstants.js';

export function OrderTable({
  orders,
  openOrderDetail,
  handlePreviewAssignmentPdf,
  handleDownloadAssignmentPdf,
  handleDownloadBastPdf,
  page,
  limit = 15,
  total = 0,
  onPageChange,
  user
}) {
  const isMarketing = user?.role === 'MARKETING';
  const isInspector = ['AHLI_K3', 'INSPECTOR'].includes(user?.role);
  const detailLabel = 'Detail';

  const getOrderAttention = (order) => {
    if (['SELESAI', 'DIBATALKAN'].includes(order.status)) return null;
    const hasAssignments = Array.isArray(order.assignments) && order.assignments.length > 0;
    const hasSchedule = Boolean(
      order.start_at || order.planned_date || Number(order.activity_count || 0) > 0
    );
    const pastSchedulingStage = ['SEDANG_DIPERIKSA', 'MENUNGGU_LAPORAN', 'MENUNGGU_DOKUMEN'].includes(order.status);
    if (['ORDER_BARU', 'TERDAFTAR'].includes(order.status) || (!hasSchedule && !pastSchedulingStage)) {
      return { tone: 'danger', label: 'Perlu dijadwalkan' };
    }
    if (!hasAssignments) {
      return { tone: 'warning', label: 'Belum ada petugas' };
    }
    return null;
  };

  const formatOrderSchedule = (order) => {
    if (order.planned_date) {
      const dateStr = formatDate(order.planned_date);
      return order.planned_start_time
        ? `${dateStr} · ${String(order.planned_start_time).slice(0, 5)} WIB`
        : dateStr;
    }
    if (order.start_at) return formatDateTime(order.start_at);
    return 'Belum dijadwalkan';
  };

  return (
    <div className="space-y-4">
      {/* Tampilan Mobile: Kartu Responsif Touch-Friendly */}
      <div className="sm:hidden space-y-3">
        {orders.map((order) => {
          const prog = order.unitProgress || {};
          const hasAssignments = Array.isArray(order.assignments) && order.assignments.length > 0;
          const isCompleted = order.status === 'SELESAI';
          const attention = getOrderAttention(order);
          return (
            <div
              key={order.id}
              onClick={() => openOrderDetail(order.id)}
              className={`rounded-2xl border p-4 shadow-xs hover:border-slate-300 dark:hover:border-slate-700 active:scale-[0.99] transition-all cursor-pointer ${
                attention?.tone === 'danger'
                  ? 'border-slate-200 dark:border-slate-800 border-l-4 border-l-[#C81E1E] bg-rose-50/35 dark:bg-rose-950/15'
                  : attention?.tone === 'warning'
                    ? 'border-slate-200 dark:border-slate-800 border-l-4 border-l-amber-500 bg-amber-50/35 dark:bg-amber-950/15'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
              }`}
            >
              {/* Ringkasan nomor dokumen Booking dan status */}
              <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800">
                <div className="min-w-0">
                  <span className="whitespace-normal [overflow-wrap:anywhere] font-mono font-bold text-sm text-[#C81E1E] dark:text-red-400 block">
                    {order.booking_document_type === 'NON_PO'
                      ? 'Non PO'
                      : order.booking_document_type === 'PO_SP'
                        ? 'PO/SPK'
                        : order.booking_document_type || 'PO'} · {formatBookingRef(order.po_number, order.order_no)}
                  </span>
                  <span className="text-[11px] font-sans text-slate-500 dark:text-slate-400">
                    {formatDate(order.po_date || order.requested_date)}
                  </span>
                  {attention && (
                    <span className={`mt-1 inline-flex items-center gap-1.5 text-[11px] font-semibold ${attention.tone === 'danger' ? 'text-[#C81E1E] dark:text-rose-400' : 'text-amber-700 dark:text-amber-400'}`}>
                      <span className={`h-1.5 w-1.5 rounded-full ${attention.tone === 'danger' ? 'bg-[#C81E1E]' : 'bg-amber-500'}`} />
                      {attention.label}
                    </span>
                  )}
                </div>
                <Badge tone={STATUS_TONE[order.status] || 'neutral'}>
                  {ORDER_STATUS_LABELS[order.status] || order.status}
                </Badge>
              </div>

              {/* Isi Kartu: Info Klien & Layanan */}
              <div className="py-2.5 space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Klien</span>
                  <span className="font-bold text-slate-900 dark:text-slate-100 text-right truncate max-w-[200px]">
                    {order.client_name}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Layanan</span>
                  <span className="text-slate-700 dark:text-slate-300 font-medium">
                    {SERVICE_TYPE_LABELS[order.service_type] || order.service_type}
                  </span>
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Progres Alat</span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      {prog.completed || 0} / {prog.totalUnits || order.object_count || 0} Unit Selesai
                    </span>
                  </div>
                  <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        (prog.totalUnits || order.object_count) > 0 &&
                        (prog.completed || 0) === (prog.totalUnits || order.object_count)
                          ? 'bg-emerald-500'
                          : 'bg-[#C81E1E]'
                      }`}
                      style={{
                        width: `${
                          (prog.totalUnits || order.object_count) > 0
                            ? Math.round(
                                ((prog.completed || 0) / (prog.totalUnits || order.object_count)) * 100
                              )
                            : 0
                        }%`
                      }}
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Tgl Dokumen</span>
                  <span className="text-slate-600 dark:text-slate-400">
                    {formatDate(order.po_date || order.requested_date)}
                  </span>
                </div>
              </div>

              {/* Footer Kartu & Tombol Aksi */}
              <div
                className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2"
                onClick={(e) => e.stopPropagation()}
              >
                <Button
                  variant="secondary"
                  size="sm"
                  touchFriendly
                  icon={Eye}
                  onClick={() => openOrderDetail(order.id)}
                  className="flex-1"
                >
                  {detailLabel}
                </Button>
                {((!isMarketing && hasAssignments) || (isCompleted && !isInspector && handleDownloadBastPdf)) && (
                  <ActionMenu
                    label="Dokumen Booking"
                    items={[
                      !isMarketing && hasAssignments && {
                        label: 'Pratinjau Surat Tugas',
                        icon: Eye,
                        onClick: () =>
                          (handlePreviewAssignmentPdf || handleDownloadAssignmentPdf)(
                            order.id,
                            order.order_no,
                            order.po_number
                          )
                      },
                      isCompleted && !isInspector && handleDownloadBastPdf && {
                        label: 'BAST (PDF)',
                        icon: DownloadSimple,
                        onClick: () => handleDownloadBastPdf(order.id, order.po_number, order.order_no)
                      }
                    ]}
                  />
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Tampilan Desktop & Tablet: Tabel Lengkap */}
      <div className="hidden sm:block">
        <TableWrapper>
          <TableHead>
            <tr>
              <TableCell isHeader className="!px-3 min-w-[160px]">Nomor Dokumen &amp; Booking</TableCell>
              <TableCell isHeader className="!px-3 min-w-[165px]">Klien &amp; Layanan</TableCell>
              <TableCell isHeader className="!px-3 min-w-[145px]">Progres Unit</TableCell>
              <TableCell isHeader className="!px-3 min-w-[120px]">Ahli K3</TableCell>
              <TableCell isHeader className="!px-3 w-[125px]">Status</TableCell>
              <TableCell isHeader align="right" className="!px-3 w-[90px]">Aksi</TableCell>
            </tr>
          </TableHead>
          <TableBody>
            {orders.map((order) => {
              const prog = order.unitProgress || {};
              const hasAssignments = Array.isArray(order.assignments) && order.assignments.length > 0;
              const isCompleted = order.status === 'SELESAI';
              const attention = getOrderAttention(order);
              return (
                <TableRow
                  key={order.id}
                  isClickable
                  onClick={() => openOrderDetail(order.id)}
                  className={
                    attention?.tone === 'danger'
                      ? 'bg-rose-50/45 dark:bg-rose-950/15'
                      : attention?.tone === 'warning'
                        ? 'bg-amber-50/45 dark:bg-amber-950/15'
                        : ''
                  }
                >
                  <TableCell
                    className={`!px-3 font-mono text-xs whitespace-nowrap ${
                      attention?.tone === 'danger'
                        ? 'border-l-[3px] border-l-[#C81E1E]'
                        : attention?.tone === 'warning'
                          ? 'border-l-[3px] border-l-amber-500'
                          : ''
                    }`}
                  >
                    <div className="whitespace-normal [overflow-wrap:anywhere] font-bold text-[#C81E1E] dark:text-red-400">
                      {order.booking_document_type === 'NON_PO'
                        ? 'Non PO'
                        : order.booking_document_type === 'PO_SP'
                          ? 'PO/SPK'
                          : order.booking_document_type || 'PO'} · {formatBookingRef(order.po_number, order.order_no)}
                    </div>
                    <div className="text-[11px] text-[#6E6E73] dark:text-[#98989D] mt-0.5 font-sans">
                      {formatDate(order.po_date || order.requested_date)}
                    </div>
                    {attention && (
                      <div className={`mt-1 inline-flex items-center gap-1.5 font-sans text-[11px] font-semibold ${attention.tone === 'danger' ? 'text-[#C81E1E] dark:text-rose-400' : 'text-amber-700 dark:text-amber-400'}`}>
                        <span className={`h-1.5 w-1.5 rounded-full ${attention.tone === 'danger' ? 'bg-[#C81E1E]' : 'bg-amber-500'}`} />
                        {attention.label}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="!px-3 text-xs">
                    <div className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] truncate max-w-[180px]">
                      {order.client_name}
                    </div>
                    <div className="text-[11px] text-[#6E6E73] dark:text-[#98989D] truncate max-w-[180px] mt-0.5">
                      {SERVICE_TYPE_LABELS[order.service_type] || order.service_type}
                    </div>
                  </TableCell>
                  <TableCell className="!px-3 text-xs text-slate-700 dark:text-slate-300">
                    <div className="flex items-center justify-between gap-2 font-bold text-slate-900 dark:text-white">
                      <span>{prog.completed || 0} / {prog.totalUnits || order.object_count || 0} Unit Selesai</span>
                      <span className="text-[11px] font-mono text-slate-500 font-normal">
                        {(prog.totalUnits || order.object_count) > 0
                          ? Math.round(
                              ((prog.completed || 0) / (prog.totalUnits || order.object_count)) * 100
                            )
                          : 0}
                        %
                      </span>
                    </div>
                    <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden my-1.5">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          (prog.totalUnits || order.object_count) > 0 &&
                          (prog.completed || 0) === (prog.totalUnits || order.object_count)
                            ? 'bg-emerald-500'
                            : 'bg-[#C81E1E]'
                        }`}
                        style={{
                          width: `${
                            (prog.totalUnits || order.object_count) > 0
                              ? Math.round(
                                  ((prog.completed || 0) / (prog.totalUnits || order.object_count)) * 100
                                )
                              : 0
                          }%`
                        }}
                      />
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {formatOrderSchedule(order)}
                    </div>
                  </TableCell>
                  <TableCell className="!px-3 text-xs">
                    {(order.assignments || []).length === 0 ? (
                      <span className="text-[#86868B] dark:text-[#8E8E93]">Belum ditugaskan</span>
                    ) : (
                      <div className="space-y-0.5">
                        {(order.assignments || []).map((asg) => (
                          <div key={asg.id} className="font-medium text-[#1D1D1F] dark:text-[#F5F5F7] truncate max-w-[135px]">
                            {asg.fullName}
                          </div>
                        ))}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="!px-3">
                    <Badge tone={STATUS_TONE[order.status] || 'neutral'}>
                      {ORDER_STATUS_LABELS[order.status] || order.status}
                    </Badge>
                  </TableCell>
                  <TableCell align="right" className="!px-3" onClick={(e) => e.stopPropagation()}>
                    <div className="inline-flex items-center gap-1.5 justify-end whitespace-nowrap">
                      <Button
                        variant="secondary"
                        size="xs"
                        icon={Eye}
                        onClick={() => openOrderDetail(order.id)}
                      >
                        {detailLabel}
                      </Button>
                      {((!isMarketing && hasAssignments) || (isCompleted && !isInspector && handleDownloadBastPdf)) && (
                        <ActionMenu
                          label="Dokumen Booking"
                          items={[
                            !isMarketing && hasAssignments && {
                              label: 'Pratinjau Surat Tugas',
                              icon: Eye,
                              onClick: () =>
                                (handlePreviewAssignmentPdf || handleDownloadAssignmentPdf)(
                                  order.id,
                                  order.order_no,
                                  order.po_number
                                )
                            },
                            isCompleted && !isInspector && handleDownloadBastPdf && {
                              label: 'BAST (PDF)',
                              icon: DownloadSimple,
                              onClick: () => handleDownloadBastPdf(order.id, order.po_number, order.order_no)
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

      <PaginationBar page={page} limit={limit} total={total} onPageChange={onPageChange} />
    </div>
  );
}
