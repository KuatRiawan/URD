import { useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router';
import { FileCsv, Plus } from '@phosphor-icons/react';
import { useAuth } from '../../app/providers/AuthProvider.jsx';
import { api } from '../../lib/api/axios.js';
import { useToast } from '../../components/ui/FeedbackProvider.jsx';
import { EmptyState, ErrorBanner, LoadingState } from '../../components/feedback/StateViews.jsx';
import { PageHeader } from '../../components/ui/PageHeader.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { ALLOWED_NEXT_STATUS } from './orderConstants.js';
import { OrderFilterBar } from './components/OrderFilterBar.jsx';
import { OrderTable } from './components/OrderTable.jsx';
import { CreatePoWizardModal } from './components/CreatePoWizardModal.jsx';
import { OrderDetailModal } from './components/OrderDetailModal.jsx';
import { CsvImportModal } from './components/CsvImportModal.jsx';
import { PdfPreviewModal } from '../inspections/components/PdfPreviewModal.jsx';
import { useOrderManagement } from './hooks/useOrderManagement.js';

export function OrdersPage() {
  const { user } = useAuth();
  const toast = useToast();
  const isPimpinan = ['PIMPINAN', 'MANAGER'].includes(user?.role);
  const canCreateBooking = ['ADMIN_SISTEM', 'MARKETING'].includes(user?.role);
  const canManageSchedule = user?.role === 'ADMIN_SISTEM';
  const canManageActivitySchedule = ['ADMIN_SISTEM', 'MARKETING'].includes(user?.role);
  const canManageStatus = ['ADMIN_SISTEM', 'ADMIN_KANTOR'].includes(user?.role);
  const canManage = ['ADMIN_SISTEM', 'ADMIN_KANTOR', 'MARKETING'].includes(user?.role);

  const {
    orders,
    clients,
    categories,
    inspectors,
    loading,
    error,
    setError,
    feedback,
    setFeedback,
    q,
    setQ,
    statusFilter,
    setStatusFilter,
    loadOrders,
    createOpen,
    setCreateOpen,
    poWizardStep,
    setPoWizardStep,
    clientMode,
    setClientMode,
    clientObjects,
    clientLocations,
    clientContacts,
    createForm,
    setCreateForm,
    newUnitRow,
    setNewUnitRow,
    submitting,
    handleClientChange,
    toggleObjectSelection,
    handleAddInlineUnit,
    removeInlineUnit,
    handleWizardNext,
    handleCreateOrder,
    detailData,
    detailOpen,
    openOrderDetail,
    closeOrderDetail,
    scheduleConflicts,
    scheduleForm,
    setScheduleForm,
    selectedInspectorIds,
    setSelectedInspectorIds,
    statusNote,
    setStatusNote,
    handleSaveSchedule,
    handleAssignInspectors,
    handleStatusChange,
    checkConflicts,
    csvModalOpen,
    setCsvModalOpen,
    csvText,
    setCsvText,
    csvTargetOrderId,
    handleOpenCsvImport,
    handleImportCsv,
    pdfPreview,
    handlePreviewAssignmentPdf,
    handleClosePdfPreview,
    handleDownloadAssignmentPdf,
    handleDownloadBatchBapPdf,
    handleDownloadBastPdf,
    handleDownloadUnitPdf,
    handleUpdateOrder,
    handleAddUnitsToOrder,
    handleUploadPoAttachment,
    handleUpdateOrderUnit,
    page,
    setPage,
    limit,
    total
  } = useOrderManagement(user?.role);

  const [searchParams, setSearchParams] = useSearchParams();
  const paramOrderNo = searchParams.get('orderNo') || searchParams.get('orderId') || searchParams.get('q');
  const paramActivityId = searchParams.get('activityId') || '';
  const openedParamRef = useRef(null);
  const closedParamRef = useRef(null);

  useEffect(() => {
    const handleRefresh = () => loadOrders?.();
    window.addEventListener('urd:refresh', handleRefresh);
    return () => window.removeEventListener('urd:refresh', handleRefresh);
  }, [loadOrders]);

  useEffect(() => {
    if (feedback) {
      toast(feedback, 'success');
      setFeedback('');
    }
  }, [feedback, toast, setFeedback]);

  // Buka detail Booking dari tautan kalender atau notifikasi.
  useEffect(() => {
    if (!paramOrderNo) {
      closedParamRef.current = null;
      openedParamRef.current = null;
      return;
    }
    // Jika pengguna sudah sengaja menutup modal untuk parameter ini atau parameter ini sudah diproses, jangan buka kembali otomatis
    if (closedParamRef.current === paramOrderNo || openedParamRef.current === paramOrderNo) return;

    // Cek apakah parameter berupa UUID orderId
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(paramOrderNo);
    if (isUuid) {
      openedParamRef.current = paramOrderNo;
      openOrderDetail(paramOrderNo);
      return;
    }

    setQ(paramOrderNo);
    // Cari dari list lokal
    const matched = orders.find(
      (o) =>
        o.id === paramOrderNo ||
        o.order_no?.toLowerCase() === paramOrderNo.toLowerCase() ||
        o.po_number?.toLowerCase() === paramOrderNo.toLowerCase()
    );

    if (matched) {
      openedParamRef.current = paramOrderNo;
      openOrderDetail(matched.id);
      return;
    }

    // Jika belum ditemukan di list lokal, lakukan fetch langsung ke endpoint
    let isCurrent = true;
    openedParamRef.current = paramOrderNo;
    api
      .get('/orders', { params: { q: paramOrderNo, limit: 1 } })
      .then((res) => {
        const found = res.data?.items?.[0];
        if (isCurrent && found && closedParamRef.current !== paramOrderNo) {
          openOrderDetail(found.id);
        }
      })
      .catch(() => {});

    return () => {
      isCurrent = false;
    };
  }, [paramOrderNo, orders, openOrderDetail, setQ]);

  // Listener event global untuk membuka Booking dari notifikasi.
  useEffect(() => {
    const handleCustomOpen = (e) => {
      const targetIdOrNo = e.detail?.identifier;
      if (!targetIdOrNo) return;
      closedParamRef.current = null;
      openedParamRef.current = null;
      setQ(targetIdOrNo);

      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(targetIdOrNo);
      if (isUuid) {
        openOrderDetail(targetIdOrNo);
        return;
      }

      const local = orders.find(
        (o) =>
          o.order_no?.toLowerCase() === targetIdOrNo.toLowerCase() ||
          o.po_number?.toLowerCase() === targetIdOrNo.toLowerCase()
      );
      if (local) {
        openOrderDetail(local.id);
        return;
      }

      api
        .get('/orders', { params: { q: targetIdOrNo, limit: 1 } })
        .then((res) => {
          const found = res.data?.items?.[0];
          if (found) {
            openOrderDetail(found.id);
          }
        })
        .catch(() => {});
    };

    window.addEventListener('urd:open-order-detail', handleCustomOpen);
    return () => window.removeEventListener('urd:open-order-detail', handleCustomOpen);
  }, [orders, openOrderDetail, setQ]);

  // Realtime sinkronisasi berkala daftar order di latar belakang
  useEffect(() => {
    const interval = setInterval(() => {
      loadOrders(true);
    }, 6000);

    const handleFocus = () => loadOrders(true);
    window.addEventListener('focus', handleFocus);

    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', handleFocus);
    };
  }, [loadOrders]);

  const activeOrder = detailData?.order;
  const unitProgress = detailData?.unitProgress || activeOrder?.unitProgress || {
    totalUnits: 0,
    unscheduled: 0,
    scheduled: 0,
    inspecting: 0,
    waitingDocs: 0,
    completed: 0,
    canCompletePo: false
  };
  const nextStatuses = activeOrder ? ALLOWED_NEXT_STATUS[activeOrder.status] || [] : [];

  return (
    <div className="space-y-4">
      <PageHeader
        title={isPimpinan ? 'Pemantauan Booking & Pemeriksaan' : 'Booking & Pemeriksaan'}
        subtitle={
          total > 0
            ? `${total} Booking terdaftar`
            : 'Kelola Booking dan pantau progres riksa uji K3.'
        }
        actions={
          canManage && (
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <Button
                variant="secondary"
                size="md"
                icon={FileCsv}
                onClick={() => handleOpenCsvImport(null)}
                className="flex-1 sm:flex-initial"
              >
                Impor CSV
              </Button>
              {canCreateBooking && (
                <Button
                  variant="primary"
                  size="md"
                  icon={Plus}
                  onClick={() => {
                    setError('');
                    setCreateOpen(true);
                    setPoWizardStep(1);
                  }}
                  className="flex-1 sm:flex-initial"
                >
                  Buat Booking
                </Button>
              )}
            </div>
          )
        }
      />

      <OrderFilterBar
        q={q}
        setQ={value => { setPage(1); setQ(value); }}
        statusFilter={statusFilter}
        setStatusFilter={setStatusFilter}
      />

      {loading ? (
        <LoadingState label="Memuat daftar Booking dan pemeriksaan..." />
      ) : error && !createOpen && !detailOpen && !csvModalOpen ? (
        <ErrorBanner message={error} onRetry={loadOrders} />
      ) : orders.length === 0 ? (
        <EmptyState
          title="Belum ada Booking pemeriksaan"
          description="Booking pemeriksaan riksa uji K3 yang terdaftar akan tampil di halaman ini."
        />
      ) : (
        <OrderTable
          orders={orders}
          openOrderDetail={(id) => {
            closedParamRef.current = null;
            openedParamRef.current = null;
            openOrderDetail(id);
          }}
          handlePreviewAssignmentPdf={handlePreviewAssignmentPdf}
          handleDownloadAssignmentPdf={handleDownloadAssignmentPdf}
          handleDownloadBastPdf={handleDownloadBastPdf}
          page={page}
          limit={limit}
          total={total}
          onPageChange={setPage}
          user={user}
        />
      )}

      {/* Modal pembuatan Booking multi-unit */}
      <CreatePoWizardModal
        open={createOpen}
        onClose={() => {
          if (!submitting) {
            setError('');
            setCreateOpen(false);
          }
        }}
        poWizardStep={poWizardStep}
        setPoWizardStep={setPoWizardStep}
        createForm={createForm}
        setCreateForm={setCreateForm}
        clientMode={clientMode}
        setClientMode={setClientMode}
        clients={clients}
        clientObjects={clientObjects}
        clientLocations={clientLocations}
        clientContacts={clientContacts}
        categories={categories}
        inspectors={inspectors}
        newUnitRow={newUnitRow}
        setNewUnitRow={setNewUnitRow}
        handleClientChange={handleClientChange}
        toggleObjectSelection={toggleObjectSelection}
        handleAddInlineUnit={handleAddInlineUnit}
        removeInlineUnit={removeInlineUnit}
        handleOpenCsvImport={handleOpenCsvImport}
        handleWizardNext={handleWizardNext}
        handleCreateOrder={handleCreateOrder}
        submitting={submitting}
        error={error}
        setError={setError}
        user={user}
      />

      {/* Modal detail dan pengelolaan Booking */}
      <OrderDetailModal
        open={detailOpen}
        onClose={() => {
          closedParamRef.current = paramOrderNo || null;
          closeOrderDetail();
          if (
            searchParams.has('orderNo') ||
            searchParams.has('orderId') ||
            searchParams.has('activityId') ||
            searchParams.has('q')
          ) {
            const nextParams = new URLSearchParams(searchParams);
            nextParams.delete('orderNo');
            nextParams.delete('orderId');
            nextParams.delete('activityId');
            nextParams.delete('q');
            setSearchParams(nextParams, { replace: true });
          }
        }}
        activeOrder={activeOrder}
        detailData={detailData}
        initialActivityId={paramActivityId}
        unitProgress={unitProgress}
        nextStatuses={nextStatuses}
        canManage={canManage}
        canManageSchedule={canManageSchedule}
        canManageActivitySchedule={canManageActivitySchedule}
        canManageStatus={canManageStatus}
        canCancelOrder={['ADMIN_SISTEM', 'ADMIN_KANTOR', 'MARKETING'].includes(user?.role)}
        user={user}
        inspectors={inspectors}
        scheduleConflicts={scheduleConflicts}
        scheduleForm={scheduleForm}
        setScheduleForm={setScheduleForm}
        selectedInspectorIds={selectedInspectorIds}
        setSelectedInspectorIds={setSelectedInspectorIds}
        statusNote={statusNote}
        setStatusNote={setStatusNote}
        submitting={submitting}
        error={error}
        setError={setError}
        handleOpenCsvImport={handleOpenCsvImport}
        handleDownloadBatchBapPdf={handleDownloadBatchBapPdf}
        handlePreviewAssignmentPdf={handlePreviewAssignmentPdf}
        handleDownloadAssignmentPdf={handleDownloadAssignmentPdf}
        handleDownloadBastPdf={handleDownloadBastPdf}
        handleDownloadUnitPdf={handleDownloadUnitPdf}
        handleSaveSchedule={handleSaveSchedule}
        handleAssignInspectors={handleAssignInspectors}
        handleStatusChange={handleStatusChange}
        checkConflicts={checkConflicts}
        handleUpdateOrder={handleUpdateOrder}
        handleAddUnitsToOrder={handleAddUnitsToOrder}
        handleUploadPoAttachment={handleUploadPoAttachment}
        handleUpdateOrderUnit={handleUpdateOrderUnit}
        openOrderDetail={openOrderDetail}
        onRefreshList={() => loadOrders(true)}
        categories={categories}
        clients={clients}
      />

      {/* Modal Impor CSV Unit */}
      <CsvImportModal
        open={csvModalOpen}
        onClose={() => {
          setError('');
          setCsvModalOpen(false);
        }}
        csvTargetOrderId={csvTargetOrderId}
        csvText={csvText}
        setCsvText={setCsvText}
        handleImportCsv={handleImportCsv}
        submitting={submitting}
        error={error}
        setError={setError}
      />

      {/* Modal Pratinjau PDF Resmi (Surat Tugas) Sebelum Unduh */}
      {pdfPreview?.open && (
        <PdfPreviewModal
          open={pdfPreview.open}
          onClose={handleClosePdfPreview}
          title={pdfPreview.title}
          pdfUrl={pdfPreview.url}
          filename={pdfPreview.filename}
        />
      )}
    </div>
  );
}
