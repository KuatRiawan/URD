import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Plus, UploadSimple } from '@phosphor-icons/react';
import { useAuth } from '../../app/providers/AuthProvider.jsx';
import {
  EmptyState,
  ErrorState,
  LoadingState
} from '../../components/feedback/StateViews.jsx';
import { PageHeader } from '../../components/ui/PageHeader.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { useConfirm, useToast } from '../../components/ui/FeedbackProvider.jsx';
import { api } from '../../lib/api/axios.js';
import { extractErrorMessage } from '../../lib/utils/format.js';
import { compressImage } from '../../lib/utils/image.js';
import { ObjectFilterBar } from './components/ObjectFilterBar.jsx';
import { ObjectTable } from './components/ObjectTable.jsx';
import { CreateObjectModal } from './components/CreateObjectModal.jsx';
import { ObjectDetailModal } from './components/ObjectDetailModal.jsx';
import { ObjectCsvModal } from './components/ObjectCsvModal.jsx';

export function ObjectsPage() {
  const navigate = useNavigate();
  const { objectId } = useParams();
  const confirm = useConfirm();
  const toast = useToast();
  const { user } = useAuth();
  const canEdit = ['ADMIN_SISTEM', 'ADMIN_KANTOR', 'MARKETING'].includes(user?.role);

  const [categories, setCategories] = useState([]);
  const [clients, setClients] = useState([]);
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [clientId, setClientId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [formData, setFormData] = useState({
    clientId: '',
    categoryId: 1,
    equipmentTypeId: '',
    equipmentSubtypeId: '',
    inspectionTypeCode: 'BERKALA',
    name: '',
    brand: '',
    model: '',
    serialNumber: '',
    manufactureYear: '',
    capacity: '',
    installLocation: '',
    previousPermitNo: '',
    attributes: {}
  });
  const [formErr, setFormErr] = useState('');
  const [saving, setSaving] = useState(false);

  const [csvOpen, setCsvOpen] = useState(false);
  const [csvImporting, setCsvImporting] = useState(false);
  const [csvClientId, setCsvClientId] = useState('');
  const [csvText, setCsvText] = useState(
    'kategori,nama,merek,tipe,nomor_seri,tahun,kapasitas,lokasi\nPAA,Overhead Crane 5T,Demag,ZKKE-5T,DMG-2024-101,2024,5 Ton,Workshop A'
  );
  const [csvFeedback, setCsvFeedback] = useState('');

  const [detailData, setDetailData] = useState(null);
  const [uploadingFile, setUploadingFile] = useState(false);

  const loadObjects = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const [catRes, objRes, cliRes] = await Promise.all([
        api.get('/objects/categories'),
        api.get('/objects', {
          params: { page, limit: 15, q, categoryId: categoryId || undefined, clientId: clientId || undefined }
        }),
        api.get('/clients', { params: { limit: 100 } })
      ]);
      setCategories(catRes.data?.categories || []);
      setItems(objRes.data?.items || []);
      setTotal(objRes.data?.total || 0);
      setClients(cliRes.data?.items || []);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page, q, categoryId, clientId]);

  useEffect(() => {
    loadObjects();
  }, [loadObjects]);

  const selectedCatMeta = categories.find((c) => Number(c.id) === Number(formData.categoryId));

  const handleSaveObject = async (e) => {
    e.preventDefault();
    setFormErr('');
    if (!formData.clientId || !formData.name.trim() || !formData.serialNumber.trim()) {
      const msg = 'Klien, nama alat/objek, dan nomor seri wajib diisi.';
      setFormErr(msg);
      toast(msg, 'error');
      return;
    }
    try {
      setSaving(true);
      await api.post('/objects', {
        ...formData,
        categoryId: Number(formData.categoryId),
        manufactureYear: formData.manufactureYear ? Number(formData.manufactureYear) : null
      });
      toast(`Unit alat ${formData.name} berhasil didaftarkan.`, 'success');
      setFormOpen(false);
      loadObjects();
    } catch (err) {
      const msg = extractErrorMessage(err);
      setFormErr(msg);
      toast(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCsvImport = async (e) => {
    e.preventDefault();
    if (csvImporting) return;
    setCsvFeedback('');
    if (!csvClientId) {
      const msg = 'Pilih perusahaan klien terlebih dahulu.';
      setCsvFeedback(msg);
      toast(msg, 'error');
      return;
    }
    setCsvImporting(true);
    try {
      const res = await api.post('/objects/import-csv', {
        clientId: csvClientId,
        csvText
      });
      const msg = `Berhasil mengimpor ${res.data.imported} objek uji K3.`;
      setCsvFeedback(msg);
      toast(msg, 'success');
      setCsvOpen(false);
      loadObjects();
    } catch (err) {
      const msg = extractErrorMessage(err);
      setCsvFeedback(msg);
      toast(msg, 'error');
    } finally {
      setCsvImporting(false);
    }
  };

  const openDetail = useCallback(async (id, signal) => {
    try {
      const { data } = await api.get(`/objects/${id}`, { signal });
      if (!signal?.aborted) setDetailData(data);
    } catch (err) {
      if (!signal?.aborted) toast(extractErrorMessage(err), 'error');
    }
  }, [toast]);

  useEffect(() => {
    if (!objectId) return;
    const controller = new AbortController();
    openDetail(objectId, controller.signal);
    return () => {
      controller.abort();
      setDetailData(null);
    };
  }, [objectId, openDetail]);

  const handleUploadAttachment = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !detailData?.object?.id) return;
    try {
      setUploadingFile(true);
      const preparedFile = await compressImage(file);
      const fd = new FormData();
      fd.append('file', preparedFile);
      await api.post(`/objects/${detailData.object.id}/attachments`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      openDetail(detailData.object.id);
    } catch (err) {
      toast(extractErrorMessage(err), 'error');
    } finally {
      setUploadingFile(false);
      e.target.value = '';
    }
  };

  const handleCreateRenewalOrder = async (objectId, objectName) => {
    if (!objectId) return;
    const unit =
      detailData?.object?.id === objectId
        ? detailData.object
        : items.find((item) => item.id === objectId);
    const details = [
      `Unit: ${objectName || unit?.name || '-'}`,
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

    try {
      setLoading(true);
      const res = await api.post(`/reminders/units/${objectId}/create-renewal-order`);
      const order = res.data?.order || res.data;
      const orderNo = order?.po_number || order?.order_no || '';
      toast(
        `Draf Booking perpanjangan berhasil dibuat${orderNo ? `: ${orderNo}` : ''}.`,
        'success'
      );
      setDetailData(null);
      navigate('/app/orders');
    } catch (err) {
      toast(extractErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  const isPimpinan = ['PIMPINAN', 'MANAGER'].includes(user?.role);

  return (
    <div className="space-y-4">
      <PageHeader
        title={isPimpinan ? 'Basis Data Objek Uji K3' : 'Basis Objek Uji K3'}
        subtitle={
          total > 0
            ? `${total} unit alat terdaftar · Registri pesawat, alat, dan instalasi riksa uji K3.`
            : 'Registri alat, pesawat, dan instalasi riksa uji K3.'
        }
        actions={
          canEdit && (
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <Button
                type="button"
                variant="secondary"
                size="md"
                icon={UploadSimple}
                onClick={() => setCsvOpen(true)}
                className="flex-1 sm:flex-initial"
              >
                Impor CSV
              </Button>
              <Button
                type="button"
                variant="primary"
                size="md"
                icon={Plus}
                onClick={() => {
                  setFormData({
                    clientId: clients[0]?.id || '',
                    categoryId: categories[0]?.id || 1,
                    equipmentTypeId: '',
                    equipmentSubtypeId: '',
                    inspectionTypeCode: 'BERKALA',
                    name: '',
                    brand: '',
                    model: '',
                    serialNumber: '',
                    manufactureYear: '',
                    capacity: '',
                    installLocation: '',
                    previousPermitNo: '',
                    attributes: {}
                  });
                  setFormErr('');
                  setFormOpen(true);
                }}
                className="flex-1 sm:flex-initial"
              >
                Tambah Objek Uji
              </Button>
            </div>
          )
        }
      />

      <ObjectFilterBar
        q={q}
        setQ={setQ}
        categoryId={categoryId}
        setCategoryId={setCategoryId}
        clientId={clientId}
        setClientId={setClientId}
        categories={categories}
        clients={clients}
        onResetPage={() => setPage(1)}
      />

      {loading ? (
        <LoadingState message="Memuat daftar objek uji K3..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadObjects} />
      ) : !items.length ? (
        <EmptyState
          title="Belum Ada Objek Uji K3"
          description="Tambahkan objek uji secara manual atau gunakan fitur Impor CSV."
        />
      ) : (
        <ObjectTable
          items={items}
          page={page}
          total={total}
          setPage={setPage}
          openDetail={openDetail}
          canCreateRenewal={canEdit}
          onCreateRenewal={handleCreateRenewalOrder}
        />
      )}

      <CreateObjectModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        handleSaveObject={handleSaveObject}
        formData={formData}
        setFormData={setFormData}
        formErr={formErr}
        saving={saving}
        clients={clients}
        categories={categories}
        selectedCatMeta={selectedCatMeta}
      />

      <ObjectCsvModal
        open={csvOpen}
        onClose={() => setCsvOpen(false)}
        handleCsvImport={handleCsvImport}
        csvClientId={csvClientId}
        setCsvClientId={setCsvClientId}
        csvText={csvText}
        setCsvText={setCsvText}
        csvFeedback={csvFeedback}
        clients={clients}
        importing={csvImporting}
      />

      <ObjectDetailModal
        detailData={detailData}
        onClose={() => {
          setDetailData(null);
          if (objectId) navigate('/app/objects', { replace: true });
        }}
        canEdit={canEdit}
        uploadingFile={uploadingFile}
        handleUploadAttachment={handleUploadAttachment}
        onCreateRenewal={handleCreateRenewalOrder}
      />
    </div>
  );
}
