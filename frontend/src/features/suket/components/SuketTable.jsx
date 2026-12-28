import { Eye, ShieldCheck } from '@phosphor-icons/react';
import { Badge } from '../../../components/ui/Badge.jsx';
import { Button } from '../../../components/ui/Button.jsx';
import {
  TableWrapper,
  TableHead,
  TableBody,
  TableRow,
  TableCell
} from '../../../components/ui/TableWrapper.jsx';
import {
  FOLLOWUP_STATUS_LABELS,
  formatDate,
  SUKET_STATUS_LABELS
} from '../../../lib/utils/format.js';

const STATUS_TONE = {
  BERKAS_DISIAPKAN: 'neutral',
  DIAJUKAN: 'info',
  DALAM_PROSES: 'warning',
  TERBIT: 'success',
  PERLU_PERBAIKAN: 'danger'
};

function getSuketAttention(item) {
  const days = item.days_remaining;
  if (item.status === 'PERLU_PERBAIKAN') {
    return { tone: 'danger', label: 'Perlu perbaikan berkas' };
  }
  if (days !== null && days !== undefined && days < 0) {
    return { tone: 'danger', label: 'Sudah kedaluwarsa' };
  }
  if (item.status === 'BERKAS_DISIAPKAN') {
    return { tone: 'warning', label: 'Siap diajukan' };
  }
  if (days !== null && days !== undefined && days <= 30) {
    return { tone: 'warning', label: 'Segera jatuh tempo' };
  }
  return null;
}

export function SuketTable({ items, onOpenDetail, canManage = false, onRecordIssued }) {
  return (
    <div className="space-y-4">
      {/* Tampilan Mobile: Kartu Registri Suket K3 */}
      <div className="sm:hidden space-y-3">
        {items.map((item) => {
          const days = item.days_remaining;
          const attention = getSuketAttention(item);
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
              {/* Header: No Suket & Status */}
              <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800">
                <div className="min-w-0">
                  <span className="font-mono font-bold text-sm text-slate-900 dark:text-white block truncate">
                    {item.suket_no || 'Belum Terbit Nomor'}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-0.5">
                    {item.issuer || '-'}
                  </span>
                  {attention && (
                    <span className={`mt-1 inline-flex items-center gap-1.5 text-[11px] font-semibold ${attention.tone === 'danger' ? 'text-[#C81E1E] dark:text-rose-400' : 'text-amber-700 dark:text-amber-400'}`}>
                      <span className={`h-1.5 w-1.5 rounded-full ${attention.tone === 'danger' ? 'bg-[#C81E1E]' : 'bg-amber-500'}`} />
                      {attention.label}
                    </span>
                  )}
                </div>
                <Badge tone={STATUS_TONE[item.status] || 'neutral'}>
                  {SUKET_STATUS_LABELS[item.status] || item.status}
                </Badge>
              </div>

              {/* Info Klien & Objek */}
              <div className="space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Klien:</span>
                  <span className="font-bold text-slate-900 dark:text-white text-right truncate max-w-[200px]">
                    {item.client_name}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>Objek Uji:</span>
                  <span className="font-medium text-slate-800 dark:text-slate-200 text-right truncate max-w-[200px]">
                    {item.object_name} (SN: {item.serial_number})
                  </span>
                </div>
                <div className="flex items-center justify-between pt-1 border-t border-slate-100 dark:border-slate-800/80">
                  <span className="text-slate-500 dark:text-slate-400">Masa Berlaku:</span>
                  <div className="text-right">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {item.valid_until ? formatDate(item.valid_until) : '-'}
                    </span>
                    {days !== null && days !== undefined && (
                      <span
                        className={`block text-[10px] font-bold ${
                          days < 0
                            ? 'text-red-700 dark:text-red-400'
                            : days <= 60
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {days < 0 ? `Kedaluwarsa ${Math.abs(days)} hari lalu` : `Sisa ${days} hari`}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-500 dark:text-slate-400">Tindak Lanjut:</span>
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    {FOLLOWUP_STATUS_LABELS[item.followup_status] || item.followup_status}
                  </span>
                </div>
              </div>

              {/* Tombol Aksi Mobile */}
              <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-2">
                {canManage && item.status !== 'TERBIT' && onRecordIssued && (
                  <Button
                    variant="primary"
                    size="sm"
                    touchFriendly
                    icon={ShieldCheck}
                    onClick={() => onRecordIssued(item)}
                    className="flex-1"
                  >
                    Catat Suket Terbit
                  </Button>
                )}
                <Button
                  variant="secondary"
                  size="sm"
                  touchFriendly
                  icon={Eye}
                  onClick={() => onOpenDetail(item.id)}
                  className={canManage && item.status !== 'TERBIT' && onRecordIssued ? 'shrink-0' : 'w-full'}
                >
                  Detail
                </Button>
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
              <TableCell isHeader>No. Suket &amp; Instansi</TableCell>
              <TableCell isHeader>Perusahaan Klien</TableCell>
              <TableCell isHeader>Objek Uji K3</TableCell>
              <TableCell isHeader>Masa Berlaku</TableCell>
              <TableCell isHeader>Status Penerbitan</TableCell>
              <TableCell isHeader>Tindak Lanjut</TableCell>
              <TableCell isHeader align="right">Aksi</TableCell>
            </tr>
          </TableHead>
          <TableBody>
            {items.map((item) => {
              const days = item.days_remaining;
              const attention = getSuketAttention(item);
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
                    className={`text-xs ${
                      attention?.tone === 'danger'
                        ? 'border-l-[3px] border-l-[#C81E1E]'
                        : attention?.tone === 'warning'
                          ? 'border-l-[3px] border-l-amber-500'
                          : ''
                    }`}
                  >
                    <div className="font-mono font-bold text-slate-900 dark:text-slate-100">
                      {item.suket_no || 'Belum Terbit Nomor'}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400">{item.issuer || '-'}</div>
                    {attention && (
                      <div className={`mt-1 inline-flex items-center gap-1.5 text-[11px] font-semibold ${attention.tone === 'danger' ? 'text-[#C81E1E] dark:text-rose-400' : 'text-amber-700 dark:text-amber-400'}`}>
                        <span className={`h-1.5 w-1.5 rounded-full ${attention.tone === 'danger' ? 'bg-[#C81E1E]' : 'bg-amber-500'}`} />
                        {attention.label}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    {item.client_name}
                  </TableCell>
                  <TableCell className="text-xs">
                    <div className="font-bold text-slate-900 dark:text-slate-100">{item.object_name}</div>
                    <div className="text-slate-500 dark:text-slate-400">
                      {item.category_code} · SN: {item.serial_number}
                    </div>
                  </TableCell>
                  <TableCell className="text-xs">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      {item.valid_until ? formatDate(item.valid_until) : '-'}
                    </div>
                    {days !== null && days !== undefined && (
                      <div
                        className={`text-[11px] font-bold ${
                          days < 0
                            ? 'text-red-700 dark:text-red-400'
                            : days <= 60
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {days < 0
                          ? `Kedaluwarsa ${Math.abs(days)} hari lalu`
                          : `Sisa ${days} hari`}
                      </div>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge tone={STATUS_TONE[item.status] || 'neutral'}>
                      {SUKET_STATUS_LABELS[item.status] || item.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                    {FOLLOWUP_STATUS_LABELS[item.followup_status] || item.followup_status}
                  </TableCell>
                  <TableCell align="right">
                    <div className="inline-flex items-center justify-end gap-1.5 whitespace-nowrap">
                      {canManage && item.status !== 'TERBIT' && onRecordIssued && (
                        <Button
                          variant="primary"
                          size="xs"
                          icon={ShieldCheck}
                          onClick={() => onRecordIssued(item)}
                        >
                          Catat Suket Terbit
                        </Button>
                      )}
                      <Button
                        variant="secondary"
                        size="xs"
                        icon={Eye}
                        onClick={() => onOpenDetail(item.id)}
                      >
                        Detail
                      </Button>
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
