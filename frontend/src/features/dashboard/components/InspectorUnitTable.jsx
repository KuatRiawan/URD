import {
  Eye,
  Info,
  Play
} from '@phosphor-icons/react';
import { StatusBadge } from '../../../components/ui/Badge.jsx';
import { Button } from '../../../components/ui/Button.jsx';
import { TableWrapper, TableHead, TableBody, TableRow, TableCell } from '../../../components/ui/TableWrapper.jsx';
import { formatDate, formatDateTime, LHPP_STATUS_LABELS, SERVICE_TYPE_LABELS } from '../../../lib/utils/format.js';

export function InspectorUnitTable({
  units,
  onOpenInspection,
  onOpenDetailModal
}) {
  return (
    <TableWrapper containerClassName="border-0 shadow-none rounded-none">
      <TableHead>
        <tr>
          <TableCell isHeader>Booking &amp; Klien</TableCell>
          <TableCell isHeader>Unit Alat &amp; Spesifikasi</TableCell>
          <TableCell isHeader>Jadwal &amp; Layanan</TableCell>
          <TableCell isHeader>Status &amp; Dokumen</TableCell>
          <TableCell isHeader className="text-right">Aksi Pelaksanaan</TableCell>
        </tr>
      </TableHead>
      <TableBody>
        {units.map((u) => {
          const isReturned = ['DIKEMBALIKAN', 'REVISI_INSPECTOR', 'PERLU_REVISI'].includes(u.lhpp_status);
          const isCompleted = !isReturned && ([
            'LHPP_FINAL',
            'LHPP_TERBIT',
            'LHPP_MENUNGGU_REVIEW_ADMIN',
            'LHPP_MENUNGGU_PENGESAHAN_AK3',
            'BAP_FINAL',
            'SIAP_DISTRIBUSI',
            'SEBAGIAN_DOKUMEN_DIKIRIM',
            'SELESAI'
          ].includes(u.unit_status) || u.inspection_status === 'TERKIRIM' || u.inspection_submitted_by_another);
          const isInProgress = ['SEDANG_DIPERIKSA', 'CHECKLIST_BELUM_LENGKAP'].includes(u.unit_status) || u.inspection_id;

          return (
            <TableRow key={u.activity_id || `${u.order_id}-${u.object_id}`}>
              <TableCell>
                <div className="font-mono font-bold text-[#C81E1E] dark:text-rose-400">
                  {u.po_number || u.order_no}
                </div>
                <div className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5">{u.client_name}</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate max-w-xs">
                  {u.location_name || u.install_location || u.client_address || '-'}
                </div>
              </TableCell>
              <TableCell>
                <div className="font-bold text-slate-900 dark:text-slate-100">{u.object_name}{u.activity_type_name && <span className="block text-xs font-normal">{u.activity_type_name}</span>}</div>
                <div className="text-slate-500 dark:text-slate-400 text-[11px] mt-0.5">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">{u.category_code}</span> &bull;{' '}
                  SN: <span className="font-mono font-semibold">{u.serial_number || '-'}</span>{' '}
                  {u.capacity ? `• ${u.capacity}` : ''}
                </div>
              </TableCell>
              <TableCell>
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  {u.start_at ? formatDateTime(u.start_at) : u.planned_date ? formatDate(u.planned_date) : 'Belum dijadwalkan'}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {SERVICE_TYPE_LABELS[u.service_type] || u.service_type || 'Riksa Uji'}
                </div>
              </TableCell>
              <TableCell>
                <StatusBadge status={u.unit_status} />
                {u.bap_no && (
                  <div className="mt-1 font-mono text-[11px] font-bold text-[#C81E1E] dark:text-rose-400">
                    BAP: {u.bap_no} ({u.bap_status === 'FINAL' ? 'Final' : u.bap_status === 'REVISI' ? 'Revisi' : 'Draf'})
                  </div>
                )}
                {u.lhpp_no && (
                  <div className="mt-0.5 font-mono text-[11px] font-bold text-slate-600 dark:text-slate-400">
                    LHPP: {u.lhpp_no} ({LHPP_STATUS_LABELS[u.lhpp_status] || u.lhpp_status})
                  </div>
                )}
              </TableCell>
              <TableCell className="text-right">
                <div className="inline-flex items-center justify-end gap-1.5 whitespace-nowrap">
                  {onOpenDetailModal && (
                    <Button
                      variant="secondary"
                      size="xs"
                      icon={Info}
                      onClick={() => onOpenDetailModal(u)}
                      title="Lihat rincian tugas &amp; Surat Tugas"
                    >
                      Detail
                    </Button>
                  )}

                  <Button
                    variant={isCompleted ? 'outline' : 'primary'}
                    size="xs"
                    icon={isCompleted ? Eye : Play}
                    onClick={() => (onOpenInspection ? onOpenInspection(u) : null)}
                  >
                    {u.inspection_submitted_by_another ? 'Periksa Status' : isCompleted ? 'Hasil' : isInProgress ? 'Lanjut' : 'Mulai'}
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </TableWrapper>
  );
}
