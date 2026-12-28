import { responseFilename } from '../../../lib/utils/document-filename.js';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { api } from '../../../lib/api/axios.js';
import { ORDER_STATUS_LABELS } from '../../../lib/utils/format.js';
import { INSPECTION_TYPE_OPTIONS } from '../orderConstants.js';

export function useOrderManagement(role, { onOrderCreated } = {}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlStatus = searchParams.get('status') || '';

  const [orders, setOrders] = useState([]);
  const [clients, setClients] = useState([]);
  const [categories, setCategories] = useState([]);
  const [inspectors, setInspectors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState(urlStatus);
  const [page, setPage] = useState(1);
  const [limit] = useState(15);
  const [total, setTotal] = useState(0);
  const [pdfPreview, setPdfPreview] = useState({
    open: false,
    url: null,
    title: '',
    filename: '',
    loading: false
  });

  // Sinkronisasi statusFilter bila URL searchParams berubah (navigasi submenu sidebar / back-forward browser)
  useEffect(() => {
    setStatusFilter(urlStatus);
    setPage(1);
  }, [urlStatus]);

  const handleSetStatusFilter = useCallback(
    (nextStatus) => {
      setStatusFilter(nextStatus || '');
      setPage(1);
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (nextStatus) {
            next.set('status', nextStatus);
          } else {
            next.delete('status');
          }
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  // State Modal Buat PO Wizard
  const [createOpen, setCreateOpen] = useState(false);
  const [poWizardStep, setPoWizardStep] = useState(1);
  const [clientMode, setClientMode] = useState('EXISTING');
  const clientRequest = useRef(0);
  const [clientLocations, setClientLocations] = useState([]);
  const [clientContacts, setClientContacts] = useState([]);
  const [clientObjects, setClientObjects] = useState([]);
  const [createForm, setCreateForm] = useState({
    bookingDocumentType: 'PO_SP',
    poNumber: '',
    poDate: new Date().toISOString().slice(0, 10),
    clientId: '',
    newClientName: '',
    newClientIndustry: '',
    newClientAddress: '',
    locationName: '',
    locationAddress: '',
    locationCity: '',
    locationProvinceId: '',
    locationRegencyId: '',
    contactName: '',
    contactPosition: 'PIC K3 / HSE',
    contactPhone: '',
    contactEmail: '',
    inspectionTypeCode: 'BERKALA',
    requestedDate: new Date().toISOString().slice(0, 10),
    notes: '',
    objectIds: [],
    units: [],
  });
  const [newUnitRow, setNewUnitRow] = useState({
    categoryId: 1,
    name: '',
    manufacturer: '',
    serialNumber: '',
    capacity: '',
    installLocation: '',
    quantity: 1,
    attributes: {}
  });
  const [submitting, setSubmitting] = useState(false);

  // State Modal Detail & Pengelolaan PO
  const [detailData, setDetailData] = useState(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [scheduleForm, setScheduleForm] = useState({
    startAt: '',
    endAt: '',
    notes: '',
    reason: ''
  });
  const [selectedInspectorIds, setSelectedInspectorIds] = useState([]);
  const [statusNote, setStatusNote] = useState('');

  // State Modal Impor CSV Unit
  const [csvModalOpen, setCsvModalOpen] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [csvTargetOrderId, setCsvTargetOrderId] = useState(null);

  // State Peringatan Konflik Jadwal
  const [scheduleConflicts, setScheduleConflicts] = useState([]);

  const orderRequest = useRef(0);
  const detailRequest = useRef(0);
  const loadOrders = useCallback(async (isSilent = false) => {
    const request = ++orderRequest.current;
    if (!isSilent) {
      setLoading(true);
      setError('');
    }
    try {
      const [ordersRes, clientsRes, inspectorsRes, catsRes] = await Promise.all([
        api.get('/orders', {
          params: { q: q || undefined, status: statusFilter || undefined, page, limit }
        }),
        api.get('/clients', { params: { limit: 100 } }).catch(() => ({ data: { items: [] } })),
        api.get('/inspectors').catch(() => ({ data: { items: [] } })),
        api.get('/objects/categories').catch(() => ({ data: { categories: [] } }))
      ]);
      if (request !== orderRequest.current) return;
      setOrders(ordersRes.data?.items || []);
      setTotal(ordersRes.data?.total || 0);
      setClients(clientsRes.data?.items || []);
      setInspectors(inspectorsRes.data?.items || []);
      setCategories(catsRes.data?.categories || []);
    } catch (err) {
      if (request !== orderRequest.current) return;
      setError(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Gagal memuat daftar Booking pemeriksaan.'
      );
    } finally {
      if (request === orderRequest.current) {
        setLoading(false);
      }
    }
  }, [q, statusFilter, page, limit]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const handleClientChange = async (clientId) => {
    setCreateForm((prev) => ({
      ...prev,
      clientId,
      objectIds: [],
      locationId: '',
      locationName: '',
      locationAddress: '',
      locationCity: '',
      locationProvinceId: '',
      locationRegencyId: '',
      contactId: '',
      contactName: '',
      contactPhone: '',
      contactEmail: ''
    }));
    const request = ++clientRequest.current;
    setClientLocations([]);
    setClientContacts([]);
    setClientObjects([]);
    if (!clientId) return;

    const [profile, history] = await Promise.allSettled([
      api.get(`/clients/${clientId}`),
      api.get(`/clients/${clientId}/equipment-history`)
    ]);
    if (request !== clientRequest.current) return;
    if (profile.status === 'fulfilled') {
      setClientLocations(profile.value.data.locations || []);
      setClientContacts(profile.value.data.contacts || []);
    } else {
      setError('Lokasi dan PIC belum dimuat. Pilih kembali klien untuk mencoba lagi.');
    }
    if (history.status === 'fulfilled') {
      setClientObjects(history.value.data.items || []);
    } else if (profile.status === 'fulfilled') {
      setClientObjects((profile.value.data.objects || []).filter(obj => obj.is_active !== false));
    }
  };

  const toggleObjectSelection = (objId) => {
    setCreateForm((prev) => {
      const exists = prev.objectIds.includes(objId);
      return {
        ...prev,
        objectIds: exists
          ? prev.objectIds.filter((id) => id !== objId)
          : [...prev.objectIds, objId]
      };
    });
  };

  const handleAddInlineUnit = () => {
    if (!newUnitRow.name?.trim()) {
      setError('Nama jenis alat wajib diisi saat menambah unit baru di Booking.');
      return;
    }
    const resolvedSerial =
      newUnitRow.serialNumber?.trim() || `SN-PO-${Date.now().toString().slice(-6)}`;
    setError('');
    setCreateForm((prev) => ({
      ...prev,
      units: [
        ...prev.units,
        {
          categoryId: Number(newUnitRow.categoryId || categories[0]?.id || 1),
          name: newUnitRow.name.trim(),
          manufacturer: newUnitRow.manufacturer?.trim() || '',
          serialNumber: resolvedSerial,
          capacity: newUnitRow.capacity?.trim() || '',
          installLocation: newUnitRow.installLocation?.trim() || '',
          quantity: Math.max(1, Number(newUnitRow.quantity || 1)),
          attributes: newUnitRow.attributes || {}
        }
      ]
    }));
    setNewUnitRow({
      categoryId: newUnitRow.categoryId || categories[0]?.id || 1,
      name: '',
      manufacturer: '',
      serialNumber: '',
      capacity: '',
      installLocation: newUnitRow.installLocation || '',
      quantity: 1,
      attributes: {}
    });
  };

  const removeInlineUnit = (idx) => {
    setCreateForm((prev) => ({
      ...prev,
      units: prev.units.filter((_, i) => i !== idx)
    }));
  };

  const handleWizardNext = () => {
    setError('');
    if (poWizardStep === 1) {
      if (!createForm.poDate) {
        setError('Tanggal dokumen wajib diisi.');
        return;
      }
      if (!createForm.bookingDocumentType ||
          (createForm.bookingDocumentType !== 'NON_PO' && !createForm.poNumber?.trim())) {
        setError('Pilih sumber Booking dan isi nomor PO/SPK jika menggunakan dokumen.');
        return;
      }
      if (!['PERTAMA', 'BERKALA', 'KHUSUS'].includes(createForm.inspectionTypeCode)) {
        setError('Jenis pemeriksaan wajib dipilih.');
        return;
      }
      setPoWizardStep(2);
      return;
    }
    if (poWizardStep === 2) {
      const hasClient =
        (clientMode === 'EXISTING' && Boolean(createForm.clientId)) ||
        (clientMode === 'NEW' && Boolean(createForm.newClientName?.trim()));
      if (!hasClient) {
        setError('Pilih perusahaan klien terdaftar atau ketik nama perusahaan klien baru.');
        return;
      }
      const { locationId, locationName, locationAddress, locationProvinceId, locationRegencyId } = createForm;
      const hasNewLocationInput =
        !locationId &&
        Boolean(locationName?.trim() || locationAddress?.trim() || locationProvinceId || locationRegencyId);
      if (
        hasNewLocationInput &&
        (role === 'MARKETING' || locationProvinceId || locationRegencyId) &&
        (!locationAddress?.trim() || !locationProvinceId || !locationRegencyId)
      ) {
        setError('Lengkapi alamat, provinsi, dan kota atau kabupaten lokasi baru.');
        return;
      }
      setPoWizardStep(3);
      return;
    }
    if (poWizardStep === 3) {
      if (newUnitRow.name?.trim()) {
        handleAddInlineUnit();
      }
      const totalUnits =
        createForm.objectIds.length +
        createForm.units.length +
        (newUnitRow.name?.trim() ? 1 : 0);
      if (totalUnits === 0) {
        setError(
          'Daftarkan minimal 1 unit alat K3 (pilih dari unit terdaftar, tambahkan unit baru, atau impor CSV).'
        );
        return;
      }
      setPoWizardStep(4);
      return;
    }
  };

  const handleCreateOrder = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    const pendingUnits = [...createForm.units];
    if (newUnitRow.name?.trim()) {
      pendingUnits.push({
        categoryId: Number(newUnitRow.categoryId || categories[0]?.id || 1),
        name: newUnitRow.name.trim(),
        manufacturer: newUnitRow.manufacturer?.trim() || '',
        serialNumber:
          newUnitRow.serialNumber?.trim() || `SN-PO-${Date.now().toString().slice(-6)}`,
        capacity: newUnitRow.capacity?.trim() || '',
        installLocation:
          newUnitRow.installLocation?.trim() ||
          createForm.locationName?.trim() ||
          createForm.locationAddress?.trim() ||
          '',
        quantity: Math.max(1, Number(newUnitRow.quantity || 1)),
        attributes: newUnitRow.attributes || {}
      });
    }
    const hasClient =
      (clientMode === 'EXISTING' && Boolean(createForm.clientId)) ||
      (clientMode === 'NEW' && Boolean(createForm.newClientName?.trim()));
    if (!hasClient || (createForm.objectIds.length === 0 && pendingUnits.length === 0)) {
      setError(
        'Pilih klien (atau isi Nama Perusahaan Klien baru) dan daftarkan minimal 1 unit alat K3 pada Booking.'
      );
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const locationId = clientMode === 'EXISTING' ? createForm.locationId || null : null;
      const contactId = clientMode === 'EXISTING' ? createForm.contactId || null : null;
      const { data } = await api.post('/orders', {
        locationId,
        contactId,
        bookingDocumentType: createForm.bookingDocumentType,
        poNumber: createForm.poNumber?.trim() || null,
        poDate: createForm.poDate || null,
        inspectionTypeCode: createForm.inspectionTypeCode,
        clientId: clientMode === 'EXISTING' ? createForm.clientId || null : null,
        newClient:
          clientMode === 'NEW'
            ? {
                name: createForm.newClientName.trim(),
                industry: createForm.newClientIndustry?.trim() || '',
                address: createForm.newClientAddress?.trim() || '',
                phone: createForm.contactPhone?.trim() || '',
                email: createForm.contactEmail?.trim() || ''
              }
            : null,
        newLocation:
          !locationId && (createForm.locationName?.trim() || createForm.locationAddress?.trim())
            ? {
                name: (createForm.locationName?.trim() || createForm.locationAddress?.trim() || 'Lokasi Utama Pabrik / Site').slice(0, 160),
                address: createForm.locationAddress?.trim() || '',
                provinceId: createForm.locationProvinceId || '',
                regencyId: createForm.locationRegencyId || ''
              }
            : null,
        newContact:
          !contactId && (createForm.contactName?.trim() || createForm.contactPhone?.trim() || createForm.contactEmail?.trim())
            ? {
                name: createForm.contactName?.trim() || 'PIC K3 / Operasional',
                position: createForm.contactPosition?.trim() || 'PIC K3 / HSE',
                phone: createForm.contactPhone?.trim() || '',
                email: createForm.contactEmail?.trim() || ''
              }
            : null,
        serviceType:
          INSPECTION_TYPE_OPTIONS.find(({ value }) => value === createForm.inspectionTypeCode)?.serviceType ||
          'PEMERIKSAAN_BERKALA',
        requestedDate: createForm.requestedDate,
        notes: createForm.notes?.trim() || null,
        objectIds: createForm.objectIds,
        units: pendingUnits,
      });
      setCreateOpen(false);
      setClientMode('EXISTING');
      handleClientChange('');
      setPoWizardStep(1);
      setCreateForm({
        bookingDocumentType: 'PO_SP',
        poNumber: '',
        poDate: new Date().toISOString().slice(0, 10),
        clientId: '',
        newClientName: '',
        newClientIndustry: '',
        newClientAddress: '',
        locationName: '',
        locationAddress: '',
        locationCity: '',
        locationProvinceId: '',
        locationRegencyId: '',
        contactName: '',
        contactPosition: 'PIC K3 / HSE',
        contactPhone: '',
        contactEmail: '',
        inspectionTypeCode: 'BERKALA',
        requestedDate: new Date().toISOString().slice(0, 10),
        notes: '',
        objectIds: [],
        units: [],
      });
      setNewUnitRow({
        categoryId: 1,
        name: '',
        manufacturer: '',
        serialNumber: '',
        capacity: '',
        installLocation: '',
        quantity: 1,
        attributes: {}
      });
      if (onOrderCreated) {
        onOrderCreated(data?.order);
        return data?.order;
      }
      if (data?.order?.id) await openOrderDetail(data.order.id);
      setFeedback('Booking tersimpan. Lanjut atur jadwal dan tugaskan Inspector.');
      loadOrders();
      return data?.order;
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Gagal membuat Booking pemeriksaan.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const openOrderDetail = useCallback(async (orderId) => {
    const reqId = ++detailRequest.current;
    setError('');
    setFeedback('');
    setScheduleConflicts([]);
    try {
      const res = await api.get(`/orders/${orderId}`);
      if (reqId !== detailRequest.current) return;
      setDetailData(res.data);
      const sched = res.data.schedule;
      setScheduleForm({
        startAt: sched?.start_at
          ? new Date(sched.start_at).toISOString().slice(0, 16)
          : '',
        endAt: sched?.end_at
          ? new Date(sched.end_at).toISOString().slice(0, 16)
          : '',
        notes: sched?.notes || '',
        reason: ''
      });
      setSelectedInspectorIds(
        (res.data.assignments || [])
          .filter((a) => ['DITERIMA', 'MENUNGGU'].includes(a.status))
          .map((a) => a.inspector_id)
      );
      setDetailOpen(true);
    } catch (err) {
      if (reqId !== detailRequest.current) return;
      setError(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Gagal memuat detail Booking.'
      );
    }
  }, []);

  const closeOrderDetail = useCallback(() => {
    detailRequest.current += 1;
    setDetailOpen(false);
    setDetailData(null);
    setError('');
    setScheduleConflicts([]);
  }, []);

  const checkConflicts = async (inspectorIds, startAt, endAt, orderId) => {
    if (!inspectorIds?.length || !startAt || !endAt) {
      setScheduleConflicts([]);
      return;
    }
    try {
      const results = await Promise.all(
        inspectorIds.map((inspectorId) =>
          api.get('/schedules/conflicts', {
            params: { inspectorId, startAt, endAt, excludeOrderId: orderId }
          })
        )
      );
      setScheduleConflicts(results.flatMap((res) => res.data?.conflicts || []));
    } catch {
      setScheduleConflicts([]);
    }
  };

  const handleSaveSchedule = async (e) => {
    e.preventDefault();
    if (!detailData?.order?.id) return;
    setSubmitting(true);
    setError('');
    try {
      await api.post(`/orders/${detailData.order.id}/schedule`, scheduleForm);
      setFeedback('Jadwal pelaksanaan riksa uji berhasil diperbarui.');
      await openOrderDetail(detailData.order.id);
      loadOrders();
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Gagal menyimpan jadwal pemeriksaan.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleAssignInspectors = async (e) => {
    e.preventDefault();
    if (!detailData?.order?.id) return;
    setSubmitting(true);
    setError('');
    try {
      await api.post(`/orders/${detailData.order.id}/assignments`, {
        inspectorIds: selectedInspectorIds
      });
      setFeedback('Penugasan Inspector berhasil diperbarui.');
      await openOrderDetail(detailData.order.id);
      loadOrders();
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Gagal memperbarui penugasan Inspector.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (nextStatus) => {
    if (!detailData?.order?.id) return;
    setSubmitting(true);
    setError('');
    try {
      await api.patch(`/orders/${detailData.order.id}/status`, {
        status: nextStatus,
        note: statusNote || null
      });
      setStatusNote('');
      setFeedback(`Status Booking berhasil diubah menjadi ${ORDER_STATUS_LABELS[nextStatus] || nextStatus}.`);
      await openOrderDetail(detailData.order.id);
      loadOrders();
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Gagal mengubah status Booking.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenCsvImport = (orderId = null) => {
    setError('');
    setCsvTargetOrderId(orderId);
    setCsvText(
      'KODE_KATEGORI,NAMA_UNIT,MEREK,MODEL,NOMOR_SERI,TAHUN,KAPASITAS,LOKASI_PASANG,CATATAN\nPAA,Overhead Crane 10T,Demag,ZKKE-10T,SN-CR-9921,2024,10 Ton,Workshop Bay 1,Unit workshop utara\nPTP,Mesin Genset Silent,Cummins,C500D5,SN-GN-8842,2023,500 kVA,Power House,Standby power'
    );
    setCsvModalOpen(true);
  };

  const handleImportCsv = async (e) => {
    e?.preventDefault?.();
    if (!csvText.trim()) return;

    if (csvTargetOrderId) {
      setSubmitting(true);
      setError('');
      try {
        const res = await api.post(`/orders/${csvTargetOrderId}/import-units-csv`, { csvText });
        setCsvModalOpen(false);
        setFeedback(`Berhasil mengimpor ${res.data?.importedCount || 0} unit alat ke Booking.`);
        await openOrderDetail(csvTargetOrderId);
        loadOrders();
      } catch (err) {
        const errPayload = err.response?.data?.error;
        const detailText = Array.isArray(errPayload?.details) && errPayload.details.length
          ? ` (${errPayload.details.map((d) => `Baris ${d.row}: ${d.message}`).join('; ')})`
          : '';
        setError(
          `${errPayload?.message || err.response?.data?.message || 'Gagal mengimpor unit CSV ke Booking.'}${detailText}`
        );
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) {
      setError('Format CSV tidak valid. Harus ada header dan minimal 1 baris data.');
      return;
    }
    const catMap = {};
    for (const c of categories) {
      catMap[c.code.toUpperCase()] = c.id;
      catMap[c.name.toUpperCase()] = c.id;
    }
    const parsedUnits = [];
    const rowErrors = [];
    for (let i = 1; i < lines.length; i += 1) {
      const row = lines[i].split(',').map((s) => s.trim().replace(/^"|"$/g, ''));
      const [catCode, name, brand, model, serialNo, year, capacity, installLocation, unitNotes] = row;
      const categoryId = catMap[(catCode || '').toUpperCase()];
      if (!categoryId) {
        rowErrors.push(`Baris ${i + 1}: Kode kategori "${catCode || '-'}" tidak valid`);
        continue;
      }
      if (!name || !serialNo) {
        rowErrors.push(`Baris ${i + 1}: Nama unit dan nomor seri wajib diisi`);
        continue;
      }
      const parsedYear = year ? Number(year) : null;
      if (year && (!Number.isInteger(parsedYear) || parsedYear < 1900 || parsedYear > 2100)) {
        rowErrors.push(`Baris ${i + 1}: Tahun pembuatan "${year}" tidak valid`);
        continue;
      }
      parsedUnits.push({
        categoryId,
        name,
        brand: brand || '',
        manufacturer: brand || '',
        model: model || '',
        serialNumber: serialNo,
        manufactureYear: parsedYear,
        capacity: capacity || '',
        installLocation: installLocation || '',
        unitNotes: unitNotes || '',
        quantity: 1,
        attributes: {}
      });
    }
    if (rowErrors.length > 0) {
      setError(`Terdapat baris CSV tidak valid: ${rowErrors.join('; ')}`);
      return;
    }
    if (parsedUnits.length === 0) {
      setError('Tidak ada baris unit alat valid yang ditemukan di teks CSV.');
      return;
    }
    setError('');
    setCreateForm((prev) => ({
      ...prev,
      units: [...prev.units, ...parsedUnits]
    }));
    setCsvModalOpen(false);
    if (!createOpen) {
      setCreateOpen(true);
      setPoWizardStep(1);
    }
    setFeedback(`Berhasil mengimpor ${parsedUnits.length} unit alat K3 dari CSV ke formulir Booking.`);
  };

  const handleUpdateOrder = async (orderId, updateData) => {
    setSubmitting(true);
    setError('');
    try {
      const res = await api.patch(`/orders/${orderId}`, updateData);
      setFeedback('Data Booking berhasil diperbarui.');
      await openOrderDetail(orderId);
      loadOrders();
      return res.data;
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Gagal memperbarui data Booking.'
      );
      throw err;
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddUnitsToOrder = async (orderId, units) => {
    setSubmitting(true);
    setError('');
    try {
      const res = await api.post(`/orders/${orderId}/units`, { units });
      setFeedback(`Berhasil menambahkan ${res.data?.addedObjectIds?.length || units.length} unit ke Booking.`);
      await openOrderDetail(orderId);
      loadOrders();
      return res.data;
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Gagal menambahkan unit ke Booking.'
      );
      throw err;
    } finally {
      setSubmitting(false);
    }
  };

  const handleUploadPoAttachment = async (orderId, file, caption) => {
    setSubmitting(true);
    setError('');
    try {
      const formData = new FormData();
      formData.append('file', file);
      if (caption) formData.append('caption', caption);
      const res = await api.post(`/orders/${orderId}/po-attachment`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setFeedback('Lampiran dokumen Booking berhasil diunggah.');
      await openOrderDetail(orderId);
      loadOrders();
      return res.data;
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Gagal mengunggah lampiran Booking.'
      );
      throw err;
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateOrderUnit = async (orderId, objectId, unitData) => {
    setSubmitting(true);
    setError('');
    try {
      const res = await api.patch(`/orders/${orderId}/units/${objectId}`, unitData);
      setFeedback('Data unit alat pada Booking berhasil diperbarui.');
      await openOrderDetail(orderId);
      loadOrders();
      return res.data;
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Gagal memperbarui data unit alat.'
      );
      throw err;
    } finally {
      setSubmitting(false);
    }
  };

  const handleClosePdfPreview = () => {
    setPdfPreview((prev) => {
      if (prev.url) window.URL.revokeObjectURL(prev.url);
      return { open: false, url: null, title: '', filename: '', loading: false };
    });
  };

  const handlePreviewAssignmentPdf = async (orderId, orderNo, poNumber) => {
    try {
      setPdfPreview((prev) => ({ ...prev, loading: true }));
      const res = await api.get(`/orders/${orderId}/assignment-letter.pdf`, {
        responseType: 'blob'
      });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const refLabel = poNumber || orderNo || orderId;
      const safeName = `Surat-Tugas-${String(refLabel).replace(/\//g, '-')}.pdf`;
      setPdfPreview((prev) => {
        if (prev.url) window.URL.revokeObjectURL(prev.url);
        return {
          open: true,
          url,
          title: `Pratinjau Surat Tugas - ${refLabel}`,
          filename: safeName,
          loading: false
        };
      });
    } catch (err) {
      setPdfPreview((prev) => ({ ...prev, loading: false }));
      setError(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Gagal memuat pratinjau PDF Surat Tugas.'
      );
    }
  };

  const handleDownloadAssignmentPdf = async (orderId, orderNo) => {
    try {
      const res = await api.get(`/orders/${orderId}/assignment-letter.pdf`, {
        responseType: 'blob'
      });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `Surat-Tugas-${orderNo.replace(/\//g, '-')}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Gagal mengunduh PDF Surat Tugas.'
      );
    }
  };

  const handleDownloadBatchBapPdf = async (orderId, poNumber) => {
    try {
      const res = await api.get(`/bap/order/${orderId}/batch-pdf`, {
        responseType: 'blob'
      });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', responseFilename(res, `BAP-Booking-${(poNumber || orderId).replace(/\//g, '-')}.pdf`));
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
          'Belum ada BAP pada Booking ini untuk dicetak secara gabungan.'
      );
    }
  };

  const handleDownloadUnitPdf = async (endpoint, filename) => {
    try {
      setPdfPreview((prev) => ({ ...prev, loading: true }));
      const res = await api.get(endpoint, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      setPdfPreview((prev) => {
        if (prev.url) window.URL.revokeObjectURL(prev.url);
        return {
          open: true,
          url,
          title: `Pratinjau Dokumen: ${String(filename || 'Dokumen').replace(/\.pdf$/i, '')}`,
          filename,
          loading: false
        };
      });
    } catch (err) {
      setPdfPreview((prev) => ({ ...prev, loading: false }));
      setError(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Gagal memuat pratinjau dokumen PDF.'
      );
    }
  };

  const handleDownloadBastPdf = async (orderId, poNumber, orderNo) => {
    try {
      const res = await api.get(`/orders/${orderId}/bast.pdf`, {
        responseType: 'blob'
      });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      const ref = (poNumber || orderNo || 'Booking').replace(/[/\s]/g, '-');
      link.setAttribute('download', `BAST-${ref}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Gagal mengunduh PDF Berita Acara Serah Terima (BAST).'
      );
    }
  };

  return {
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
    setStatusFilter: handleSetStatusFilter,
    loadOrders,
    createOpen,
    setCreateOpen,
    poWizardStep,
    setPoWizardStep,
    clientMode,
    setClientMode,
    clientObjects,
    clientContacts,
    clientLocations,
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
    setDetailOpen,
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
  };
}
