import { PaperPlaneTilt } from '@phosphor-icons/react';
import { PaginationBar } from '../../../components/feedback/StateViews.jsx';
import { Badge } from '../../../components/ui/Badge.jsx';
import { Notice } from '../../../components/ui/Notice.jsx';
import { useClientPagination } from '../../../lib/hooks/useClientPagination.js';
import { formatDate } from '../../../lib/utils/format.js';

export function ClientDispatchSection({ channels, clientLog }) {
  const pagination = useClientPagination(clientLog, 15);
  return (
    <div className="space-y-3">
      <section className="bg-white dark:bg-[#151821] rounded-2xl border border-black/[0.06] dark:border-white/[0.08] shadow-[0_1px_2px_rgba(0,0,0,0.03),0_8px_24px_-4px_rgba(0,0,0,0.03)] overflow-hidden">
      <div className="px-5 py-3.5 border-b border-black/[0.06] dark:border-white/[0.07] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <PaperPlaneTilt size={18} className="text-[#C81E1E]" weight="bold" />
          <h2 className="text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
            Riwayat Pengiriman Pengingat ke Klien
          </h2>
        </div>
        {channels && (
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <Badge tone={channels.email === 'AKTIF' ? 'success' : 'warning'}>
              Email: {channels.email === 'AKTIF' ? 'Aktif' : 'Belum Dikonfigurasi'}
            </Badge>
            <Badge tone={channels.whatsapp === 'AKTIF' ? 'success' : 'warning'}>
              WhatsApp: {channels.whatsapp === 'AKTIF' ? 'Aktif' : 'Belum Dikonfigurasi'}
            </Badge>
          </div>
        )}
      </div>
      {channels && (channels.email !== 'AKTIF' || channels.whatsapp !== 'AKTIF') && (
        <div className="px-5 pt-4">
          <Notice tone="warning" title="Gateway Pengiriman Belum Dikonfigurasi">
            Kanal WhatsApp atau Email belum dikonfigurasi pada server. Pengingat tetap dicatat pada log internal sistem.
          </Notice>
        </div>
      )}
      {clientLog.length === 0 ? (
        <div className="p-8 text-center">
          <p className="text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
            Belum ada riwayat pengiriman
          </p>
          <p className="mt-1 text-xs text-[#6E6E73] dark:text-[#98989D]">
            Log muncul setelah evaluasi harian otomatis atau tombol Kirim Pengingat dijalankan.
          </p>
        </div>
      ) : (
        <>
          {/* Tampilan Mobile: Kartu Log Pengiriman */}
          <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800 p-3 sm:p-4 space-y-3">
            {pagination.paginatedItems.map((row) => (
              <div
                key={row.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <span className="font-bold text-xs text-slate-900 dark:text-white block">
                      {row.object_name}
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                      {row.client_name}
                    </span>
                  </div>
                  <Badge
                    tone={
                      row.status === 'TERKIRIM'
                        ? 'success'
                        : row.status === 'GAGAL'
                          ? 'danger'
                          : 'warning'
                    }
                  >
                    {row.status === 'TERKIRIM'
                      ? 'Terkirim'
                      : row.status === 'GAGAL'
                        ? 'Gagal'
                        : row.status === 'SIMULASI'
                          ? 'Tercatat Internal'
                          : 'Dilewati'}
                  </Badge>
                </div>

                <div className="space-y-1 text-xs">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-500">Tahap Pengingat:</span>
                    <span className="font-bold text-slate-800 dark:text-slate-200">{row.stage.replace('H', 'H-')}</span>
                  </div>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-500">Kanal &amp; Tujuan:</span>
                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                      {row.channel === 'EMAIL' ? 'Email' : 'WhatsApp'} ({row.recipient || '-'})
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-slate-400 pt-1 border-t border-slate-100 dark:border-slate-800/80">
                    <span>Waktu:</span>
                    <span>{formatDate(row.updated_at)}</span>
                  </div>
                </div>

                {row.error_message && (
                  <p className="text-[11px] text-red-600 dark:text-red-400 pt-1 border-t border-slate-100 dark:border-slate-800">
                    {row.error_message}
                  </p>
                )}
              </div>
            ))}
          </div>

          {/* Tampilan Desktop & Tablet: Tabel Lengkap */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F5F5F7]/70 dark:bg-white/[0.03] border-b border-black/[0.06] dark:border-white/[0.07] text-[11px] font-semibold text-[#6E6E73] dark:text-[#98989D]">
                  <th className="py-3 px-4">Waktu</th>
                  <th className="py-3 px-4">Unit &amp; Klien</th>
                  <th className="py-3 px-4">Tahap</th>
                  <th className="py-3 px-4">Kanal &amp; Tujuan</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                {pagination.paginatedItems.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-400">{formatDate(row.updated_at)}</td>
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900 dark:text-slate-100">{row.object_name}</div>
                      <div className="text-slate-500 dark:text-slate-400">{row.client_name}</div>
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-800 dark:text-slate-200">{row.stage.replace('H', 'H-')}</td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-800 dark:text-slate-200">
                        {row.channel === 'EMAIL' ? 'Email' : 'WhatsApp'}
                      </div>
                      <div className="text-slate-500 dark:text-slate-400">{row.recipient || '-'}</div>
                    </td>
                    <td className="py-3 px-4">
                      <Badge
                        tone={
                          row.status === 'TERKIRIM'
                            ? 'success'
                            : row.status === 'GAGAL'
                              ? 'danger'
                              : 'warning'
                        }
                      >
                        {row.status === 'TERKIRIM'
                          ? 'Terkirim'
                          : row.status === 'GAGAL'
                            ? 'Gagal'
                            : row.status === 'SIMULASI'
                              ? 'Tercatat Internal'
                              : 'Dilewati'}
                      </Badge>
                      {row.error_message && (
                        <div className="mt-1 text-[11px] text-red-700 dark:text-red-400">{row.error_message}</div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      </section>
      {pagination.total > 0 && (
        <PaginationBar
          page={pagination.page}
          limit={pagination.limit}
          total={pagination.total}
          onPageChange={pagination.setPage}
          itemLabel="riwayat"
        />
      )}
    </div>
  );
}
