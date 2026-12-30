import { readInspectionCache, saveInspectionCache } from '../../../lib/utils/inspection-offline-cache.js';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../../../lib/api/axios.js';
import { clearLocalDraft, loadLocalDraft, saveLocalDraft } from '../../../lib/utils/draft-storage.js';
import { compressImage } from '../../../lib/utils/image.js';
import {
  enqueueOfflineDraft,
  enqueueOfflinePhoto,
  getPendingSyncSummary,
  isConnectionFailure,
  performAutoSync,
  removeOfflineDraft
} from '../../../lib/utils/offline-sync.js';
import { useInspectionSignatures } from './useInspectionSignatures.js';
import {
  buildItemsBySeqMap,
  buildInspectionResultPayload,
  filterItemsForPhase,
  isChecklistItemFilled,
  isConditionalItemVisible
} from '../utils/checklistUtils.js';

export function useInspectionDetailForm({ inspectionId, user, onSaved, confirm }) {
  const [activeDetail, setActiveDetail] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Form State
  const [draftResults, setDraftResults] = useState({});
  const [draftConclusion, setDraftConclusion] = useState('');
  const [draftConclusionNotes, setDraftConclusionNotes] = useState('');
  const [draftScopes, setDraftScopes] = useState([]);
  const [draftObjectAttributes, setDraftObjectAttributes] = useState({});
  const [formStep, setFormStep] = useState(1);
  const [workPhase, setWorkPhase] = useState('FIELD');
  const [lastSavedAt, setLastSavedAt] = useState(null);

  // Foto & Temuan
  const [docCategories, setDocCategories] = useState([]);
  const [uploadQueue, setUploadQueue] = useState([]);
  const [photoFile, setPhotoFile] = useState(null);
  const [photoCaption, setPhotoCaption] = useState('');
  const [uploadingItemId, setUploadingItemId] = useState('');
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  const [queuedPhotoCount, setQueuedPhotoCount] = useState(0);
  const [pendingPhotos, setPendingPhotos] = useState([]);
  const [findingForm, setFindingForm] = useState({
    severity: 'MAYOR',
    description: '',
    recommendation: ''
  });
  const uploadQueueRef = useRef([]);
  uploadQueueRef.current = uploadQueue;

  // Sinkronisasi status & ref untuk persistensi draf instan
  const isInitializedRef = useRef(false);
  const lastQueuedDraftRef = useRef(null);
  const draftResultsRef = useRef(draftResults);
  draftResultsRef.current = draftResults;
  const draftConclusionRef = useRef(draftConclusion);
  draftConclusionRef.current = draftConclusion;
  const draftConclusionNotesRef = useRef(draftConclusionNotes);
  draftConclusionNotesRef.current = draftConclusionNotes;
  const draftScopesRef = useRef(draftScopes);
  draftScopesRef.current = draftScopes;
  const draftObjectAttributesRef = useRef(draftObjectAttributes);
  draftObjectAttributesRef.current = draftObjectAttributes;
  const formStepRef = useRef(formStep);
  formStepRef.current = formStep;
  const workPhaseRef = useRef(workPhase);
  workPhaseRef.current = workPhase;
  const activeDetailRef = useRef(activeDetail);
  activeDetailRef.current = activeDetail;

  const signatures = useInspectionSignatures({
    activeDetail,
    user,
    setError,
    setFeedback,
    setSubmitting,
    openDetail: (id) => openDetail(id)
  });

  const initSignaturesRef = useRef(signatures.initSignatures);
  initSignaturesRef.current = signatures.initSignatures;

  const openDetail = useCallback(async (id) => {
    if (!id) {
      setActiveDetail(null);
      return;
    }
    setLoading(true);
    setError('');
    isInitializedRef.current = false;
    lastQueuedDraftRef.current = null;
    try {
      let data;
      let loadedFromOfflineCache = false;
      try {
        const res = await api.get(`/inspections/${id}`, { timeout: 10000 });
        data = res.data;
        saveInspectionCache(user?.id, id, data);
      } catch (fetchErr) {
        const isNetworkFailure =
          isConnectionFailure(fetchErr) ||
          (typeof navigator !== 'undefined' && navigator.onLine === false);
        const cachedPayload = isNetworkFailure ? readInspectionCache(user?.id, id)?.data : null;
        if (!cachedPayload) throw fetchErr;
        data = cachedPayload;
        loadedFromOfflineCache = true;
      }

      setActiveDetail(data);
      setDocCategories(Array.isArray(data.docCategories) ? data.docCategories : []);
      if (loadedFromOfflineCache) {
        setFeedback(
          'Mode offline: formulir dimuat dari perangkat. Perubahan akan disinkronkan saat online.'
        );
      }

      const isDraftStatus = data.inspection?.status === 'DRAF';

      // 1. Nilai standar dari server
      const serverConclusion = data.inspection?.conclusion || '';
      const serverConclusionNotes = data.inspection?.conclusion_notes || '';
      const serverAttributes =
        typeof data.inspection?.general_data === 'object' && data.inspection?.general_data !== null
          ? data.inspection.general_data
          : {};
      const initialScopes =
        Array.isArray(data.inspection?.bap_scope_items) && data.inspection.bap_scope_items.length
          ? data.inspection.bap_scope_items
          : Array.isArray(data.inspection?.unit_scope_items) && data.inspection.unit_scope_items.length
          ? data.inspection.unit_scope_items
          : Array.isArray(data.inspection?.default_bap_scopes) &&
            data.inspection.default_bap_scopes.length
          ? data.inspection.default_bap_scopes
          : ['Pemeriksaan Data & Gambar', 'Pemeriksaan Visual', 'Uji Fungsi'];

      const serverMap = {};
      for (const item of data.items || []) {
        const existing = (data.results || []).find((r) => r.item_id === item.id);
        serverMap[item.id] = {
          itemId: item.id,
          choiceValue: existing?.choice_value || null,
          numberValue:
            existing?.number_value !== null && existing?.number_value !== undefined
              ? String(existing.number_value)
              : '',
          textValue: existing?.text_value || '',
          dateValue: existing?.date_value ? String(existing.date_value).slice(0, 10) : '',
          note: existing?.note || ''
        };
      }

      // 2. Jika status BUKAN draf (misal TERKIRIM), bersihkan draf lokal dan gunakan murni data server
      if (!isDraftStatus) {
        clearLocalDraft(user?.id, id);
        setDraftResults(serverMap);
        setDraftConclusion(serverConclusion);
        setDraftConclusionNotes(serverConclusionNotes);
        setDraftObjectAttributes(serverAttributes);
        setDraftScopes(initialScopes);
        setFormStep(1);
        setLastSavedAt(data.inspection?.updated_at ? new Date(data.inspection.updated_at) : null);
        initSignaturesRef.current?.(data);
        isInitializedRef.current = true;
        return;
      }

      // 3. Untuk status DRAF: pulihkan data lokal dari perangkat jika ada
      const local = loadLocalDraft(user?.id, id);
      let isRestoredFromLocal = false;

      // Gabungkan hasil checklist: baseline server ditimpa dengan inputan lokal terkini
      const mergedResults = { ...serverMap };
      if (local?.results && typeof local.results === 'object') {
        for (const [itemId, row] of Object.entries(local.results)) {
          if (
            row &&
            (row.choiceValue ||
              (row.numberValue !== '' && row.numberValue !== null && row.numberValue !== undefined) ||
              row.textValue ||
              row.dateValue ||
              row.note)
          ) {
            mergedResults[itemId] = { ...(mergedResults[itemId] || {}), ...row };
            isRestoredFromLocal = true;
          }
        }
      }

      // Gabungkan atribut nameplate / spesifikasi teknis
      const mergedAttributes = {
        ...serverAttributes,
        ...(local?.objectAttributes && typeof local.objectAttributes === 'object' ? local.objectAttributes : {})
      };
      if (local?.objectAttributes && Object.keys(local.objectAttributes).length > 0) {
        const hasLocalVal = Object.values(local.objectAttributes).some(
          (v) => v !== '' && v !== null && v !== undefined
        );
        if (hasLocalVal) isRestoredFromLocal = true;
      }

      // Kesimpulan & catatan kesimpulan
      const mergedConclusion = local?.conclusion || serverConclusion;
      if (local?.conclusion && local.conclusion !== serverConclusion) {
        isRestoredFromLocal = true;
      }

      const mergedConclusionNotes =
        typeof local?.conclusionNotes === 'string' && local.conclusionNotes.length > 0
          ? local.conclusionNotes
          : serverConclusionNotes;
      if (local?.conclusionNotes && local.conclusionNotes !== serverConclusionNotes) {
        isRestoredFromLocal = true;
      }

      // Lingkup pemeriksaan
      const mergedScopes =
        Array.isArray(local?.scopeItems) && local.scopeItems.length
          ? local.scopeItems
          : initialScopes;

      // Langkah tab form (2 tab lapangan: DATA UMUM & DOKUMENTASI)
      const mergedStep =
        Number.isInteger(local?.formStep) && local.formStep >= 1 && local.formStep <= 2
          ? local.formStep
          : 1;
      if (local?.formStep && local.formStep > 1) {
        isRestoredFromLocal = true;
      }
      const defaultPhase =
        local?.workPhase === 'FIELD' || local?.workPhase === 'OFFICE'
          ? local.workPhase
          : data.inspection?.work_phase === 'OFFICE' || data.inspection?.status !== 'DRAF'
            ? 'OFFICE'
            : 'FIELD';

      // Pasang semua state
      setDraftResults(mergedResults);
      setDraftObjectAttributes(mergedAttributes);
      setDraftConclusion(mergedConclusion);
      setDraftConclusionNotes(mergedConclusionNotes);
      setDraftScopes(mergedScopes);
      setFormStep(mergedStep);
      setWorkPhase(defaultPhase);

      const savedTime = local?.savedAt
        ? new Date(local.savedAt)
        : data.inspection?.updated_at
        ? new Date(data.inspection.updated_at)
        : null;
      setLastSavedAt(savedTime);

      if (isRestoredFromLocal) {
        setFeedback(
          'Draf riksa uji Anda berhasil dipulihkan otomatis. Anda dapat melanjutkan tanpa mengulang dari awal.'
        );
      }

      initSignaturesRef.current?.(data);
      isInitializedRef.current = true;
    } catch (err) {
      setError(err.response?.data?.error?.message || err.response?.data?.message || 'Gagal memuat detail form inspeksi.');
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    if (inspectionId) {
      openDetail(inspectionId);
    } else {
      setActiveDetail(null);
    }
  }, [inspectionId, openDetail]);

  const refreshQueuedCount = useCallback(async () => {
    const summary = await getPendingSyncSummary(user?.id);
    setQueuedPhotoCount(summary.totalPending);
  }, [user?.id]);

  useEffect(() => {
    const updateConnection = () => setOnline(navigator.onLine);
    window.addEventListener('online', updateConnection);
    window.addEventListener('offline', updateConnection);
    return () => {
      window.removeEventListener('online', updateConnection);
      window.removeEventListener('offline', updateConnection);
    };
  }, []);

  useEffect(() => {
    if (!inspectionId || !user?.id) return undefined;
    let cancelled = false;
    let requestNumber = 0;
    let previews = [];

    const readQueue = async () => {
      const currentRequest = ++requestNumber;
      const summary = await getPendingSyncSummary(user.id);
      if (cancelled || currentRequest !== requestNumber) return;
      const previous = new Map(previews.map((photo) => [photo.id, photo]));
      previews = summary.photos.filter((photo) => photo.inspectionId === inspectionId).map((photo) => {
        const saved = previous.get(photo.id);
        previous.delete(photo.id);
        return saved || {
          id: photo.id,
          inspectionId,
          categoryId: photo.docCategoryId,
          caption: photo.caption,
          fileName: photo.file.name || 'Foto lapangan',
          previewUrl: URL.createObjectURL(photo.file)
        };
      });
      for (const photo of previous.values()) URL.revokeObjectURL(photo.previewUrl);
      setPendingPhotos(previews);
      setQueuedPhotoCount(summary.totalPending);
    };

    const refreshAfterSync = async ({ detail }) => {
      if (!detail?.syncedPhotos) return;
      try {
        const { data } = await api.get(`/inspections/${inspectionId}`, { timeout: 10000 });
        if (cancelled) return;
        saveInspectionCache(user.id, inspectionId, data);
        setActiveDetail((prev) => prev?.inspection?.id === inspectionId ? { ...prev, photos: data.photos } : prev);
      } catch {
        // The queue status remains available even if refreshing the gallery fails.
      }
    };

    void readQueue();
    window.addEventListener('urd-offline-queue-changed', readQueue);
    window.addEventListener('urd-offline-synced', refreshAfterSync);
    return () => {
      cancelled = true;
      for (const photo of previews) URL.revokeObjectURL(photo.previewUrl);
      window.removeEventListener('urd-offline-queue-changed', readQueue);
      window.removeEventListener('urd-offline-synced', refreshAfterSync);
    };
  }, [inspectionId, user?.id]);

  // 1. Simpan seketika (instant) ke local storage perangkat setiap kali ada perubahan pada form
  useEffect(() => {
    if (!isInitializedRef.current) return;
    if (!activeDetail?.inspection?.id || activeDetail.inspection.status !== 'DRAF') return;

    saveLocalDraft(user?.id, activeDetail.inspection.id, {
      results: draftResults,
      conclusion: draftConclusion,
      conclusionNotes: draftConclusionNotes,
      scopeItems: draftScopes,
      objectAttributes: draftObjectAttributes,
      formStep,
      workPhase,
      savedAt: Date.now()
    });
  }, [
    activeDetail?.inspection?.id,
    activeDetail?.inspection?.status,
    draftResults,
    draftConclusion,
    draftConclusionNotes,
    draftScopes,
    draftObjectAttributes,
    formStep,
    workPhase,
    user?.id
  ]);

  // 2. Simpan seketika saat form ditutup, navigasi berpindah, atau browser di-refresh
  useEffect(() => {
    const flushDraft = () => {
      if (
        isInitializedRef.current &&
        activeDetailRef.current?.inspection?.id &&
        activeDetailRef.current.inspection.status === 'DRAF'
      ) {
        saveLocalDraft(user?.id, activeDetailRef.current.inspection.id, {
          results: draftResultsRef.current,
          conclusion: draftConclusionRef.current,
          conclusionNotes: draftConclusionNotesRef.current,
          scopeItems: draftScopesRef.current,
          objectAttributes: draftObjectAttributesRef.current,
          formStep: formStepRef.current,
          workPhase: workPhaseRef.current,
          savedAt: Date.now()
        });
      }
    };

    window.addEventListener('beforeunload', flushDraft);
    return () => {
      window.removeEventListener('beforeunload', flushDraft);
      flushDraft();
    };
  }, [user?.id]);

  // Compare only the data the field form edits. Opening a draft or switching tabs
  // must not enqueue a write or overwrite a newer server value.
  const draftPayload = JSON.stringify({
    conclusion: draftConclusion || null,
    conclusionNotes: draftConclusionNotes,
    results: buildInspectionResultPayload(activeDetail?.items || [], draftResults),
    scopeItems: draftScopes,
    generalData: draftObjectAttributes,
    workPhase
  });

  const flushDraftToServer = useCallback(async () => {
    const id = activeDetail?.inspection?.id;
    if (!id || activeDetail.inspection.status !== 'DRAF') return true;
    const payloadObj = JSON.parse(draftPayload);
    if (!navigator.onLine) {
      await enqueueOfflineDraft(id, payloadObj, user?.id);
      return 'offline';
    }
    const res = await api.put(`/inspections/${id}/draft`, payloadObj);
    await removeOfflineDraft(id);
    lastQueuedDraftRef.current = { id, payload: draftPayload };
    const savedInsp = res?.data?.inspection;
    if (savedInsp) {
      setActiveDetail((prev) => {
        if (!prev?.inspection || prev.inspection.id !== id) return prev;
        const nextDetail = {
          ...prev,
          inspection: {
            ...prev.inspection,
            ...savedInsp,
            serial_number: savedInsp.serial_number ?? prev.inspection.serial_number,
            general_data: savedInsp.general_data ?? payloadObj.generalData ?? prev.inspection.general_data
          }
        };
        if (user?.id) saveInspectionCache(user.id, id, nextDetail);
        return nextDetail;
      });
    }
    setLastSavedAt(new Date());
    return 'synced';
  }, [activeDetail?.inspection?.id, activeDetail?.inspection?.status, draftPayload, user?.id]);

  useEffect(() => {
    const id = activeDetail?.inspection?.id;
    if (!isInitializedRef.current || !id || id !== inspectionId || !user?.id ||
        activeDetail.inspection.status !== 'DRAF') return undefined;
    if (lastQueuedDraftRef.current?.id !== id) {
      lastQueuedDraftRef.current = { id, payload: draftPayload };
      return undefined;
    }
    if (lastQueuedDraftRef.current.payload === draftPayload) return undefined;
    lastQueuedDraftRef.current = { id, payload: draftPayload };
    const snapshot = draftPayload;
    enqueueOfflineDraft(id, JSON.parse(snapshot), user.id)
      .then(() => {
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          setLastSavedAt(new Date());
        }
      })
      .catch(() => setError('Draf belum masuk antrean sinkronisasi. Coba simpan ulang.'));

    if (typeof navigator !== 'undefined' && !navigator.onLine) return undefined;
    const timer = setTimeout(async () => {
      try {
        const res = await flushDraftToServer();
        if (res === 'synced') {
          setError('');
          onSaved?.();
        }
      } catch (err) {
        if (!isConnectionFailure(err)) {
          setError(
            err.response?.data?.error?.message ||
              err.response?.data?.message ||
              'Gagal menyimpan perubahan ke server.'
          );
        }
      }
    }, 900);
    return () => clearTimeout(timer);
  }, [activeDetail?.inspection?.id, activeDetail?.inspection?.status, draftPayload, flushDraftToServer, inspectionId, onSaved, user?.id]);

  const handleSaveDraft = async () => {
    if (!activeDetail?.inspection || !user?.id) return;
    setSubmitting(true);
    setError('');
    try {
      const result = await flushDraftToServer();
      if (result === 'offline') {
        setFeedback('Draf tersimpan lokal di perangkat dan akan disinkronkan saat online.');
        setLastSavedAt(new Date());
      } else {
        setFeedback('Draf berhasil disimpan ke server.');
        onSaved?.();
      }
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Gagal menyimpan draf ke server. Periksa koneksi lalu coba lagi.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveFieldProgressAndBap = async () => {
    if (!activeDetail?.inspection) return;
    setSubmitting(true);
    setError('');
    try {
      const payloadResults = buildInspectionResultPayload(activeDetail.items || [], draftResults);

      saveLocalDraft(user?.id, activeDetail.inspection.id, {
        results: draftResults,
        conclusion: draftConclusion,
        conclusionNotes: draftConclusionNotes,
        scopeItems: draftScopes,
        objectAttributes: draftObjectAttributes,
        formStep,
        workPhase: 'FIELD',
        savedAt: Date.now()
      });

      if (!navigator.onLine) {
        await enqueueOfflineDraft(activeDetail.inspection.id, {
          conclusion: draftConclusion,
          conclusionNotes: draftConclusionNotes,
          results: payloadResults,
          scopeItems: draftScopes,
          objectAttributes: draftObjectAttributes,
          workPhase: 'FIELD',
          prepareBapDraft: true
        }, user?.id);
        setFeedback('Progres lapangan disimpan di perangkat. Penyiapan draf BAP akan disinkronkan saat online.');
        setLastSavedAt(new Date());
        return;
      }

      const res = await api.put(`/inspections/${activeDetail.inspection.id}/draft`, {
        conclusion: draftConclusion || null,
        conclusionNotes: draftConclusionNotes,
        results: payloadResults,
        scopeItems: draftScopes,
        objectAttributes: draftObjectAttributes,
        workPhase: 'FIELD',
        prepareBapDraft: true
      });

      const bapNo = res.data?.bap?.bapNo ? ` Draf BAP (${res.data.bap.bapNo}) siap ditandatangani.` : '';
      setFeedback(
        `Progres lapangan tersimpan dan checklist tetap terbuka untuk dilanjutkan di kantor.${bapNo}`
      );
      setLastSavedAt(new Date());
      await openDetail(activeDetail.inspection.id);
      if (onSaved) onSaved();
    } catch (err) {
      setError(err.response?.data?.error?.message || err.response?.data?.message || 'Gagal menyimpan progres lapangan dan menyiapkan draf BAP.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDiscardDraft = async () => {
    if (!activeDetail?.inspection?.id) return;
    const ok = await confirm({
      title: 'Kosongkan Draf Isian?',
      message:
        'Apakah Anda yakin ingin mengosongkan draf di perangkat ini dan memuat ulang data asli dari server?',
      confirmLabel: 'Ya, Kosongkan Draf',
      tone: 'danger'
    });
    if (!ok) return;
    clearLocalDraft(user?.id, activeDetail.inspection.id);
    await openDetail(activeDetail.inspection.id);
    setFeedback('Draf lokal berhasil dikosongkan.');
  };

  const handleAddFinding = async () => {
    if (!activeDetail?.inspection || !findingForm.description.trim()) {
      setError('Deskripsi temuan wajib diisi.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await api.post(`/inspections/${activeDetail.inspection.id}/findings`, findingForm);
      setFindingForm({ severity: 'MAYOR', description: '', recommendation: '' });
      setFeedback('Temuan riksa uji berhasil ditambahkan.');
      await openDetail(activeDetail.inspection.id);
    } catch (err) {
      setError(err.response?.data?.message || 'Gagal menyimpan temuan.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUploadPhoto = async (e) => {
    e.preventDefault();
    if (!activeDetail?.inspection || !photoFile) return;
    setSubmitting(true);
    setError('');
    try {
      const prepared = await compressImage(photoFile);
      if (!online) {
        await enqueueOfflinePhoto({
          userId: user?.id,
          inspectionId: activeDetail.inspection.id,
          file: prepared,
          caption: photoCaption.trim()
        });
        setPhotoFile(null);
        setPhotoCaption('');
        setFeedback('Foto disimpan offline. Akan dikirim otomatis saat tersambung internet.');
        await refreshQueuedCount();
        return;
      }

      const fd = new FormData();
      fd.append('photo', prepared);
      if (photoCaption.trim()) fd.append('caption', photoCaption.trim());
      await api.post(`/inspections/${activeDetail.inspection.id}/photos`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setPhotoFile(null);
      setPhotoCaption('');
      setFeedback('Foto dokumentasi berhasil diunggah.');
      await refreshDocData(activeDetail.inspection.id);
      if (onSaved) onSaved();
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Gagal mengunggah foto dokumentasi.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleUploadPhotoDirect = async (file, caption, docCategory) => {
    if (!activeDetail?.inspection || !file) return;
    setSubmitting(true);
    setError('');
    try {
      const prepared = await compressImage(file);
      if (!online) {
        await enqueueOfflinePhoto({
          userId: user?.id,
          inspectionId: activeDetail.inspection.id,
          file: prepared,
          caption: (caption || '').trim(),
          docCategory: docCategory || null
        });
        setFeedback('Foto disimpan offline. Akan disinkronkan saat tersambung internet.');
        await refreshQueuedCount();
        return;
      }

      const fd = new FormData();
      fd.append('photo', prepared);
      if (caption) fd.append('caption', caption.trim());
      if (docCategory) fd.append('docCategory', docCategory);

      await api.post(`/inspections/${activeDetail.inspection.id}/photos`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setFeedback('Foto dokumentasi berhasil diunggah.');
      await refreshDocData(activeDetail.inspection.id);
      if (onSaved) onSaved();
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Gagal mengunggah foto dokumentasi.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const refreshDocData = useCallback(async (id) => {
    if (!id) return;
    const { data } = await api.get(`/inspections/${id}`, { timeout: 10000 });
    setActiveDetail((prev) => ({
      ...(prev || {}),
      ...data
    }));
    setDocCategories(Array.isArray(data.docCategories) ? data.docCategories : []);
  }, []);

  useEffect(() => {
    return () => {
      for (const q of uploadQueueRef.current || []) {
        if (q.previewUrl) URL.revokeObjectURL(q.previewUrl);
      }
    };
  }, []);

  const handleCreateCategory = async (title) => {
    if (!activeDetail?.inspection?.id || !title?.trim()) return false;
    const cleanTitle = title.trim();
    if (!online) {
      setError('Sambungkan internet untuk membuat kategori baru. Kategori yang sudah tersimpan tetap bisa dipakai saat offline.');
      return false;
    }
    setSubmitting(true);
    setError('');
    try {
      await api.post(`/inspections/${activeDetail.inspection.id}/doc-categories`, {
        title: cleanTitle
      });
      await refreshDocData(activeDetail.inspection.id);
      setFeedback(`Kategori "${cleanTitle}" berhasil dibuat.`);
      if (onSaved) onSaved();
      return true;
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Gagal membuat kategori dokumentasi.'
      );
      return false;
    } finally {
      setSubmitting(false);
    }
  };

  const handleRenameCategory = async (categoryId, title) => {
    if (!activeDetail?.inspection?.id || !categoryId || !title?.trim()) return false;
    setSubmitting(true);
    setError('');
    try {
      await api.patch(
        `/inspections/${activeDetail.inspection.id}/doc-categories/${categoryId}`,
        { title: title.trim() }
      );
      await refreshDocData(activeDetail.inspection.id);
      setFeedback('Nama kategori dokumentasi diperbarui.');
      if (onSaved) onSaved();
      return true;
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Gagal mengubah nama kategori dokumentasi.'
      );
      return false;
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteCategory = async (category) => {
    if (!activeDetail?.inspection?.id || !category?.id) return;
    const relatedPhotos = (activeDetail.photos || []).filter(
      (p) => (p.docCategoryId || p.doc_category_id) === category.id
    ).length;
    const ok = await confirm({
      title: 'Hapus Kategori Dokumentasi',
      message:
        relatedPhotos > 0
          ? `Hapus kategori "${category.title}" beserta ${relatedPhotos} foto di dalamnya?`
          : `Apakah Anda yakin ingin menghapus kategori "${category.title}"?`,
      confirmLabel: 'Ya, Hapus Kategori',
      tone: 'danger'
    });
    if (!ok) return;

    setSubmitting(true);
    setError('');
    try {
      await api.delete(
        `/inspections/${activeDetail.inspection.id}/doc-categories/${category.id}`
      );
      await refreshDocData(activeDetail.inspection.id);
      setFeedback(`Kategori "${category.title}" berhasil dihapus.`);
      if (onSaved) onSaved();
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Gagal menghapus kategori dokumentasi.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleReorderCategories = async (orderedIds) => {
    if (!activeDetail?.inspection?.id || !Array.isArray(orderedIds) || !orderedIds.length) return;
    setError('');
    try {
      await api.patch(`/inspections/${activeDetail.inspection.id}/doc-categories/reorder`, {
        orderedIds
      });
      await refreshDocData(activeDetail.inspection.id);
      if (onSaved) onSaved();
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Gagal mengubah urutan kategori.'
      );
    }
  };

  const uploadSingleQueuedPhoto = async (inspectionId, item) => {
    setUploadQueue((prev) =>
      prev.map((q) => (q.tempId === item.tempId ? { ...q, status: 'uploading', error: '' } : q))
    );
    try {
      const prepared = await compressImage(item.file);
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(prepared?.type)) {
        throw new Error('Format foto belum dapat dibaca. Pilih foto JPEG, PNG, atau WebP.');
      }
      let sent = false;
      if (navigator.onLine) {
        const fd = new FormData();
        fd.append('photo', prepared);
        fd.append('uploadId', item.tempId);
        if (item.categoryId) fd.append('docCategoryId', String(item.categoryId));
        try {
          await api.post(`/inspections/${inspectionId}/photos`, fd, { timeout: 12000 });
          sent = true;
        } catch (error) {
          if (!isConnectionFailure(error)) throw error;
        }
      }
      if (!sent) {
        await enqueueOfflinePhoto({
          inspectionId,
          file: prepared,
          docCategoryId: item.categoryId,
          userId: user?.id,
          uploadId: item.tempId
        });
      }
      if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      setUploadQueue((prev) => prev.filter((q) => q.tempId !== item.tempId));
      return sent ? 'sent' : 'offline';
    } catch (err) {
      const msg =
        err.response?.data?.error?.message ||
        err.response?.data?.message ||
        err.message ||
        'Gagal mengunggah foto.';
      setUploadQueue((prev) =>
        prev.map((q) => (q.tempId === item.tempId ? { ...q, status: 'failed', error: msg } : q))
      );
      return false;
    }
  };

  const handleUploadPhotosBatch = async (filesOrCategoryId, maybeFiles) => {
    const isDirectFiles =
      Array.isArray(filesOrCategoryId) ||
      (typeof FileList !== 'undefined' && filesOrCategoryId instanceof FileList);
    const categoryId = isDirectFiles ? null : filesOrCategoryId || null;
    const files = isDirectFiles ? filesOrCategoryId : maybeFiles;
    if (!activeDetail?.inspection?.id || !files?.length) return;
    const inspectionId = activeDetail.inspection.id;
    setError('');

    const MAX_PHOTO_BYTES = 25 * 1024 * 1024;
    const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
    const validFiles = [];
    const rejectedNames = [];
    for (const f of Array.from(files)) {
      if (f.size > MAX_PHOTO_BYTES) {
        rejectedNames.push(`${f.name} (melebihi 25 MB)`);
        continue;
      }
      if (f.type && !ALLOWED_IMAGE_TYPES.has(f.type) && !f.type.startsWith('image/')) {
        rejectedNames.push(`${f.name} (bukan gambar JPG/PNG/WEBP)`);
        continue;
      }
      validFiles.push(f);
    }
    if (rejectedNames.length) {
      setError(`Beberapa berkas ditolak: ${rejectedNames.join(', ')}`);
    }
    if (!validFiles.length) return;

    const items = validFiles.map((file, idx) => ({
      tempId: crypto.randomUUID(),
      inspectionId,
      categoryId,
      file,
      previewUrl: URL.createObjectURL(file),
      fileName: file.name || `foto-${idx + 1}.jpg`,
      status: 'queued',
      error: ''
    }));

    setUploadQueue((prev) => [...prev, ...items]);

    // Proses paralel bertahap (maks 3 unggahan serentak agar browser mobile tetap responsif)
    const CONCURRENCY = 3;
    let cursor = 0;
    let sentCount = 0;
    let offlineCount = 0;
    const workers = Array.from({ length: Math.min(CONCURRENCY, items.length) }, async () => {
      while (cursor < items.length) {
        const current = items[cursor];
        cursor += 1;
        const status = await uploadSingleQueuedPhoto(inspectionId, current);
        if (status === 'sent') sentCount += 1;
        if (status === 'offline') offlineCount += 1;
      }
    });
    await Promise.all(workers);

    if (sentCount) {
      await refreshDocData(inspectionId).catch(() => {});
      onSaved?.();
    }
    if (offlineCount) {
      setFeedback(`${offlineCount} foto tersimpan di perangkat dan akan disinkronkan otomatis.`);
    } else if (sentCount) {
      setFeedback(`${sentCount} foto berhasil diunggah.`);
    }
  };

  const handleRetryUploadItem = async (tempId) => {
    if (!tempId) return;
    const item = uploadQueueRef.current.find((q) => q.tempId === tempId);
    if (!item) return;
    const targetInspId = item.inspectionId || activeDetail?.inspection?.id;
    if (!targetInspId) return;
    const status = await uploadSingleQueuedPhoto(targetInspId, item);
    if (status === 'offline') {
      setFeedback('Foto tersimpan di perangkat dan akan disinkronkan otomatis.');
    } else if (status === 'sent') {
      if (targetInspId === activeDetail?.inspection?.id) {
        await refreshDocData(targetInspId).catch(() => {});
      }
      setFeedback('Foto berhasil diunggah ulang.');
      onSaved?.();
    }
  };

  const handleDismissUploadItem = (tempId) => {
    const item = uploadQueueRef.current.find((q) => q.tempId === tempId);
    if (item?.previewUrl) URL.revokeObjectURL(item.previewUrl);
    setUploadQueue((prev) => prev.filter((q) => q.tempId !== tempId));
  };

  const handleReorderPhotos = async (orderedIdsOrCategoryId, maybeOrderedIds) => {
    const orderedIds = Array.isArray(orderedIdsOrCategoryId)
      ? orderedIdsOrCategoryId
      : maybeOrderedIds;
    if (!activeDetail?.inspection?.id || !Array.isArray(orderedIds) || !orderedIds.length) return;
    setError('');
    try {
      await api.patch(`/inspections/${activeDetail.inspection.id}/photos/reorder`, {
        orderedIds
      });
      await refreshDocData(activeDetail.inspection.id);
      if (onSaved) onSaved();
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Gagal mengubah urutan foto.'
      );
    }
  };

  const handleReplacePhoto = async (photoId, newFile) => {
    if (!activeDetail?.inspection || !newFile || !photoId) return;
    setSubmitting(true);
    setError('');
    try {
      if (newFile.size > 25 * 1024 * 1024) {
        throw new Error('Ukuran foto pengganti maksimal 25 MB.');
      }
      const prepared = await compressImage(newFile);
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(prepared?.type)) {
        throw new Error('Format foto pengganti harus JPG, PNG, atau WEBP.');
      }
      const fd = new FormData();
      fd.append('photo', prepared);

      await api.put(`/inspections/${activeDetail.inspection.id}/photos/${photoId}/replace`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setFeedback('Foto dokumentasi berhasil diganti.');
      await refreshDocData(activeDetail.inspection.id);
      if (onSaved) onSaved();
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Gagal mengganti foto dokumentasi.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeletePhoto = async (photoId) => {
    if (!activeDetail?.inspection) return;
    const ok = await confirm({
      title: 'Hapus Foto Dokumentasi',
      message: 'Apakah Anda yakin ingin menghapus foto dokumentasi ini?',
      confirmLabel: 'Ya, Hapus Foto',
      tone: 'danger'
    });
    if (!ok) return;

    setSubmitting(true);
    setError('');
    try {
      await api.delete(`/inspections/${activeDetail.inspection.id}/photos/${photoId}`);
      setFeedback('Foto dokumentasi berhasil dihapus.');
      await refreshDocData(activeDetail.inspection.id);
      if (onSaved) onSaved();
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Gagal menghapus foto dokumentasi.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdatePhotoCaption = async (photoId, caption) => {
    if (!activeDetail?.inspection?.id || !photoId) return;
    setError('');
    try {
      const nextCap = String(caption || '').trim();
      await api.patch(`/inspections/${activeDetail.inspection.id}/photos/${photoId}`, {
        caption: nextCap
      });
      setActiveDetail((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          photos: (prev.photos || []).map((p) =>
            p.id === photoId ? { ...p, caption: nextCap } : p
          )
        };
      });
      setFeedback('Keterangan foto berhasil disimpan.');
      if (onSaved) onSaved();
      return true;
    } catch (err) {
      const msg =
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Gagal memperbarui keterangan foto.';
      setError(msg);
      throw new Error(msg, { cause: err });
    }
  };

  const handleUpdatePhotoCategory = async (photoId, docCategoryId) => {
    if (!activeDetail?.inspection?.id || !photoId) return;
    setError('');
    try {
      const nextCatId = docCategoryId || null;
      await api.patch(`/inspections/${activeDetail.inspection.id}/photos/${photoId}`, {
        docCategoryId: nextCatId
      });
      setActiveDetail((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          photos: (prev.photos || []).map((p) =>
            p.id === photoId ? { ...p, docCategoryId: nextCatId, doc_category_id: nextCatId } : p
          )
        };
      });
      setFeedback('Kategori foto berhasil diperbarui.');
      if (onSaved) onSaved();
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Gagal memindahkan kategori foto.'
      );
    }
  };

  const handleUploadItemInlinePhoto = async (itemOrLabel, file, customCaption = '') => {
    if (!activeDetail?.inspection || !file) return;
    const uploadingId = typeof itemOrLabel === 'object' && itemOrLabel !== null ? itemOrLabel.id : '';
    setUploadingItemId(uploadingId ? String(uploadingId) : '');
    setSubmitting(true);
    setError('');
    try {
      const prepared = await compressImage(file);
      const isObj = typeof itemOrLabel === 'object' && itemOrLabel !== null;
      const itemId = isObj ? itemOrLabel.id : '';
      const section = isObj ? itemOrLabel.section || '' : '';
      const label = isObj ? itemOrLabel.label || itemOrLabel.item_label || '' : String(itemOrLabel);
      const sectionPrefix = section ? `[${section}] ` : '';
      const caption = customCaption?.trim()
        ? `${sectionPrefix}${customCaption.trim()}`
        : `${sectionPrefix}${label}`.trim();
      const fd = new FormData();
      fd.append('photo', prepared);
      if (itemId) fd.append('itemId', String(itemId));
      if (section) fd.append('section', String(section));
      fd.append('caption', caption);
      await api.post(`/inspections/${activeDetail.inspection.id}/photos`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      if (itemId) {
        setDraftResults((prev) => ({
          ...prev,
          [itemId]: {
            ...(prev[itemId] || {}),
            itemId,
            textValue: caption
          }
        }));
      }
      setFeedback(`Foto untuk butir "${label}" berhasil dilampirkan.`);
      await openDetail(activeDetail.inspection.id);
      if (onSaved) onSaved();
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Gagal melampirkan foto butir checklist.'
      );
    } finally {
      setUploadingItemId('');
      setSubmitting(false);
    }
  };

  const handleUploadNameplatePhoto = async (file) => {
    if (!activeDetail?.inspection || !file) return;
    setSubmitting(true);
    setError('');
    try {
      const prepared = await compressImage(file);
      const caption = 'Foto Nameplate Pabrik Unit';
      if (!online) {
        await enqueueOfflinePhoto({
          userId: user?.id,
          inspectionId: activeDetail.inspection.id,
          file: prepared,
          caption
        });
        setFeedback('Foto nameplate disimpan offline. Akan dikirim otomatis saat tersambung internet.');
        await refreshQueuedCount();
        return;
      }
      const fd = new FormData();
      fd.append('photo', prepared);
      fd.append('caption', caption);
      await api.post(`/inspections/${activeDetail.inspection.id}/photos`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setFeedback('Foto nameplate unit berhasil diunggah.');
      await refreshDocData(activeDetail.inspection.id);
      if (onSaved) onSaved();
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Gagal mengunggah foto nameplate.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleChecklistResultChange = (item, patch) => {
    if (!item?.id) return;
    setDraftResults((prev) => ({
      ...prev,
      [item.id]: {
        ...(prev[item.id] || { itemId: item.id }),
        ...patch
      }
    }));

    const labelLower = String(item.item_label || '').toLowerCase();
    if (labelLower.includes('kesimpulan kelayakan teknis') && patch?.choiceValue) {
      if (patch.choiceValue === 'SESUAI') {
        setDraftConclusion((prevConc) =>
          !prevConc || prevConc === 'TIDAK_MEMENUHI_SYARAT' ? 'MEMENUHI_SYARAT' : prevConc
        );
      } else if (patch.choiceValue === 'TIDAK_SESUAI') {
        setDraftConclusion('TIDAK_MEMENUHI_SYARAT');
      }
    }
  };

  const handleConclusionSelect = (nextConclusion) => {
    setDraftConclusion(nextConclusion);
    const conclItem = (activeDetail?.items || []).find((it) =>
      String(it.item_label || '').toLowerCase().includes('kesimpulan kelayakan teknis')
    );
    if (conclItem && nextConclusion) {
      const mappedChoice =
        nextConclusion === 'TIDAK_MEMENUHI_SYARAT' ? 'TIDAK_SESUAI' : 'SESUAI';
      setDraftResults((prev) => ({
        ...prev,
        [conclItem.id]: {
          ...(prev[conclItem.id] || { itemId: conclItem.id }),
          choiceValue: mappedChoice
        }
      }));
    }
  };

  const handleSubmitFinal = async () => {
    if (!activeDetail?.inspection || !canSubmit) return;
    setSubmitting(true);
    setError('');
    try {
      const id = activeDetail.inspection.id;
      await enqueueOfflineDraft(id, JSON.parse(draftPayload), user.id);
      await performAutoSync(api, 'SUBMIT', user.id);
      const pending = await getPendingSyncSummary(user.id);
      if (pending.drafts.some((draft) => draft.inspectionId === id) ||
          pending.photos.some((photo) => photo.inspectionId === id)) {
        setError('Draf atau foto masih menunggu sinkronisasi. Selesaikan sinkronisasi sebelum mengirim.');
        return;
      }
      const res = await api.post(`/inspections/${activeDetail.inspection.id}/submit`, {
        conclusion: null,
        conclusionNotes: null,
        scopeItems: draftScopes,
        generalData: draftObjectAttributes,
        handoffToWord: true,
        fieldOnly: true,
        useSavedSignature: true,
        workPhase: 'FIELD'
      });

      clearLocalDraft(user?.id, activeDetail.inspection.id);

      const msg =
        res.data?.message ||
        'Dokumentasi lapangan selesai. Unduh dokumen LHPP (.docx) untuk melengkapi Data Teknis hingga Syarat-Syarat di kantor.';
      setFeedback(msg);

      await openDetail(activeDetail.inspection.id);
      if (onSaved) onSaved();
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Gagal menyelesaikan dokumentasi lapangan.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleReopenInspection = async (reason, targetSection) => {
    if (!activeDetail?.inspection?.id) return;
    setSubmitting(true);
    setError('');
    try {
      await api.post(`/inspections/${activeDetail.inspection.id}/reopen`, {
        reason: reason || 'Revisi dan penyesuaian data lapangan oleh Ahli K3',
        targetSection: targetSection || undefined
      });
      setFeedback('Kunci form inspeksi berhasil dibuka untuk revisi. Anda dapat menyesuaikan checklist, foto, atau tanda tangan.');
      await openDetail(activeDetail.inspection.id);
      if (onSaved) onSaved();
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Gagal membuka kunci form untuk revisi.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  // Metrics
  const itemsBySeq = buildItemsBySeqMap(activeDetail?.items || []);
  const visibleItems = (activeDetail?.items || []).filter((item) =>
    isConditionalItemVisible(item, itemsBySeq, draftResults)
  );
  // Progres harus mengikuti butir yang benar-benar tampil pada fase aktif.
  // Tanpa filter ini navigasi menampilkan "x/40 butir" sementara daftar lapangan
  // hanya berisi 18 butir, sehingga inspector mengira pekerjaannya belum lengkap.
  const phaseVisibleItems = filterItemsForPhase(visibleItems, workPhase);
  const totalItems = phaseVisibleItems.length;
  const evaluatedItems = phaseVisibleItems.filter((item) =>
    isChecklistItemFilled(item, draftResults[item.id], activeDetail?.photos || [])
  ).length;
  const missingItems = Math.max(0, totalItems - evaluatedItems);
  const photosCount = (activeDetail?.photos || []).length;

  const inspectorSig = (activeDetail?.signatures || []).find((s) =>
    ['AHLI_K3', 'INSPECTOR'].includes(s.signer_role)
  );
  const clientSig = (activeDetail?.signatures || []).find((s) =>
    ['PERWAKILAN_KLIEN', 'PIC_KLIEN'].includes(s.signer_role)
  );

  // Butir wajib yang belum dijawab pada konteks kerja aktif. Mode lapangan boleh
  // disimpan sebagai progres, mode kantor wajib lengkap sebelum dikirim.
  const requiredVisibleItems = phaseVisibleItems.filter((item) => item.is_required);
  const missingRequiredItems = requiredVisibleItems.filter(
    (item) => !isChecklistItemFilled(item, draftResults[item.id], activeDetail?.photos || [])
  );

  const hasSavedSignature = Boolean(
    user?.signatureFileId ||
      user?.signatureUrl ||
      activeDetail?.inspection?.inspector_saved_sig_file_id ||
      activeDetail?.inspection?.inspector_saved_sig_url ||
      inspectorSig
  );
  const currentUploadQueue = uploadQueue.filter((q) => !q.inspectionId || q.inspectionId === inspectionId);
  const currentPendingPhotos = pendingPhotos.filter((photo) => photo.inspectionId === inspectionId);
  const canSubmit = hasSavedSignature && online && !submitting && !currentUploadQueue.length &&
    !currentPendingPhotos.length;

  return {
    activeDetail,
    docCategories,
    uploadQueue: currentUploadQueue,
    pendingPhotos: currentPendingPhotos,
    loading,
    error,
    setError,
    feedback,
    setFeedback,
    submitting,
    draftResults,
    setDraftResults,
    draftConclusion,
    setDraftConclusion,
    draftConclusionNotes,
    setDraftConclusionNotes,
    draftScopes,
    setDraftScopes,
    draftObjectAttributes,
    setDraftObjectAttributes,
    workPhase,
    setWorkPhase,
    formStep,
    setFormStep,
    lastSavedAt,
    photoFile,
    setPhotoFile,
    photoCaption,
    setPhotoCaption,
    online,
    queuedPhotoCount,
    findingForm,
    setFindingForm,
    signatures,
    openDetail,
    flushDraftToServer,
    handleSaveDraft,
    handleSaveFieldProgressAndBap,
    handleDiscardDraft,
    handleAddFinding,
    handleChecklistResultChange,
    handleConclusionSelect,
    handleCreateCategory,
    handleRenameCategory,
    handleDeleteCategory,
    handleReorderCategories,
    handleUploadPhotosBatch,
    handleRetryUploadItem,
    handleDismissUploadItem,
    handleReorderPhotos,
    handleUploadPhoto,
    handleUploadPhotoDirect,
    handleReplacePhoto,
    handleUpdatePhotoCaption,
    handleUpdatePhotoCategory,
    handleDeletePhoto,
    handleUploadItemInlinePhoto,
    handleUploadNameplatePhoto,
    handleSubmitFinal,
    handleReopenInspection,
    itemsBySeq,
    totalItems,
    evaluatedItems,
    missingItems,
    photosCount,
    inspectorSig,
    clientSig,
    hasSavedSignature,
    uploadingItemId,
    missingRequiredItems,
    canSubmit
  };
}
