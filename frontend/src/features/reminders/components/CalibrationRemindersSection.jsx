import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Wrench } from '@phosphor-icons/react';
import { EmptyState, PaginationBar } from '../../../components/feedback/StateViews.jsx';
import { AnimatedCounter } from '../../../components/ui/AnimatedCounter.jsx';
import { Badge } from '../../../components/ui/Badge.jsx';
import { MobileFilterTabs } from '../../../components/ui/MobileFilterTabs.jsx';
import { FilterBarCard, SearchInput } from '../../../components/ui/SearchFilterBar.jsx';
import {
  TableWrapper,
  TableHead,
  TableBody,
  TableRow,
  TableCell
} from '../../../components/ui/TableWrapper.jsx';
import { useClientPagination } from '../../../lib/hooks/useClientPagination.js';
import { formatDate } from '../../../lib/utils/format.js';

function getCalibrationBadge(tool) {
  const days = tool.daysRemaining;
  if (days === null || days === undefined) {
    return { tone: 'neutral', label: 'Belum Diatur' };
  }
  if (days < 0) {
    return { tone: 'danger', label: `Kedaluwarsa (${Math.abs(days)} hr lalu)` };
  }
  if (days === 0) {
    return { tone: 'danger', label: 'Habis Hari Ini' };
  }
  if (days <= 30) {
    return { tone: 'warning', label: `Sisa ${days} hari` };
  }
  if (days <= 90) {
    return { tone: 'info', label: `Sisa ${days} hari` };
  }
  return { tone: 'success', label: `Berlaku (${days} hari)` };
}

export function CalibrationRemindersSection({ calibrationItems = [], isSuperAdmin = false }) {
  const [filter, setFilter] = useState('ALL');
  const [search, setSearch] = useState('');

  const summary = useMemo(() => {
    let expired = 0;
    let due30 = 0;
    let due90 = 0;
    let valid = 0;
    for (const tool of calibrationItems) {
      const d = tool.daysRemaining;
      if (d !== null && d !== undefined && d < 0) {
        expired += 1;
      } else if (d !== null && d !== undefined && d <= 30) {
        due30 += 1;
        due90 += 1;
      } else if (d !== null && d !== undefined && d <= 90) {
        due90 += 1;
        valid += 1;
      } else {
        valid += 1;
      }
    }
    return {
      total: calibrationItems.length,
      expired,
      due30,
      due90,
      valid,
      needsAttention: expired + due30
    };
  }, [calibrationItems]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return calibrationItems.filter((tool) => {
      const d = tool.daysRemaining;
      if (filter === 'ATTENTION' && !(d !== null && d !== undefined && d <= 30)) return false;
      if (filter === 'DUE_90' && !(d !== null && d !== undefined && d >= 0 && d <= 90)) return false;
      if (filter === 'VALID' && d !== null && d !== undefined && d <= 30) return false;
      if (!q) return true;
      const haystack = [
        tool.code,
        tool.name,
        tool.brand,
        tool.serialNo,
        tool.category,
        tool.certNo,
        tool.calibrationLab
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [calibrationItems, filter, search]);

  const pagination = useClientPagination(filteredItems, 15);

  const filterOptions = [
    { value: 'ALL', label: 'Semua', count: summary.total },
    { value: 'ATTENTION', label: 'Perlu Kalibrasi', count: summary.needsAttention },
    { value: 'DUE_90', label: '≤ 90 Hari', count: summary.due90 },
    { value: 'VALID', label: 'Berlaku', count: summary.valid }
  ];

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Wrench size={20} className="text-[#C81E1E] shrink-0" weight="bold" />
          <h2 className="text-sm font-bold text-[#1D1D1F] dark:text-[#F5F5F7]">
            Kalibrasi Alat Uji &amp; Ukur ({calibrationItems.length})
          </h2>
        </div>
        {isSuperAdmin && (
          <Link
            to="/app/settings?tab=role_specific&subtab=equipment_master"
            className="text-xs font-semibold text-[#C81E1E] dark:text-rose-400 hover:underline whitespace-nowrap"
          >
            Kelola Alat Uji &rarr;
          </Link>
        )}
      </div>

      {/* Ringkasan Status Kalibrasi */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="rounded-xl border border-rose-200/70 dark:border-rose-900/50 bg-rose-50/70 dark:bg-rose-950/30 p-3">
          <p className="text-[11px] font-medium text-rose-700 dark:text-rose-300">Kedaluwarsa</p>
          <p className="text-xl font-bold text-[#C81E1E] dark:text-rose-400 tabular-nums mt-0.5">
            <AnimatedCounter value={summary.expired} />
          </p>
        </div>
        <div className="rounded-xl border border-amber-200/70 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/30 p-3">
          <p className="text-[11px] font-medium text-amber-800 dark:text-amber-300">&le; 30 Hari</p>
          <p className="text-xl font-bold text-amber-700 dark:text-amber-400 tabular-nums mt-0.5">
            <AnimatedCounter value={summary.due30} />
          </p>
        </div>
        <div className="rounded-xl border border-blue-200/70 dark:border-blue-900/50 bg-blue-50/60 dark:bg-blue-950/25 p-3">
          <p className="text-[11px] font-medium text-blue-700 dark:text-blue-300">&le; 90 Hari</p>
          <p className="text-xl font-bold text-blue-700 dark:text-blue-400 tabular-nums mt-0.5">
            <AnimatedCounter value={summary.due90} />
          </p>
        </div>
        <div className="rounded-xl border border-emerald-200/70 dark:border-emerald-900/50 bg-emerald-50/70 dark:bg-emerald-950/30 p-3">
          <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">Berlaku</p>
          <p className="text-xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums mt-0.5">
            <AnimatedCounter value={summary.valid} />
          </p>
        </div>
      </div>

      {calibrationItems.length > 0 && (
        <FilterBarCard>
          <SearchInput
            value={search}
            onChange={(value) => {
              setSearch(value);
              pagination.setPage(1);
            }}
            placeholder="Cari alat uji, kode, merk, SN, sertifikat, atau lab..."
            ariaLabel="Cari alat uji kalibrasi"
          />
          <MobileFilterTabs
            className="sm:hidden"
            value={filter}
            onChange={(val) => {
              setFilter(val);
              pagination.setPage(1);
            }}
            items={filterOptions}
          />
          <div className="hidden sm:inline-flex gap-1 rounded-xl border border-black/[0.06] dark:border-white/[0.08] bg-[#F5F5F7] dark:bg-white/[0.04] p-0.5 text-xs font-medium shrink-0">
            {filterOptions.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  setFilter(opt.value);
                  pagination.setPage(1);
                }}
                className={`px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer tabular-nums whitespace-nowrap ${
                  filter === opt.value
                    ? 'bg-white dark:bg-[#1C1F2B] text-[#1D1D1F] dark:text-white font-semibold shadow-2xs'
                    : 'text-[#6E6E73] dark:text-[#98989D] hover:text-[#1D1D1F] dark:hover:text-white'
                }`}
              >
                {opt.label} ({opt.count})
              </button>
            ))}
          </div>
        </FilterBarCard>
      )}

      {filteredItems.length === 0 ? (
        <EmptyState
          title={
            calibrationItems.length === 0
              ? 'Belum ada data inventaris alat uji'
              : 'Tidak ada alat uji yang cocok dengan filter'
          }
          description={
            calibrationItems.length === 0
              ? 'Tambahkan alat ukur dan tanggal masa berlaku sertifikat kalibrasi melalui Pengaturan Sistem.'
              : 'Coba ubah kata kunci pencarian atau pilih filter status lainnya.'
          }
        />
      ) : (
        <>
          {/* Tampilan Mobile: Kartu Responsif */}
          <div className="md:hidden space-y-3">
            {pagination.paginatedItems.map((tool) => {
              const badge = getCalibrationBadge(tool);
              return (
                <div
                  key={tool.code}
                  className={`rounded-2xl border p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-2.5 ${
                    badge.tone === 'danger'
                      ? 'border-black/[0.06] dark:border-white/[0.08] border-l-4 border-l-[#C81E1E] bg-rose-50/35 dark:bg-rose-950/15'
                      : badge.tone === 'warning'
                        ? 'border-black/[0.06] dark:border-white/[0.08] border-l-4 border-l-amber-500 bg-amber-50/35 dark:bg-amber-950/15'
                        : 'border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-[#151821]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 pb-2 border-b border-black/[0.05] dark:border-white/[0.06]">
                    <div className="min-w-0">
                      <span className="font-mono text-[11px] font-bold text-[#C81E1E] dark:text-rose-400 block">
                        {tool.code}
                      </span>
                      <h3 className="font-bold text-sm text-[#1D1D1F] dark:text-[#F5F5F7] leading-snug">
                        {tool.name}
                      </h3>
                      <p className="text-[11px] text-[#6E6E73] dark:text-[#98989D] mt-0.5">
                        {tool.category || '-'} · {tool.brand || '-'}
                      </p>
                    </div>
                    <Badge tone={badge.tone} className="shrink-0 whitespace-nowrap tabular-nums">
                      {badge.label}
                    </Badge>
                  </div>

                  <div className="space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#6E6E73] dark:text-[#98989D]">No. Seri:</span>
                      <span className="font-mono text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                        {tool.serialNo || '-'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#6E6E73] dark:text-[#98989D]">No. Sertifikat:</span>
                      <span className="font-mono font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                        {tool.certNo || '-'}
                      </span>
                    </div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-[#6E6E73] dark:text-[#98989D] shrink-0">Lab Kalibrasi:</span>
                      <span className="text-right text-[#1D1D1F] dark:text-[#F5F5F7] break-words">
                        {tool.calibrationLab || '-'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-black/[0.05] dark:border-white/[0.06]">
                      <span className="text-[#6E6E73] dark:text-[#98989D]">Berlaku Sampai:</span>
                      <span className="font-mono font-bold text-[#1D1D1F] dark:text-[#F5F5F7] tabular-nums">
                        {tool.validUntil ? formatDate(tool.validUntil) : '-'}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Tampilan Desktop & Tablet: Tabel Lengkap */}
          <div className="hidden md:block">
            <TableWrapper>
              <TableHead>
                <tr>
                  <TableCell isHeader className="w-[175px]">Status Kalibrasi</TableCell>
                  <TableCell isHeader className="min-w-[220px]">Kode &amp; Nama Alat Uji</TableCell>
                  <TableCell isHeader className="min-w-[180px]">Bidang &amp; Merk / SN</TableCell>
                  <TableCell isHeader className="min-w-[220px]">Sertifikat &amp; Lab Kalibrasi</TableCell>
                  <TableCell isHeader className="w-[150px]">Berlaku Sampai</TableCell>
                </tr>
              </TableHead>
              <TableBody>
                {pagination.paginatedItems.map((tool) => {
                  const badge = getCalibrationBadge(tool);
                  return (
                    <TableRow
                      key={tool.code}
                      className={
                        badge.tone === 'danger'
                          ? 'bg-rose-50/40 dark:bg-rose-950/15'
                          : badge.tone === 'warning'
                            ? 'bg-amber-50/35 dark:bg-amber-950/10'
                            : ''
                      }
                    >
                      <TableCell className="text-xs">
                        <Badge tone={badge.tone} className="whitespace-nowrap tabular-nums">
                          {badge.label}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs">
                        <div className="font-mono text-[11px] font-bold text-[#C81E1E] dark:text-rose-400">
                          {tool.code}
                        </div>
                        <div className="font-bold text-[#1D1D1F] dark:text-[#F5F5F7]">{tool.name}</div>
                      </TableCell>
                      <TableCell className="text-xs">
                        <div className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                          {tool.category || '-'}
                        </div>
                        <div className="text-[11px] text-[#6E6E73] dark:text-[#98989D]">
                          {tool.brand || '-'} · SN: {tool.serialNo || '-'}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs">
                        <div className="font-mono font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                          {tool.certNo || '-'}
                        </div>
                        <div className="text-[11px] text-[#6E6E73] dark:text-[#98989D]">
                          {tool.calibrationLab || '-'}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs font-mono font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] tabular-nums">
                        {tool.validUntil ? formatDate(tool.validUntil) : '-'}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </TableWrapper>
          </div>

          <PaginationBar
            page={pagination.page}
            limit={pagination.limit}
            total={pagination.total}
            onPageChange={pagination.setPage}
            itemLabel="alat uji"
          />
        </>
      )}
    </section>
  );
}
