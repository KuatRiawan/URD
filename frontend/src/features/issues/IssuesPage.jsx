import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import {
  ArrowUpRight,
  Camera,
  ClipboardText,
  WarningCircle
} from '@phosphor-icons/react';
import { useAuth } from '../../app/providers/AuthProvider.jsx';
import { useToast } from '../../components/ui/FeedbackProvider.jsx';
import { ErrorBanner, EmptyState, LoadingState, PaginationBar } from '../../components/feedback/StateViews.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { PageHeader } from '../../components/ui/PageHeader.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { api } from '../../lib/api/axios.js';
import { compressImage } from '../../lib/utils/image.js';
import { useAutoSync } from '../../lib/hooks/useAutoSync.js';

const TYPE_LABELS = {
  UNIT_MISMATCH: 'Identitas unit berbeda dari Booking', UNIT_UNAVAILABLE: 'Unit tidak tersedia',
  UNSAFE_CONDITION: 'Kondisi lokasi tidak aman', CHECKLIST_GAP: 'Daftar periksa belum mencakup kondisi',
  MEASURING_TOOL: 'Kendala alat ukur', PIC_ABSENT: 'PIC tidak hadir',
  SIGNATURE_DECLINED: 'PIC menolak tanda tangan', NETWORK_OR_RECOVERY: 'Kendala koneksi atau pemulihan draf',
  UNIT_ADDITIONAL: 'Unit tambahan di lokasi', RESCHEDULE: 'Perlu perubahan jadwal',
  INSPECTOR_UNAVAILABLE: 'Inspector berhalangan', PO_CHANGE: 'Perubahan Booking diminta',
  DOCUMENT_DELAY: 'Dokumen terlambat', OTHER: 'Kendala lain'
};
const STATUS_LABELS = {
  DILAPORKAN: 'Dilaporkan', MENUNGGU_TINDAK_LANJUT: 'Menunggu tindak lanjut',
  SEDANG_DITANGANI: 'Sedang ditangani', MENUNGGU_INFORMASI: 'Menunggu informasi',
  SIAP_DILANJUTKAN: 'Siap dilanjutkan', SELESAI: 'Selesai',
  TIDAK_DAPAT_DILANJUTKAN: 'Tidak dapat dilanjutkan'
};
const NEXT_STATUSES = {
  DILAPORKAN: ['MENUNGGU_TINDAK_LANJUT', 'SEDANG_DITANGANI', 'MENUNGGU_INFORMASI', 'SIAP_DILANJUTKAN', 'SELESAI', 'TIDAK_DAPAT_DILANJUTKAN'],
  MENUNGGU_TINDAK_LANJUT: ['SEDANG_DITANGANI', 'MENUNGGU_INFORMASI', 'SIAP_DILANJUTKAN', 'SELESAI', 'TIDAK_DAPAT_DILANJUTKAN'],
  SEDANG_DITANGANI: ['MENUNGGU_INFORMASI', 'SIAP_DILANJUTKAN', 'SELESAI', 'TIDAK_DAPAT_DILANJUTKAN'],
  MENUNGGU_INFORMASI: ['SEDANG_DITANGANI', 'SIAP_DILANJUTKAN', 'SELESAI', 'TIDAK_DAPAT_DILANJUTKAN'],
  SIAP_DILANJUTKAN: ['SEDANG_DITANGANI', 'SELESAI', 'TIDAK_DAPAT_DILANJUTKAN'],
  SELESAI: [], TIDAK_DAPAT_DILANJUTKAN: []
};
const isOps = (role) => ['ADMIN_SISTEM', 'ADMIN_KANTOR'].includes(role);

const focusError = element => element?.focus();

export function IssuesPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [items, setItems] = useState([]);
  const [orders, setOrders] = useState([]);
  const [orderObjects, setOrderObjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [ordersError, setOrdersError] = useState('');
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    if (feedback) {
      toast(feedback, 'success');
      setFeedback('');
    }
  }, [feedback, toast]);
  const urlTab = (searchParams.get('tab') || 'ALL').toUpperCase();
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [quickTab, setQuickTab] = useState(urlTab);

  useEffect(() => {
    setQuickTab(urlTab);
  }, [urlTab]);
  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState({
    orderId: searchParams.get('orderId') || '',
    objectId: searchParams.get('objectId') || '',
    inspectionId: searchParams.get('inspectionId') || '',
    issueType: 'OTHER', priority: 'NORMAL', title: '', description: '', evidence: null
  });

  const isPimpinan = ['PIMPINAN', 'MANAGER'].includes(user?.role);

  const [savedIssue, setSavedIssue] = useState(null);
  const [formError, setFormError] = useState('');
  const [unitError, setUnitError] = useState('');
  const [retry, setRetry] = useState(0);
  const [orderSearch, setOrderSearch] = useState('');
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [moreOrders, setMoreOrders] = useState(false);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [term, setTerm] = useState('');
  const request = useRef(0);
  const issueId = searchParams.get('issueId');
  const tab = ['ACTION_NEEDED', 'HIGH_PRIORITY', 'RESOLVED'].includes(quickTab) ? quickTab : undefined;

  useEffect(() => {
    const timer = setTimeout(() => {
      setTerm(query.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    setPage(1);
    if (issueId) {
      setSelected({ id: issueId });
      setQuery('');
      setTerm('');
      setStatusFilter('');
    }
  }, [issueId, tab]);

  const load = useCallback(async (silent = false) => {
    const current = ++request.current;
    if (!silent) setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/issues', {
        params: { q: term || undefined, status: statusFilter || undefined, tab, issueId: issueId || undefined, page, limit: 20 }
      });
      if (request.current !== current) return;
      setItems(data.items || []);
      const count = Number(data.total ?? data.items?.length ?? 0);
      setTotal(count);
      if (page > 1 && !data.items?.length) setPage(Math.max(1, Math.ceil(count / 20)));
    } catch (err) {
      if (request.current === current) setError(err.response?.data?.error?.message || err.response?.data?.message || 'Gagal memuat laporan kendala.');
    } finally {
      if (request.current === current) setLoading(false);
    }
  }, [term, statusFilter, page, tab, issueId]);

  useEffect(() => { load(); }, [load]);
  useAutoSync(() => load(true));

  useEffect(() => {
    if (!createOpen || savedIssue) return;
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const { data } = await api.get('/orders', { params: { q: orderSearch.trim() || undefined, limit: 100 } });
        if (!active) return;
        setOrders(data.items || []);
        setMoreOrders(Number(data.total) > 100);
        setOrdersError('');
      } catch {
        if (active) setOrdersError('Daftar Booking belum dapat dimuat.');
      }
    }, orderSearch ? 300 : 0);
    return () => { active = false; clearTimeout(timer); };
  }, [createOpen, retry, orderSearch, savedIssue]);

  useEffect(() => {
    setOrderObjects([]);
    setSelectedOrder(null);
    setUnitError('');
    if (!createOpen || !form.orderId) return;
    let active = true;
    api.get(`/orders/${form.orderId}`).then(({ data }) => {
      if (!active) return;
      setOrderObjects(data.objects || []);
      setSelectedOrder(data.order);
    }).catch(() => { if (active) setUnitError('Unit Booking belum dapat dimuat.'); });
    return () => { active = false; };
  }, [createOpen, form.orderId, retry]);

  const choices = selectedOrder && !orders.some(o => o.id === selectedOrder.id)
    ? [selectedOrder, ...orders] : orders;

  const closeReport = () => {
    if (saving) return;
    setCreateOpen(false);
    setFormError('');
    setOrderSearch('');
    if (savedIssue) {
      setForm(current => ({ ...current, title: '', description: '', evidence: null }));
      setSavedIssue(null);
    }
  };

  const canCreate = isOps(user?.role) || ['INSPECTOR', 'AHLI_K3'].includes(user?.role);
  const canUpdate = isOps(user?.role);

  const createIssue = async (event) => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setFormError('');
    let issue = savedIssue;
    try {
      if (!issue) {
        const { evidence: _evidence, ...payload } = form;
        const { data } = await api.post('/issues', {
          ...payload, objectId: form.objectId || null, inspectionId: form.inspectionId || null
        });
        issue = data.issue;
        setSavedIssue(issue);
      }
      if (form.evidence) {
        const preparedEvidence = await compressImage(form.evidence);
        const data = new FormData();
        data.append('file', preparedEvidence);
        await api.post(`/issues/${issue.id}/evidence`, data, { headers: { 'Content-Type': 'multipart/form-data' } });
      }
      setSavedIssue(null);
      setOrderSearch('');
      setCreateOpen(false);
      setFeedback(`Laporan ${issue.issue_no} tersimpan dan diteruskan ke tim operasional.`);
      setForm((current) => ({ ...current, title: '', description: '', evidence: null }));
      await load();
    } catch (err) {
      if (issue) {
        setFormError(`Laporan ${issue.issue_no} sudah tersimpan. Bukti belum terunggah. Pilih berkas lain atau coba lagi.`);
        await load(true);
      } else {
        setFormError(err.response?.data?.error?.message || err.response?.data?.message || 'Laporan belum tersimpan. Periksa koneksi lalu coba lagi.');
      }
    } finally {
      setSaving(false);
    }
  };

  const updateIssue = async (issue, status, actionNote) => {
    if (!actionNote.trim()) {
      return { ok: false, message: 'Catatan tindak lanjut wajib diisi agar perubahan dapat ditelusuri.' };
    }
    setSaving(true);
    try {
      await api.patch(`/issues/${issue.id}`, { status, assignedTo: user.id, actionNote });
      setFeedback(`Status ${issue.issue_no} diperbarui menjadi ${STATUS_LABELS[status]}.`);
      setSelected(null);
      await load();
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        message: err.response?.data?.error?.message || err.response?.data?.message || 'Pembaruan kendala gagal disimpan.'
      };
    } finally {
      setSaving(false);
    }
  };

  const openCreate = useCallback(() => {
    setForm((current) => ({
      ...current,
      orderId: searchParams.get('orderId') || current.orderId,
      objectId: searchParams.get('objectId') || current.objectId,
      inspectionId: searchParams.get('inspectionId') || current.inspectionId
    }));
    setCreateOpen(true);
  }, [searchParams]);

  useEffect(() => {
    if (!canCreate || searchParams.get('action') !== 'create') return;
    openCreate();
    const next = new URLSearchParams(searchParams);
    next.delete('action');
    setSearchParams(next, { replace: true });
  }, [canCreate, openCreate, searchParams, setSearchParams]);

  return (
    <div className="space-y-5">
      <PageHeader
        title={isPimpinan ? 'Pemantauan Kendala Operasional' : 'Kendala Operasional'}
        subtitle={
           !canCreate
            ? 'Pantau kendala dan tindak lanjut tim operasional.'
            : 'Pencatatan dan tindak lanjut kendala operasional.'
        }
        actions={
          canCreate ? (
            <Button
              type="button"
              variant="primary"
              size="md"
              touchFriendly
              onClick={openCreate}
              className="w-full sm:w-auto"
            >
              Laporkan Kendala
            </Button>
          ) : null
        }
      />

      {searchParams.get('inspectionId') && ['INSPECTOR', 'AHLI_K3'].includes(user?.role) && (
        <Link
          className="inline-flex min-h-11 items-center font-semibold text-sm underline underline-offset-4"
          to={`/app/dashboard?inspectionId=${encodeURIComponent(searchParams.get('inspectionId'))}`}
        >
          Kembali ke formulir lapangan
        </Link>
      )}

      {issueId ? (
        <Button variant="secondary" onClick={() => {
          setSelected(null);
          setSearchParams(prev => { prev.delete('issueId'); return prev; }, { replace: true });
        }}>Semua laporan</Button>
      ) : <div className="flex flex-col gap-2.5 rounded-2xl border border-black/[0.06] bg-white p-3.5 dark:border-white/[0.08] dark:bg-[#151821] shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:flex-row items-stretch sm:items-end">
        <label className="flex-1 text-xs font-semibold text-[#6E6E73] dark:text-[#98989D]">
          Cari laporan
          <input maxLength={160} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Nomor kendala, PO, unit, atau judul..." className="mt-1 h-9 w-full rounded-[10px] border border-black/[0.10] bg-[#F5F5F7]/60 px-3 text-xs dark:border-white/[0.12] dark:bg-white/[0.04] text-[#1D1D1F] dark:text-[#F5F5F7] placeholder:text-[#86868B] focus:outline-hidden focus:bg-white dark:focus:bg-[#1C1F2B] focus:border-[#C81E1E]" />
        </label>
        <label className="w-full text-xs font-semibold text-[#6E6E73] dark:text-[#98989D] sm:w-64">
          Status
          <select value={statusFilter} onChange={(event) => { setPage(1); setStatusFilter(event.target.value); }} className="mt-1 h-9 w-full rounded-[10px] border border-black/[0.10] bg-[#F5F5F7]/60 px-3 text-xs dark:border-white/[0.12] dark:bg-white/[0.04] text-[#1D1D1F] dark:text-[#F5F5F7] cursor-pointer focus:outline-hidden focus:border-[#C81E1E]">
            <option value="">Semua status</option>
            {Object.entries(STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
      </div>}

      {loading ? (
        <LoadingState message="Memuat laporan kendala..." />
      ) : error ? (
        <ErrorBanner message={error} onRetry={() => load()} />
      ) : items.length === 0 ? (
        <EmptyState icon={ClipboardText}
          title={issueId ? 'Laporan tidak tersedia' : term || tab || statusFilter ? 'Tidak ada laporan yang sesuai' : 'Belum ada laporan kendala'}
          description={issueId ? 'Periksa tautan dan akses Anda.' : term || tab || statusFilter ? 'Ubah pencarian atau filter.' : 'Laporan lapangan akan muncul di sini.'} />
      ) : (
        <div className="space-y-3">
          {items.map((issue) => {
            const closed = ['SELESAI', 'TIDAK_DAPAT_DILANJUTKAN'].includes(issue.status);
            const isOpenUrgent = !closed && issue.priority === 'TINGGI';
            const isInProgress = !closed && !isOpenUrgent;
            return (
            <article
              key={issue.id}
              className={`rounded-xl border p-4 shadow-2xs ${
                isOpenUrgent
                  ? 'border-slate-200 dark:border-slate-800 border-l-4 border-l-[#C81E1E] bg-rose-50/35 dark:bg-rose-950/15'
                  : isInProgress
                    ? 'border-slate-200 dark:border-slate-800 border-l-4 border-l-amber-500 bg-amber-50/30 dark:bg-amber-950/15'
                    : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
              }`}
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    {issue.priority === 'TINGGI' && <WarningCircle size={16} className="text-red-600" aria-label="Prioritas tinggi" />}
                    <span className="text-xs font-mono font-bold text-slate-500">{issue.issue_no}</span>
                    <span className="rounded-md border border-slate-200 px-2 py-0.5 text-[11px] font-semibold dark:border-slate-700">{STATUS_LABELS[issue.status] || issue.status}</span>
                    {issue.priority === 'TINGGI' && <span className="text-xs font-bold text-red-700 dark:text-red-300">Prioritas tinggi</span>}
                    {isOpenUrgent && (
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#C81E1E] dark:text-rose-400">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#C81E1E]" />
                        Perlu tindak lanjut
                      </span>
                    )}
                  </div>
                  <h2 className="mt-1.5 text-sm sm:text-base font-bold text-slate-900 dark:text-white">{issue.title}</h2>
                  <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                    {[
                      TYPE_LABELS[issue.issue_type],
                      issue.client_name,
                      issue.po_number ? `PO/SPK ${issue.po_number}` : null,
                      issue.order_no ? `Booking ${issue.order_no}` : null
                    ].filter(Boolean).join(' · ')}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">{issue.serial_number || 'Tanpa unit spesifik'} · Dilaporkan oleh {issue.reporter_name} · {new Date(issue.created_at).toLocaleString('id-ID')}</p>
                  <p className="mt-2.5 whitespace-pre-wrap text-xs sm:text-sm text-slate-700 dark:text-slate-200">{issue.description}</p>
                  <p className="mt-2 text-xs text-slate-500">Penanggung jawab: {issue.assignee_name || 'Belum ditentukan'}</p>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="xs"
                  icon={ArrowUpRight}
                  iconPosition="right"
                  onClick={() => setSelected(selected?.id === issue.id ? null : issue)}
                >
                  {selected?.id === issue.id ? 'Tutup Rincian' : canUpdate ? 'Rincian & Tindak Lanjut' : 'Lihat Rincian'}
                </Button>
              </div>
              {selected?.id === issue.id && <IssueDetails issue={issue} canDownload={user?.role !== 'MARKETING'} canUpdate={canUpdate} saving={saving} onUpdate={updateIssue} />}
            </article>
            );
          })}
        </div>
      )}

      {!loading && !error && total > 20 && (
        <PaginationBar page={page} total={total} onPageChange={setPage} itemLabel="laporan" />
      )}

      {createOpen && (
        <Modal
          open
          onClose={closeReport}
          title="Laporkan Kendala Lapangan"
          size="lg"
          closeOnBackdrop={!saving}
          footer={
            <div className="flex w-full items-center justify-end gap-2.5">
              <Button
                type="button"
                variant="secondary"
                size="md"
                disabled={saving}
                onClick={closeReport}
              >
                {savedIssue ? 'Tutup' : 'Batal'}
              </Button>
              <Button
                type="submit"
                form="create-issue-form"
                variant="primary"
                size="md"
                disabled={saving || (savedIssue && !form.evidence)}
                loading={saving}
              >
                {savedIssue ? 'Unggah Ulang Bukti' : 'Simpan Laporan'}
              </Button>
            </div>
          }
        >
          <form id="create-issue-form" onSubmit={createIssue} className="space-y-4">
            {formError && <p role="alert" tabIndex={-1} ref={focusError} className="text-sm text-rose-700 dark:text-rose-300">{formError}</p>}
            <fieldset disabled={Boolean(savedIssue) || saving} className="min-w-0 space-y-4">
            {(ordersError || unitError) && <div role="alert" className="text-sm text-rose-700 dark:text-rose-300">
              {ordersError || unitError} <Button variant="secondary" onClick={() => setRetry(r => r + 1)}>Muat ulang</Button>
            </div>}
            {(moreOrders || orderSearch) && <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Cari Booking
              <input type="search" value={orderSearch} onChange={event => setOrderSearch(event.target.value)}
                className="mt-1 min-h-11 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100" placeholder="Nomor Booking, PO, atau klien" />
            </label>}
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Booking terkait *
              <select required value={form.orderId} onChange={(event) => setForm({ ...form, orderId: event.target.value, objectId: '', inspectionId: '' })} className="mt-1 min-h-11 w-full rounded-md border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950">
                <option value="">Pilih Booking</option>{choices.map((order) => <option key={order.id} value={order.id}>{order.po_number || order.order_no} · {order.client_name}</option>)}
              </select>
            </label>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Unit terkait
              <select value={form.objectId} onChange={(event) => setForm({ ...form, objectId: event.target.value, inspectionId: '' })} className="mt-1 min-h-11 w-full rounded-md border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950">
                <option value="">Kendala umum pada Booking</option>{orderObjects.map((object) => <option key={object.id} value={object.id}>{object.name} · {object.serial_number}</option>)}
              </select>
            </label>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Jenis kendala *
              <select required value={form.issueType} onChange={(event) => setForm({ ...form, issueType: event.target.value, priority: event.target.value === 'UNSAFE_CONDITION' ? 'TINGGI' : form.priority })} className="mt-1 min-h-11 w-full rounded-md border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950">{Object.entries(TYPE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
            </label>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Judul *<input required minLength={5} maxLength={160} value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} className="mt-1 min-h-11 w-full rounded-md border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950" /></label>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Keterangan dan tindak lanjut yang dibutuhkan *<textarea required minLength={5} maxLength={3000} rows={4} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} className="mt-1 w-full rounded-md border border-slate-300 bg-white p-3 text-sm dark:border-slate-700 dark:bg-slate-950" /></label>
            </fieldset>
            <label className="flex min-h-11 break-all cursor-pointer items-center gap-2 rounded-md border border-dashed border-slate-300 px-3 text-sm text-slate-700 dark:border-slate-700 dark:text-slate-200"><Camera size={18} />{form.evidence ? form.evidence.name : 'Tambahkan bukti foto/PDF (opsional)'}<input disabled={saving} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="sr-only" onChange={(event) => setForm({ ...form, evidence: event.target.files?.[0] || null })} /></label>
            {form.issueType === 'UNSAFE_CONDITION' && <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100">Catat kondisi yang ditemukan dan hentikan pemeriksaan sesuai prosedur keselamatan kerja URD. Aplikasi tidak menentukan tindakan teknis K3.</p>}
          </form>
        </Modal>
      )}
    </div>
  );
}

function IssueDetails({ issue, canDownload, canUpdate, saving, onUpdate }) {
  const [details, setDetails] = useState(null);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [note, setNote] = useState('');
  useEffect(() => {
    let alive = true;
    api.get(`/issues/${issue.id}`).then((response) => { if (alive) setDetails(response.data); })
      .catch((err) => { if (alive) setError(err.response?.data?.error?.message || 'Gagal memuat riwayat kendala.'); });
    return () => { alive = false; };
  }, [issue.id]);
  const downloadEvidence = async (file) => {
    try {
      setError('');
      const { data } = await api.get(`/dashboard/files/${file.id}`, { responseType: 'blob' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(data);
      link.download = file.original_name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    } catch {
      setError('Bukti belum dapat diunduh. Periksa koneksi dan coba lagi.');
    }
  };
  const submit = async (event) => {
    event.preventDefault();
    setError('');
    const result = await onUpdate(issue, status, note);
    if (result && !result.ok) {
      setError(result.message || 'Pembaruan kendala gagal disimpan.');
    }
  };
  return (
    <div className="mt-4 grid gap-4 border-t border-slate-200 pt-4 dark:border-slate-800 lg:grid-cols-2">
      <section><h3 className="text-sm font-bold text-slate-900 dark:text-white">Riwayat tindak lanjut</h3>{error && <p role="alert" className="mt-2 text-sm text-red-700 dark:text-red-400">{error}</p>}{!details && !error ? <p className="mt-2 text-sm text-slate-500">Memuat riwayat...</p> : <ol className="mt-3 space-y-3">{(details?.events || []).map((event) => <li key={event.id} className="border-l-2 border-slate-200 pl-3 dark:border-slate-700"><p className="text-sm font-semibold">{event.actor_name || 'Sistem'} · {event.to_status ? STATUS_LABELS[event.to_status] : 'Bukti ditambahkan'}</p><p className="break-words text-sm text-slate-600 dark:text-slate-300">{event.event_type === 'BUKTI_DITAMBAHKAN' && event.note === 'Bukti ditambahkan: undefined' ? 'Bukti ditambahkan' : event.note}</p><time className="text-xs text-slate-500">{new Date(event.created_at).toLocaleString('id-ID')}</time></li>)}</ol>}
        {canDownload && (details?.evidence || []).length > 0 && <div className="mt-4 space-y-1">{details.evidence.map((file) => <button key={file.id} type="button" onClick={() => downloadEvidence(file)} className="block min-h-11 max-w-full break-all text-left text-sm text-red-700 underline dark:text-red-300">Unduh bukti {file.original_name}</button>)}</div>}
      </section>
      {canUpdate && (NEXT_STATUSES[issue.status] || []).length > 0 && <form onSubmit={submit} className="space-y-3 rounded-lg bg-slate-50 p-3 dark:bg-slate-950"><h3 className="text-sm font-bold text-slate-900 dark:text-white">Catat tindak lanjut</h3><label className="block text-xs font-semibold">Status baru<select required value={status} onChange={(event) => setStatus(event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900"><option value="">Pilih status</option>{NEXT_STATUSES[issue.status].map((value) => <option key={value} value={value}>{STATUS_LABELS[value]}</option>)}</select></label><label className="block text-xs font-semibold">Catatan tindakan *<textarea required minLength={3} maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} rows={3} className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2 text-sm dark:border-slate-700 dark:bg-slate-900" /></label><button type="submit" disabled={saving || !status} className="min-h-10 rounded-lg bg-slate-900 px-4 text-sm font-bold text-white disabled:opacity-50 dark:bg-white dark:text-slate-900">{saving ? 'Menyimpan...' : 'Simpan Tindak Lanjut'}</button></form>}
      {!canUpdate && <p className="text-sm text-slate-600 dark:text-slate-300">Anda dapat memantau laporan ini. Perubahan status ditangani tim operasional.</p>}
    </div>
  );
}
