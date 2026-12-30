import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { BellRinging } from '@phosphor-icons/react';
import { useAuth } from '../../app/providers/AuthProvider.jsx';
import { useConfirm, useToast } from '../../components/ui/FeedbackProvider.jsx';
import { ErrorBanner, LoadingState } from '../../components/feedback/StateViews.jsx';
import { PageHeader } from '../../components/ui/PageHeader.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { api } from '../../lib/api/axios.js';
import { ClientDispatchSection } from './components/ClientDispatchSection.jsx';
import { ExpiringUnitsSection } from './components/ExpiringUnitsSection.jsx';
import { MissingValiditySection } from './components/MissingValiditySection.jsx';
import { CompetencyRemindersSection } from './components/CompetencyRemindersSection.jsx';
import { CalibrationRemindersSection } from './components/CalibrationRemindersSection.jsx';
import { UnitValidityModal } from './components/UnitValidityModal.jsx';

const EXPIRY_STATE_LABELS = {
  AKAN_KEDALUWARSA: 'Akan Kedaluwarsa',
  JATUH_TEMPO_PEMERIKSAAN: 'Jatuh Tempo',
  SUDAH_KEDALUWARSA: 'Kedaluwarsa',
  DATA_MASA_BERLAKU_BELUM_LENGKAP: 'Belum Ada Tanggal',
  MASIH_BERLAKU: 'Masih Berlaku'
};

const REMINDER_TABS = ['EXPIRING', 'MISSING', 'LOG', 'SKP', 'CALIBRATION', 'ALL'];

const TAB_TITLES = {
  EXPIRING: 'Jatuh Tempo Suket',
  MISSING: 'Unit Tanpa Tanggal Berlaku',
  LOG: 'Riwayat Pengiriman Klien',
  SKP: 'Masa Berlaku SKP Ahli K3',
  CALIBRATION: 'Masa Berlaku Kalibrasi Alat Uji',
  ALL: 'Semua Data Pengingat'
};

export function RemindersPage() {
  const { user } = useAuth();
  const confirm = useConfirm();
  const toast = useToast();
  const canManage = ['ADMIN_SISTEM', 'ADMIN_KANTOR', 'MARKETING'].includes(user?.role);
  const isMarketing = user?.role === 'MARKETING';
  const isPimpinan = ['PIMPINAN', 'MANAGER'].includes(user?.role);

  const [unitReminders, setUnitReminders] = useState([]);
  const [missingValidityItems, setMissingValidityItems] = useState([]);
  const [competencyItems, setCompetencyItems] = useState([]);
  const [calibrationItems, setCalibrationItems] = useState([]);
  const [channels, setChannels] = useState(null);
  const [clientLog, setClientLog] = useState([]);
  const [daysWindow, setDaysWindow] = useState(90);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = (searchParams.get('tab') || '').toUpperCase();
  const allowedTabs = isMarketing ? ['EXPIRING', 'MISSING', 'LOG', 'ALL'] : REMINDER_TABS;
  const activeTab = allowedTabs.includes(requestedTab) ? requestedTab : 'EXPIRING';

  const openTab = (tabKey) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('tab', tabKey.toLowerCase());
      return next;
    });
  };

  useEffect(() => {
    if (feedback) {
      toast(feedback, 'success');
      setFeedback('');
    }
  }, [feedback, toast]);

  const [validityModalUnit, setValidityModalUnit] = useState(null);
  const [validityForm, setValidityForm] = useState({
    nextInspectionDate: '',
    followupStatus: 'SUDAH_DIHUBUNGI',
    note: ''
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [res, chRes, logRes] = await Promise.all([
        api.get('/reminders', { params: { days: daysWindow } }),
        api.get('/reminders/client-channels').catch(() => ({ data: null })),
        api.get('/reminders/client-log', { params: { limit: 100 } }).catch(() => ({ data: null }))
      ]);
      setChannels(chRes.data || null);
      setClientLog(logRes.data?.items || []);
      setUnitReminders(res.data?.unitReminders || []);
      setMissingValidityItems(res.data?.missingValidityItems || []);
      setCompetencyItems(res.data?.competencyItems || []);
      setCalibrationItems(res.data?.calibrationItems || []);
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Gagal memuat daftar pengingat perpanjangan.'
      );
    } finally {
      setLoading(false);
    }
  }, [daysWindow]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleRunDispatch = async () => {
    setSubmitting(true);
    setError('');
    try {
      const res = await api.post('/reminders/run-dispatch');
      const count = res.data?.dispatchedCount ?? 0;
      const cr = res.data?.clientReminders;
      const clientText = cr
        ? ` Pengingat klien: ${cr.sent} terkirim, ${cr.simulated} tercatat internal, ${cr.failed} gagal, ${cr.skipped} dilewati.`
        : '';
      setFeedback(`Pengingat berhasil diproses (${count} notifikasi internal baru).${clientText}`);
      await loadData();
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Gagal memproses pengiriman pengingat.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateUnitRenewalOrder = async (objectId, objectName) => {
    const unit = unitReminders.find((u) => u.object_id === objectId);
    const details = [
      `Unit: ${objectName || unit?.object_name || '-'}`,
      unit?.serial_number ? `No. Seri: ${unit.serial_number}` : null,
      unit?.client_name ? `Klien: ${unit.client_name}` : null
    ].filter(Boolean);
    const ok = await confirm({
      title: 'Buat Booking Perpanjangan?',
      message: `${details.join('\n')}\n\nSistem akan membuat draf Booking riksa uji perpanjangan baru untuk unit ini.`,
      confirmLabel: 'Ya, Buat Booking',
      cancelLabel: 'Batal',
      tone: 'info'
    });
    if (!ok) return;

    setSubmitting(true);
    try {
      const res = await api.post(`/reminders/units/${objectId}/create-renewal-order`);
      const orderNo = res.data?.order?.po_number || res.data?.order?.order_no || '';
      setFeedback(
        `Booking perpanjangan baru${orderNo ? ` (${orderNo})` : ''} berhasil dibuat untuk unit ${objectName}.`
      );
      await loadData();
    } catch (err) {
      toast(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Gagal membuat Booking perpanjangan unit.',
        'error'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveUnitValidity = async (e) => {
    e.preventDefault();
    if (!validityModalUnit?.object_id) return;
    setSubmitting(true);
    setError('');
    try {
      await api.patch(`/reminders/units/${validityModalUnit.object_id}/validity`, validityForm);
      setFeedback(
        `Tanggal masa berlaku & tindak lanjut unit ${validityModalUnit.object_name} berhasil diperbarui.`
      );
      setValidityModalUnit(null);
      await loadData();
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Gagal memperbarui masa berlaku unit.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  // Hanya tampilkan unit yang benar-benar memiliki tanggal masa berlaku di tab Jatuh Tempo
  const datedUnits = useMemo(
    () =>
      unitReminders.filter(
        (u) =>
          Boolean(u.effective_valid_until) &&
          u.has_dated_validity !== false &&
          u.expiryState !== 'DATA_MASA_BERLAKU_BELUM_LENGKAP'
      ),
    [unitReminders]
  );

  return (
    <div className="space-y-4">
      <PageHeader
        title={isPimpinan ? 'Masa Berlaku Suket' : 'Pengingat Suket Klien'}
        subtitle={`${TAB_TITLES[activeTab] || 'Jatuh Tempo Suket'} · Jendela ${daysWindow} hari`}
        actions={
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <select
              aria-label="Jendela Hari Pengingat"
              value={daysWindow}
              onChange={(e) => setDaysWindow(Number(e.target.value))}
              className="h-11 sm:h-9.5 flex-1 sm:flex-initial rounded-[10px] border border-black/[0.08] dark:border-white/[0.10] bg-white dark:bg-[#1C1F2B] px-3 text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-slate-400"
            >
              <option value={30}>30 Hari</option>
              <option value={60}>60 Hari</option>
              <option value={90}>90 Hari</option>
              <option value={180}>180 Hari</option>
              <option value={365}>1 Tahun</option>
            </select>
            {canManage && (
              <Button
                type="button"
                variant="primary"
                size="md"
                disabled={submitting}
                loading={submitting}
                icon={BellRinging}
                onClick={handleRunDispatch}
                className="flex-1 sm:flex-initial whitespace-nowrap"
              >
                Kirim Pengingat
              </Button>
            )}
          </div>
        }
      />

      {loading ? (
        <LoadingState label="Memuat data pengingat masa berlaku Suket K3..." />
      ) : error ? (
        <ErrorBanner message={error} onRetry={loadData} />
      ) : (
        <div className="space-y-5">
          {(activeTab === 'ALL' || activeTab === 'EXPIRING') && (
            <ExpiringUnitsSection
              datedUnits={datedUnits}
              missingCount={missingValidityItems.length}
              onOpenMissingTab={() => openTab('MISSING')}
              expiryStateLabels={EXPIRY_STATE_LABELS}
              canManage={canManage}
              submitting={submitting}
              onOpenValidityModal={(item) => {
                setValidityModalUnit(item);
                setValidityForm({
                  nextInspectionDate: item.effective_valid_until
                    ? String(item.effective_valid_until).slice(0, 10)
                    : '',
                  followupStatus: item.followup_status || 'SUDAH_DIHUBUNGI',
                  note: item.last_followup_note || ''
                });
              }}
              onCreateRenewalOrder={handleCreateUnitRenewalOrder}
            />
          )}

          {(activeTab === 'ALL' || activeTab === 'LOG') && (
            <ClientDispatchSection channels={channels} clientLog={clientLog} />
          )}

          {(activeTab === 'ALL' || activeTab === 'MISSING') && (
            <MissingValiditySection
              missingValidityItems={missingValidityItems}
              canManage={canManage}
              onOpenValidityModal={(u) => {
                setValidityModalUnit(u);
                setValidityForm({
                  nextInspectionDate: '',
                  followupStatus: 'BELUM_DITINDAKLANJUTI',
                  note: ''
                });
              }}
            />
          )}

          {!isMarketing && (activeTab === 'ALL' || activeTab === 'SKP') && (
            <CompetencyRemindersSection competencyItems={competencyItems} />
          )}

          {!isMarketing && (activeTab === 'ALL' || activeTab === 'CALIBRATION') && (
            <CalibrationRemindersSection
              calibrationItems={calibrationItems}
              isSuperAdmin={user?.role === 'ADMIN_SISTEM'}
            />
          )}
        </div>
      )}

      <UnitValidityModal
        validityModalUnit={validityModalUnit}
        onClose={() => setValidityModalUnit(null)}
        handleSaveUnitValidity={handleSaveUnitValidity}
        validityForm={validityForm}
        setValidityForm={setValidityForm}
        submitting={submitting}
      />
    </div>
  );
}
