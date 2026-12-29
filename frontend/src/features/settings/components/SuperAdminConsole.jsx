import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { api } from '../../../lib/api/axios.js';
import { useToast } from '../../../components/ui/FeedbackProvider.jsx';
import { CompanyProfileSection } from './CompanyProfileSection.jsx';
import { ChecklistBuilderSection } from './ChecklistBuilderSection.jsx';
import { EquipmentMasterSection } from './EquipmentMasterSection.jsx';
import { DocumentNumberingSection } from './DocumentNumberingSection.jsx';
import { GatewaysSection } from './GatewaysSection.jsx';
import { ReminderTemplatesSection } from './ReminderTemplatesSection.jsx';
import { DatabaseBackupsSection } from './DatabaseBackupsSection.jsx';
import { SystemInfoSection } from './SystemInfoSection.jsx';
import { LhppTemplatesSection } from './LhppTemplatesSection.jsx';

const TAB_ALIAS_MAP = {
  company: 'company_profile',
  company_profile: 'company_profile',
  checklists: 'checklists',
  equipment: 'equipment_master',
  equipment_master: 'equipment_master',
  numbering: 'numbering',
  lhpp_templates: 'lhpp_templates',
  lhpp: 'lhpp_templates',
  gateways: 'gateways',
  reminders: 'reminders',
  backups: 'backups',
  system: 'system_info',
  system_info: 'system_info'
};

export function SuperAdminConsole() {
  const toast = useToast();
  const [searchParams] = useSearchParams();
  const rawTabParam = (searchParams.get('subtab') || searchParams.get('tab') || 'company_profile').toLowerCase();
  const activeSubTab = TAB_ALIAS_MAP[rawTabParam] || 'company_profile';

  const [systemOverview, setSystemOverview] = useState(null);
  const [checklistsData, setChecklistsData] = useState(null);
  const [_selectedCategory, setSelectedCategory] = useState(null);
  const [backups, setBackups] = useState([]);
  const [calibrationTools, setCalibrationTools] = useState([]);
  const [_loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState(null);
  const onEquipmentError = useCallback(message => setFeedback({ type: 'error', message }), []);

  useEffect(() => {
    if (feedback) {
      toast(feedback.message, feedback.type === 'error' ? 'error' : 'success');
      setFeedback(null);
    }
  }, [feedback, toast]);
  const [savingKey, setSavingKey] = useState(null);
  const [testingConnection, setTestingConnection] = useState(null);
  const [verifyingBackupId, setVerifyingBackupId] = useState(null);

  // Form Standar Template Dokumen Resmi
  const [docTemplatesForm, setDocTemplatesForm] = useState({
    surat_tugas: {
      code: 'ST',
      name: 'Surat Tugas Pemeriksaan & Pengujian (Ahli K3)',
      legal_basis: 'UU No. 1 Tahun 1970 & Permenaker RI No. Per.04/MEN/1995 tentang Perusahaan Jasa K3',
      signatory_title: 'Direktur Operasional PJK3',
      footer_note: 'Dokumen resmi PT Upaya Riksa Daya - Wajib dibawa saat pelaksanaan riksa uji lapangan.'
    },
    bap: {
      code: 'BAP',
      name: 'Berita Acara Pemeriksaan & Pengujian Teknis (BAP)',
      legal_basis: 'UU No. 1 Tahun 1970 & Peraturan Menteri Ketenagakerjaan RI sesuai Bidang Objek K3',
      signatory_title: 'Ahli K3 Spesialis & Perwakilan Klien',
      footer_note: 'Ditandatangani secara sah oleh Ahli K3 pemegang SKP Kemnaker RI dan perwakilan perusahaan pemilik alat.'
    },
    lhpp: {
      code: 'LHPP',
      name: 'Laporan Hasil Pemeriksaan dan Pengujian (LHPP)',
      legal_basis: 'Standar Teknis Pemeriksaan dan Pengujian K3 Kemnaker RI & SNI Terkait',
      signatory_title: 'Penanggung Jawab Teknis PJK3 & Ahli K3',
      footer_note: 'Laporan teknis ini merupakan dasar pengajuan Surat Keterangan (Suket) K3 ke Dinas Tenaga Kerja Provinsi.'
    },
    suket: {
      code: 'SUKET',
      name: 'Pengantar & Registri Surat Keterangan (Suket) K3 Disnaker',
      legal_basis: 'Kewenangan Pengawasan Ketenagakerjaan Dinas Tenaga Kerja & Transmigrasi Provinsi',
      signatory_title: 'Kepala Dinas Tenaga Kerja / Pejabat Berwenang',
      footer_note: 'Masa berlaku dievaluasi otomatis untuk pengingat perpanjangan berkala H-60, H-30, H-14, dan H-7.'
    },
    bast: {
      code: 'BAST',
      name: 'Berita Acara Serah Terima Dokumen (BAST)',
      legal_basis: 'Standar Operasional Prosedur Distribusi Dokumen Resmi PT Upaya Riksa Daya',
      signatory_title: 'Admin Kantor PJK3 & Penerima Dokumen Klien',
      footer_note: 'Bukti sah penyerahan dokumen asli LHPP, BAP, dan Surat Keterangan K3 kepada pelanggan.'
    }
  });

  // Form Profil Perusahaan
  const [companyForm, setCompanyForm] = useState({
    company_name: 'PT UPAYA RIKSA DAYA',
    legal_name: 'PT Upaya Riksa Daya',
    brand_name: 'URD',
    tagline: 'Perusahaan Jasa Keselamatan dan Kesehatan Kerja (PJK3)',
    address: 'Jl. Pondasi No. 50B RT. 003 RW. 002, Kel. Kayu Putih, Kec. Pulo Gadung, Jakarta Timur 13210',
    phone: '(021) 489 1409',
    email: 'urd@upayariksadaya.com',
    website: 'https://upayariksadaya.com',
    pjk3_license_no: 'KEP.5/123/AS.01.03/I/2024',
    director_name: 'Ir. Direktur URD, M.T.'
  });

  // Form Standar Penomoran
  const [savedNumbering, setSavedNumbering] = useState(null);
  const [numberingForm, setNumberingForm] = useState({
    order_prefix: 'PO-URD/{YEAR}/{MONTH}/{COUNTER}',
    assignment_prefix: 'ST-URD/{YEAR}/{ROMAN_MONTH}/{COUNTER}',
    bap_prefix: 'BAP/URD/{ROMAN_MONTH}/{YEAR}/{COUNTER}',
    lhpp_prefix: '{COUNTER}/INSP-{BIDANG_CODE}/PJK3-URD/{ROMAN_MONTH}/{YEAR}',
    suket_prefix: '566/{COUNTER}/DTKT/{YEAR}',
    bast_prefix: 'BAST-URD/{YEAR}/{MONTH}/{COUNTER}'
  });

  // Form WhatsApp Gateway & Email SMTP
  const [waForm, setWaForm] = useState({
    provider: 'OPENWA',
    api_url: '',
    api_key: '',
    sender_number: '',
    phone_number_id: '',
    graph_version: 'v22.0'
  });

  const [waNotifForm, setWaNotifForm] = useState({
    enabled: false,
    events: {
      assignment: true,
      order: true,
      lhpp_review: true,
      lhpp_revision: true,
      lhpp_approved: true,
      issues: true
    }
  });

  const [smtpForm, setSmtpForm] = useState({
    host: 'smtp.gmail.com',
    port: 587,
    secure: false,
    user: 'notifikasi@upayariksadaya.com',
    pass: '',
    from: 'URD Operasional <notifikasi@upayariksadaya.com>'
  });

  // Form Template Reminder
  const [reminderForm, setReminderForm] = useState({
    h30_subject: 'Pemberitahuan Pengingat Riksa Uji K3 (H-30) - PT Upaya Riksa Daya',
    h30_message: 'Yth. Pimpinan / Bagian K3 {COMPANY_NAME},\n\nKami menginformasikan bahwa masa berlaku Suket K3 untuk unit {OBJECT_NAME} (No. Seri: {SERIAL_NUMBER}) akan berakhir pada {VALID_UNTIL} (30 hari lagi).\n\nUntuk menjamin keselamatan kerja dan kepatuhan terhadap regulasi ketenagakerjaan, mohon segera menjadwalkan pemeriksaan dan pengujian berkala bersama tim ahli K3 kami.\n\nTerima kasih,\nPT Upaya Riksa Daya',
    h14_subject: 'PERINGATAN PENTING: Masa Berlaku Suket K3 Berakhir dalam 14 Hari (H-14)',
    h14_message: 'PENTING: Yth. Bagian K3 {COMPANY_NAME},\n\nMasa berlaku Suket K3 unit {OBJECT_NAME} (No. Seri: {SERIAL_NUMBER}) tersisa 14 hari lagi s/d {VALID_UNTIL}.\n\nSilakan konfirmasi jadwal riksa uji perpanjangan agar operasional tidak terhenti.\n\nPT Upaya Riksa Daya',
    h7_subject: 'PERINGATAN MENDESAK: Masa Berlaku Suket K3 Berakhir dalam 7 Hari (H-7)',
    h7_message: 'MENDESAK: Yth. Bagian K3 {COMPANY_NAME},\n\nMasa berlaku Suket K3 unit {OBJECT_NAME} (No. Seri: {SERIAL_NUMBER}) akan berakhir dalam 7 HARI ({VALID_UNTIL}).\n\nHubungi tim marketing kami segera untuk penerbitan SPK/PO perpanjangan.\n\nPT Upaya Riksa Daya'
  });

  const [creatingBackup, setCreatingBackup] = useState(false);

  const fetchOverview = async () => {
    try {
      setLoading(true);
      const [ovRes, ckRes, bkRes] = await Promise.all([
        api.get('/system-settings'),
        api.get('/system-settings/checklists'),
        api.get('/system-settings/backups')
      ]);

      setSystemOverview(ovRes.data);
      const s = ovRes.data?.settings || {};

      if (s.company_profile?.value) {
        setCompanyForm((prev) => ({ ...prev, ...s.company_profile.value }));
      }
      if (s.auto_numbering?.value) {
        setNumberingForm(s.auto_numbering.value);
        setSavedNumbering(s.auto_numbering.value);
      }
      if (s.document_templates?.value) {
        setDocTemplatesForm((prev) => ({ ...prev, ...s.document_templates.value }));
      }
      if (s.calibration_tools?.value?.items) {
        setCalibrationTools(s.calibration_tools.value.items);
      }
      if (s.whatsapp_gateway?.value) {
        const rawProv = String(s.whatsapp_gateway.value.provider || 'FONNTE').trim().toUpperCase();
        setWaForm((prev) => ({
          ...prev,
          ...s.whatsapp_gateway.value,
          provider: rawProv,
          graph_version: s.whatsapp_gateway.value.graph_version || 'v22.0'
        }));
      }
      if (s.whatsapp_notifications?.value) {
        const val = s.whatsapp_notifications.value;
        setWaNotifForm((prev) => ({
          enabled: Boolean(val.enabled),
          events: { ...prev.events, ...(val.events || {}) }
        }));
      }
      if (s.smtp_configuration?.value) {
        setSmtpForm((prev) => ({ ...prev, ...s.smtp_configuration.value }));
      }
      if (s.reminder_templates?.value) {
        setReminderForm((prev) => ({ ...prev, ...s.reminder_templates.value }));
      }

      setChecklistsData(ckRes.data);
      if (ckRes.data?.categories?.length > 0) {
        setSelectedCategory((prev) => {
          if (!prev) return ckRes.data.categories[0];
          return ckRes.data.categories.find((c) => c.id === prev.id) || ckRes.data.categories[0];
        });
      }
      setBackups(bkRes.data?.items || []);
    } catch {
      // Abaikan jika ada galat sementara
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOverview();
  }, []);

  const handleSaveCompanyProfile = async (e) => {
    e.preventDefault();
    try {
      setSavingKey('company');
      const key = 'company_profile';
      await api.put(`/system-settings/keys/${key}`, { value: companyForm });
      setFeedback({
        type: 'success',
        message: 'Profil resmi perusahaan berhasil disimpan. Data ini otomatis diterapkan pada seluruh lembar kop dan pengesahan dokumen.'
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.response?.data?.error?.message || err.response?.data?.message || 'Gagal menyimpan profil perusahaan.'
      });
    } finally {
      setSavingKey(null);
    }
  };

  const handleSaveNumbering = async (e) => {
    e.preventDefault();
    try {
      setSavingKey('numbering');
      const key = 'auto_numbering';
      // Preserve unrelated legacy prefixes when only one document pattern is edited.
      const changes = Object.fromEntries(Object.entries(numberingForm)
        .filter(([field, value]) => savedNumbering?.[field] !== value));
      if (!Object.keys(changes).length) {
        setFeedback({ type: 'success', message: 'Format nomor tidak berubah.' });
        return;
      }
      const { data } = await api.put(`/system-settings/keys/${key}`, { value: changes });
      setNumberingForm(data.setting.value);
      setSavedNumbering(data.setting.value);
      setFeedback({ type: 'success', message: 'Format standar penomoran dokumen berhasil diperbarui.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.response?.data?.error?.message || err.response?.data?.message || 'Gagal menyimpan format penomoran.'
      });
    } finally {
      setSavingKey(null);
    }
  };

  const handleSaveDocTemplates = async (e) => {
    e.preventDefault();
    try {
      setSavingKey('doc_templates');
      const key = 'document_templates';
      await api.put(`/system-settings/keys/${key}`, { value: docTemplatesForm });
      setFeedback({
        type: 'success',
        message: 'Standar template & klausul dasar hukum dokumen resmi PJK3 berhasil diperbarui.'
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.response?.data?.error?.message || err.response?.data?.message || 'Gagal menyimpan standar template dokumen.'
      });
    } finally {
      setSavingKey(null);
    }
  };

  const handleSaveGateway = async (event, channel) => {
    event.preventDefault();
    const isWhatsApp = channel === 'whatsapp';
    const key = isWhatsApp ? 'whatsapp_gateway' : 'smtp_configuration';
    const form = isWhatsApp ? waForm : smtpForm;
    const setForm = isWhatsApp ? setWaForm : setSmtpForm;
    const label = isWhatsApp ? 'WhatsApp' : 'SMTP';
    try {
      setSavingKey(channel);
      const response = await api.put(`/system-settings/keys/${key}`, { value: form });
      if (response.data?.setting?.value) {
        setForm((prev) => ({ ...prev, ...response.data.setting.value }));
      }
      setFeedback({ type: 'success', message: `Konfigurasi ${label} tersimpan.` });
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error.response?.data?.error?.message || error.response?.data?.message || `Gagal menyimpan konfigurasi ${label}.`
      });
    } finally {
      setSavingKey(null);
    }
  };

  const handleSaveWaNotifications = async (event) => {
    event.preventDefault();
    try {
      const key = 'whatsapp_notifications';
      setSavingKey(key);
      await api.put(`/system-settings/keys/${key}`, { value: waNotifForm });
      setFeedback({
        type: 'success',
        message: waNotifForm.enabled
          ? 'Notifikasi WhatsApp operasional diaktifkan dan pengaturan tersimpan.'
          : 'Notifikasi WhatsApp operasional dinonaktifkan dan pengaturan tersimpan.'
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error.response?.data?.error?.message || error.response?.data?.message || 'Gagal menyimpan pengaturan notifikasi WhatsApp.'
      });
    } finally {
      setSavingKey(null);
    }
  };

  const handleSaveReminderTemplates = async (e) => {
    e.preventDefault();
    try {
      setSavingKey('reminders');
      const key = 'reminder_templates';
      await api.put(`/system-settings/keys/${key}`, { value: reminderForm });
      setFeedback({
        type: 'success',
        message: 'Template naskah pengingat berkala H-30, H-14, dan H-7 berhasil disimpan.'
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.response?.data?.error?.message || err.response?.data?.message || 'Gagal menyimpan template pengingat.'
      });
    } finally {
      setSavingKey(null);
    }
  };

  const handleTestEmail = async (recipient) => {
    try {
      setTestingConnection(recipient ? 'email-send' : 'email');
      const res = await api.post('/system-settings/test-email', {
        config: smtpForm,
        ...(recipient ? { recipient } : {})
      });
      setFeedback({
        type: res.data.success ? 'success' : 'error',
        message: res.data.message || 'Uji koneksi SMTP email berhasil terhubung.'
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.response?.data?.error?.message || err.response?.data?.message || (recipient ? 'Gagal mengirim email uji.' : 'Uji koneksi SMTP gagal terhubung.')
      });
    } finally {
      setTestingConnection(null);
    }
  };

  const handleTestWhatsApp = async () => {
    try {
      setTestingConnection('whatsapp');
      const res = await api.post('/system-settings/test-whatsapp', { config: waForm });
      setFeedback({
        type: res.data.success ? 'success' : 'error',
        message: res.data.message || 'Uji koneksi WhatsApp gateway berhasil.'
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.response?.data?.error?.message || err.response?.data?.message || 'Uji koneksi WhatsApp gateway gagal.'
      });
    } finally {
      setTestingConnection(null);
    }
  };

  const handleCreateBackup = async () => {
    try {
      setCreatingBackup(true);
      const res = await api.post('/system-settings/backups');
      setFeedback({
        type: 'success',
        message: res.data?.message || `Cadangan ${res.data?.backup?.filename || 'basis data'} berhasil dibuat.`
      });
      const bkRes = await api.get('/system-settings/backups');
      setBackups(bkRes.data?.items || []);
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.response?.data?.error?.message || err.response?.data?.message || 'Cadangan gagal dibuat.'
      });
    } finally {
      setCreatingBackup(false);
    }
  };

  const handleVerifyBackup = async (backup) => {
    try {
      setVerifyingBackupId(backup.id);
      const res = await api.post(`/system-settings/backups/${backup.id}/verify`);
      const isOk = Boolean(res.data?.verified);
      setFeedback({
        type: isOk ? 'success' : 'error',
        message:
          res.data?.message ||
          (isOk
            ? `Integritas arsip ${backup.filename} terverifikasi valid.`
            : `Integritas arsip ${backup.filename} gagal diverifikasi.`)
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.response?.data?.error?.message || err.response?.data?.message || 'Keutuhan cadangan gagal diverifikasi.'
      });
    } finally {
      setVerifyingBackupId(null);
    }
  };

  const handleDownloadBackup = async (backup) => {
    try {
      const res = await api.get(`/system-settings/backups/${backup.id}/download`, {
        responseType: 'blob'
      });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/sql' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', backup.filename || 'urd_backup.sql');
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => window.URL.revokeObjectURL(url), 10000);
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.response?.data?.error?.message || 'Cadangan gagal diunduh.'
      });
    }
  };

  return (
    <div className="space-y-6">


      {/* 1. Profil Lembaga PJK3 */}
      {activeSubTab === 'company_profile' && (
        <CompanyProfileSection
          companyForm={companyForm}
          setCompanyForm={setCompanyForm}
          handleSaveCompanyProfile={handleSaveCompanyProfile}
          savingKey={savingKey}
        />
      )}

      {/* 2. Dynamic Checklist Builder (Per Nama Alat) */}
      {activeSubTab === 'checklists' && (
        <ChecklistBuilderSection />
      )}

      {/* 3. Master Data Alat & Kalibrasi */}
      {activeSubTab === 'equipment_master' && (
        <EquipmentMasterSection
          categories={checklistsData?.categories || []}
          calibrationTools={calibrationTools}
          onRefreshData={fetchOverview}
          onFeedback={(msg) => setFeedback({ type: 'success', message: msg })}
          onError={onEquipmentError}
        />
      )}

      {/* 4. Engine Template Dokumen LHPP (Multi-Domain) */}
      {activeSubTab === 'lhpp_templates' && (
        <LhppTemplatesSection />
      )}

      {/* 5. Format Nomor Surat Otomatis & Template Dokumen Resmi */}
      {activeSubTab === 'numbering' && (
        <DocumentNumberingSection
          numberingForm={numberingForm}
          setNumberingForm={setNumberingForm}
          handleSaveNumbering={handleSaveNumbering}
          docTemplatesForm={docTemplatesForm}
          setDocTemplatesForm={setDocTemplatesForm}
          handleSaveDocTemplates={handleSaveDocTemplates}
          savingKey={savingKey}
        />
      )}

      {/* 5. WhatsApp & Email Gateway */}
      {activeSubTab === 'gateways' && (
        <GatewaysSection
          waForm={waForm}
          setWaForm={setWaForm}
          smtpForm={smtpForm}
          setSmtpForm={setSmtpForm}
          handleSaveGateway={handleSaveGateway}
          waNotifForm={waNotifForm}
          setWaNotifForm={setWaNotifForm}
          handleSaveWaNotifications={handleSaveWaNotifications}
          savingKey={savingKey}
          handleTestWhatsApp={handleTestWhatsApp}
          handleTestEmail={handleTestEmail}
          testingConnection={testingConnection}
        />
      )}

      {/* 6. Template Naskah Pengingat */}
      {activeSubTab === 'reminders' && (
        <ReminderTemplatesSection
          reminderForm={reminderForm}
          setReminderForm={setReminderForm}
          handleSaveReminderTemplates={handleSaveReminderTemplates}
          savingKey={savingKey}
        />
      )}

      {/* 7. Pencadangan Database & Recovery */}
      {activeSubTab === 'backups' && (
        <DatabaseBackupsSection
          backups={backups}
          creatingBackup={creatingBackup}
          handleCreateBackup={handleCreateBackup}
          handleDownloadBackup={handleDownloadBackup}
          handleVerifyBackup={handleVerifyBackup}
          verifyingId={verifyingBackupId}
        />
      )}

      {/* 8. Informasi Integritas Sistem & Lingkungan */}
      {activeSubTab === 'system_info' && (
        <SystemInfoSection systemOverview={systemOverview} />
      )}
    </div>
  );
}
