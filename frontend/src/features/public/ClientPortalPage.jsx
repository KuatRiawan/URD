import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router';
import {
  Buildings,
  CheckCircle,
  ClipboardText,
  DownloadSimple,
  FilePdf,
  ShieldCheck,
  Wrench,
  WarningCircle,
  CalendarBlank,
  ArrowLeft
} from '@phosphor-icons/react';
import { api } from '../../lib/api/axios.js';
import { APP_COPYRIGHT } from '../../lib/constants/appMeta.js';
import { AppVersionInfo } from '../../components/ui/AppVersionInfo.jsx';
import { CONCLUSION_LABELS, formatDate } from '../../lib/utils/format.js';
import { TableWrapper, TableHead, TableBody, TableRow, TableCell } from '../../components/ui/TableWrapper.jsx';
import { PaginationBar } from '../../components/feedback/StateViews.jsx';
import { useClientPagination } from '../../lib/hooks/useClientPagination.js';
import { Badge } from '../../components/ui/Badge.jsx';
import logoUrd from '../../assets/logo-urd.png';

const LHPP_VERIFIABLE_STATUSES = [
  'APPROVED',
  'DELIVERED',
  'FINAL',
  'TERBIT',
  'MENUNGGU_DISTRIBUSI_ADMIN',
  'DISTRIBUSI_PROSES',
  'SELESAI_DISTRIBUSI'
];

const STATUS_BADGE = {
  COMPLETED: { label: 'Selesai', tone: 'success' },
  APPROVED: { label: 'Disetujui', tone: 'success' },
  DELIVERED: { label: 'Diserahkan', tone: 'success' },
  FINAL: { label: 'Final', tone: 'success' },
  TERBIT: { label: 'Terbit', tone: 'success' },
  SELESAI: { label: 'Selesai', tone: 'success' },
  SELESAI_DISTRIBUSI: { label: 'Selesai Distribusi', tone: 'success' },
  IN_PROGRESS: { label: 'Sedang Diuji', tone: 'warning', pulse: true },
  SEDANG_DIPERIKSA: { label: 'Sedang Diuji', tone: 'warning', pulse: true },
  MENUNGGU_REVIEW_ADMIN: { label: 'Pemeriksaan Admin', tone: 'warning' },
  MENUNGGU_PENGESAHAN_AK3: { label: 'Pengesahan Ahli K3', tone: 'warning' },
  MENUNGGU_DISTRIBUSI_ADMIN: { label: 'Siap Distribusi', tone: 'info' },
  DISTRIBUSI_PROSES: { label: 'Dalam Distribusi', tone: 'info' },
  REVISI_INSPECTOR: { label: 'Perlu Revisi', tone: 'danger' },
  DRAF: { label: 'Draf', tone: 'neutral' },
  SCHEDULED: { label: 'Terjadwal', tone: 'info' },
  TERJADWAL: { label: 'Terjadwal', tone: 'info' },
  PENDING: { label: 'Menunggu Jadwal', tone: 'neutral' }
};

export function ClientPortalPage() {
  const { token } = useParams();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [selectedOrderId, setSelectedOrderId] = useState('ALL');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    api
      .get(`/portal/access/${encodeURIComponent(token || '')}`)
      .then((res) => {
        if (!active) return;
        const payload = res.data || {};
        if (Array.isArray(payload.units)) {
          setData(payload);
          return;
        }
        const orders = (payload.orders || []).map((ord) => {
          const objs = Array.isArray(ord.objects) ? ord.objects : [];
          const doneCount = objs.filter((o) =>
            [
              'COMPLETED',
              'APPROVED',
              'DELIVERED',
              'SELESAI',
              'FINAL',
              'TERBIT',
              'MENUNGGU_DISTRIBUSI_ADMIN',
              'DISTRIBUSI_PROSES',
              'SELESAI_DISTRIBUSI'
            ].includes(o.lhppStatus || o.unitStatus)
          ).length;
          return {
            ...ord,
            orderNo: ord.order_no,
            poNumber: ord.po_number,
            progressPct: objs.length ? Math.round((doneCount / objs.length) * 100) : 0
          };
        });
        const units = orders.flatMap((ord) =>
          (ord.objects || []).map((obj, idx) => ({
            orderUnitId: `${ord.id}-${obj.objectId || idx}`,
            orderId: ord.id,
            orderNo: ord.order_no,
            poNumber: ord.po_number,
            locationText: [ord.location_name, ord.location_city].filter(Boolean).join(', '),
            scheduledStart: ord.start_at,
            objectName: obj.name,
            serialNo: obj.serialNumber,
            bidang: obj.categoryCode,
            subBidang: obj.categoryName,
            status: obj.lhppStatus || obj.unitStatus || ord.status,
            resultStatus: obj.conclusion,
            bap: obj.bapNo ? { no: obj.bapNo, status: obj.bapStatus, code: obj.bapVerificationCode } : null,
            lhpp: obj.lhppNo ? { no: obj.lhppNo, status: obj.lhppStatus, code: obj.lhppVerificationCode } : null
          }))
        );
        setData({
          ...payload,
          orders,
          units,
          summary: {
            totalOrders: orders.length,
            totalUnits: units.length,
            bapReadyCount: units.filter((u) => Boolean(u.bap)).length,
            lhppApprovedCount: units.filter((u) => LHPP_VERIFIABLE_STATUSES.includes(u.lhpp?.status)).length
          }
        });
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.response?.data?.message || 'Tautan Portal Klien tidak valid atau telah kedaluwarsa.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [token]);

  const filteredUnits =
    selectedOrderId === 'ALL'
      ? data?.units || []
      : (data?.units || []).filter((u) => u.orderId === selectedOrderId);

  const unitPagination = useClientPagination(filteredUnits, 15, selectedOrderId);

  return (
    <div className="min-h-screen bg-[#F5F5F7] dark:bg-[#0B0D11] text-[#1D1D1F] dark:text-[#F5F5F7] flex flex-col justify-between">
      {/* Top Navbar */}
      <header className="urd-glass-toolbar sticky top-0 z-20 px-4 sm:px-8 py-3">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center justify-center rounded-xl bg-white p-1.5 border border-black/[0.08] shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
              <img
                src={logoUrd}
                alt="Logo PT Upaya Riksa Daya"
                className="h-6 w-auto object-contain"
              />
            </span>
            <div>
              <h1 className="text-sm font-bold text-[#1D1D1F] dark:text-[#F5F5F7] tracking-[-0.015em]">
                Portal Klien · PT Upaya Riksa Daya
              </h1>
            </div>
          </div>

          {data?.client && (
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-800 dark:text-emerald-300 text-xs font-semibold">
              <ShieldCheck size={16} weight="fill" />
              <span>Akses Terverifikasi: {data.client.name}</span>
            </div>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-6xl w-full mx-auto px-4 sm:px-8 py-6 flex-1 space-y-6">
        {loading ? (
          <div className="rounded-2xl border border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-[#151821] p-12 text-center shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <div className="h-9 w-9 mx-auto rounded-full border-2 border-black/[0.08] dark:border-white/[0.10] border-t-[#C81E1E] animate-spin" />
            <p className="mt-3 text-sm font-medium text-[#6E6E73] dark:text-[#98989D]">
              Memuat data Booking dan dokumen pemeriksaan...
            </p>
          </div>
        ) : error ? (
          <div className="max-w-lg mx-auto my-12 rounded-2xl border border-[#C81E1E]/25 bg-white dark:bg-[#151821] p-8 text-center shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <div className="h-12 w-12 mx-auto rounded-2xl bg-[#C81E1E]/10 text-[#C81E1E] dark:text-rose-400 flex items-center justify-center">
              <WarningCircle size={28} weight="fill" />
            </div>
            <h2 className="mt-4 text-base font-bold text-[#1D1D1F] dark:text-[#F5F5F7]">
              Akses Portal Klien Tidak Valid
            </h2>
            <p className="mt-1.5 text-xs text-[#6E6E73] dark:text-[#98989D] leading-relaxed">{error}</p>
            <Link
              to="/login"
              className="mt-5 inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-[#1D1D1F] text-white text-xs font-semibold hover:bg-black/85 transition-colors"
            >
              <ArrowLeft size={14} weight="bold" />
              <span>Ke Halaman Masuk</span>
            </Link>
          </div>
        ) : (
          <>
            {/* Banner Perusahaan Klien */}
            <div className="rounded-2xl bg-white dark:bg-[#151821] border border-black/[0.06] dark:border-white/[0.08] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03),0_8px_24px_-4px_rgba(0,0,0,0.03)]">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C81E1E] dark:text-rose-400">
                    <Buildings size={14} weight="bold" />
                    <span>Portal Klien</span>
                  </span>
                  <h2 className="mt-1 text-xl sm:text-2xl font-bold text-[#1D1D1F] dark:text-[#F5F5F7] tracking-[-0.022em]">
                    {data.client?.name}
                  </h2>
                  <p className="mt-1 text-xs text-[#6E6E73] dark:text-[#98989D]">
                    {data.client?.address || 'Alamat terdaftar'} • {data.client?.city || 'Indonesia'}
                  </p>
                </div>

                {/* KPI Ringkas */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="rounded-xl bg-[#F5F5F7] dark:bg-[#11141C] border border-black/[0.05] dark:border-white/[0.06] px-3.5 py-2.5">
                    <span className="text-[11px] font-medium text-[#6E6E73] dark:text-[#98989D] block">Total Booking</span>
                    <span className="text-lg font-bold text-[#1D1D1F] dark:text-[#F5F5F7] tabular-nums">{data.summary?.totalOrders || 0}</span>
                  </div>
                  <div className="rounded-xl bg-[#F5F5F7] dark:bg-[#11141C] border border-black/[0.05] dark:border-white/[0.06] px-3.5 py-2.5">
                    <span className="text-[11px] font-medium text-[#6E6E73] dark:text-[#98989D] block">Total Alat</span>
                    <span className="text-lg font-bold text-[#1D1D1F] dark:text-[#F5F5F7] tabular-nums">{data.summary?.totalUnits || 0}</span>
                  </div>
                  <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/20 px-3.5 py-2.5">
                    <span className="text-[11px] font-medium text-emerald-800 dark:text-emerald-300 block">BAP Selesai</span>
                    <span className="text-lg font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">{data.summary?.bapReadyCount || 0}</span>
                  </div>
                  <div className="rounded-xl bg-[#C81E1E]/10 border border-[#C81E1E]/20 px-3.5 py-2.5">
                    <span className="text-[11px] font-medium text-[#C81E1E] dark:text-rose-300 block">LHPP Terbit</span>
                    <span className="text-lg font-bold text-[#C81E1E] dark:text-rose-300 tabular-nums">{data.summary?.lhppApprovedCount || 0}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Filter Booking */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-bold text-[#1D1D1F] dark:text-[#F5F5F7]">
                Daftar Unit &amp; Dokumen Pemeriksaan
              </h3>

              <div className="flex items-center gap-2">
                <label htmlFor="portal-po-filter" className="text-xs font-medium text-[#6E6E73] dark:text-[#98989D]">
                  Booking:
                </label>
                <select
                  id="portal-po-filter"
                  value={selectedOrderId}
                  onChange={(e) => setSelectedOrderId(e.target.value)}
                  className="rounded-[10px] border border-black/[0.10] dark:border-white/[0.12] bg-white dark:bg-[#151821] px-3 py-1.5 text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]"
                >
                  <option value="ALL">Semua Booking ({data.orders?.length || 0})</option>
                  {(data.orders || []).map((ord) => (
                    <option key={ord.id} value={ord.id}>
                      {ord.poNumber || ord.orderNo} ({ord.progressPct}% Selesai)
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Tabel Unit & Unduh Dokumen */}
            <TableWrapper label="Daftar unit dan dokumen pemeriksaan klien">
              <TableHead>
                <tr>
                  <TableCell isHeader>Objek / Peralatan K3</TableCell>
                  <TableCell isHeader>Booking</TableCell>
                  <TableCell isHeader>Jadwal &amp; Ahli K3</TableCell>
                  <TableCell isHeader>Status Uji</TableCell>
                  <TableCell isHeader>Masa Berlaku</TableCell>
                  <TableCell isHeader align="right">Dokumen Resmi (PDF)</TableCell>
                </tr>
              </TableHead>
              <TableBody>
                {unitPagination.total === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} align="center" className="py-10 text-[#6E6E73] dark:text-[#98989D]">
                      Belum ada unit pada Booking ini.
                    </TableCell>
                  </TableRow>
                ) : (
                  unitPagination.paginatedItems.map((unit) => {
                    const badge = STATUS_BADGE[unit.status] || { label: unit.status || 'Menunggu Jadwal', tone: 'neutral' };
                    const bapVerifyUrl = unit.bap?.code
                      ? `/verifikasi/${encodeURIComponent(unit.bap.code)}`
                      : null;
                    const lhppVerifyUrl =
                      unit.lhpp?.code && LHPP_VERIFIABLE_STATUSES.includes(unit.lhpp.status)
                        ? `/verifikasi/${encodeURIComponent(unit.lhpp.code)}`
                        : null;

                    return (
                      <TableRow key={unit.orderUnitId}>
                        <TableCell>
                          <div className="flex items-start gap-2.5">
                            <Wrench size={16} className="text-[#C81E1E] mt-0.5 shrink-0" aria-hidden="true" />
                            <div>
                              <p className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">{unit.objectName}</p>
                              <p className="text-[11px] text-[#6E6E73] dark:text-[#98989D] font-mono">
                                {unit.subBidang || unit.bidang} • SN: {unit.serialNo || '-'}
                              </p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <span className="font-mono font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                            {unit.poNumber || unit.orderNo}
                          </span>
                          {unit.locationText && (
                            <span className="block text-[11px] text-[#6E6E73] dark:text-[#98989D] truncate max-w-[180px]">
                              {unit.locationText}
                            </span>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1 text-[#1D1D1F] dark:text-[#F5F5F7] font-medium">
                            <CalendarBlank size={13} className="text-[#6E6E73]" aria-hidden="true" />
                            <span>{formatDate(unit.scheduledStart)}</span>
                          </div>
                          <span className="block text-[11px] text-[#6E6E73] dark:text-[#98989D]">
                            {unit.inspectorName || 'Menunggu Penugasan'}
                          </span>
                        </TableCell>
                        <TableCell>
                          <Badge tone={badge.tone} size="sm" pulse={badge.pulse}>
                            {badge.label}
                          </Badge>
                          {unit.resultStatus && (
                            <span className="block text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 mt-1">
                              Hasil: {CONCLUSION_LABELS[unit.resultStatus] || unit.resultStatus}
                            </span>
                          )}
                        </TableCell>
                        <TableCell>
                          {unit.validUntil ? (
                            <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                              s.d. {formatDate(unit.validUntil)}
                            </span>
                          ) : (
                            <span className="text-[#6E6E73] dark:text-[#98989D]">-</span>
                          )}
                        </TableCell>
                        <TableCell align="right">
                          <div className="inline-flex items-center justify-end gap-2 flex-wrap">
                            {bapVerifyUrl ? (
                              <Link
                                to={bapVerifyUrl}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[9px] bg-white dark:bg-[#1C1F2B] hover:bg-black/[0.03] text-[#1D1D1F] dark:text-[#F5F5F7] font-semibold text-[11px] border border-black/[0.08] dark:border-white/[0.10] transition-colors"
                              >
                                <ClipboardText size={14} weight="bold" aria-hidden="true" />
                                <span>Verifikasi BAP</span>
                                <DownloadSimple size={12} weight="bold" aria-hidden="true" />
                              </Link>
                            ) : (
                              <span className="text-[11px] text-[#6E6E73] dark:text-[#98989D] px-2">BAP Diproses</span>
                            )}

                            {lhppVerifyUrl ? (
                              <Link
                                to={lhppVerifyUrl}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[9px] bg-[#C81E1E] hover:bg-[#B01818] text-white font-semibold text-[11px] shadow-xs transition-colors"
                              >
                                <FilePdf size={14} weight="fill" aria-hidden="true" />
                                <span>Verifikasi LHPP</span>
                                <DownloadSimple size={12} weight="bold" aria-hidden="true" />
                              </Link>
                            ) : (
                              <span className="text-[11px] text-[#6E6E73] dark:text-[#98989D] px-2">LHPP Diproses</span>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </TableWrapper>
            {unitPagination.total > 0 && (
              <PaginationBar
                page={unitPagination.page}
                limit={unitPagination.limit}
                total={unitPagination.total}
                onPageChange={unitPagination.setPage}
                itemLabel="unit"
              />
            )}
          </>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-black/[0.06] dark:border-white/[0.08] bg-white/80 dark:bg-[#11141C] px-4 sm:px-8 py-4 text-center text-[11px] text-[#6E6E73] dark:text-[#98989D] space-x-2">
        <span>{APP_COPYRIGHT}</span>
        <span aria-hidden="true">&middot;</span>
        <AppVersionInfo />
        <span aria-hidden="true">&middot;</span>
        <Link to="/privacy" className="font-semibold text-[#C81E1E] dark:text-rose-400 hover:underline">
          Pemberitahuan Privasi (UU PDP)
        </Link>
      </footer>
    </div>
  );
}
