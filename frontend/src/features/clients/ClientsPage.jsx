import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { Plus } from '@phosphor-icons/react';
import { useAuth } from '../../app/providers/AuthProvider.jsx';
import { useToast, useConfirm } from '../../components/ui/FeedbackProvider.jsx';
import {
  EmptyState,
  ErrorState,
  LoadingState
} from '../../components/feedback/StateViews.jsx';
import { PageHeader } from '../../components/ui/PageHeader.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { api } from '../../lib/api/axios.js';
import { extractErrorMessage } from '../../lib/utils/format.js';
import { ClientFilterBar } from './components/ClientFilterBar.jsx';
import { ClientTable } from './components/ClientTable.jsx';
import { ClientFormModal } from './components/ClientFormModal.jsx';
import { ClientDetailModal } from './components/ClientDetailModal.jsx';

export function ClientsPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const { clientId: targetClient } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const urlQuery = searchParams.get('q') || '';
  const canManagePortal = ['ADMIN_SISTEM', 'ADMIN_KANTOR'].includes(user?.role);
  const canViewPortal = canManagePortal || ['PIMPINAN', 'MANAGER'].includes(user?.role);
  const canEdit = ['ADMIN_SISTEM', 'ADMIN_KANTOR', 'MARKETING'].includes(user?.role);

  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState(urlQuery);

  useEffect(() => {
    setQ(urlQuery);
    setPage(1);
  }, [urlQuery]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    npwp: '',
    industry: '',
    address: '',
    email: '',
    phone: '',
    internalNotes: '',
    isActive: true
  });
  const [formErr, setFormErr] = useState('');
  const [saving, setSaving] = useState(false);

  const [detailData, setDetailData] = useState(null);
  const [portalTokens, setPortalTokens] = useState([]);
  const [locForm, setLocForm] = useState({
    name: '',
    address: '',
    provinceId: '',
    regencyId: ''
  });
  const [picForm, setPicForm] = useState({ name: '', position: '', phone: '', email: '' });
  const [busyAction, setBusyAction] = useState('');
  const [portalUrl, setPortalUrl] = useState('');
  const [portalCopied, setPortalCopied] = useState(false);
  const [portalLoading, setPortalLoading] = useState(false);

  const loadClients = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const res = await api.get('/clients', { params: { page, limit: 15, q } });
      setItems(res.data?.items || []);
      setTotal(res.data?.total || 0);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page, q]);

  useEffect(() => {
    loadClients();
  }, [loadClients]);

  const openCreate = () => {
    setEditing(null);
    setFormData({
      name: '',
      npwp: '',
      industry: '',
      address: '',
      email: '',
      phone: '',
      internalNotes: '',
      isActive: true
    });
    setFormErr('');
    setFormOpen(true);
  };

  const openEdit = (client) => {
    setEditing(client);
    setFormData({
      name: client.name || '',
      npwp: client.npwp || '',
      industry: client.industry || '',
      address: client.address || '',
      email: client.email || '',
      phone: client.phone || '',
      internalNotes: client.internal_notes || '',
      isActive: client.is_active
    });
    setFormErr('');
    setFormOpen(true);
  };

  const handleSaveClient = async (e) => {
    e.preventDefault();
    setFormErr('');
    if (!formData.name.trim()) {
      setFormErr('Nama perusahaan klien wajib diisi.');
      return;
    }
    try {
      setSaving(true);
      if (editing) {
        await api.patch(`/clients/${editing.id}`, formData);
        toast('Data klien berhasil diperbarui.', 'success');
        if (detailData?.client?.id === editing.id) {
          openDetail(editing.id);
        }
      } else {
        await api.post('/clients', formData);
        toast('Perusahaan klien baru berhasil ditambahkan.', 'success');
      }
      setFormOpen(false);
      loadClients();
    } catch (err) {
      setFormErr(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const openDetail = useCallback(async (clientId, signal) => {
    try {
      setPortalUrl('');
      setPortalCopied(false);
      const [{ data }, tokenRes] = await Promise.all([
        api.get(`/clients/${clientId}`, { signal }),
        canViewPortal ? api.get(`/portal/tokens/client/${clientId}`, { signal }).catch(() => null) : null
      ]);
      if (signal?.aborted) return;
      setDetailData(data);
      setPortalTokens(tokenRes?.data?.items || []);
      if (canViewPortal && !tokenRes) toast('Tautan portal belum dapat dimuat.', 'error');
    } catch (err) {
      if (!signal?.aborted) toast(extractErrorMessage(err), 'error');
    }
  }, [canViewPortal, toast]);

  useEffect(() => {
    if (!targetClient) return;
    const controller = new AbortController();
    openDetail(targetClient, controller.signal);
    return () => {
      controller.abort();
      setDetailData(null);
    };
  }, [targetClient, openDetail]);

  const handleGeneratePortalToken = async () => {
    if (!detailData?.client?.id || portalLoading) return;
    setPortalLoading(true);
    try {
      const res = await api.post('/portal/tokens', {
        clientId: detailData.client.id,
        label: `Akses Portal - ${detailData.client.name}`,
        expiresInDays: 90
      });
      const fullUrl = `${window.location.origin}${res.data.portalUrl}`;
      setPortalUrl(fullUrl);
      toast('Tautan portal klien berhasil dibuat.', 'success');
      openDetail(detailData.client.id);
    } catch (err) {
      toast(extractErrorMessage(err), 'error');
    } finally {
      setPortalLoading(false);
    }
  };

  const handleCopyPortalUrl = async () => {
    if (!portalUrl) return;
    try {
      await navigator.clipboard.writeText(portalUrl);
      setPortalCopied(true);
      setTimeout(() => setPortalCopied(false), 2500);
    } catch {
      toast('Gagal menyalin tautan. Salin manual dari kolom tautan.', 'error');
    }
  };

  const handleAddLocation = async (e) => {
    e.preventDefault();
    if (!detailData || busyAction) return;
    if (!locForm.name.trim() || locForm.name.trim().length < 3) {
      toast('Alamat atau nama lokasi minimal 3 karakter.', 'error');
      return;
    }
    if (!locForm.provinceId || !locForm.regencyId) {
      toast('Pilih Provinsi dan Kota/Kabupaten terlebih dahulu.', 'error');
      return;
    }
    setBusyAction('add-location');
    try {
      await api.post(`/clients/${detailData.client.id}/locations`, {
        ...locForm,
        address: locForm.name.trim()
      });
      setLocForm({ name: '', address: '', provinceId: '', regencyId: '' });
      toast('Lokasi pemeriksaan berhasil ditambahkan.', 'success');
      openDetail(detailData.client.id);
      loadClients();
    } catch (err) {
      toast(extractErrorMessage(err), 'error');
    } finally {
      setBusyAction('');
    }
  };

  const handleAddContact = async (e) => {
    e.preventDefault();
    if (!detailData || !picForm.name.trim() || busyAction) return;
    setBusyAction('add-contact');
    try {
      await api.post(`/clients/${detailData.client.id}/contacts`, picForm);
      setPicForm({ name: '', position: '', phone: '', email: '' });
      toast('Kontak PIC berhasil ditambahkan.', 'success');
      openDetail(detailData.client.id);
    } catch (err) {
      toast(extractErrorMessage(err), 'error');
    } finally {
      setBusyAction('');
    }
  };

  const handleUpdateContact = async (contactId, form) => {
    if (!detailData?.client?.id || !contactId || busyAction) return;
    setBusyAction(`update-contact-${contactId}`);
    try {
      await api.patch(`/clients/${detailData.client.id}/contacts/${contactId}`, form);
      toast('Kontak PIC berhasil diperbarui.', 'success');
      openDetail(detailData.client.id);
    } catch (err) {
      toast(extractErrorMessage(err), 'error');
    } finally {
      setBusyAction('');
    }
  };

  const handleDeleteContact = async (contactId) => {
    if (!detailData?.client?.id || !contactId || busyAction) return;
    const ok = await confirm({
      title: 'Nonaktifkan Kontak PIC',
      message: 'Kontak PIC ini akan dinonaktifkan dari daftar aktif klien. Lanjutkan?',
      confirmLabel: 'Ya, Nonaktifkan',
      tone: 'danger'
    });
    if (!ok) return;
    setBusyAction(`delete-contact-${contactId}`);
    try {
      await api.delete(`/clients/${detailData.client.id}/contacts/${contactId}`);
      toast('Kontak PIC berhasil dinonaktifkan.', 'success');
      openDetail(detailData.client.id);
    } catch (err) {
      toast(extractErrorMessage(err), 'error');
    } finally {
      setBusyAction('');
    }
  };

  const handleSetPrimaryContact = async (contactId) => {
    if (!detailData?.client?.id || !contactId || busyAction) return;
    setBusyAction(`primary-contact-${contactId}`);
    try {
      await api.patch(`/clients/${detailData.client.id}/contacts/${contactId}`, { isPrimary: true });
      toast('PIC Utama berhasil diperbarui.', 'success');
      openDetail(detailData.client.id);
    } catch (err) {
      toast(extractErrorMessage(err), 'error');
    } finally {
      setBusyAction('');
    }
  };

  const handleSetReminderRecipientContact = async (contactId) => {
    if (!detailData?.client?.id || !contactId || busyAction) return;
    setBusyAction(`reminder-contact-${contactId}`);
    try {
      await api.patch(`/clients/${detailData.client.id}/contacts/${contactId}`, { isReminderRecipient: true });
      toast('Penerima pengingat K3 berhasil diperbarui.', 'success');
      openDetail(detailData.client.id);
    } catch (err) {
      toast(extractErrorMessage(err), 'error');
    } finally {
      setBusyAction('');
    }
  };

  const handleCreateRenewalOrder = async (objectId, objectName) => {
    if (!detailData?.client?.id || !objectId || busyAction) return;
    const unit = (detailData.objects || []).find((item) => item.id === objectId);
    const details = [
      `Unit: ${objectName || unit?.name || '-'}`,
      unit?.serial_number ? `No. Seri: ${unit.serial_number}` : null,
      detailData.client.name ? `Klien: ${detailData.client.name}` : null
    ].filter(Boolean);
    const ok = await confirm({
      title: 'Buat Booking Perpanjangan?',
      message: `${details.join('\n')}\n\nSistem akan membuat draf Booking riksa uji perpanjangan baru untuk unit ini.`,
      confirmLabel: 'Ya, Buat Booking',
      cancelLabel: 'Batal',
      tone: 'info'
    });
    if (!ok) return;

    setBusyAction(`renewal-${objectId}`);
    try {
      const res = await api.post(`/reminders/units/${objectId}/create-renewal-order`);
      const order = res.data?.order || res.data;
      toast(`Draf Booking perpanjangan berhasil dibuat: ${order.po_number || order.order_no || ''}`, 'success');
      setDetailData(null);
      navigate('/app/orders');
    } catch (err) {
      toast(extractErrorMessage(err), 'error');
    } finally {
      setBusyAction('');
    }
  };

  const isPimpinan = ['PIMPINAN', 'MANAGER'].includes(user?.role);

  return (
    <div className="space-y-4">
      <PageHeader
        title={isPimpinan ? 'Pemantauan Portofolio Klien' : 'Data Klien & PIC'}
        subtitle={
          total > 0
            ? `${total} perusahaan terdaftar · Direktori klien, lokasi pemeriksaan, dan kontak PIC.`
            : 'Direktori perusahaan klien, lokasi pemeriksaan, dan kontak PIC.'
        }
        actions={
          canEdit && (
            <Button
              type="button"
              variant="primary"
              size="md"
              icon={Plus}
              onClick={openCreate}
              className="w-full sm:w-auto"
            >
              Tambah Klien
            </Button>
          )
        }
      />

      <ClientFilterBar
        q={q}
        onSearchChange={(val) => {
          setPage(1);
          setQ(val);
          setSearchParams(
            (prev) => {
              const next = new URLSearchParams(prev);
              if (val) next.set('q', val);
              else next.delete('q');
              return next;
            },
            { replace: true }
          );
        }}
      />

      {loading ? (
        <LoadingState message="Memuat daftar klien..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadClients} />
      ) : !items.length ? (
        <EmptyState
          title="Belum Ada Data Klien"
          description="Tambahkan data perusahaan klien untuk mulai mengelola lokasi, kontak PIC, dan objek uji K3."
        />
      ) : (
        <ClientTable
          items={items}
          total={total}
          page={page}
          onPageChange={setPage}
          canEdit={canEdit}
          onOpenDetail={openDetail}
          onOpenEdit={openEdit}
        />
      )}

      <ClientFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        editing={editing}
        formData={formData}
        setFormData={setFormData}
        formErr={formErr}
        saving={saving}
        onSave={handleSaveClient}
      />

      <ClientDetailModal
        detailData={detailData}
        portalTokens={portalTokens}
        canViewPortal={canViewPortal}
        canManagePortal={canManagePortal}
        onClose={() => {
          setDetailData(null);
          if (targetClient) navigate('/app/clients', { replace: true });
        }}
        canEdit={canEdit}
        onOpenEdit={openEdit}
        busyAction={busyAction}
        portalUrl={portalUrl}
        portalCopied={portalCopied}
        portalLoading={portalLoading}
        onGeneratePortalToken={handleGeneratePortalToken}
        onCopyPortalUrl={handleCopyPortalUrl}
        locForm={locForm}
        setLocForm={setLocForm}
        onAddLocation={handleAddLocation}
        picForm={picForm}
        setPicForm={setPicForm}
        onAddContact={handleAddContact}
        onUpdateContact={handleUpdateContact}
        onDeleteContact={handleDeleteContact}
        onSetPrimaryContact={handleSetPrimaryContact}
        onSetReminderRecipientContact={handleSetReminderRecipientContact}
        onCreateRenewalOrder={handleCreateRenewalOrder}
      />
    </div>
  );
}
