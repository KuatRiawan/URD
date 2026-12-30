import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import {
  ArrowRight,
  CheckCircle,
  WarningCircle,
  ListChecks
} from '@phosphor-icons/react';
import { api } from '../../lib/api/axios.js';
import { extractErrorMessage } from '../../lib/utils/format.js';
import { MobileFilterTabs } from '../../components/ui/MobileFilterTabs.jsx';
import { PaginationBar } from '../../components/feedback/StateViews.jsx';
import { useClientPagination } from '../../lib/hooks/useClientPagination.js';

function getItemBadge(type) {
  switch (type) {
    case 'OPERATIONAL_ISSUE':
      return {
        label: 'Kendala Lapangan',
        className: 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-500/20'
      };
    case 'BAP_PROCESSING':
      return {
        label: 'Proses BAP',
        className: 'bg-purple-500/10 text-purple-700 dark:text-purple-400 border border-purple-500/20'
      };
    case 'SUKET_RECORDING':
      return {
        label: 'Pencatatan Suket',
        className: 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 border border-indigo-500/20'
      };
    case 'SUKET_READY_SEND':
      return {
        label: 'Suket Siap Kirim',
        className: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20'
      };
    case 'SUKET_UNPAID':
      return {
        label: 'Menunggu Bayar',
        className: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20'
      };
    case 'DOCUMENT_DISTRIBUTION':
      return {
        label: 'Distribusi Dokumen',
        className: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20'
      };
    case 'LHPP_REVIEW':
      return {
        label: 'Pemeriksaan LHPP',
        className: 'bg-blue-500/10 text-blue-700 dark:text-blue-400 border border-blue-500/20'
      };
    case 'LHPP_REVISION':
      return {
        label: 'Revisi LHPP',
        className: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20'
      };
    case 'LHPP_AK3_APPROVAL':
      return {
        label: 'Pengesahan Ahli K3',
        className: 'bg-violet-500/10 text-violet-700 dark:text-violet-400 border border-violet-500/20'
      };
    case 'SUKET_EXPIRING':
    case 'SUKET_EXPIRATION':
      return {
        label: 'Suket Jatuh Tempo',
        className: 'bg-orange-500/10 text-orange-700 dark:text-orange-400 border border-orange-500/20'
      };
    default:
      return null;
  }
}

export function WorkQueueWidget({ summary, className = '' }) {
  const [retry, setRetry] = useState(0);
  const [queue, setQueue] = useState([]);
  const [meta, setMeta] = useState({ total: 0, shown: 0, truncated: false });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('ALL');

  const highCount = queue.filter((i) => i.urgency === 'TINGGI').length;
  const bapItemCount = queue.filter((i) => i.type === 'BAP_PROCESSING').length;
  const lhppBapCount = queue.filter((i) =>
    ['LHPP_REVIEW', 'LHPP_AK3_APPROVAL', 'LHPP_REVISION', 'BAP_PROCESSING'].includes(i.type)
  ).length;
  const suketDistCount = queue.filter((i) =>
    ['SUKET_RECORDING', 'SUKET_READY_SEND', 'SUKET_UNPAID', 'SUKET_EXPIRING', 'SUKET_EXPIRATION', 'DOCUMENT_DISTRIBUTION'].includes(i.type)
  ).length;
  const issueCount = queue.filter((i) => i.type === 'OPERATIONAL_ISSUE').length;

  const filteredQueue = queue.filter((item) => {
    if (filter === 'HIGH') return item.urgency === 'TINGGI';
    if (filter === 'LHPP_BAP') return ['LHPP_REVIEW', 'LHPP_AK3_APPROVAL', 'LHPP_REVISION', 'BAP_PROCESSING'].includes(item.type);
    if (filter === 'SUKET_DIST') return ['SUKET_RECORDING', 'SUKET_READY_SEND', 'SUKET_UNPAID', 'SUKET_EXPIRING', 'SUKET_EXPIRATION', 'DOCUMENT_DISTRIBUTION'].includes(item.type);
    if (filter === 'ISSUES') return item.type === 'OPERATIONAL_ISSUE';
    return true;
  });

  const queuePagination = useClientPagination(filteredQueue, 6, filter);
  const lhppFilterLabel = bapItemCount > 0 ? 'LHPP & BAP' : 'LHPP';

  const filterTabItems = [
    { value: 'ALL', label: 'Semua', count: meta.total },
    { value: 'HIGH', label: 'Tinggi', count: highCount, tone: 'rose' },
    ...(lhppBapCount > 0 ? [{ value: 'LHPP_BAP', label: lhppFilterLabel, count: lhppBapCount, tone: 'purple' }] : []),
    ...(suketDistCount > 0 ? [{ value: 'SUKET_DIST', label: 'Suket & Distribusi', count: suketDistCount, tone: 'indigo' }] : []),
    ...(issueCount > 0 ? [{ value: 'ISSUES', label: 'Kendala', count: issueCount, tone: 'rose' }] : [])
  ];

  useEffect(() => {
    let isMounted = true;
    (async () => {
      try {
        // Keep the current queue visible during background refreshes.
        const res = await api.get('/dashboard/work-queue');
        if (!isMounted) return;
        setError('');
        const items = res.data?.items || [];
        setQueue(items);
        setMeta({
          total: res.data?.total ?? items.length,
          shown: res.data?.shown ?? items.length,
          truncated: Boolean(res.data?.truncated)
        });
      } catch (err) {
        if (!isMounted) return;
        setError(extractErrorMessage(err));
      } finally {
        if (isMounted) setLoading(false);
      }
    })();
    return () => {
      isMounted = false;
    };
  }, [summary, retry]);

  if (loading) {
    return (
      <div role="status" aria-busy="true" className="min-h-56 lg:min-h-96 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
        <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 text-xs">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#C81E1E] border-t-transparent" />
          <span>Memuat antrean tindakan…</span>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 p-4 text-xs text-rose-700 dark:text-rose-400">
        <div className="flex items-center gap-2">
          <WarningCircle size={16} />
          <span role="alert">Antrean gagal dimuat. {error}</span>
          <button type="button" className="ml-auto shrink-0 rounded-lg border border-current px-3 py-2 font-semibold"
            onClick={() => { setLoading(true); setRetry(value => value + 1); }}>
            Coba Lagi
          </button>
        </div>
      </div>
    );
  }

  if (queue.length === 0) {
    return (
      <div className="rounded-xl border border-emerald-200/90 dark:border-emerald-900/50 bg-emerald-50/60 dark:bg-emerald-950/30 p-4.5 text-emerald-800 dark:text-emerald-300 flex items-center justify-between shadow-xs">
        <div className="flex items-center gap-3">
          <CheckCircle size={22} weight="fill" className="text-emerald-600 dark:text-emerald-400 shrink-0" />
          <div>
            <p className="text-xs font-bold leading-tight">Tidak Ada Antrean Mendesak</p>
            <p className="text-[11px] text-emerald-700 dark:text-emerald-400/90 mt-0.5">
              Semua tugas prioritas telah ditangani.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className={`rounded-2xl border border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-[#151821] overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.03),0_8px_24px_-4px_rgba(0,0,0,0.03)] ${className}`}>
        <div className="border-b border-black/[0.06] dark:border-white/[0.07] bg-[#F5F5F7]/60 dark:bg-[#11141C] px-4 sm:px-5 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="h-8 w-8 rounded-xl bg-[#C81E1E]/10 text-[#C81E1E] dark:text-rose-400 inline-flex items-center justify-center shrink-0">
              <ListChecks size={18} weight="bold" aria-hidden="true" />
            </span>
            <h2 className="text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
              Antrean Tindakan Prioritas ({meta.total})
            </h2>
          </div>

          {/* Tab Filter Operasional: pill scroll horizontal di mobile, compact group di desktop */}
          <MobileFilterTabs
            className="md:hidden"
            items={filterTabItems}
            value={filter}
            onChange={setFilter}
            ariaLabel="Filter antrean tindakan"
          />
          <div className="hidden md:inline-flex flex-wrap gap-1 rounded-xl border border-black/[0.06] dark:border-white/[0.08] bg-black/[0.03] dark:bg-white/[0.05] p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setFilter('ALL')}
              className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                filter === 'ALL'
                  ? 'bg-[#C81E1E] text-white font-bold shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Semua ({meta.total})
            </button>
            <button
              type="button"
              onClick={() => setFilter('HIGH')}
              className={`px-2.5 py-1 rounded-md transition-colors ${
                filter === 'HIGH'
                  ? 'bg-[#C81E1E] text-white font-bold shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Tinggi ({highCount})
            </button>
            {lhppBapCount > 0 && (
              <button
                type="button"
                onClick={() => setFilter('LHPP_BAP')}
                className={`px-2.5 py-1 rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  filter === 'LHPP_BAP'
                    ? 'bg-purple-700 text-white font-bold shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {lhppFilterLabel} ({lhppBapCount})
              </button>
            )}
            {suketDistCount > 0 && (
              <button
                type="button"
                onClick={() => setFilter('SUKET_DIST')}
                className={`px-2.5 py-1 rounded-md transition-colors ${
                  filter === 'SUKET_DIST'
                    ? 'bg-indigo-700 text-white font-bold shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                Suket & Distribusi ({suketDistCount})
              </button>
            )}
            {issueCount > 0 && (
              <button
                type="button"
                onClick={() => setFilter('ISSUES')}
                className={`px-2.5 py-1 rounded-md transition-colors ${
                  filter === 'ISSUES'
                    ? 'bg-rose-700 text-white font-bold shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                Kendala ({issueCount})
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 divide-y divide-slate-100 dark:divide-slate-800">
          {filteredQueue.length === 0 ? (
            <div className="p-8 text-center text-slate-500 dark:text-slate-400 text-xs">
              Tidak ada item antrean untuk kategori filter ini.
            </div>
          ) : (
            queuePagination.paginatedItems.map((item) => {
              const isHigh = item.urgency === 'TINGGI';
              const badge = getItemBadge(item.type);

              return (
                <div
                  key={item.id}
                  className="p-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start gap-2 sm:gap-3.5 flex-1 min-w-0">
                    <div className="flex flex-row flex-wrap sm:flex-col gap-1 items-start sm:w-[124px] shrink-0 sm:mt-0.5">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold tracking-wide uppercase whitespace-nowrap ${
                          isHigh
                            ? 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-500/20'
                            : 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20'
                        }`}
                      >
                        {item.urgency}
                      </span>
                      {badge && (
                        <span className={`px-1.5 py-0.5 text-[9px] font-semibold rounded whitespace-nowrap ${badge.className}`}>
                          {badge.label}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-slate-900 dark:text-slate-100 leading-snug">
                        {item.title}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                        {item.description}
                      </p>
                    </div>
                  </div>

                  <Link
                    to={item.link}
                    className="shrink-0 self-start sm:self-center whitespace-nowrap inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-200 hover:bg-[#C81E1E] hover:border-[#C81E1E] hover:text-white dark:hover:bg-[#C81E1E] dark:hover:border-[#C81E1E] dark:hover:text-white transition-all shadow-2xs"
                  >
                    <span>{item.actionLabel}</span>
                    <ArrowRight size={13} weight="bold" aria-hidden="true" />
                  </Link>
                </div>
              );
            })
          )}
        </div>

        {filteredQueue.length > 6 && (
          <div className="mt-auto border-t border-black/[0.06] dark:border-white/[0.07] px-4 py-3">
            <PaginationBar
              page={queuePagination.page}
              limit={queuePagination.limit}
              total={queuePagination.total}
              onPageChange={queuePagination.setPage}
              itemLabel="antrean"
            />
          </div>
        )}

        {meta.truncated && (
          <div className="border-t border-slate-200/90 dark:border-slate-800 bg-amber-50/70 dark:bg-amber-950/20 px-5 py-2.5 text-[11px] font-medium text-amber-900 dark:text-amber-300">
            {meta.shown} dari {meta.total} tindakan, diurutkan menurut urgensi dan waktu tunggu. Buka menu terkait untuk melihat sisanya.
          </div>
        )}
      </div>
    </>
  );
}
