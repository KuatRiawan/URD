import { useMemo, useState } from 'react';
import {
  ArrowsClockwise,
  CalendarPlus,
  MagnifyingGlass
} from '@phosphor-icons/react';
import { EmptyState, PaginationBar } from '../../../components/feedback/StateViews.jsx';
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
import { FOLLOWUP_STATUS_LABELS, formatDate } from '../../../lib/utils/format.js';

function formatDaysRemaining(days) {
  if (typeof days !== 'number' || Number.isNaN(days)) return '';
  if (days < 0) return `Lewat ${Math.abs(days)} hari`;
  if (days === 0) return 'Jatuh tempo hari ini';
  return `${days} hari lagi`;
}

export function ExpiringUnitsSection({
  datedUnits,
  missingCount = 0,
  onOpenMissingTab,
  expiryStateLabels,
  canManage,
  submitting,
  onOpenValidityModal,
  onCreateRenewalOrder
}) {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [urgencyFilter, setUrgencyFilter] = useState('ALL');
  const pageSize = 15;

  const filteredUnits = useMemo(() => {
    const q = search.trim().toLowerCase();
    return datedUnits.filter((item) => {
      const hasDays = typeof item.days_remaining === 'number' && !Number.isNaN(item.days_remaining);
      if (
        urgencyFilter === 'EXPIRED' &&
        !(item.expiryState === 'SUDAH_KEDALUWARSA' || (hasDays && item.days_remaining < 0))
      ) {
        return false;
      }
      if (urgencyFilter === 'DUE_30' && !(hasDays && item.days_remaining >= 0 && item.days_remaining <= 30)) {
        return false;
      }
      if (
        urgencyFilter === 'UNFOLLOWED' &&
        item.followup_status &&
        !['BELUM_DITINDAKLANJUTI', 'BELUM_DIHUBUNGI'].includes(item.followup_status)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        (item.client_name || '').toLowerCase().includes(q) ||
        (item.object_name || '').toLowerCase().includes(q) ||
        (item.serial_number || '').toLowerCase().includes(q) ||
        (item.suket_no || '').toLowerCase().includes(q) ||
        (item.category_code || '').toLowerCase().includes(q)
      );
    });
  }, [datedUnits, search, urgencyFilter]);

  const displayUnits = filteredUnits.slice((page - 1) * pageSize, page * pageSize);

  return (
    <section className="space-y-3.5">
      {datedUnits.length > 0 && (
        <div className="bg-white dark:bg-[#151821] border border-black/[0.06] dark:border-white/[0.08] rounded-2xl p-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="relative flex-1">
            <MagnifyingGlass size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6E6E73]" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Cari klien, unit alat, nomor seri, atau nomor Suket..."
              className="w-full h-9 pl-9 pr-3 text-xs rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-[#F5F5F7]/50 dark:bg-white/[0.04] text-[#1D1D1F] dark:text-[#F5F5F7] placeholder:text-[#6E6E73] focus:outline-hidden focus:ring-1 focus:ring-[#C81E1E]"
            />
          </div>
          <div className="inline-flex flex-wrap gap-1 rounded-xl border border-black/[0.06] dark:border-white/[0.08] bg-[#F5F5F7] dark:bg-white/[0.04] p-0.5 text-xs font-medium self-start sm:self-auto">
            {[
              { key: 'ALL', label: `Semua (${datedUnits.length})` },
              { key: 'EXPIRED', label: 'Kedaluwarsa' },
              { key: 'DUE_30', label: '≤ 30 Hari' },
              { key: 'UNFOLLOWED', label: 'Belum Follow-up' }
            ].map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => {
                  setUrgencyFilter(f.key);
                  setPage(1);
                }}
                className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer tabular-nums ${
                  urgencyFilter === f.key
                    ? 'bg-white dark:bg-[#1C1F2B] text-[#1D1D1F] dark:text-white font-semibold shadow-2xs'
                    : 'text-[#6E6E73] dark:text-[#98989D] hover:text-[#1D1D1F] dark:hover:text-white'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {filteredUnits.length === 0 ? (
        <EmptyState
          title={
            datedUnits.length === 0
              ? 'Tidak ada Suket jatuh tempo pada jendela ini'
              : 'Tidak ada unit yang cocok dengan filter'
          }
          description={
            datedUnits.length === 0
              ? missingCount > 0
                ? `Ada ${missingCount} unit aktif yang belum memiliki tanggal masa berlaku Suket.`
                : 'Unit yang memiliki tanggal masa berlaku Suket dalam jendela hari terpilih akan muncul di sini.'
              : 'Coba ubah kata kunci pencarian atau pilih filter lainnya.'
          }
          actionLabel={datedUnits.length === 0 && missingCount > 0 && onOpenMissingTab ? `Lengkapi ${missingCount} Unit Tanpa Tanggal` : undefined}
          onAction={datedUnits.length === 0 && missingCount > 0 && onOpenMissingTab ? onOpenMissingTab : undefined}
        />
      ) : (
        <>
          {/* Tampilan Mobile: Kartu Responsif */}
          <div className="md:hidden space-y-3">
            {displayUnits.map((item) => {
              const daysText = formatDaysRemaining(item.days_remaining);
              return (
                <div
                  key={item.object_id}
                  className="rounded-2xl border border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-[#151821] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2 pb-2 border-b border-black/[0.05] dark:border-white/[0.06]">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                        {item.object_name}
                      </p>
                      <p className="text-[11px] text-[#6E6E73] dark:text-[#98989D] truncate">
                        {item.client_name}
                      </p>
                    </div>
                    <Badge
                      tone={
                        item.expiryState === 'SUDAH_KEDALUWARSA' ||
                        item.expiryState === 'JATUH_TEMPO_PEMERIKSAAN'
                          ? 'danger'
                          : 'warning'
                      }
                      className="shrink-0"
                    >
                      {expiryStateLabels[item.expiryState] || item.expiryState}
                    </Badge>
                  </div>

                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span className="text-[#6E6E73] dark:text-[#98989D]">
                      Jatuh tempo: <strong className="text-[#1D1D1F] dark:text-[#F5F5F7]">{formatDate(item.effective_valid_until)}</strong>
                    </span>
                    {daysText && (
                      <span
                        className={`font-semibold ${
                          item.days_remaining < 0
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {daysText}
                      </span>
                    )}
                  </div>

                  {canManage && (
                    <div className="pt-2 border-t border-black/[0.05] dark:border-white/[0.06] flex items-center gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        touchFriendly
                        icon={CalendarPlus}
                        onClick={() => onOpenValidityModal(item)}
                        className="flex-1"
                      >
                        Tindak Lanjut
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        touchFriendly
                        icon={ArrowsClockwise}
                        disabled={submitting}
                        onClick={() => onCreateRenewalOrder(item.object_id, item.object_name)}
                        className="flex-1"
                      >
                        PO Baru
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Tampilan Desktop: 5 Kolom Ringkas */}
          <div className="hidden md:block">
            <TableWrapper>
              <TableHead>
                <tr>
                  <TableCell isHeader className="w-[180px] whitespace-nowrap">Jatuh Tempo</TableCell>
                  <TableCell isHeader className="min-w-[200px]">Klien &amp; PIC</TableCell>
                  <TableCell isHeader className="min-w-[190px]">Unit Alat</TableCell>
                  <TableCell isHeader className="w-[150px]">Tindak Lanjut</TableCell>
                  <TableCell isHeader align="right" className="w-[170px] whitespace-nowrap">Aksi</TableCell>
                </tr>
              </TableHead>
              <TableBody>
                {displayUnits.map((item) => {
                  const daysText = formatDaysRemaining(item.days_remaining);
                  return (
                    <TableRow key={item.object_id}>
                      <TableCell className="text-xs whitespace-nowrap">
                        <div className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] tabular-nums">
                          {formatDate(item.effective_valid_until)}
                        </div>
                        <div className="mt-1 flex items-center gap-1.5">
                          <Badge
                            size="xs"
                            tone={
                              item.expiryState === 'SUDAH_KEDALUWARSA' ||
                              item.expiryState === 'JATUH_TEMPO_PEMERIKSAAN'
                                ? 'danger'
                                : 'warning'
                            }
                          >
                            {daysText || expiryStateLabels[item.expiryState] || item.expiryState}
                          </Badge>
                        </div>
                      </TableCell>
                      <TableCell className="text-xs">
                        <div className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] truncate max-w-[240px]">
                          {item.client_name}
                        </div>
                        <div className="text-[11px] text-[#6E6E73] dark:text-[#98989D] truncate max-w-[240px]">
                          {item.contact_name || 'PIC belum diisi'}
                          {item.contact_phone || item.client_phone ? ` · ${item.contact_phone || item.client_phone}` : ''}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs">
                        <div className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] truncate max-w-[220px]">
                          {item.object_name}
                        </div>
                        <div className="text-[11px] text-[#6E6E73] dark:text-[#98989D] font-mono truncate max-w-[220px]">
                          {item.category_code} · SN: {item.serial_number}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs">
                        <div className="font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">
                          {FOLLOWUP_STATUS_LABELS[item.followup_status] || item.followup_status || 'Belum Dihubungi'}
                        </div>
                        {item.last_followup_note && (
                          <div className="text-[11px] text-[#6E6E73] dark:text-[#98989D] truncate max-w-[160px] mt-0.5">
                            {item.last_followup_note}
                          </div>
                        )}
                      </TableCell>
                      <TableCell align="right" onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex items-center justify-end gap-1.5 whitespace-nowrap">
                          {canManage && (
                            <>
                              <Button
                                variant="secondary"
                                size="xs"
                                icon={CalendarPlus}
                                onClick={() => onOpenValidityModal(item)}
                              >
                                Tindak Lanjut
                              </Button>
                              <ActionMenu
                                label="Aksi Perpanjangan"
                                items={[
                                  {
                                    key: 'create_po',
                                    label: '+ Buat PO Perpanjangan',
                                    icon: ArrowsClockwise,
                                    onClick: () => onCreateRenewalOrder(item.object_id, item.object_name)
                                  }
                                ]}
                              />
                            </>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </TableWrapper>
          </div>

          <PaginationBar
            page={page}
            limit={pageSize}
            total={filteredUnits.length}
            onPageChange={setPage}
          />
        </>
      )}
    </section>
  );
}
