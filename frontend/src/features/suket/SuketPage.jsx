import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import {
  CheckCircle,
  PaperPlaneTilt,
  Plus,
  Wallet
} from '@phosphor-icons/react';
import { useAuth } from '../../app/providers/AuthProvider.jsx';
import { useToast } from '../../components/ui/FeedbackProvider.jsx';
import { EmptyState, ErrorBanner, LoadingState, PaginationBar } from '../../components/feedback/StateViews.jsx';
import { PageHeader } from '../../components/ui/PageHeader.jsx';
import { MobileFilterTabs } from '../../components/ui/MobileFilterTabs.jsx';
import { FilterBarCard, SearchInput } from '../../components/ui/SearchFilterBar.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { InfoHintButton } from '../../components/ui/InfoHintButton.jsx';
import { api } from '../../lib/api/axios.js';
import { CreateSuketModal } from './components/CreateSuketModal.jsx';
import { SuketDetailModal } from './components/SuketDetailModal.jsx';
import { CertificateMonitoringView } from './components/CertificateMonitoringView.jsx';
import { SuketWorkflowTable } from './components/SuketWorkflowTable.jsx';
import {
  DeliverClientModal,
  PaymentStatusModal,
  SubmitDinasModal
} from './components/SuketWorkflowModals.jsx';
import { RecordSuketModal } from '../distributions/components/RecordSuketModal.jsx';
import { PdfPreviewModal } from '../inspections/components/PdfPreviewModal.jsx';
import { DocxPreviewModal } from '../inspections/components/DocxPreviewModal.jsx';

const PAGE_SIZE = 10;

const INITIAL_CREATE_FORM = {
  objectId: '',
  lhppId: '',
  applicationNo: '',
  suketNo: '',
  status: 'BERKAS_DISIAPKAN',
  submittedDate: '',
  issuedDate: '',
  validUntil: '',
  issuer: 'Disnakertrans Provinsi DKI Jakarta',
  statusNotes: '',
  requirementNotes: ''
};

const VALID_STAGES = new Set([
  'SIAP_AJUKAN',
  'PROSES_DISNAKER',
  'BELUM_BAYAR',
  'SIAP_KIRIM',
  'TERKIRIM',
  'EXPIRING_SOON'
]);

const STAGE_META = {
  '': {
    title: 'Suket & Pengiriman',
    subtitle: 'Catat pengajuan Disnaker, penerbitan Suket, status pembayaran, dan pengiriman ke klien.'
  },
  SIAP_AJUKAN: {
    title: 'Siap Ajukan Disnaker',
    subtitle: 'Unit dengan LHPP yang sudah disahkan AK3 dan siap diajukan ke Disnaker.'
  },
  PROSES_DISNAKER: {
    title: 'Proses Disnaker',
    subtitle: 'Pantau pengajuan yang sedang diproses Disnaker dan catat Suket saat terbit.'
  },
  BELUM_BAYAR: {
    title: 'Suket Belum Bayar',
    subtitle: 'Suket sudah terbit. Tandai Sudah Dibayar sebelum dokumen dikirim ke klien.'
  },
  SIAP_KIRIM: {
    title: 'Siap Kirim Klien',
    subtitle: 'Pembayaran sudah tercatat. Lakukan pengiriman atau serah terima Suket ke klien.'
  },
  TERKIRIM: {
    title: 'Terkirim & Masa Berlaku',
    subtitle: 'Pantau Suket yang sudah terkirim beserta masa berlaku dan pengingat email otomatis.'
  },
  EXPIRING_SOON: {
    title: 'Suket Segera Habis',
    subtitle: 'Sertifikat yang masa berlakunya akan berakhir dalam 30 hari atau sudah kedaluwarsa.'
  }
};

function resolveStageFromParams(searchParams) {
  const rawStage = (searchParams.get('stage') || '').toUpperCase();
  if (VALID_STAGES.has(rawStage)) return rawStage;

  const view = (searchParams.get('view') || '').toLowerCase();
  if (view === 'register') return 'SIAP_AJUKAN';

  const status = (searchParams.get('status') || '').toUpperCase();
  if (status === 'EXPIRING_SOON') return 'EXPIRING_SOON';
  if (status === 'TERBIT') return 'TERKIRIM';
  if (['DIAJUKAN', 'DALAM_PROSES', 'IN_PROGRESS'].includes(status)) return 'PROSES_DISNAKER';
  if (['BERKAS_DISIAPKAN', 'PERLU_PERBAIKAN'].includes(status)) return 'SIAP_AJUKAN';
  return '';
}

function notifyWorkUpdated() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('urd:work-updated'));
  }
}

export function SuketPage({ defaultView = 'list' }) {
  const { user } = useAuth();
  const toast = useToast();
  const canManage = ['ADMIN_SISTEM', 'ADMIN_KANTOR'].includes(user?.role);
  const isPimpinan = ['PIMPINAN', 'MANAGER'].includes(user?.role);
  const isMarketing = user?.role === 'MARKETING';
  const isInspector = ['AHLI_K3', 'INSPECTOR'].includes(user?.role);
  const restrictToMonitoring = isMarketing || isInspector || defaultView === 'monitoring';

  const [searchParams, setSearchParams] = useSearchParams();
  const urlView = (searchParams.get('view') || '').toLowerCase();
  const showMonitoring = restrictToMonitoring || urlView === 'monitoring';
  const activeStage = resolveStageFromParams(searchParams);

  const [items, setItems] = useState([]);
  const [counts, setCounts] = useState({
    all: 0,
    siapAjukan: 0,
    prosesDisnaker: 0,
    belumBayar: 0,
    siapKirim: 0,
    terkirim: 0,
    expiringSoon: 0
  });
  const [objects, setObjects] = useState([]);
  const [lhppList, setLhppList] = useState([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [selectedKeys, setSelectedKeys] = useState(() => new Set());
  const [monitoringRefreshKey, setMonitoringRefreshKey] = useState(0);

  // Modals state
  const [submitDinasTargets, setSubmitDinasTargets] = useState([]);
  const [submitDinasOpen, setSubmitDinasOpen] = useState(false);
  const [submitDinasError, setSubmitDinasError] = useState('');
  const [submitDinasLoading, setSubmitDinasLoading] = useState(false);

  const [issuedTarget, setIssuedTarget] = useState(null);
  const [issuedModalOpen, setIssuedModalOpen] = useState(false);
  const [issuedError, setIssuedError] = useState('');
  const [issuedSubmitting, setIssuedSubmitting] = useState(false);
  const issuedInFlightRef = useRef(false);

  const [paymentTargets, setPaymentTargets] = useState([]);
  const [paymentTargetStatus, setPaymentTargetStatus] = useState('SUDAH_DIBAYAR');
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [paymentError, setPaymentError] = useState('');
  const [paymentSubmitting, setPaymentSubmitting] = useState(false);

  const [deliverTargets, setDeliverTargets] = useState([]);
  const [deliverModalOpen, setDeliverModalOpen] = useState(false);
  const [deliverError, setDeliverError] = useState('');
  const [deliverSubmitting, setDeliverSubmitting] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState(INITIAL_CREATE_FORM);
  const [modalError, setModalError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [detailData, setDetailData] = useState(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [editForm, setEditForm] = useState({
    applicationNo: '',
    suketNo: '',
    status: 'TERBIT',
    submittedDate: '',
    issuedDate: '',
    validUntil: '',
    receivedDate: '',
    distributedDate: '',
    distributionStatus: 'BELUM_DIKIRIM',
    paymentStatus: 'BELUM_BAYAR',
    issuer: '',
    statusNotes: '',
    requirementNotes: ''
  });
  const [followupForm, setFollowupForm] = useState({
    status: 'SUDAH_DIHUBUNGI',
    contactPic: '',
    note: ''
  });

  const [pdfPreview, setPdfPreview] = useState({ open: false, url: null, title: '', filename: '' });
  const [docxPreview, setDocxPreview] = useState({ open: false, blob: null, title: '', filename: '' });

  const setActiveStage = (nextStage) => {
    setPage(1);
    setSelectedKeys(new Set());
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('view');
        next.delete('status');
        if (nextStage) next.set('stage', nextStage);
        else next.delete('stage');
        return next;
      },
      { replace: true }
    );
  };

  const listRequest = useRef(0);
  const loadWorkflow = useCallback(async () => {
    const request = ++listRequest.current;
    if (showMonitoring) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/suket/workflow', {
        params: {
          stage: activeStage || undefined,
          q: q || undefined,
          page,
          limit: PAGE_SIZE
        }
      });
      if (request !== listRequest.current) return;
      setItems(res.data?.items || []);
      setCounts(
        res.data?.counts || {
          all: 0,
          siapAjukan: 0,
          prosesDisnaker: 0,
          belumBayar: 0,
          siapKirim: 0,
          terkirim: 0,
          expiringSoon: 0
        }
      );
      setTotal(Number(res.data?.total || 0));
    } catch (err) {
      if (request !== listRequest.current) return;
      setError(err.response?.data?.error?.message || err.response?.data?.message || 'Gagal memuat data Suket & Pengiriman.');
    } finally {
      if (request === listRequest.current) setLoading(false);
    }
  }, [activeStage, q, page, showMonitoring]);

  useEffect(() => {
    loadWorkflow();
  }, [loadWorkflow]);

  useEffect(() => {
    const handleRefresh = () => loadWorkflow();
    window.addEventListener('urd:refresh', handleRefresh);
    return () => window.removeEventListener('urd:refresh', handleRefresh);
  }, [loadWorkflow]);

  // Reset seleksi ketika filter atau halaman berubah
  useEffect(() => {
    setSelectedKeys(new Set());
  }, [activeStage, page]);

  // Muat daftar objek & LHPP hanya ketika modal manual dibuka
  useEffect(() => {
    if (!createOpen || !canManage) return;
    let active = true;
    Promise.all([
      api.get('/objects', { params: { limit: 100 } }).catch(() => ({ data: { items: [] } })),
      api.get('/lhpp', { params: { limit: 100 } }).catch(() => ({ data: { items: [] } }))
    ]).then(([objRes, lhppRes]) => {
      if (!active) return;
      setObjects(objRes.data?.items || []);
      setLhppList(lhppRes.data?.items || []);
    });
    return () => {
      active = false;
    };
  }, [createOpen, canManage]);

  // Pintasan dari Detail LHPP: buka modal Catat Pengajuan bila item ditemukan di daftar
  useEffect(() => {
    if (!canManage || loading || showMonitoring) return;
    const action = searchParams.get('action');
    const preLhppId = searchParams.get('lhppId');
    const preObjectId = searchParams.get('objectId');
    if (action !== 'create' && !preLhppId) return;

    const matched = preLhppId ? items.find((i) => i.lhpp_id === preLhppId && i.stage === 'SIAP_AJUKAN') : null;
    if (matched) {
      setSubmitDinasTargets([matched]);
      setSubmitDinasError('');
      setSubmitDinasOpen(true);
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete('action');
          next.delete('lhppId');
          next.delete('objectId');
          return next;
        },
        { replace: true }
      );
    } else if (action === 'create') {
      setCreateForm({
        ...INITIAL_CREATE_FORM,
        objectId: preObjectId || '',
        lhppId: preLhppId || '',
        status: 'DIAJUKAN',
        submittedDate: new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date())
      });
      setCreateOpen(true);
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete('action');
          next.delete('lhppId');
          next.delete('objectId');
          return next;
        },
        { replace: true }
      );
    }
  }, [canManage, loading, showMonitoring, items, searchParams, setSearchParams]);

  const selectedItems = useMemo(
    () => items.filter((item) => selectedKeys.has(item.row_key)),
    [items, selectedKeys]
  );
  const selectedByStage = useMemo(() => {
    const siapAjukan = selectedItems.filter((i) => i.stage === 'SIAP_AJUKAN');
    const belumBayar = selectedItems.filter((i) => i.stage === 'BELUM_BAYAR');
    const siapKirim = selectedItems.filter((i) => i.stage === 'SIAP_KIRIM');
    return { siapAjukan, belumBayar, siapKirim };
  }, [selectedItems]);

  const handleToggleSelect = (item) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(item.row_key)) next.delete(item.row_key);
      else next.add(item.row_key);
      return next;
    });
  };

  const handleToggleSelectAllVisible = () => {
    const selectable = items.filter((item) => ['SIAP_AJUKAN', 'BELUM_BAYAR', 'SIAP_KIRIM'].includes(item.stage));
    setSelectedKeys((prev) => {
      const allSelected = selectable.length > 0 && selectable.every((i) => prev.has(i.row_key));
      const next = new Set(prev);
      if (allSelected) {
        selectable.forEach((i) => next.delete(i.row_key));
      } else {
        selectable.forEach((i) => next.add(i.row_key));
      }
      return next;
    });
  };

  const refreshAfterMutation = async (message) => {
    setSelectedKeys(new Set());
    if (message) toast(message, 'success');
    notifyWorkUpdated();
    setMonitoringRefreshKey((k) => k + 1);
    await loadWorkflow();
  };

  // --- Handlers: 4 langkah linear ---
  const handleOpenSubmitDinas = (targets) => {
    setSubmitDinasTargets(Array.isArray(targets) ? targets : [targets]);
    setSubmitDinasError('');
    setSubmitDinasOpen(true);
  };

  const handleSubmitDinas = async (payload) => {
    setSubmitDinasLoading(true);
    setSubmitDinasError('');
    try {
      const res = await api.post('/suket/workflow/submit-dinas', payload);
      setSubmitDinasOpen(false);
      setSubmitDinasTargets([]);
      await refreshAfterMutation(`${res.data?.updatedCount || payload.items.length} unit tercatat diajukan ke Disnaker.`);
    } catch (err) {
      const msg = err.response?.data?.error?.message || 'Gagal mencatat pengajuan ke Disnaker.';
      setSubmitDinasError(msg);
      toast(msg, 'error');
    } finally {
      setSubmitDinasLoading(false);
    }
  };

  const handleOpenRecordIssued = (item) => {
    setIssuedTarget({
      id: item.suket_id,
      client_name: item.client_name,
      object_name: item.object_name,
      serial_number: item.serial_number,
      po_number: item.po_number,
      order_no: item.order_no,
      lhppNo: item.lhpp_no,
      suket: {
        suket_no: item.suket_no,
        issued_date: item.issued_date ? String(item.issued_date).slice(0, 10) : '',
        valid_until: item.valid_until ? String(item.valid_until).slice(0, 10) : '',
        issuer: item.issuer
      }
    });
    setIssuedError('');
    setIssuedModalOpen(true);
  };

  const handleRecordIssuedSubmit = async ({ suketNo, issuedDate, validUntil, issuer, notes, scanFile }) => {
    if (!issuedTarget?.id || issuedSubmitting || issuedInFlightRef.current) return;
    issuedInFlightRef.current = true;
    setIssuedSubmitting(true);
    setIssuedError('');
    try {
      await api.patch(`/suket/${issuedTarget.id}`, {
        suketNo,
        status: 'TERBIT',
        issuedDate,
        validUntil,
        receivedDate: issuedDate,
        issuer,
        statusNotes: notes || `Suket terbit dicatat (${suketNo})`
      });
      if (scanFile) {
        const fd = new FormData();
        fd.append('file', scanFile);
        await api.post(`/suket/${issuedTarget.id}/scan`, fd, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
      }
      setIssuedModalOpen(false);
      setIssuedTarget(null);
      await refreshAfterMutation(`Suket ${suketNo} tercatat terbit. Pengingat email otomatis aktif.`);
    } catch (err) {
      const msg = err.response?.data?.error?.message || 'Gagal mencatat Suket terbit.';
      setIssuedError(msg);
      toast(msg, 'error');
    } finally {
      issuedInFlightRef.current = false;
      setIssuedSubmitting(false);
    }
  };

  const handleOpenPaymentModal = (targets, targetStatus = 'SUDAH_DIBAYAR') => {
    setPaymentTargets(Array.isArray(targets) ? targets : [targets]);
    setPaymentTargetStatus(targetStatus);
    setPaymentError('');
    setPaymentModalOpen(true);
  };

  const handlePaymentSubmit = async (payload) => {
    setPaymentSubmitting(true);
    setPaymentError('');
    try {
      const res = await api.post('/suket/workflow/payment', payload);
      setPaymentModalOpen(false);
      setPaymentTargets([]);
      const label = payload.paymentStatus === 'SUDAH_DIBAYAR' ? 'Sudah Dibayar' : 'Belum Bayar';
      await refreshAfterMutation(`Status pembayaran ${res.data?.updatedCount || payload.suketIds.length} unit diperbarui ke ${label}.`);
    } catch (err) {
      const msg = err.response?.data?.error?.message || 'Gagal memperbarui status pembayaran.';
      setPaymentError(msg);
      toast(msg, 'error');
    } finally {
      setPaymentSubmitting(false);
    }
  };

  const handleOpenDeliverClient = (targets) => {
    setDeliverTargets(Array.isArray(targets) ? targets : [targets]);
    setDeliverError('');
    setDeliverModalOpen(true);
  };

  const handleDeliverSubmit = async (payload) => {
    setDeliverSubmitting(true);
    setDeliverError('');
    try {
      const res = await api.post('/suket/workflow/deliver-client', payload);
      setDeliverModalOpen(false);
      setDeliverTargets([]);
      await refreshAfterMutation(`Pengiriman ${res.data?.updatedCount || payload.suketIds.length} Suket ke klien berhasil dicatat.`);
    } catch (err) {
      const msg = err.response?.data?.error?.message || 'Gagal mencatat pengiriman ke klien.';
      setDeliverError(msg);
      toast(msg, 'error');
    } finally {
      setDeliverSubmitting(false);
    }
  };

  // --- Preview LHPP & BAST ---
  const handlePrintLhpp = async (item) => {
    if (!item?.lhpp_id) return;
    const isWordUpload =
      Boolean(item.lhpp_source_file_id) &&
      item.lhpp_source_file_mime &&
      !item.lhpp_source_file_mime.includes('pdf');
    try {
      if (isWordUpload) {
        const res = await api.get(`/lhpp/${item.lhpp_id}/uploaded-document`, { responseType: 'blob' });
        const blob = new Blob([res.data], {
          type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        });
        setDocxPreview({
          open: true,
          blob,
          title: `LHPP (Word): ${item.lhpp_no || item.object_name}`,
          filename: item.lhpp_source_file_name || `LHPP-${(item.lhpp_no || 'Dokumen').replace(/[/\s]/g, '-')}.docx`
        });
        return;
      }
      const res = await api.get(`/lhpp/${item.lhpp_id}/pdf`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      setPdfPreview((prev) => {
        if (prev.url) window.URL.revokeObjectURL(prev.url);
        return {
          open: true,
          url,
          title: `LHPP: ${item.lhpp_no || item.object_name}`,
          filename: `LHPP-${(item.lhpp_no || 'Dokumen').replace(/[/\s]/g, '-')}.pdf`
        };
      });
    } catch (err) {
      toast(err.response?.data?.error?.message || 'Gagal membuka berkas LHPP.', 'error');
    }
  };

  const handlePrintBast = async (item) => {
    if (!item?.order_id) return;
    try {
      const res = await api.get(`/distributions/orders/${item.order_id}/bast/pdf`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      setPdfPreview((prev) => {
        if (prev.url) window.URL.revokeObjectURL(prev.url);
        return {
          open: true,
          url,
          title: `BAST: ${item.po_number || item.order_no || item.client_name}`,
          filename: `BAST-${String(item.po_number || item.order_no || item.order_id).replace(/[/\s]/g, '-')}.pdf`
        };
      });
    } catch (err) {
      toast(err.response?.data?.error?.message || 'Gagal membuka berkas BAST.', 'error');
    }
  };

  // --- Detail & Manual Create ---
  const openDetail = async (id) => {
    setError('');
    setModalError('');
    try {
      const res = await api.get(`/suket/${id}`);
      const data = res.data;
      setDetailData(data);
      setEditForm({
        applicationNo: data.suket?.application_no || '',
        suketNo: data.suket?.suket_no || '',
        status: data.suket?.status || 'BERKAS_DISIAPKAN',
        submittedDate: data.suket?.submitted_date ? data.suket.submitted_date.slice(0, 10) : '',
        issuedDate: data.suket?.issued_date ? data.suket.issued_date.slice(0, 10) : '',
        validUntil: data.suket?.valid_until ? data.suket.valid_until.slice(0, 10) : '',
        receivedDate: data.suket?.received_date ? data.suket.received_date.slice(0, 10) : '',
        distributedDate: data.suket?.distributed_date ? data.suket.distributed_date.slice(0, 10) : '',
        distributionStatus: data.suket?.distribution_status || 'BELUM_DIKIRIM',
        paymentStatus: data.suket?.payment_status || 'BELUM_BAYAR',
        issuer: data.suket?.issuer || 'Disnakertrans Provinsi DKI Jakarta',
        statusNotes: data.suket?.status_notes || '',
        requirementNotes: data.suket?.requirement_notes || ''
      });
      setFollowupForm({
        status: data.suket?.followup_status || 'SUDAH_DIHUBUNGI',
        contactPic: '',
        note: ''
      });
      setDetailOpen(true);
    } catch (err) {
      setError(err.response?.data?.error?.message || err.response?.data?.message || 'Gagal memuat detail Suket.');
    }
  };

  const handleCreateSuket = async (e) => {
    e.preventDefault();
    if (!createForm.objectId) {
      setModalError('Pilih objek uji K3 terlebih dahulu.');
      return;
    }
    setSubmitting(true);
    setModalError('');
    try {
      await api.post('/suket', {
        objectId: createForm.objectId,
        lhppId: createForm.lhppId || null,
        applicationNo: createForm.applicationNo || null,
        suketNo: createForm.suketNo || null,
        status: createForm.status,
        submittedDate: createForm.submittedDate || null,
        issuedDate: createForm.issuedDate || null,
        validUntil: createForm.validUntil || null,
        issuer: createForm.issuer,
        statusNotes: createForm.statusNotes,
        requirementNotes: createForm.requirementNotes
      });
      setCreateOpen(false);
      setCreateForm(INITIAL_CREATE_FORM);
      await refreshAfterMutation('Data Suket berhasil disimpan.');
    } catch (err) {
      const msg = err.response?.data?.error?.message || err.response?.data?.message || 'Gagal menyimpan data Suket.';
      setModalError(msg);
      toast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateSuket = async (e) => {
    e.preventDefault();
    if (!detailData?.suket) return;
    setSubmitting(true);
    setModalError('');
    try {
      await api.patch(`/suket/${detailData.suket.id}`, {
        applicationNo: editForm.applicationNo || null,
        suketNo: editForm.suketNo || null,
        status: editForm.status,
        submittedDate: editForm.submittedDate || null,
        issuedDate: editForm.issuedDate || null,
        validUntil: editForm.validUntil || null,
        receivedDate: editForm.receivedDate || null,
        distributedDate: editForm.distributedDate || null,
        distributionStatus: editForm.distributionStatus || 'BELUM_DIKIRIM',
        paymentStatus: editForm.paymentStatus || 'BELUM_BAYAR',
        issuer: editForm.issuer,
        statusNotes: editForm.statusNotes,
        requirementNotes: editForm.requirementNotes
      });
      await openDetail(detailData.suket.id);
      await refreshAfterMutation('Data Suket berhasil diperbarui.');
    } catch (err) {
      const msg = err.response?.data?.error?.message || err.response?.data?.message || 'Gagal memperbarui Suket.';
      setModalError(msg);
      toast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUploadScan = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !detailData?.suket) return;
    setSubmitting(true);
    setModalError('');
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('scan', file);
      await api.post(`/suket/${detailData.suket.id}/scan`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      await openDetail(detailData.suket.id);
      await refreshAfterMutation('Berkas scan resmi Suket berhasil diunggah.');
    } catch (err) {
      const msg = err.response?.data?.error?.message || err.response?.data?.message || 'Gagal mengunggah berkas scan Suket.';
      setModalError(msg);
      toast(msg, 'error');
    } finally {
      setSubmitting(false);
      e.target.value = '';
    }
  };

  const handleAddFollowup = async (e) => {
    e.preventDefault();
    if (!detailData?.suket) return;
    setSubmitting(true);
    setModalError('');
    try {
      await api.post(`/suket/${detailData.suket.id}/followups`, followupForm);
      setFollowupForm((prev) => ({ ...prev, contactPic: '', note: '' }));
      await openDetail(detailData.suket.id);
      await refreshAfterMutation('Tindak lanjut perpanjangan berhasil dicatat.');
    } catch (err) {
      const msg = err.response?.data?.error?.message || err.response?.data?.message || 'Gagal mencatat tindak lanjut.';
      setModalError(msg);
      toast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (showMonitoring) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Pemantauan Pengajuan Sertifikat"
          subtitle="Pantau progres pengajuan sertifikat & Suket K3 dari Disnaker hingga diterima klien."
        />
        <CertificateMonitoringView
          canManage={canManage}
          key={monitoringRefreshKey}
          onOpenDetail={openDetail}
        />
        <SuketDetailModal
          detailData={detailData}
          open={detailOpen}
          onClose={() => {
            setModalError('');
            setDetailOpen(false);
          }}
          error={modalError}
          canManage={canManage}
          editForm={editForm}
          setEditForm={setEditForm}
          handleUpdateSuket={handleUpdateSuket}
          handleUploadScan={handleUploadScan}
          submitting={submitting}
          followupForm={followupForm}
          setFollowupForm={setFollowupForm}
          handleAddFollowup={handleAddFollowup}
        />
      </div>
    );
  }

  const stageMeta = STAGE_META[activeStage] || STAGE_META[''];
  const mobilePills = [
    { value: '', label: 'Semua', count: counts.all },
    { value: 'SIAP_AJUKAN', label: 'Siap Ajukan Disnaker', count: counts.siapAjukan },
    { value: 'PROSES_DISNAKER', label: 'Proses Disnaker', count: counts.prosesDisnaker },
    { value: 'BELUM_BAYAR', label: 'Belum Bayar', count: counts.belumBayar },
    { value: 'SIAP_KIRIM', label: 'Siap Kirim Klien', count: counts.siapKirim },
    { value: 'TERKIRIM', label: 'Terkirim', count: counts.terkirim }
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title={isPimpinan ? `Pemantauan ${stageMeta.title}` : stageMeta.title}
        subtitle={stageMeta.subtitle}
        actions={
          canManage ? (
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <div className="shrink-0">
                <InfoHintButton
                  title="Alur Suket & Pengiriman"
                  label="Alur Suket & Pengiriman"
                  items={[
                    '1. LHPP yang disahkan AK3 otomatis muncul di Siap Ajukan Disnaker.',
                    '2. Catat tanggal pengajuan ke Disnaker (bisa pilih banyak unit sekaligus).',
                    '3. Saat Suket terbit, wajib isi Nomor Suket, Tanggal Terbit, dan Masa Berlaku agar pengingat email otomatis aktif.',
                    '4. Tandai Sudah Dibayar, lalu catat tanggal kirim ke klien (BAST tersedia untuk dicetak).'
                  ]}
                />
              </div>
              <Button
                type="button"
                variant="secondary"
                size="md"
                icon={Plus}
                onClick={() => setCreateOpen(true)}
                className="flex-1 sm:flex-initial"
              >
                Catat Manual
              </Button>
            </div>
          ) : null
        }
      />

      {/* Filter tahap untuk mobile & tablet (desktop menggunakan submenu sidebar) */}
      <MobileFilterTabs
        className="lg:hidden"
        items={mobilePills}
        value={activeStage}
        onChange={setActiveStage}
        ariaLabel="Tahap Suket dan Pengiriman"
      />

      {/* Pencarian & filter cepat masa berlaku */}
      <FilterBarCard>
        <SearchInput
          value={q}
          onChange={(value) => {
            setPage(1);
            setQ(value);
          }}
          ariaLabel="Cari Suket dan Pengiriman"
          placeholder="Cari klien, No. PO, alat, SN, atau No. Suket"
        />
        <button
          type="button"
          onClick={() => setActiveStage(activeStage === 'EXPIRING_SOON' ? '' : 'EXPIRING_SOON')}
          className={`h-11 sm:h-9.5 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 border whitespace-nowrap w-full sm:w-auto transition-colors cursor-pointer ${
            activeStage === 'EXPIRING_SOON'
              ? 'bg-amber-600 border-amber-600 text-white'
              : 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200/80 dark:border-amber-800/60 text-amber-800 dark:text-amber-300 hover:bg-amber-100/70'
          }`}
        >
          <span>Segera Habis</span>
          <span
            className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
              activeStage === 'EXPIRING_SOON'
                ? 'bg-white/20 text-white'
                : 'bg-amber-200/70 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200'
            }`}
          >
            {counts.expiringSoon}
          </span>
        </button>
      </FilterBarCard>

      {/* Bar aksi massal kontekstual saat Admin mencentang baris */}
      {canManage && selectedItems.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#C81E1E]/25 bg-rose-50/80 dark:bg-rose-950/30 px-4 py-2.5">
          <span className="text-xs font-bold text-[#1D1D1F] dark:text-white">
            {selectedItems.length} unit dipilih
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {selectedByStage.siapAjukan.length > 0 && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                icon={PaperPlaneTilt}
                onClick={() => handleOpenSubmitDinas(selectedByStage.siapAjukan)}
              >
                Ajukan ke Disnaker ({selectedByStage.siapAjukan.length})
              </Button>
            )}
            {selectedByStage.belumBayar.length > 0 && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                icon={Wallet}
                onClick={() => handleOpenPaymentModal(selectedByStage.belumBayar, 'SUDAH_DIBAYAR')}
              >
                Sudah Dibayar ({selectedByStage.belumBayar.length})
              </Button>
            )}
            {selectedByStage.siapKirim.length > 0 && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                icon={CheckCircle}
                onClick={() => handleOpenDeliverClient(selectedByStage.siapKirim)}
              >
                Catat Kirim ({selectedByStage.siapKirim.length})
              </Button>
            )}
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setSelectedKeys(new Set())}
            >
              Batal Pilih
            </Button>
          </div>
        </div>
      )}

      {loading ? (
        <LoadingState label="Memuat alur Suket & Pengiriman..." />
      ) : error ? (
        <ErrorBanner message={error} onRetry={loadWorkflow} />
      ) : items.length === 0 ? (
        <EmptyState
          title={q || activeStage ? 'Tidak ada unit yang sesuai' : 'Belum ada LHPP siap diproses'}
          description={
            q || activeStage
              ? 'Ubah kata kunci pencarian atau pilih tahap lain.'
              : 'LHPP yang sudah disahkan AK3 Spesialis akan otomatis muncul di sini.'
          }
        />
      ) : (
        <SuketWorkflowTable
          items={items}
          canManage={canManage}
          selectedKeys={selectedKeys}
          onToggleSelect={handleToggleSelect}
          onToggleSelectAllVisible={handleToggleSelectAllVisible}
          onSubmitDinas={handleOpenSubmitDinas}
          onRecordIssued={handleOpenRecordIssued}
          onMarkPayment={handleOpenPaymentModal}
          onDeliverClient={handleOpenDeliverClient}
          onOpenDetail={openDetail}
          onPrintLhpp={handlePrintLhpp}
          onPrintBast={handlePrintBast}
        />
      )}

      {!loading && !error && total > PAGE_SIZE && (
        <PaginationBar page={page} limit={PAGE_SIZE} total={total} onPageChange={setPage} itemLabel="unit" />
      )}

      <SubmitDinasModal
        open={submitDinasOpen}
        onClose={() => {
          setSubmitDinasError('');
          setSubmitDinasOpen(false);
        }}
        targets={submitDinasTargets}
        submitting={submitDinasLoading}
        error={submitDinasError}
        onSubmit={handleSubmitDinas}
      />

      <RecordSuketModal
        open={issuedModalOpen}
        onClose={() => {
          setIssuedError('');
          setIssuedModalOpen(false);
        }}
        unit={issuedTarget}
        submitting={issuedSubmitting}
        error={issuedError}
        onSubmit={handleRecordIssuedSubmit}
        title="Catat Suket Terbit"
        submitLabel="Simpan Suket Terbit"
        helperText="Menyimpan Suket Terbit mengaktifkan pengingat email perpanjangan otomatis. Selanjutnya pastikan status pembayaran Sudah Dibayar sebelum mengirim ke klien."
      />

      <PaymentStatusModal
        open={paymentModalOpen}
        onClose={() => {
          setPaymentError('');
          setPaymentModalOpen(false);
        }}
        targets={paymentTargets}
        targetStatus={paymentTargetStatus}
        submitting={paymentSubmitting}
        error={paymentError}
        onSubmit={handlePaymentSubmit}
      />

      <DeliverClientModal
        open={deliverModalOpen}
        onClose={() => {
          setDeliverError('');
          setDeliverModalOpen(false);
        }}
        targets={deliverTargets}
        submitting={deliverSubmitting}
        error={deliverError}
        onSubmit={handleDeliverSubmit}
      />

      <CreateSuketModal
        open={createOpen}
        onClose={() => {
          setModalError('');
          setCreateOpen(false);
        }}
        error={modalError}
        handleCreateSuket={handleCreateSuket}
        createForm={createForm}
        setCreateForm={setCreateForm}
        objects={objects}
        lhppList={lhppList}
        submitting={submitting}
      />

      <SuketDetailModal
        detailData={detailData}
        open={detailOpen}
        onClose={() => {
          setModalError('');
          setDetailOpen(false);
        }}
        error={modalError}
        canManage={canManage}
        editForm={editForm}
        setEditForm={setEditForm}
        handleUpdateSuket={handleUpdateSuket}
        handleUploadScan={handleUploadScan}
        submitting={submitting}
        followupForm={followupForm}
        setFollowupForm={setFollowupForm}
        handleAddFollowup={handleAddFollowup}
      />

      <PdfPreviewModal
        open={pdfPreview.open}
        onClose={() => {
          if (pdfPreview.url) window.URL.revokeObjectURL(pdfPreview.url);
          setPdfPreview({ open: false, url: null, title: '', filename: '' });
        }}
        pdfUrl={pdfPreview.url}
        title={pdfPreview.title}
        filename={pdfPreview.filename}
      />

      <DocxPreviewModal
        open={docxPreview.open}
        onClose={() => setDocxPreview({ open: false, blob: null, title: '', filename: '' })}
        docxBlob={docxPreview.blob}
        title={docxPreview.title}
        filename={docxPreview.filename}
      />
    </div>
  );
}
