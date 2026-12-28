import { ArrowsClockwise, Cube, Eye, QrCode } from '@phosphor-icons/react';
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
import { formatDate } from '../../../lib/utils/format.js';

export function ObjectTable({
  items,
  page,
  total,
  setPage,
  openQr,
  openDetail,
  canCreateRenewal,
  onCreateRenewal
}) {
  return (
    <div className="space-y-4">
      {/* Tampilan Mobile: Kartu Objek Uji Touch-Friendly */}
      <div className="sm:hidden space-y-3">
        {items.map((obj) => {
          const hasExpiredSuket =
            obj.active_suket_valid_until &&
            new Date(obj.active_suket_valid_until).getTime() < Date.now() + 30 * 86400000;

          return (
            <div
              key={obj.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs space-y-3"
            >
              {/* Header: Nama Alat & Kategori */}
              <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-bold text-sm text-slate-900 dark:text-white leading-snug">
                      {obj.name}
                    </h3>
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 font-mono font-bold text-[11px] text-slate-800 dark:text-slate-200">
                      {obj.category_code}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono mt-0.5">
                    SN: <span className="font-semibold text-slate-800 dark:text-slate-200">{obj.serial_number}</span>
                  </p>
                </div>
              </div>

              {/* Info Spesifikasi & Klien */}
              <div className="space-y-1.5 text-xs">
                <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                  <span>Perusahaan Klien:</span>
                  <span className="font-bold text-slate-900 dark:text-slate-100 text-right truncate max-w-[200px]">
                    {obj.client_name}
                  </span>
                </div>
                {(obj.brand || obj.model || obj.capacity) && (
                  <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-[11px]">
                    <span>Spesifikasi:</span>
                    <span className="text-right text-slate-700 dark:text-slate-300">
                      {[obj.brand, obj.model, obj.capacity ? `Kapasitas ${obj.capacity}` : null].filter(Boolean).join(' · ')}
                    </span>
                  </div>
                )}
                {obj.install_location && (
                  <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-[11px]">
                    <span>Lokasi Pasang:</span>
                    <span className="text-right text-slate-700 dark:text-slate-300">{obj.install_location}</span>
                  </div>
                )}
                <div className="pt-1 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-[11px]">
                  <span className="text-slate-500 dark:text-slate-400">Suket K3:</span>
                  {obj.active_suket_no ? (
                    <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 text-right">
                      {obj.active_suket_no} (s.d. {formatDate(obj.active_suket_valid_until)})
                    </span>
                  ) : (
                    <span className="text-slate-400 dark:text-slate-500">Belum ada Suket aktif</span>
                  )}
                </div>
              </div>

              {/* Tombol Aksi Mobile */}
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  touchFriendly
                  icon={Eye}
                  onClick={() => openDetail(obj.id)}
                  className="flex-1 min-w-[100px]"
                >
                  Detail
                </Button>
                {canCreateRenewal && hasExpiredSuket && onCreateRenewal && (
                  <Button
                    variant="primary"
                    size="sm"
                    touchFriendly
                    icon={ArrowsClockwise}
                    onClick={() => onCreateRenewal(obj.id, obj.name)}
                    className="flex-1 min-w-[150px]"
                  >
                    Perpanjang
                  </Button>
                )}
                <ActionMenu
                  label={`Aksi unit ${obj.name}`}
                  items={[
                    {
                      key: 'qr',
                      label: 'Tampilkan Kode QR',
                      icon: QrCode,
                      onClick: () => openQr(obj.id)
                    }
                  ]}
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
              <TableCell isHeader className="min-w-[240px]">Unit Alat &amp; Nomor Seri</TableCell>
              <TableCell isHeader className="min-w-[200px]">Klien &amp; Lokasi</TableCell>
              <TableCell isHeader className="w-[180px]">Suket K3 Aktif</TableCell>
              <TableCell isHeader align="right" className="w-[150px]">Aksi</TableCell>
            </tr>
          </TableHead>
          <TableBody>
            {items.map((obj) => {
              const hasExpiredSuket =
                obj.active_suket_valid_until &&
                new Date(obj.active_suket_valid_until).getTime() < Date.now() + 30 * 86400000;

              return (
                <TableRow key={obj.id} isClickable onClick={() => openDetail(obj.id)}>
                  <TableCell className="text-xs">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] truncate max-w-[220px]">
                        {obj.name}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-[#F5F5F7] dark:bg-white/[0.06] font-mono font-semibold text-[10px] text-[#6E6E73] dark:text-[#98989D] shrink-0">
                        {obj.domain_code || obj.category_code}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#6E6E73] dark:text-[#98989D] truncate max-w-[260px] mt-0.5">
                      <span className="font-mono font-medium text-[#1D1D1F] dark:text-[#E5E5EA]">
                        SN: {obj.serial_number || '-'}
                      </span>
                      {(obj.brand || obj.capacity) && (
                        <>
                          {' · '}
                          {[obj.brand, obj.capacity].filter(Boolean).join(' · ')}
                        </>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="text-xs">
                    <p className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] truncate max-w-[220px]">
                      {obj.client_name}
                    </p>
                    <p className="text-[11px] text-[#6E6E73] dark:text-[#98989D] truncate max-w-[220px] mt-0.5">
                      {obj.install_location || obj.location_name || 'Lokasi belum diisi'}
                    </p>
                  </TableCell>
                  <TableCell>
                    {obj.active_suket_no ? (
                      <div>
                        <p className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                          {obj.active_suket_no}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          s.d. {formatDate(obj.active_suket_valid_until)}
                        </p>
                      </div>
                    ) : (
                      <span className="text-slate-400 dark:text-slate-500">Belum ada</span>
                    )}
                  </TableCell>
                  <TableCell align="right" onClick={(e) => e.stopPropagation()}>
                    <div className="inline-flex items-center justify-end gap-1.5 whitespace-nowrap">
                      {canCreateRenewal && hasExpiredSuket && onCreateRenewal && (
                        <Button
                          variant="primary"
                          size="xs"
                          icon={ArrowsClockwise}
                          onClick={() => onCreateRenewal(obj.id, obj.name)}
                          aria-label={`Buat Booking perpanjangan untuk ${obj.name}`}
                        >
                          Booking Perpanjangan
                        </Button>
                      )}
                      <Button
                        variant="secondary"
                        size="xs"
                        icon={Eye}
                        onClick={() => openDetail(obj.id)}
                      >
                        Detail
                      </Button>
                      <ActionMenu
                        label={`Opsi unit ${obj.name}`}
                        items={[
                          {
                            key: 'qr',
                            label: 'Tampilkan Kode QR',
                            icon: QrCode,
                            onClick: () => openQr(obj.id)
                          }
                        ]}
                      />
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </TableWrapper>
      </div>

      <PaginationBar page={page} limit={15} total={total} onPageChange={setPage} />
    </div>
  );
}
