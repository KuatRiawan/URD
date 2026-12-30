import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import {
  CalendarPlus,
  Check,
  ClipboardText,
  ClockCounterClockwise,
  DownloadSimple,
  Eye,
  FileCsv,
  FileText,
  Info,
  Pencil,
  Plus,
  UploadSimple,
  UserCheck,
  Warning,
  X,
  XCircle
} from '@phosphor-icons/react';
import { api } from '../../../lib/api/axios.js';
import { Badge } from '../../../components/ui/Badge.jsx';
import { Button } from '../../../components/ui/Button.jsx';
import { ActionMenu } from '../../../components/ui/ActionMenu.jsx';
import { Modal } from '../../../components/ui/Modal.jsx';
import {
  formatBookingRef,
  formatDate,
  formatDateTime,
  ORDER_STATUS_LABELS,
  SERVICE_TYPE_LABELS
} from '../../../lib/utils/format.js';
import { formatDateRange } from '../../../lib/utils/schedule-helpers.js';
import { STATUS_TONE, UNIT_STATUS_LABELS } from '../orderConstants.js';
import { InspectionActivitiesSection } from './InspectionActivitiesSection.jsx';

export function OrderDetailModal({
  open,
  onClose,
  activeOrder,
  detailData,
  initialActivityId = '',
  unitProgress,
  nextStatuses,
  canManage,
  canManageSchedule: propCanManageSchedule,
  canManageActivitySchedule: propCanManageActivitySchedule,
  canManageStatus: propCanManageStatus,
  canCancelOrder: propCanCancelOrder,
  user,
  inspectors,
  categories = [],
  clients: _clients = [],
  scheduleConflicts,
  scheduleForm,
  setScheduleForm,
  selectedInspectorIds,
  setSelectedInspectorIds,
  statusNote,
  setStatusNote,
  submitting,
  error,
  setError,
  handleOpenCsvImport,
  handlePreviewAssignmentPdf,
  handleDownloadAssignmentPdf,
  handleDownloadBastPdf,
  handleDownloadUnitPdf,
  handleSaveSchedule,
  handleAssignInspectors,
  handleStatusChange,
  checkConflicts,
  handleUpdateOrder,
  handleAddUnitsToOrder,
  handleUploadPoAttachment,
  handleUpdateOrderUnit,
  openOrderDetail,
  onRefreshList
}) {
  const [activeTab, setActiveTab] = useState('UNITS');
  const [showActivityHistory, setShowActivityHistory] = useState(false);
  const [activityHistory, setActivityHistory] = useState([]);
  const [activityHistoryLoading, setActivityHistoryLoading] = useState(false);
  const [activityHistoryError, setActivityHistoryError] = useState('');
  const [showPerUnitActivities, setShowPerUnitActivities] = useState(
    ['MARKETING', 'ADMIN_KANTOR'].includes(user?.role)
  );
  const canManageSchedule = propCanManageSchedule ?? user?.role === 'ADMIN_SISTEM';
  const canManageActivitySchedule =
    propCanManageActivitySchedule ?? ['ADMIN_SISTEM', 'MARKETING'].includes(user?.role);
  const canManageStatus = propCanManageStatus ?? ['ADMIN_SISTEM', 'ADMIN_KANTOR'].includes(user?.role);
  const canCancelOrder =
    propCanCancelOrder ?? ['ADMIN_SISTEM', 'ADMIN_KANTOR', 'MARKETING'].includes(user?.role);
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');

  const isInspectorRole = ['AHLI_K3', 'INSPECTOR'].includes(user?.role);

  useEffect(() => {
    if (initialActivityId && user?.role !== 'MARKETING') {
      setActiveTab('SCHEDULE');
      setShowPerUnitActivities(true);
    } else if (activeOrder?.id) {
      setActiveTab('UNITS');
    }
    setShowActivityHistory(false);
    setActivityHistory([]);
    setActivityHistoryError('');
    setEditingPo(false);
    setAddingUnits(false);
    setEditingUnitId(null);
    setCancelModalOpen(false);
    setCancelReason('');
  }, [activeOrder?.id, initialActivityId, user?.role]);

  const [editingPo, setEditingPo] = useState(false);
  const [poForm, setPoForm] = useState({
    bookingDocumentType: 'PO_SP',
    poNumber: '',
    poDate: '',
    validFrom: '',
    validUntil: '',
    serviceType: 'PEMERIKSAAN_BERKALA',
    source: 'DOKUMEN_PO',
    requestedDate: '',
    notes: ''
  });

  const [addingUnits, setAddingUnits] = useState(false);
  const [addUnitMode, setAddUnitMode] = useState('INLINE'); // 'INLINE' | 'EXISTING'
  const [clientEquipments, setClientEquipments] = useState([]);
  const [selectedEquipIds, setSelectedEquipIds] = useState([]);
  const [loadingEquip, setLoadingEquip] = useState(false);
  const [inlineUnit, setInlineUnit] = useState({
    categoryId: 1,
    name: '',
    brand: '',
    model: '',
    serialNumber: '',
    capacity: '',
    installLocation: '',
    quantity: 1,
    unitNotes: ''
  });

  const loadActivityHistory = async () => {
    setActivityHistoryLoading(true);
    setActivityHistoryError('');
    setShowActivityHistory(true);
    try {
      const res = await api.get(`/orders/${activeOrder.id}/activity-history`);
      setActivityHistory(res.data?.items || []);
      setShowActivityHistory(true);
    } catch (err) {
      setActivityHistoryError(
        err.response?.data?.error?.message || 'Riwayat jadwal gagal dimuat. Coba lagi.'
      );
    } finally {
      setActivityHistoryLoading(false);
    }
  };

  const activityHistoryLabel = (action) => ({
    CREATED: 'Aktivitas dibuat',
    SCHEDULE_ASSIGNED: 'Jadwal ditetapkan',
    SCHEDULE_CHANGED: 'Jadwal diubah',
    SCHEDULE_APPROVED: 'Jadwal disetujui',
    SCHEDULE_REJECTED: 'Jadwal ditolak',
    INSPECTOR_ASSIGNED: 'Inspector ditugaskan',
    INSPECTOR_REASSIGNED: 'Inspector diganti',
    CANCELLED: 'Aktivitas dibatalkan',
    UPDATED: 'Aktivitas diperbarui'
  }[action] || action?.replaceAll('_', ' '));

  const [editingUnitId, setEditingUnitId] = useState(null);
  const [editUnitForm, setEditUnitForm] = useState({
    proposedDate: '',
    unitNotes: ''
  });

  useEffect(() => {
    if (activeOrder) {
      setPoForm({
        bookingDocumentType: activeOrder.booking_document_type || 'PO_SP',
        poNumber: activeOrder.po_number || '',
        poDate: activeOrder.po_date ? new Date(activeOrder.po_date).toISOString().slice(0, 10) : '',
        validFrom: activeOrder.valid_from ? new Date(activeOrder.valid_from).toISOString().slice(0, 10) : '',
        validUntil: activeOrder.valid_until ? new Date(activeOrder.valid_until).toISOString().slice(0, 10) : '',
        serviceType: activeOrder.service_type || 'PEMERIKSAAN_BERKALA',
        source: activeOrder.source || 'DOKUMEN_PO',
        requestedDate: activeOrder.requested_date ? new Date(activeOrder.requested_date).toISOString().slice(0, 10) : '',
        notes: activeOrder.notes || ''
      });
    }
  }, [activeOrder]);

  useEffect(() => {
    if (addingUnits && addUnitMode === 'EXISTING' && activeOrder?.client_id) {
      setLoadingEquip(true);
      api
        .get(`/clients/${activeOrder.client_id}/equipment-history`)
        .then((res) => {
          const allItems = res.data?.items || [];
          const existingObjIds = new Set((detailData?.objects || []).map((o) => o.id));
          setClientEquipments(allItems.filter((eq) => !existingObjIds.has(eq.id)));
        })
        .catch(() => {
          api
            .get('/objects', { params: { clientId: activeOrder.client_id, limit: 100 } })
            .then((res2) => {
              const allItems = res2.data?.items || [];
              const existingObjIds = new Set((detailData?.objects || []).map((o) => o.id));
              setClientEquipments(allItems.filter((eq) => !existingObjIds.has(eq.id)));
            })
            .catch(() => setClientEquipments([]));
        })
        .finally(() => setLoadingEquip(false));
    }
  }, [addingUnits, addUnitMode, activeOrder?.client_id, detailData?.objects]);

  const handlePoFormSubmit = async (e) => {
    e.preventDefault();
    if (!handleUpdateOrder || !activeOrder?.id) return;
    try {
      await handleUpdateOrder(activeOrder.id, poForm);
      setEditingPo(false);
    } catch {
      // error handled by hook
    }
  };

  const handleAddUnitsSubmit = async (e) => {
    e.preventDefault();
    if (!handleAddUnitsToOrder || !activeOrder?.id) return;
    try {
      if (addUnitMode === 'EXISTING') {
        if (selectedEquipIds.length === 0) {
          setError('Pilih minimal 1 unit alat klien yang ingin ditambahkan.');
          return;
        }
        const unitsPayload = selectedEquipIds.map((objId) => ({ objectId: objId, quantity: 1 }));
        await handleAddUnitsToOrder(activeOrder.id, unitsPayload);
        setSelectedEquipIds([]);
      } else {
        if (!inlineUnit.name?.trim()) {
          setError('Nama jenis alat wajib diisi.');
          return;
        }
        await handleAddUnitsToOrder(activeOrder.id, [inlineUnit]);
        setInlineUnit({
          categoryId: categories[0]?.id || 1,
          name: '',
          brand: '',
          model: '',
          serialNumber: '',
          capacity: '',
          installLocation: '',
          quantity: 1,
          unitNotes: ''
        });
      }
      setAddingUnits(false);
    } catch {
      // error handled by hook
    }
  };

  const handleSaveUnitRow = async (objectId) => {
    if (!handleUpdateOrderUnit || !activeOrder?.id) return;
    try {
      await handleUpdateOrderUnit(activeOrder.id, objectId, {
        proposedDate: editUnitForm.proposedDate || null,
        unitNotes: editUnitForm.unitNotes || null
      });
      setEditingUnitId(null);
    } catch {
      // error handled by hook
    }
  };

  const handleDownloadPoAttachment = async () => {
    const fileId = detailData?.order?.po_attachment_id || activeOrder?.po_attachment_id;
    if (!fileId) return;
    const filename =
      detailData?.order?.po_attachment_name || activeOrder?.po_attachment_name || 'Lampiran-Booking';
    const previewWindow = window.open('', '_blank');
    try {
      const res = await api.get(`/dashboard/files/${fileId}`, { responseType: 'blob' });
      const blob = new Blob([res.data], {
        type: res.headers?.['content-type'] || 'application/octet-stream'
      });
      const url = window.URL.createObjectURL(blob);
      if (previewWindow) {
        try { previewWindow.opener = null; } catch { /* ignore */ }
        previewWindow.location.href = url;
      } else {
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        link.remove();
      }
      setTimeout(() => window.URL.revokeObjectURL(url), 60000);
    } catch (err) {
      try { previewWindow?.close(); } catch { /* ignore */ }
      setError?.(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Gagal membuka lampiran dokumen Booking.'
      );
    }
  };

  const handleReloadOrder = async () => {
    await Promise.all([
      openOrderDetail?.(activeOrder.id),
      onRefreshList?.()
    ]);
    if (showActivityHistory) {
      loadActivityHistory();
    }
  };

  const totalUnits = unitProgress?.totalUnits || (detailData?.objects || []).length || 0;
  const completedUnits = unitProgress?.completed || 0;
  const progressPercent = totalUnits > 0 ? Math.round((completedUnits / totalUnits) * 100) : 0;
  const hasAssignments =
    (detailData?.assignments || activeOrder?.assignments || []).length > 0 ||
    (detailData?.activities || []).some((a) => a.inspector_id && a.status !== 'DIBATALKAN');
  const isCompleted = activeOrder?.status === 'SELESAI';
  const isCancelled = activeOrder?.status === 'DIBATALKAN';
  const isCancellable =
    canCancelOrder && activeOrder && !['SELESAI', 'DIBATALKAN'].includes(activeOrder.status);
  const hasFinalDocs = (detailData?.objects || []).some(
    (obj) =>
      obj.bap_status === 'FINAL' ||
      Boolean(obj.lhpp_ak3_approved_at) ||
      [
        'FINAL',
        'TERBIT',
        'DISAHKAN_AK3',
        'MENUNGGU_DISTRIBUSI_ADMIN',
        'DISTRIBUSI_PROSES',
        'SELESAI_DISTRIBUSI',
        'DIKIRIM_KLIEN'
      ].includes(obj.lhpp_status)
  );
  const openCancelDialog = () => {
    setCancelReason((prev) => prev || statusNote || '');
    setCancelModalOpen(true);
  };
  const submitCancelBooking = async (e) => {
    e?.preventDefault?.();
    const trimmed = cancelReason.trim();
    if (trimmed.length < 5) return;
    const ok = await handleStatusChange('DIBATALKAN', trimmed);
    if (ok !== false) {
      setCancelModalOpen(false);
      setCancelReason('');
    }
  };

  const titleText = activeOrder
    ? `Detail Booking ${formatBookingRef(activeOrder.po_number, activeOrder.order_no)}`
    : 'Detail Booking';

  const subtitleText = activeOrder
    ? `${activeOrder.client_name} · ${SERVICE_TYPE_LABELS[activeOrder.service_type] || activeOrder.service_type}`
    : undefined;

  return (
    <>
    <Modal
      open={open}
      onClose={onClose}
      title={titleText}
      subtitle={subtitleText}
      size="xl"
      footer={
        <div className="flex w-full items-center justify-between gap-3">
          <div className="text-xs text-slate-500">
            {activeOrder && (
              <span>Status Booking: <strong className="text-slate-800 dark:text-slate-200">{ORDER_STATUS_LABELS[activeOrder.status] || activeOrder.status}</strong></span>
            )}
          </div>
          <Button variant="secondary" size="md" onClick={onClose}>
            Tutup
          </Button>
        </div>
      }
    >
      {activeOrder && (
        <div className="space-y-4 text-sm">
          {error && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-200 flex items-start justify-between gap-2"
            >
              <div className="flex items-start gap-2 min-w-0">
                <Warning size={16} weight="fill" className="shrink-0 mt-0.5 text-[#C81E1E]" aria-hidden="true" />
                <span className="leading-relaxed break-words">{error}</span>
              </div>
              {setError && (
                <button
                  type="button"
                  onClick={() => setError('')}
                  aria-label="Tutup pesan kesalahan"
                  className="shrink-0 p-0.5 rounded text-rose-500 hover:text-rose-800 dark:hover:text-rose-100 cursor-pointer"
                >
                  <X size={14} weight="bold" />
                </button>
              )}
            </div>
          )}

          {/* Segmented Control Navigasi Tab Gaya Native Mobile */}
          {(canManage ||
            ['AHLI_K3', 'INSPECTOR', 'PIMPINAN', 'MANAGER'].includes(user?.role) ||
            (nextStatuses || []).length > 0) && (
            <div className="flex p-1 bg-slate-100 dark:bg-slate-800 rounded-2xl gap-1">
              <button
                type="button"
                onClick={() => setActiveTab('UNITS')}
                className={`flex-1 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer ${
                  activeTab === 'UNITS'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                Unit &amp; Dokumen ({totalUnits})
              </button>
              {user?.role !== 'MARKETING' && (
                <button
                  type="button"
                  onClick={() => setActiveTab('SCHEDULE')}
                  className={`flex-1 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer ${
                    activeTab === 'SCHEDULE'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  Jadwal &amp; Tim K3
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveTab('STATUS')}
                className={`flex-1 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer ${
                  activeTab === 'STATUS'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                Status &amp; Riwayat
              </button>
            </div>
          )}

          {/* ======================================================== */}
          {/* TAB 1: UNIT & DOKUMEN (Default & Ringkas Tanpa Slop)      */}
          {/* ======================================================== */}
          {activeTab === 'UNITS' && (
            <div key="tab-units" className="space-y-4 animate-section-in">
              {isCancelled && (
                <div
                  role="status"
                  className="rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-xs text-rose-800 dark:text-rose-200 flex items-start gap-2.5"
                >
                  <XCircle size={18} weight="fill" className="shrink-0 mt-0.5 text-[#C81E1E]" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="font-bold">Booking Dibatalkan</p>
                    <p className="mt-0.5 text-rose-700 dark:text-rose-300 break-words">
                      Alasan: {activeOrder.cancel_reason || 'Tidak ada catatan alasan.'}
                    </p>
                  </div>
                </div>
              )}
              {/* Ringkasan Booking */}
              <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <span className="[overflow-wrap:anywhere] text-[11px] font-mono font-medium text-slate-500 dark:text-slate-400 block">
                      Booking: {formatBookingRef(activeOrder.po_number, activeOrder.order_no)}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400 block mt-0.5">
                      Tanggal dokumen: {formatDate(activeOrder.po_date || activeOrder.requested_date)}
                    </span>
                    {(activeOrder.valid_from || activeOrder.valid_until) && (
                      <span className="text-xs text-slate-500 dark:text-slate-400 block mt-0.5">
                        Masa berlaku historis: {formatDate(activeOrder.valid_from)} – {formatDate(activeOrder.valid_until)}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Badge tone={STATUS_TONE[activeOrder.status] || 'neutral'}>
                      {ORDER_STATUS_LABELS[activeOrder.status] || activeOrder.status}
                    </Badge>
                    {canManage && activeOrder.status !== 'SELESAI' && activeOrder.status !== 'DIBATALKAN' && (
                      <ActionMenu
                        label="Aksi Booking"
                        align="right"
                        size="sm"
                        items={[
                          {
                            label: editingPo ? 'Tutup Ubah Booking' : 'Ubah Data Booking',
                            icon: Pencil,
                            onClick: () => setEditingPo((current) => !current)
                          },
                          {
                            label: 'Impor Unit CSV',
                            icon: FileCsv,
                            onClick: () => handleOpenCsvImport(activeOrder.id)
                          },
                          ...(isCancellable && !hasFinalDocs
                            ? [
                                {
                                  label: 'Batalkan Booking',
                                  icon: XCircle,
                                  variant: 'danger',
                                  onClick: openCancelDialog
                                }
                              ]
                            : [])
                        ]}
                      />
                    )}
                  </div>
                </div>

                {/* Info Klien, Lokasi Site, & Kontak PIC */}
                {(activeOrder.location_name || activeOrder.location_address || activeOrder.contact_name || activeOrder.contact_phone) && (
                  <div className="rounded-xl bg-slate-50/80 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 px-3 py-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    <div className="min-w-0">
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block">Lokasi Pemeriksaan</span>
                      <span className="font-medium text-slate-800 dark:text-slate-200 block break-words">
                        {[activeOrder.location_name, activeOrder.location_address, activeOrder.location_city].filter(Boolean).join(', ') || '-'}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block">Kontak PIC</span>
                      <span className="font-medium text-slate-800 dark:text-slate-200 block">
                        {activeOrder.contact_name || '-'}
                      </span>
                      {activeOrder.contact_phone && (
                        <div className="flex flex-wrap items-center gap-2 mt-0.5">
                          <a
                            href={`tel:${activeOrder.contact_phone}`}
                            className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                          >
                            Telepon: {activeOrder.contact_phone}
                          </a>
                          <a
                            href={`https://wa.me/${String(activeOrder.contact_phone).replace(/\D/g, '').replace(/^0/, '62')}`}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
                          >
                            WhatsApp
                          </a>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Tombol Aksi Dokumen PO Tingkat Atas */}
                {(hasAssignments || (isCompleted && !isInspectorRole && handleDownloadBastPdf)) && (
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center gap-2">
                    {hasAssignments && (
                      <button
                        type="button"
                        onClick={() =>
                          (handlePreviewAssignmentPdf || handleDownloadAssignmentPdf)(
                            activeOrder.id,
                            activeOrder.order_no,
                            activeOrder.po_number
                          )
                        }
                        className="min-h-9 px-3 inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                      >
                        <Eye size={14} className="text-[#C81E1E]" />
                        <span>Pratinjau Surat Tugas</span>
                      </button>
                    )}

                    {isCompleted && !isInspectorRole && handleDownloadBastPdf && (
                      <button
                        type="button"
                        onClick={() => handleDownloadBastPdf(activeOrder.id, activeOrder.po_number, activeOrder.order_no)}
                        className="min-h-9 px-3 inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 text-xs font-semibold hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition-colors cursor-pointer"
                      >
                        <DownloadSimple size={14} className="text-emerald-600 dark:text-emerald-400" />
                        <span>Cetak BAST</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Form Ubah Rincian PO */}
              {editingPo && (
                <form
                  onSubmit={handlePoFormSubmit}
                  className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/60 p-4 space-y-3.5 animate-accordion-in"
                >
                  <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-700">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                      <Pencil size={14} className="text-[#C81E1E]" />
                      <span>Ubah Rincian Booking</span>
                    </h4>
                    <button
                      type="button"
                      onClick={() => setEditingPo(false)}
                      className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                    >
                      <X size={16} />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="block font-semibold mb-1 text-slate-800 dark:text-slate-200">
                        Sumber Booking *
                      </label>
                      <select
                        value={poForm.bookingDocumentType}
                        onChange={(e) => setPoForm({ ...poForm, bookingDocumentType: e.target.value })}
                        className="w-full h-9 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs text-slate-900 dark:text-slate-100 cursor-pointer"
                      >
                        <option value="PO_SP">Dari PO/SPK</option>
                        <option value="PO">PO (Dokumen Lama)</option>
                        <option value="SPK">SPK (Dokumen Lama)</option>
                        <option value="NON_PO">Non PO</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold mb-1 text-slate-800 dark:text-slate-200">
                        {poForm.bookingDocumentType === 'NON_PO'
                          ? 'Nomor Booking (Opsional)'
                          : `Nomor ${poForm.bookingDocumentType === 'PO_SP' ? 'PO/SPK' : poForm.bookingDocumentType || 'PO'} Klien *`}
                      </label>
                      <input
                        type="text"
                        required={poForm.bookingDocumentType !== 'NON_PO'}
                        value={poForm.poNumber}
                        onChange={(e) => setPoForm({ ...poForm, poNumber: e.target.value })}
                        className="w-full h-9 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs text-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1 text-slate-800 dark:text-slate-200">
                        Tanggal Dokumen
                      </label>
                      <input
                        type="date"
                        value={poForm.poDate}
                        onChange={(e) => setPoForm({ ...poForm, poDate: e.target.value })}
                        className="w-full h-9 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs text-slate-900 dark:text-slate-100"
                      />
                    </div>
                    {user?.role !== 'MARKETING' && (
                    <>
                      <div>
                        <label className="block font-semibold mb-1 text-slate-800 dark:text-slate-200">
                          Masa Berlaku Dokumen Mulai
                        </label>
                        <input
                          type="date"
                          value={poForm.validFrom}
                          onChange={(e) => setPoForm({ ...poForm, validFrom: e.target.value })}
                          className="w-full h-9 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs text-slate-900 dark:text-slate-100"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold mb-1 text-slate-800 dark:text-slate-200">
                          Masa Berlaku Dokumen Sampai (maks. 1 tahun)
                        </label>
                        <input
                          type="date"
                          value={poForm.validUntil}
                          onChange={(e) => setPoForm({ ...poForm, validUntil: e.target.value })}
                          className="w-full h-9 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs text-slate-900 dark:text-slate-100"
                        />
                      </div>
                    </>
                    )}
                    <div>
                      <label className="block font-semibold mb-1 text-slate-800 dark:text-slate-200">
                        Jenis Layanan Pemeriksaan *
                      </label>
                      <select
                        value={poForm.serviceType}
                        onChange={(e) => setPoForm({ ...poForm, serviceType: e.target.value })}
                        className="w-full h-9 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs text-slate-900 dark:text-slate-100 cursor-pointer"
                      >
                        <option value="PEMERIKSAAN_PERTAMA">Pemeriksaan Pertama (Alat Baru)</option>
                        <option value="PEMERIKSAAN_BERKALA">Pemeriksaan Berkala (Rutin)</option>
                        <option value="PEMERIKSAAN_KHUSUS">Pemeriksaan Khusus</option>
                        <option value="PERPANJANGAN">Perpanjangan Suket K3</option>
                        <option value="PEMERIKSAAN_ULANG">Pemeriksaan Ulang</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold mb-1 text-slate-800 dark:text-slate-200">
                        Target Tanggal Riksa Diminta
                      </label>
                      <input
                        type="date"
                        value={poForm.requestedDate}
                        onChange={(e) => setPoForm({ ...poForm, requestedDate: e.target.value })}
                        className="w-full h-9 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs text-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1 text-slate-800 dark:text-slate-200">
                        Catatan Khusus Booking
                      </label>
                      <input
                        type="text"
                        value={poForm.notes}
                        onChange={(e) => setPoForm({ ...poForm, notes: e.target.value })}
                        placeholder="Contoh: APD lengkap wajib, gerbang timur..."
                        className="w-full h-9 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs text-slate-900 dark:text-slate-100"
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-700">
                    <button
                      type="button"
                      onClick={() => setEditingPo(false)}
                      className="h-8 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="h-8 px-4 rounded-lg bg-[#C81E1E] text-xs font-bold text-white hover:bg-[#a11616] disabled:opacity-50 cursor-pointer"
                    >
                      {submitting ? 'Menyimpan...' : 'Simpan Perubahan Booking'}
                    </button>
                  </div>
                </form>
              )}

              {/* Lampiran dokumen Booking */}
              <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 shadow-xs flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                    <FileText size={18} />
                  </div>
                  <div>
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
                      Lampiran Dokumen Booking
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {detailData?.order?.po_attachment_name || activeOrder.po_attachment_name || 'Belum ada dokumen Booking yang diunggah'}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {(detailData?.order?.po_attachment_id || activeOrder.po_attachment_id) && (
                    <button
                      type="button"
                      onClick={handleDownloadPoAttachment}
                      className="h-8 px-3 inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
                    >
                      <DownloadSimple size={13} />
                      <span>Unduh Berkas</span>
                    </button>
                  )}
                  {canManage && activeOrder.status !== 'SELESAI' && activeOrder.status !== 'DIBATALKAN' && (
                    <label className={`h-8 px-3 inline-flex items-center gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-200 dark:hover:bg-slate-700 focus-within:ring-2 focus-within:ring-[#C81E1E] ${submitting ? 'opacity-50 pointer-events-none' : 'cursor-pointer'}`}>
                      <UploadSimple size={13} />
                      <span>{detailData?.order?.po_attachment_id || activeOrder.po_attachment_id ? 'Ganti Berkas' : 'Unggah Dokumen Booking'}</span>
                      <input
                        type="file"
                        accept=".pdf,.png,.jpg,.jpeg"
                        disabled={submitting}
                        className="sr-only"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          e.target.value = '';
                          if (f && handleUploadPoAttachment) {
                            handleUploadPoAttachment(activeOrder.id, f, 'Lampiran Dokumen Booking');
                          }
                        }}
                      />
                    </label>
                  )}
                </div>
              </div>

              {/* Ringkasan Progres Bersih Bergaya Native (Tanpa 6 Kotak Nol) */}
              <div className="rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Progres Penyelesaian Unit
                  </span>
                  <span className="text-xs font-mono font-extrabold text-slate-900 dark:text-white">
                    {completedUnits} / {totalUnits} Selesai ({progressPercent}%)
                  </span>
                </div>

                <div className="w-full h-2 rounded-full bg-slate-200/80 dark:bg-slate-700 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      progressPercent === 100 ? 'bg-emerald-500' : 'bg-[#C81E1E]'
                    }`}
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>

                {/* Pill Status Aktif (Hanya yang memiliki nilai > 0) */}
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  {unitProgress?.unscheduled > 0 && (
                    <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-slate-200/60 dark:bg-slate-700 text-slate-600 dark:text-slate-300 font-medium">
                      {unitProgress.unscheduled} Belum Jadwal
                    </span>
                  )}
                  {unitProgress?.scheduled > 0 && (
                    <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-blue-100/70 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-medium">
                      {unitProgress.scheduled} Terjadwal
                    </span>
                  )}
                  {unitProgress?.inspecting > 0 && (
                    <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-amber-100/70 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 font-medium">
                      {unitProgress.inspecting} Sedang Uji
                    </span>
                  )}
                  {unitProgress?.waitingDocs > 0 && (
                    <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-purple-100/70 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 font-medium">
                      {unitProgress.waitingDocs} Menunggu Dokumen
                    </span>
                  )}
                  {unitProgress?.completed > 0 && (
                    <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-emerald-100/70 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-bold">
                      {unitProgress.completed} Selesai
                    </span>
                  )}
                </div>
              </div>

              {user?.role === 'MARKETING' && (() => {
                const activeActs = (detailData?.activities || []).filter((a) => a.status !== 'DIBATALKAN');
                const scheduledActs = activeActs.filter((a) => a.planned_date || a.planned_start_at);
                const firstAct = scheduledActs[0] || null;
                const teamNames = [...new Set(
                  scheduledActs.flatMap((a) =>
                    Array.isArray(a.team_inspectors) && a.team_inspectors.length > 0
                      ? a.team_inspectors.map((m) => m.fullName || m.full_name).filter(Boolean)
                      : a.inspector_name ? [a.inspector_name] : []
                  )
                )];
                const scheduleQuery = encodeURIComponent(activeOrder.po_number || activeOrder.order_no || '');
                return (
                  <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 text-xs space-y-0.5">
                      <span className="font-bold text-slate-800 dark:text-slate-200 block">
                        Jadwal Pemeriksaan
                      </span>
                      <span className="text-slate-500 dark:text-slate-400 block">
                        {firstAct
                          ? `${formatDateRange(firstAct.planned_date || firstAct.planned_start_at, firstAct.planned_end_date)}${teamNames.length > 0 ? ` · Tim: ${teamNames.join(', ')}` : ' · Inspector belum ditentukan (?)'}`
                          : 'Belum dijadwalkan'}
                      </span>
                    </div>
                    {!['SELESAI', 'DIBATALKAN'].includes(activeOrder.status) && (
                      <Link
                        to={`/app/schedule?q=${scheduleQuery}`}
                        className="min-h-9 inline-flex items-center gap-1.5 px-3 rounded-xl bg-[#C81E1E] text-white text-xs font-bold hover:bg-[#a11616] transition-colors shrink-0"
                      >
                        <CalendarPlus size={14} weight="bold" aria-hidden="true" />
                        <span>Atur di Papan Agenda</span>
                      </Link>
                    )}
                  </div>
                );
              })()}

              {/* Daftar unit alat pada Booking */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <ClipboardText size={16} className="text-[#C81E1E]" />
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                      Daftar Unit Alat ({(detailData?.objects || []).length} Unit)
                    </h4>
                  </div>
                  {canManage && activeOrder.status !== 'SELESAI' && activeOrder.status !== 'DIBATALKAN' && (
                    <button
                      type="button"
                      onClick={() => setAddingUnits(!addingUnits)}
                      className="h-8 px-3 inline-flex items-center gap-1.5 rounded-xl bg-[#C81E1E] text-white text-xs font-bold hover:bg-[#a11616] cursor-pointer shadow-2xs transition-colors"
                    >
                      <Plus size={14} weight="bold" />
                      <span>{addingUnits ? 'Tutup Formulir Unit' : 'Tambah Unit Alat'}</span>
                    </button>
                  )}
                </div>

                {/* Form tambah unit alat ke Booking berjalan */}
                {addingUnits && (
                  <form
                    onSubmit={handleAddUnitsSubmit}
                    className="p-4 rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/40 dark:bg-rose-950/20 space-y-3.5 text-xs"
                  >
                    <div className="flex items-center justify-between pb-2 border-b border-rose-100 dark:border-rose-900/40">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setAddUnitMode('INLINE')}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                            addUnitMode === 'INLINE'
                              ? 'bg-[#C81E1E] text-white shadow-2xs'
                              : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          Tambah Unit Baru
                        </button>
                        <button
                          type="button"
                          onClick={() => setAddUnitMode('EXISTING')}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                            addUnitMode === 'EXISTING'
                              ? 'bg-[#C81E1E] text-white shadow-2xs'
                              : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          Pilih Unit Klien Terdaftar
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => setAddingUnits(false)}
                        className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                      >
                        <X size={16} />
                      </button>
                    </div>

                    {addUnitMode === 'INLINE' ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block font-semibold mb-1 text-slate-800 dark:text-slate-200">
                            Bidang / Kategori Alat *
                          </label>
                          <select
                            value={inlineUnit.categoryId}
                            onChange={(e) =>
                              setInlineUnit({ ...inlineUnit, categoryId: Number(e.target.value) })
                            }
                            className="w-full h-9 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs text-slate-900 dark:text-slate-100 cursor-pointer"
                          >
                            {categories.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.code} - {c.name}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block font-semibold mb-1 text-slate-800 dark:text-slate-200">
                            Nama / Jenis Alat *
                          </label>
                          <input
                            type="text"
                            required
                            placeholder="Contoh: Overhead Crane 10 Ton"
                            value={inlineUnit.name}
                            onChange={(e) => setInlineUnit({ ...inlineUnit, name: e.target.value })}
                            className="w-full h-9 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs text-slate-900 dark:text-slate-100"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold mb-1 text-slate-800 dark:text-slate-200">
                            Kapasitas Kerja
                          </label>
                          <input
                            type="text"
                            placeholder="Contoh: 10 Ton / 500 kVA"
                            value={inlineUnit.capacity}
                            onChange={(e) => setInlineUnit({ ...inlineUnit, capacity: e.target.value })}
                            className="w-full h-9 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs text-slate-900 dark:text-slate-100"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold mb-1 text-slate-800 dark:text-slate-200">
                            Lokasi Pemasangan / Area Pabrik
                          </label>
                          <input
                            type="text"
                            placeholder="Contoh: Bay 2 Workshop Utama"
                            value={inlineUnit.installLocation}
                            onChange={(e) =>
                              setInlineUnit({ ...inlineUnit, installLocation: e.target.value })
                            }
                            className="w-full h-9 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs text-slate-900 dark:text-slate-100"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold mb-1 text-slate-800 dark:text-slate-200">
                            Jumlah Unit
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={50}
                            value={inlineUnit.quantity}
                            onChange={(e) =>
                              setInlineUnit({ ...inlineUnit, quantity: Number(e.target.value) || 1 })
                            }
                            className="w-full h-9 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs text-slate-900 dark:text-slate-100"
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {loadingEquip ? (
                          <p className="text-[11px] text-slate-500 italic py-2">
                            Memuat daftar unit alat klien...
                          </p>
                        ) : clientEquipments.length === 0 ? (
                          <p className="text-[11px] text-slate-500 italic py-2">
                            Tidak ada unit alat klien lain yang belum masuk ke Booking ini.
                          </p>
                        ) : (
                          <div className="max-h-48 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-700 border border-slate-200 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-800">
                            {clientEquipments.map((eq) => {
                              const checked = selectedEquipIds.includes(eq.id);
                              return (
                                <label
                                  key={eq.id}
                                  className="flex items-center gap-2.5 p-2.5 hover:bg-slate-50 dark:hover:bg-slate-700/50 cursor-pointer"
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => {
                                      setSelectedEquipIds((prev) =>
                                        checked ? prev.filter((id) => id !== eq.id) : [...prev, eq.id]
                                      );
                                    }}
                                    className="h-4 w-4 rounded border-slate-300 text-[#C81E1E]"
                                  />
                                  <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2">
                                      <span className="font-bold text-slate-900 dark:text-white">
                                        {eq.name}
                                      </span>
                                      <span className="text-[11px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-700 font-semibold">
                                        {eq.category_code}
                                      </span>
                                    </div>
                                    <p className="text-[11px] text-slate-500 font-mono">
                                      SN: {eq.serial_number || '-'} · Kapasitas: {eq.capacity || '-'}
                                    </p>
                                  </div>
                                </label>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-rose-100 dark:border-rose-900/40">
                      <button
                        type="button"
                        onClick={() => setAddingUnits(false)}
                        className="h-8 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 cursor-pointer"
                      >
                        Batal
                      </button>
                      <button
                        type="submit"
                        disabled={submitting}
                        className="h-8 px-4 rounded-lg bg-[#C81E1E] text-xs font-bold text-white hover:bg-[#a11616] disabled:opacity-50 cursor-pointer shadow-2xs"
                      >
                        {submitting ? 'Menyimpan...' : 'Simpan Unit ke Booking'}
                      </button>
                    </div>
                  </form>
                )}

                <div className="space-y-2.5">
                  {(detailData?.objects || []).map((obj) => (
                    <div
                      key={obj.id}
                      className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-slate-900 dark:text-white text-sm">
                              {obj.name}
                            </span>
                            <span className="px-2 py-0.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-[#C81E1E] dark:text-rose-400 font-bold text-[11px] border border-rose-200/60 dark:border-rose-900/40">
                              {obj.category_code}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            SN: <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">{obj.serial_number}</span> ·
                            Kapasitas: {obj.capacity || '-'}
                          </p>
                          {obj.install_location && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              Lokasi: {obj.install_location}
                            </p>
                          )}
                          {obj.proposed_date && (
                            <p className="text-[11px] text-slate-600 dark:text-slate-300 font-medium">
                              Target Usulan Riksa: {formatDate(obj.proposed_date)}
                            </p>
                          )}
                          {obj.unit_notes && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 italic">
                              Catatan: {obj.unit_notes}
                            </p>
                          )}
                        </div>
                        <Badge
                          tone={
                            ['LHPP_TERBIT', 'SELESAI'].includes(obj.unit_status)
                              ? 'success'
                              : obj.unit_status === 'PERLU_REVISI'
                              ? 'danger'
                              : 'warning'
                          }
                        >
                          {UNIT_STATUS_LABELS[obj.unit_status] || obj.unit_status}
                        </Badge>
                      </div>

                      {/* Form Edit Usulan Jadwal & Catatan Unit */}
                      {editingUnitId === obj.id ? (
                        <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 space-y-2.5 text-xs">
                          <div className="font-bold text-slate-800 dark:text-slate-200">
                            Ubah Target Jadwal &amp; Catatan Unit
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <div>
                              <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                                Target Usulan Riksa
                              </label>
                              <input
                                type="date"
                                value={editUnitForm.proposedDate}
                                onChange={(e) =>
                                  setEditUnitForm({ ...editUnitForm, proposedDate: e.target.value })
                                }
                                className="w-full h-8 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 text-xs text-slate-900 dark:text-slate-100"
                              />
                            </div>
                            <div>
                              <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                                Catatan Unit
                              </label>
                              <input
                                type="text"
                                value={editUnitForm.unitNotes}
                                onChange={(e) =>
                                  setEditUnitForm({ ...editUnitForm, unitNotes: e.target.value })
                                }
                                placeholder="Catatan teknis alat..."
                                className="w-full h-8 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 text-xs text-slate-900 dark:text-slate-100"
                              />
                            </div>
                          </div>
                          <div className="flex justify-end gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => setEditingUnitId(null)}
                              className="h-7 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100"
                            >
                              Batal
                            </button>
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() => handleSaveUnitRow(obj.id)}
                              className="h-7 px-3 rounded-lg bg-[#C81E1E] text-white text-xs font-bold hover:bg-[#a11616]"
                            >
                              Simpan
                            </button>
                          </div>
                        </div>
                      ) : null}

                      {/* Baris Dokumen Unduhan & Aksi Unit */}
                      <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          {obj.bap_id && (
                            <button
                              type="button"
                              onClick={() =>
                                handleDownloadUnitPdf(
                                  `/bap/${obj.bap_id}/pdf`,
                                  `${(obj.bap_no || 'BAP').replace(/\//g, '-')}.pdf`
                                )
                              }
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/40 text-[#C81E1E] dark:text-rose-300 hover:bg-rose-100 transition-colors cursor-pointer"
                            >
                              <DownloadSimple size={13} weight="bold" />
                              <span>Unduh BAP</span>
                            </button>
                          )}
                          {obj.lhpp_id && (
                            <button
                              type="button"
                              onClick={() =>
                                handleDownloadUnitPdf(
                                  `/lhpp/${obj.lhpp_id}/pdf`,
                                  `${(obj.lhpp_no || 'LHPP').replace(/\//g, '-')}.pdf`
                                )
                              }
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border border-blue-200 dark:border-blue-900/60 bg-blue-50/70 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 hover:bg-blue-100 transition-colors cursor-pointer"
                            >
                              <DownloadSimple size={13} weight="bold" />
                              <span>Pratinjau &amp; Unduh LHPP</span>
                            </button>
                          )}
                        </div>

                        {canManage && !['SELESAI', 'DIBATALKAN'].includes(activeOrder.status) && editingUnitId !== obj.id && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingUnitId(obj.id);
                              setEditUnitForm({
                                proposedDate: obj.proposed_date ? new Date(obj.proposed_date).toISOString().slice(0, 10) : '',
                                unitNotes: obj.unit_notes || ''
                              });
                            }}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                          >
                            <Pencil size={12} />
                            <span>Ubah Usulan/Catatan</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ======================================================== */}
          {/* TAB 2: JADWAL & TIM K3                                   */}
          {/* ======================================================== */}
          {activeTab === 'SCHEDULE' && (
            <div key="tab-schedule" className="space-y-4 animate-section-in">
              {canManageActivitySchedule && (
                <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80 text-xs">
                  <span className="text-slate-600 dark:text-slate-300">
                    Penjadwalan dan penugasan dilakukan per unit pemeriksaan.
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowPerUnitActivities((prev) => !prev)}
                    className="font-semibold text-[#C81E1E] dark:text-rose-400 hover:underline cursor-pointer shrink-0"
                  >
                    {showPerUnitActivities ? 'Sembunyikan Jadwal Per Unit' : 'Atur Jadwal Per Unit'}
                  </button>
                </div>
              )}

              {(showPerUnitActivities || (isInspectorRole && (detailData?.activities || []).length > 0)) && (
                <InspectionActivitiesSection
                  order={activeOrder}
                  units={detailData?.objects || []}
                  activities={detailData?.activities || []}
                  inspectors={inspectors}
                  user={user}
                  initialActivityId={initialActivityId}
                  onReload={handleReloadOrder}
                />
              )}
              {canManageSchedule && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {/* Formulir Pengaturan Jadwal */}
                  <form
                    onSubmit={handleSaveSchedule}
                    className="border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 rounded-2xl p-4 space-y-3"
                  >
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <CalendarPlus size={16} />
                      <span>Atur Jadwal Pemeriksaan</span>
                    </h4>
                    <div>
                      <label className="block text-xs font-semibold mb-1 text-slate-800 dark:text-slate-200">Waktu Mulai *</label>
                      <input
                        type="datetime-local"
                        required
                        value={scheduleForm.startAt}
                        onChange={(e) =>
                          setScheduleForm((prev) => ({ ...prev, startAt: e.target.value }))
                        }
                        className="w-full min-h-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1 text-slate-800 dark:text-slate-200">Waktu Selesai *</label>
                      <input
                        type="datetime-local"
                        required
                        value={scheduleForm.endAt}
                        onChange={(e) =>
                          setScheduleForm((prev) => ({ ...prev, endAt: e.target.value }))
                        }
                        className="w-full min-h-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                      />
                    </div>
                    {detailData?.schedule && (
                      <div>
                        <label className="block text-xs font-semibold mb-1 text-slate-800 dark:text-slate-200">
                          Alasan Penjadwalan Ulang (Wajib bila mengubah jadwal)
                        </label>
                        <input
                          type="text"
                          value={scheduleForm.reason}
                          onChange={(e) =>
                            setScheduleForm((prev) => ({ ...prev, reason: e.target.value }))
                          }
                          placeholder="Alasan perubahan jadwal..."
                          className="w-full min-h-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                        />
                      </div>
                    )}
                    <div>
                      <label className="block text-xs font-semibold mb-1 text-slate-800 dark:text-slate-200">Catatan Lokasi/Akses</label>
                      <input
                        type="text"
                        value={scheduleForm.notes}
                        onChange={(e) =>
                          setScheduleForm((prev) => ({ ...prev, notes: e.target.value }))
                        }
                        placeholder="Instruksi APD atau gerbang pabrik..."
                        className="w-full min-h-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full h-9 rounded-lg bg-[#C81E1E] px-3.5 text-xs font-bold text-white hover:bg-[#a11616] cursor-pointer shadow-2xs"
                    >
                      Simpan Jadwal Inspeksi
                    </button>
                  </form>

                  {/* Formulir Penugasan / Penggantian Ahli K3 */}
                  <form
                    onSubmit={handleAssignInspectors}
                    className="border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 rounded-2xl p-4 space-y-3"
                  >
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <UserCheck size={16} />
                      <span>Tugaskan / Ubah Ahli K3 Sesuai Bidang</span>
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      1 jadwal Booking dapat dikerjakan beberapa Inspector sekaligus. Penugasan lapangan tidak wajib SKP AK3 Spesialis (sertifikat AK3 aktif sesuai bidang tetap diwajibkan saat pengesahan LHPP).
                    </p>

                    {scheduleConflicts.length > 0 && (
                      <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 rounded-xl text-xs text-amber-900 dark:text-amber-200 space-y-1">
                        <div className="font-bold flex items-center gap-1 text-amber-800 dark:text-amber-300">
                          <Warning size={15} weight="bold" />
                          <span>Peringatan Potensi Konflik Jadwal:</span>
                        </div>
                        {scheduleConflicts.map((c, i) => (
                          <p key={i}>
                            {c.inspector_name} telah terjadwal pada Booking <strong>{c.order_no}</strong> rentang {formatDateTime(c.start_at)} - {formatDateTime(c.end_at)}.
                          </p>
                        ))}
                      </div>
                    )}

                    <div className="max-h-48 overflow-y-auto border border-slate-200 dark:border-slate-700 rounded-xl divide-y divide-slate-100 dark:divide-slate-700 bg-white dark:bg-slate-800">
                      {inspectors.map((insp) => {
                        const checked = selectedInspectorIds.includes(insp.id);
                        const validCodes = (insp.competencies || [])
                          .filter((c) => c.isValid)
                          .map((c) => c.categoryCode)
                          .join(', ');
                        return (
                          <label
                            key={insp.id}
                            className="flex items-start gap-2.5 p-2.5 text-xs cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-700/50"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => {
                                const next = checked
                                  ? selectedInspectorIds.filter((id) => id !== insp.id)
                                  : [...selectedInspectorIds, insp.id];
                                setSelectedInspectorIds(next);
                                if (scheduleForm.startAt && scheduleForm.endAt) {
                                  checkConflicts(next, scheduleForm.startAt, scheduleForm.endAt, detailData?.order?.id);
                                }
                              }}
                              className="mt-0.5 h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-[#C81E1E]"
                            />
                            <div>
                              <div className="font-bold text-slate-900 dark:text-white">{insp.fullName}</div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                SKP Aktif: {validCodes || 'Belum ada kompetensi aktif'}
                              </div>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                    <button
                      type="submit"
                      disabled={submitting || selectedInspectorIds.length === 0}
                      className="w-full min-h-10 rounded-xl bg-[#C81E1E] px-3 py-2 text-xs font-bold text-white hover:bg-[#a11616] disabled:opacity-50 cursor-pointer"
                    >
                      {(detailData?.assignments || []).some((a) => ['DITERIMA', 'MENUNGGU'].includes(a.status))
                        ? 'Simpan Perubahan Penugasan'
                        : 'Simpan Penugasan Ahli K3'}
                    </button>
                  </form>
                </div>
              )}
              {!canManageSchedule && user?.role !== 'MARKETING' && (
                <div className="space-y-4">
                  {user?.role === 'ADMIN_KANTOR' && (
                    <div className="p-3.5 rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/70 dark:bg-blue-950/40 text-xs text-blue-900 dark:text-blue-200 flex items-start gap-2.5 shadow-2xs">
                      <Info size={18} weight="bold" className="shrink-0 mt-0.5 text-blue-600 dark:text-blue-400" />
                      <div className="space-y-1">
                        <span className="font-bold">Mode Pemantauan Jadwal &amp; Ahli K3</span>
                        <p className="text-[11px] leading-relaxed text-blue-800 dark:text-blue-300">
                          Penjadwalan dan penugasan Inspector per unit/aktivitas dikelola oleh <strong>Marketing</strong>. Admin Kantor dapat memantau ringkasan jadwal dan progres inspeksi di panel ini.
                        </p>
                      </div>
                    </div>
                  )}
                  {['PIMPINAN', 'MANAGER'].includes(user?.role) && (
                    <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs text-slate-800 dark:text-slate-200 flex items-start gap-2.5 shadow-2xs">
                      <Info size={18} weight="bold" className="shrink-0 mt-0.5 text-[#C81E1E]" />
                      <div className="space-y-1">
                        <span className="font-bold">Mode Pemantauan Pimpinan</span>
                        <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
                          Penjadwalan per unit dan penugasan Inspector dikelola oleh <strong>Marketing</strong>. Pimpinan memantau beban penugasan, kesiapan tim, dan target tanggal pemeriksaan.
                        </p>
                      </div>
                    </div>
                  )}
                  <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 space-y-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                      Jadwal Pemeriksaan Lapangan
                    </h4>
                    {detailData?.schedule ? (
                      <>
                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                          {formatDateTime(detailData.schedule.start_at)} sampai {formatDateTime(detailData.schedule.end_at)}
                        </p>
                        {detailData.schedule.notes && (
                          <p className="text-xs text-slate-600 dark:text-slate-400">Catatan Khusus: {detailData.schedule.notes}</p>
                        )}
                      </>
                    ) : (
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        Belum ada jadwal Booking tingkat umum. Lihat jadwal rinci pada aktivitas setiap unit. Target permintaan klien: <strong>{formatDate(activeOrder.requested_date)}</strong>.
                      </p>
                    )}
                  </section>
                  <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 space-y-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                      Penugasan Ahli K3 (Inspector)
                    </h4>
                    {(() => {
                      const activeAssignments = (detailData?.assignments || []).filter((a) =>
                        ['DITERIMA', 'MENUNGGU'].includes(a.status)
                      );
                      return activeAssignments.length ? (
                        <div className="space-y-1.5">
                          {activeAssignments.map((assignment) => (
                            <div key={assignment.id} className="text-xs text-slate-800 dark:text-slate-200 flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-slate-700/50">
                              <span className="font-bold">{assignment.full_name}</span>
                              <span className="text-[11px] px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200 font-semibold">
                                Aktif Ditugaskan
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-slate-600 dark:text-slate-400">Belum ada Inspector yang ditugaskan.</p>
                      );
                    })()}
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-700 space-y-1">
                      <div className="text-[11px] font-bold uppercase text-slate-500 mb-1">Status Alokasi per Unit Alat:</div>
                      {(detailData?.objects || []).map((object) => (
                        <p key={object.order_object_id} className="text-xs text-slate-700 dark:text-slate-300">
                          • {object.name} · {object.unit_inspector_name || 'Belum ditugaskan'} · {object.proposed_date ? formatDate(object.proposed_date) : 'Belum dijadwalkan'}
                        </p>
                      ))}
                    </div>
                  </section>
                </div>
              )}
            </div>
          )}

          {/* ======================================================== */}
          {/* TAB 3: STATUS BOOKING & WORKFLOW                         */}
          {/* ======================================================== */}
          {activeTab === 'STATUS' && (
            <div key="tab-status" className="space-y-4 animate-section-in">
              {/* Transisi Status Order */}
              {canManageStatus && nextStatuses?.length > 0 && (
                <div className="border border-slate-200 dark:border-slate-700 rounded-2xl p-4 space-y-3 bg-slate-50 dark:bg-slate-800/40">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    Perbarui Status Tahapan Booking
                  </h4>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={statusNote}
                      onChange={(e) => setStatusNote(e.target.value)}
                      placeholder="Catatan perubahan status (opsional)..."
                      className="flex-1 min-h-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                    />
                    <div className="flex flex-wrap gap-2">
                      {nextStatuses.map((st) => {
                        const isCancelBtn = st === 'DIBATALKAN';
                        const disabledByDocs = isCancelBtn && hasFinalDocs;
                        return (
                          <button
                            key={st}
                            type="button"
                            disabled={submitting || disabledByDocs}
                            title={
                              disabledByDocs
                                ? 'Tidak dapat dibatalkan karena sudah memiliki BAP Final atau LHPP disahkan.'
                                : undefined
                            }
                            onClick={() => {
                              if (isCancelBtn) {
                                openCancelDialog();
                                return;
                              }
                              handleStatusChange(st);
                            }}
                            className={`min-h-10 rounded-xl px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                              isCancelBtn
                                ? 'bg-red-700 hover:bg-red-800'
                                : 'bg-slate-800 dark:bg-slate-700 hover:bg-slate-900 dark:hover:bg-slate-600'
                            }`}
                          >
                            Ubah ke: {ORDER_STATUS_LABELS[st] || st}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  {nextStatuses.includes('DIBATALKAN') && hasFinalDocs && (
                    <p className="text-xs text-rose-700 dark:text-rose-300">
                      Booking tidak dapat dibatalkan karena sudah memiliki BAP Final atau LHPP yang telah disahkan/terbit.
                    </p>
                  )}
                </div>
              )}
              {isCancellable && !canManageStatus && (
                <div className="rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/30 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="min-w-0">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-rose-800 dark:text-rose-200">
                      Pembatalan Booking
                    </h4>
                    <p className="mt-1 text-xs text-rose-700 dark:text-rose-300">
                      {hasFinalDocs
                        ? 'Booking tidak dapat dibatalkan karena sudah memiliki BAP Final atau LHPP yang telah disahkan/terbit.'
                        : 'Batalkan Booking jika klien membatalkan pemeriksaan. Jadwal aktif dan penugasan Inspector akan ikut dibatalkan.'}
                    </p>
                  </div>
                  {!hasFinalDocs && (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={openCancelDialog}
                      className="min-h-10 shrink-0 rounded-xl bg-red-700 hover:bg-red-800 px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                    >
                      Batalkan Booking
                    </button>
                  )}
                </div>
              )}
              {!canManageStatus && (
                <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Riwayat Status Booking
                  </h4>
                  {(detailData?.history || []).length ? (
                    detailData.history.map((entry) => (
                      <p key={entry.id} className="text-xs text-slate-700 dark:text-slate-300">
                        {formatDateTime(entry.created_at)} · {entry.from_status || 'Order dibuat'} → {ORDER_STATUS_LABELS[entry.to_status] || entry.to_status}
                        {entry.note ? ` · ${entry.note}` : ''}
                      </p>
                    ))
                  ) : (
                    <p className="text-xs text-slate-600 dark:text-slate-400">Belum ada riwayat perubahan status.</p>
                  )}
                </section>
              )}

              <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">Riwayat revisi Booking</h4>
                {(detailData?.revisions || []).length ? (
                  <ol className="mt-3 space-y-3">
                    {detailData.revisions.map((revision) => (
                      <li key={revision.id} className="border-l-2 border-slate-200 pl-3 dark:border-slate-700">
                        <p className="text-sm font-bold text-slate-900 dark:text-white">Versi {revision.version} · {revision.reason}</p>
                        <p className="text-xs text-slate-500">{formatDateTime(revision.created_at)} · {revision.actor_name || 'Sistem'} · {(revision.snapshot?.units || []).length} unit tersimpan</p>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">Belum ada riwayat revisi untuk Booking ini.</p>
                )}
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800 space-y-3" aria-live="polite">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Riwayat Perubahan Jadwal
                  </h4>
                  <button
                    type="button"
                    onClick={() => {
                      if (showActivityHistory) {
                        setShowActivityHistory(false);
                        return;
                      }
                      loadActivityHistory();
                    }}
                    aria-expanded={showActivityHistory}
                    className="min-h-9 inline-flex items-center gap-1.5 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
                  >
                    <ClockCounterClockwise size={14} aria-hidden="true" />
                    <span>{showActivityHistory ? 'Sembunyikan' : 'Riwayat Jadwal'}</span>
                  </button>
                </div>

                {showActivityHistory && (
                  <>
                    {activityHistoryError && (
                      <p role="alert" className="text-xs text-rose-700 dark:text-rose-300">
                        {activityHistoryError}
                      </p>
                    )}
                    {activityHistoryLoading ? (
                      <p className="text-xs text-slate-500">Memuat riwayat…</p>
                    ) : activityHistory.length ? (
                      <ol className="space-y-3">
                        {activityHistory.map((entry) => (
                          <li key={entry.id} className="border-l-2 border-slate-200 dark:border-slate-700 pl-3">
                            <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                              {activityHistoryLabel(entry.action)} · {entry.object_name} · {entry.inspection_type_name}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {formatDateTime(entry.created_at)} · {entry.actor_name || 'Sistem'}
                              {entry.note ? ` · ${entry.note}` : ''}
                            </p>
                          </li>
                        ))}
                      </ol>
                    ) : !activityHistoryError && (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Belum ada riwayat perubahan jadwal.
                      </p>
                    )}
                  </>
                )}
              </section>
            </div>
          )}
        </div>
      )}
    </Modal>

    <Modal
      open={cancelModalOpen}
      onClose={() => {
        if (!submitting) setCancelModalOpen(false);
      }}
      title="Batalkan Booking?"
      subtitle={activeOrder ? `${formatBookingRef(activeOrder.po_number, activeOrder.order_no)} · ${activeOrder.client_name}` : undefined}
      size="sm"
      footer={
        <div className="flex w-full items-center justify-end gap-2">
          <Button
            variant="secondary"
            size="md"
            disabled={submitting}
            onClick={() => setCancelModalOpen(false)}
          >
            Batal
          </Button>
          <Button
            variant="danger"
            size="md"
            disabled={submitting || cancelReason.trim().length < 5}
            onClick={submitCancelBooking}
          >
            {submitting ? 'Membatalkan...' : 'Ya, Batalkan Booking'}
          </Button>
        </div>
      }
    >
      <form onSubmit={submitCancelBooking} className="space-y-3 text-sm">
        <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 p-3 text-xs text-rose-800 dark:text-rose-200 leading-relaxed">
          Seluruh unit, jadwal pemeriksaan, dan penugasan aktif pada Booking ini akan dibatalkan. Inspector yang sudah ditugaskan, Admin Kantor, dan Pimpinan akan menerima notifikasi pembatalan.
        </div>
        <div>
          <label
            htmlFor="cancel-booking-reason"
            className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
          >
            Alasan Pembatalan <span className="text-[#C81E1E]">*</span>
          </label>
          <textarea
            id="cancel-booking-reason"
            rows={3}
            required
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder="Contoh: Klien menunda atau membatalkan jadwal riksa uji..."
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#C81E1E]"
          />
          {cancelReason.length > 0 && cancelReason.trim().length < 5 && (
            <p role="alert" className="mt-1 text-xs text-rose-700 dark:text-rose-300">
              Alasan pembatalan wajib diisi minimal 5 karakter.
            </p>
          )}
        </div>
      </form>
    </Modal>
    </>
  );
}
