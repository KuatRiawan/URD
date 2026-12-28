import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import {
  Article,
  CheckCircle,
  Copy,
  Eye,
  MagnifyingGlass,
  ShieldCheck,
  WarningCircle,
  X
} from '@phosphor-icons/react';
import { EmptyState, ErrorBanner, LoadingState, PaginationBar } from '../../components/feedback/StateViews.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { InfoHintButton } from '../../components/ui/InfoHintButton.jsx';
import { PageHeader } from '../../components/ui/PageHeader.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import {
  TableWrapper,
  TableHead,
  TableBody,
  TableRow,
  TableCell
} from '../../components/ui/TableWrapper.jsx';
import { api } from '../../lib/api/axios.js';
import { formatDateTime, ROLE_LABELS } from '../../lib/utils/format.js';
import { formatAuditSummary } from '../../lib/utils/audit.js';

export function displayValue(value, fallback = '-') {
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  if (value && typeof value === 'object') {
    return value.full_name || value.name || value.email || value.role || value.label || fallback;
  }
  return fallback;
}

export function getRoleLabel(value) {
  const role = displayValue(typeof value === 'object' ? value?.role : value);
  return ROLE_LABELS[role] || role;
}

export function AuditLogPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlCategory = (searchParams.get('category') || 'ALL').toUpperCase();
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [entityFilter, setEntityFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);
  const lastRequest = useRef(0);
  const [selectedLog, setSelectedLog] = useState(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setPage(1);
  }, [urlCategory]);

  const categories = [
    { id: 'ALL', label: 'Semua Aktivitas' },
    { id: 'AUTH', label: 'Autentikasi & Akun' },
    { id: 'COMP', label: 'Kompetensi & SKP' },
    { id: 'ORDER', label: 'Booking & Order Riksa' },
    { id: 'INSP', label: 'Inspeksi & QC' },
    { id: 'LHPP', label: 'LHPP & Suket K3' },
    { id: 'SYSTEM', label: 'Konfigurasi & Master Data' },
    { id: 'BACKUP', label: 'Cadangan Database' }
  ];

  const loadLogs = useCallback(async () => {
    const request = ++lastRequest.current;
    setLoading(true);
    setError('');
    try {
      const searchQ = actionFilter.trim() || undefined;

      const res = await api.get('/audit-logs', {
        params: {
          limit: 20,
          page,
          category: urlCategory,
          q: searchQ,
          entity: entityFilter || undefined,
          from: fromDate || undefined,
          to: toDate || undefined
        }
      });
      if (request !== lastRequest.current) return;
      setItems(res.data?.items || []);
      setTotal(res.data?.total || 0);
    } catch (err) {
      if (request !== lastRequest.current) return;
      setError(err.response?.data?.error?.message || err.response?.data?.message || 'Gagal memuat rekam jejak audit sistem.');
    } finally {
      if (request === lastRequest.current) setLoading(false);
    }
  }, [actionFilter, entityFilter, fromDate, toDate, page, urlCategory]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const getActionBadgeTone = (action) => {
    const act = String(action || '').toUpperCase();
    if (act.includes('DELETE') || act.includes('REJECT') || act.includes('FAIL')) return 'danger';
    if (act.includes('UPDATE') || act.includes('EDIT') || act.includes('REVISION')) return 'warning';
    if (act.includes('CREATE') || act.includes('PUBLISH') || act.includes('APPROVE') || act.includes('SUCCESS')) return 'success';
    return 'info';
  };

  const handleCopyJson = async () => {
    if (!selectedLog) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(selectedLog, null, 2));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Log Audit Operasional"
        subtitle={`Riwayat aktivitas dan perubahan data sistem (${total} entri).`}
        actions={
          <div className="inline-flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-black/[0.08] dark:border-white/[0.10] bg-white dark:bg-[#151821] px-2.5 py-1.5 text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
              <ShieldCheck size={14} weight="fill" className="text-emerald-600 dark:text-emerald-400" />
              <span>Log Permanen</span>
            </span>
            <InfoHintButton
              title="Tentang Log Audit"
              label="Informasi Log Audit"
              items={[
                'Setiap aktivitas penting (login, perubahan data, dan penerbitan dokumen) dicatat otomatis.',
                'Catatan audit bersifat permanen dan tidak dapat diubah atau dihapus.'
              ]}
            />
          </div>
        }
      />

      {/* Filter Bar & Quick Category Chips */}
      <div className="space-y-3 bg-white dark:bg-[#151821] p-4 rounded-2xl border border-black/[0.06] dark:border-white/[0.08] shadow-[0_1px_2px_rgba(0,0,0,0.03),0_8px_24px_-4px_rgba(0,0,0,0.03)]">
        <div className="flex flex-col xl:flex-row gap-3">
          <div className="relative flex-1">
            <MagnifyingGlass
              size={16}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[#86868B]"
            />
            <input
              type="search"
              value={actionFilter}
              aria-label="Cari aktivitas"
              onChange={(e) => { setPage(1); setActionFilter(e.target.value); }}
              placeholder="Cari aktivitas, pengguna, atau kode aksi..."
              className="w-full min-h-11 pl-9 pr-3 text-xs rounded-[10px] border border-black/[0.10] dark:border-white/[0.12] bg-[#F5F5F7]/60 dark:bg-white/[0.04] text-[#1D1D1F] dark:text-[#F5F5F7] placeholder:text-[#86868B] focus:bg-white dark:focus:bg-[#1C1F2B] focus:border-[#C81E1E] focus:outline-none transition-colors"
            />
          </div>

          <select
            aria-label="Kategori aktivitas"
            value={urlCategory}
            onChange={event => {
              const next = new URLSearchParams(searchParams);
              if (event.target.value === 'ALL') next.delete('category');
              else next.set('category', event.target.value);
              setPage(1);
              setSearchParams(next, { replace: true });
            }}
            className="min-h-11 min-w-0 rounded-lg border border-slate-300 bg-transparent px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
          >
            {categories.map(category => <option key={category.id} value={category.id}>{category.label}</option>)}
          </select>
          <select
            value={entityFilter}
            aria-label="Modul"
            onChange={(e) => { setPage(1); setEntityFilter(e.target.value); }}
            className="min-h-11 min-w-0 px-3 text-xs rounded-[10px] border border-black/[0.10] dark:border-white/[0.12] bg-[#F5F5F7]/60 dark:bg-white/[0.04] text-[#1D1D1F] dark:text-[#F5F5F7] font-medium focus:border-[#C81E1E] focus:outline-none transition-colors cursor-pointer"
          >
            <option value="">Semua Modul</option>
            <option value="users">Pengguna</option>
            <option value="inspectors">Profil Ahli K3</option>
            <option value="inspector_competencies">SKP &amp; Kompetensi K3</option>
            <option value="object_categories">Kategori Alat K3</option>
            <option value="inspection_domains">Bidang Riksa Uji</option>
            <option value="equipment_types">Jenis &amp; Subtipe Alat</option>
            <option value="inspection_template_versions">Template Pemeriksaan</option>
            <option value="inspection_template_items">Item Template</option>
            <option value="clients">Klien</option>
            <option value="test_objects">Objek Uji K3</option>
            <option value="orders">Booking (data order)</option>
            <option value="inspections">Form Inspeksi Lapangan</option>
            <option value="bap_documents">Berita Acara (BAP)</option>
            <option value="lhpp_documents">Laporan LHPP</option>
            <option value="lhpp_templates">Template LHPP</option>
            <option value="suket_documents">Registri Suket K3</option>
            <option value="document_distributions">Distribusi Dokumen</option>
            <option value="system_settings">Konfigurasi &amp; Kalibrasi</option>
            <option value="database_backups">Cadangan Database</option>
          </select>
          <input
            type="date"
            aria-label="Tanggal awal audit"
            value={fromDate}
            onChange={(e) => { setPage(1); setFromDate(e.target.value); }}
            className="min-h-11 min-w-0 px-3 text-xs rounded-[10px] border border-black/[0.10] dark:border-white/[0.12] bg-[#F5F5F7]/60 dark:bg-white/[0.04] text-[#1D1D1F] dark:text-[#F5F5F7]"
          />
          <input
            type="date"
            aria-label="Tanggal akhir audit"
            value={toDate}
            onChange={(e) => { setPage(1); setToDate(e.target.value); }}
            className="min-h-11 min-w-0 px-3 text-xs rounded-[10px] border border-black/[0.10] dark:border-white/[0.12] bg-[#F5F5F7]/60 dark:bg-white/[0.04] text-[#1D1D1F] dark:text-[#F5F5F7]"
          />
        </div>
      </div>

      {loading ? (
        <LoadingState label="Memuat catatan log audit..." />
      ) : error ? (
        <ErrorBanner message={error} onRetry={loadLogs} />
      ) : items.length === 0 ? (
        <EmptyState
          title="Belum ada entri log audit"
          description="Aktivitas operasional yang tercatat akan ditampilkan secara kronologis di halaman ini."
        />
      ) : (
        <div className="space-y-4">
          {/* Tampilan Mobile: Kartu Riwayat Jejak Audit */}
          <div className="sm:hidden space-y-3">
            {items.map((log) => (
              <button
                key={log.id}
                type="button"
                onClick={() => setSelectedLog(log)}
                className="w-full text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs space-y-2.5 active:bg-slate-50 dark:active:bg-slate-800/60 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C81E1E]"
              >
                <div className="flex items-start justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                  <Badge tone={getActionBadgeTone(log.action)}>{displayValue(log.action)}</Badge>
                  <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    {formatDateTime(log.created_at)}
                  </span>
                </div>

                <div className="space-y-1">
                  <p className="text-xs font-bold text-slate-900 dark:text-slate-100 break-words">
                    {formatAuditSummary(log) || displayValue(log.summary)}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Pelaku: <strong className="text-slate-700 dark:text-slate-300">{displayValue(log.user_name, 'Sistem')}</strong> ({getRoleLabel(log.user_role)})
                  </p>
                </div>

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2 text-[10px] font-mono text-slate-400">
                  <span className="truncate">Entitas: {displayValue(log.entity)}</span>
                  <span className="shrink-0">IP: {displayValue(log.ip_address)}</span>
                </div>
              </button>
            ))}
          </div>

          {/* Tampilan Desktop & Tablet: Tabel Lengkap */}
          <div className="hidden sm:block">
            <TableWrapper>
              <TableHead>
                <tr>
                  <TableCell isHeader>Waktu Kejadian</TableCell>
                  <TableCell isHeader>Pelaku / Pengguna</TableCell>
                  <TableCell isHeader>Aksi Sistem</TableCell>
                  <TableCell isHeader>Ringkasan Aktivitas</TableCell>
                  <TableCell isHeader align="center">Entitas</TableCell>
                  <TableCell isHeader align="right">Alamat IP</TableCell>
                  <TableCell isHeader align="center">Aksi</TableCell>
                </tr>
              </TableHead>
              <TableBody>
                {items.map((log) => (
                  <TableRow
                    key={log.id}
                    isClickable
                    onClick={() => setSelectedLog(log)}
                  >
                    <TableCell className="font-mono text-[11px] text-[#6E6E73] dark:text-[#98989D] whitespace-nowrap">
                      {formatDateTime(log.created_at)}
                    </TableCell>
                    <TableCell>
                      <div className="font-bold text-[#1D1D1F] dark:text-[#F5F5F7]">
                        {displayValue(log.user_name, 'Sistem Internal')}
                      </div>
                      <div className="text-[10px] font-semibold text-[#86868B] dark:text-[#8E8E93]">
                        {getRoleLabel(log.user_role)}
                      </div>
                    </TableCell>
                    <TableCell>
                      <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded-md bg-black/[0.04] dark:bg-white/[0.06] text-[#1D1D1F] dark:text-[#F5F5F7] border border-black/[0.06] dark:border-white/[0.08]">
                        {displayValue(log.action)}
                      </span>
                    </TableCell>
                    <TableCell className="font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">
                      {formatAuditSummary(log) || displayValue(log.summary)}
                    </TableCell>
                    <TableCell align="center">
                      <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-black/[0.03] dark:bg-white/[0.04] text-[#6E6E73] dark:text-[#98989D] border border-black/[0.05] dark:border-white/[0.06]">
                        {displayValue(log.entity)}
                      </span>
                    </TableCell>
                    <TableCell align="right" className="font-mono text-[11px] text-[#6E6E73] dark:text-[#98989D] whitespace-nowrap">
                      {displayValue(log.ip_address)}
                    </TableCell>
                    <TableCell align="center" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => setSelectedLog(log)}
                        aria-label="Inspeksi Detail Rekam Jejak"
                        className="inline-flex items-center justify-center min-h-9 min-w-9 p-1.5 rounded-lg text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-black/[0.04] dark:text-[#98989D] dark:hover:text-[#F5F5F7] dark:hover:bg-white/[0.06] cursor-pointer transition-colors"
                        title="Inspeksi Detail Rekam Jejak"
                      >
                        <Eye size={15} weight="bold" aria-hidden="true" />
                      </button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </TableWrapper>
          </div>
        </div>
      )}

      {!loading && !error && total > 20 && (
        <PaginationBar page={page} total={total} limit={20} itemLabel="aktivitas" onPageChange={setPage} />
      )}

      {/* Modal Detail Inspeksi Audit Log */}
      {selectedLog && (
        <Modal
          open={Boolean(selectedLog)}
          onClose={() => setSelectedLog(null)}
          title="Detail Rekam Jejak Audit Sistem"
          size="md"
        >
          <div className="space-y-4 text-xs">
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 space-y-2">
              <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
                <span className="font-mono text-[11px] font-bold text-slate-700 dark:text-slate-300">
                  ID: {selectedLog.id}
                </span>
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  {formatDateTime(selectedLog.created_at)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Pelaku:</span>
                  <span className="font-bold text-slate-900 dark:text-slate-100">
                    {displayValue(selectedLog.user_name, 'Sistem Internal')}
                  </span>
                  <span className="text-[10px] text-slate-500 block">
                    {getRoleLabel(selectedLog.user_role)}
                  </span>
                </div>

                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Alamat IP:</span>
                  <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                    {displayValue(selectedLog.ip_address)}
                  </span>
                </div>

                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Kode Aksi:</span>
                  <span className="font-mono font-bold text-[#C81E1E]">
                    {displayValue(selectedLog.action)}
                  </span>
                </div>

                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Entitas Terkait:</span>
                  <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                    {displayValue(selectedLog.entity)}
                  </span>
                </div>
              </div>
            </div>

            <div>
              <span className="font-bold text-slate-700 dark:text-slate-300 mb-1 block">
                Ringkasan Aktivitas:
              </span>
              <p className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-medium text-slate-800 dark:text-slate-200 leading-relaxed break-words">
                {formatAuditSummary(selectedLog) || displayValue(selectedLog.summary)}
              </p>
            </div>

            {selectedLog.summary && typeof selectedLog.summary === 'object' && (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold text-slate-700 dark:text-slate-300">
                    Data Payload JSON:
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyJson}
                    className="inline-flex items-center gap-1 min-h-9 text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  >
                    <Copy size={13} aria-hidden="true" />
                    <span>{copied ? 'Tersalin!' : 'Salin JSON'}</span>
                  </button>
                </div>
                <pre className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-900 text-slate-100 font-mono text-[10px] overflow-x-auto max-h-48">
                  {JSON.stringify(selectedLog.summary, null, 2)}
                </pre>
              </div>
            )}

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
