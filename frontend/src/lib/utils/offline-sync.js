import { readInspectionCache } from './inspection-offline-cache.js';

// Modul Penanganan Offline-First & Sinkronisasi Otomatis PT Upaya Riksa Daya
// Memastikan data checklist pengujian, catatan kelaikan, dan foto lapangan Ahli K3
// tetap tersimpan di IndexedDB / LocalStorage saat sinyal terputus, dan otomatis
// tersinkronisasi ke server begitu jaringan kembali aktif.

const DB_NAME = 'urd-offline-sync';
const DB_VERSION = 3;
const STORE_PHOTOS = 'photos';
const STORE_DRAFTS = 'drafts';
const STORE_SYNC_LOGS = 'sync_logs';
const REQUEST_TIMEOUT = 12000;

export function isConnectionFailure(error) {
  return ['ERR_NETWORK', 'ECONNABORTED', 'ETIMEDOUT'].includes(error?.code) ||
    [502, 503, 504].includes(error?.response?.status);
}

function signalQueueChange() {
  window.dispatchEvent(new Event('urd-offline-queue-changed'));
}

function openSyncDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB tidak didukung pada browser ini'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PHOTOS)) {
        db.createObjectStore(STORE_PHOTOS, { keyPath: 'id', autoIncrement: true });
      }
      if (!db.objectStoreNames.contains(STORE_DRAFTS)) {
        db.createObjectStore(STORE_DRAFTS, { keyPath: 'inspectionId' });
      }
      if (!db.objectStoreNames.contains(STORE_SYNC_LOGS)) {
        db.createObjectStore(STORE_SYNC_LOGS, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function runDb(storeName, mode, fn) {
  return openSyncDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        try {
          const tx = db.transaction(storeName, mode);
          const store = tx.objectStore(storeName);
          const result = fn(store);
          tx.oncomplete = () => {
            db.close();
            resolve(result ? result.result : undefined);
          };
          tx.onabort = () => {
            db.close();
            reject(tx.error || new Error('Penyimpanan perangkat gagal.'));
          };
        } catch (err) {
          db.close();
          reject(err);
        }
      })
  );
}

// -----------------------------------------------------------------------------
// PENGELOLAAN DRAF FORM INSPEKSI OFFLINE
// -----------------------------------------------------------------------------

export async function enqueueOfflineDraft(inspectionId, payload, userId) {
  const entry = { inspectionId, payload, userId, updatedAt: Date.now(), revision: crypto.randomUUID() };
  const mergeBapRequest = (previous) => {
    if (previous?.userId === userId && previous?.payload?.prepareBapDraft) {
      entry.payload = { ...payload, prepareBapDraft: true };
    }
  };
  try {
    await runDb(STORE_DRAFTS, 'readwrite', (store) => {
      const request = store.get(inspectionId);
      request.onsuccess = () => {
        mergeBapRequest(request.result);
        store.put(entry);
      };
      return request;
    });
  } catch {
    const key = `urd_offline_draft_${inspectionId}`;
    mergeBapRequest(JSON.parse(localStorage.getItem(key) || 'null'));
    localStorage.setItem(key, JSON.stringify(entry));
  }
  signalQueueChange();
}

export async function listOfflineDrafts() {
  const entries = await runDb(STORE_DRAFTS, 'readonly', (store) => store.getAll()).catch(() => []);
  const byId = new Map(entries.map((entry) => [entry.inspectionId, entry]));
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith('urd_offline_draft_')) continue;
      const draft = JSON.parse(localStorage.getItem(key));
      if (draft?.inspectionId && (byId.get(draft.inspectionId)?.updatedAt ?? 0) < draft.updatedAt) {
        byId.set(draft.inspectionId, draft);
      }
    }
  } catch {
    // IndexedDB is the primary store.
  }
  return [...byId.values()];
}

export async function removeOfflineDraft(inspectionId, syncedDraft) {
  await runDb(STORE_DRAFTS, 'readwrite', (store) => {
    const request = store.get(inspectionId);
    request.onsuccess = () => {
      const current = request.result;
      if (!syncedDraft || (current?.revision === syncedDraft.revision &&
          current?.updatedAt === syncedDraft.updatedAt)) store.delete(inspectionId);
    };
    return request;
  }).catch(() => {});
  try {
    const key = `urd_offline_draft_${inspectionId}`;
    const legacy = JSON.parse(localStorage.getItem(key) || 'null');
    if (!syncedDraft || (legacy && (legacy.revision === syncedDraft.revision || legacy.updatedAt < syncedDraft.updatedAt))) localStorage.removeItem(key);
  } catch {
    // Storage for legacy drafts may be restricted.
  }
  signalQueueChange();
}

// -----------------------------------------------------------------------------
// PENGELOLAAN FOTO LAPANGAN OFFLINE
// -----------------------------------------------------------------------------

export async function enqueueOfflinePhoto({ inspectionId, file, caption, docCategory = null, docCategoryId = null, userId, uploadId = crypto.randomUUID() }) {
  const bytes = await file.arrayBuffer();
  const id = await runDb(STORE_PHOTOS, 'readwrite', (store) =>
    store.add({
      inspectionId,
      bytes,
      fileName: file.name || 'foto-lapangan',
      mimeType: file.type,
      caption: caption || '',
      userId,
      uploadId,
      docCategory,
      docCategoryId,
      queuedAt: Date.now()
    })
  );
  signalQueueChange();
  return id;
}

export async function listOfflinePhotos(inspectionId = null) {
  try {
    const all = await runDb(STORE_PHOTOS, 'readonly', (store) => store.getAll());
    if (!all) return [];
    const photos = inspectionId ? all.filter((item) => item.inspectionId === inspectionId) : all;
    return photos.map(({ bytes, fileName, mimeType, ...photo }) => ({
      ...photo,
      file: photo.file || new File([bytes], fileName, { type: mimeType })
    }));
  } catch {
    return [];
  }
}

export async function removeOfflinePhoto(id) {
  await runDb(STORE_PHOTOS, 'readwrite', (store) => store.delete(id));
  signalQueueChange();
}

// -----------------------------------------------------------------------------
// RINGKASAN DATA PENDING
// -----------------------------------------------------------------------------

function belongsToUser(item, userId) {
  if (!userId) return false;
  if (item.userId) return item.userId === userId;
  // Older entries carry only an inspection ID. Require an account-scoped snapshot.
  return Boolean(readInspectionCache(userId, item.inspectionId));
}

export async function getPendingSyncSummary(userId) {
  const [allDrafts, allPhotos] = await Promise.all([
    listOfflineDrafts().catch(() => []),
    listOfflinePhotos().catch(() => [])
  ]);
  const drafts = allDrafts.filter((item) => belongsToUser(item, userId));
  const photos = allPhotos.filter((item) => belongsToUser(item, userId));

  return {
    pendingDraftsCount: drafts.length,
    pendingPhotosCount: photos.length,
    totalPending: drafts.length + photos.length,
    drafts,
    photos
  };
}

// -----------------------------------------------------------------------------
// PENGELOLAAN LOG RIWAYAT SINKRONISASI
// -----------------------------------------------------------------------------

export async function recordSyncLog(entry) {
  const log = {
    id: 'sync_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    timestamp: Date.now(),
    status: entry.status || (entry.errors?.length ? 'FAILED' : 'SUCCESS'),
    syncedDrafts: entry.syncedDrafts || 0,
    syncedPhotos: entry.syncedPhotos || 0,
    totalSynced: (entry.syncedDrafts || 0) + (entry.syncedPhotos || 0),
    errors: entry.errors || [],
    trigger: entry.trigger || 'MANUAL'
  };
  try {
    await runDb(STORE_SYNC_LOGS, 'readwrite', (store) => store.add(log));
  } catch {
    try {
      const existing = JSON.parse(localStorage.getItem('urd_sync_logs') || '[]');
      existing.unshift(log);
      localStorage.setItem('urd_sync_logs', JSON.stringify(existing.slice(0, 30)));
    } catch {
      // fallback best-effort
    }
  }
  return log;
}

export async function listSyncLogs() {
  try {
    const list = await runDb(STORE_SYNC_LOGS, 'readonly', (store) => store.getAll());
    if (list && list.length) {
      return list.sort((a, b) => b.timestamp - a.timestamp).slice(0, 30);
    }
  } catch {
    // fallback
  }
  try {
    const raw = localStorage.getItem('urd_sync_logs');
    if (raw) return JSON.parse(raw);
  } catch {
    // fallback
  }
  return [];
}

export async function clearSyncLogs() {
  try {
    await runDb(STORE_SYNC_LOGS, 'readwrite', (store) => store.clear());
  } catch {
    // fallback
  }
  try {
    localStorage.removeItem('urd_sync_logs');
  } catch {
    // fallback
  }
}

export async function clearOfflineUserData() {
  const prefixes = [
    'urd:inspection-draft:',
    'urd_offline_draft_',
    'urd_offline_dashboard_',
    'urd_offline_inspection_'
  ];
  try {
    for (let index = localStorage.length - 1; index >= 0; index -= 1) {
      const key = localStorage.key(index);
      if (key && prefixes.some((prefix) => key.startsWith(prefix))) {
        localStorage.removeItem(key);
      }
    }
    localStorage.removeItem('urd_sync_logs');
    sessionStorage.removeItem('urd_active_inspection_id');
  } catch {
    // Storage may be unavailable in restricted browsing contexts.
  }
  try {
    await runDb(STORE_DRAFTS, 'readwrite', (store) => store.clear());
  } catch {
    // Ignore unavailable IndexedDB.
  }
  try {
    await runDb(STORE_PHOTOS, 'readwrite', (store) => store.clear());
  } catch {
    // Ignore unavailable IndexedDB.
  }
  try {
    await runDb(STORE_SYNC_LOGS, 'readwrite', (store) => store.clear());
  } catch {
    // Ignore unavailable IndexedDB.
  }
  try {
    await new Promise((resolve) => {
      if (typeof indexedDB === 'undefined') {
        resolve();
        return;
      }
      const request = indexedDB.deleteDatabase('urd-offline');
      request.onsuccess = () => resolve();
      request.onerror = () => resolve();
      request.onblocked = () => resolve();
    });
  } catch {
    // Ignore legacy queue cleanup errors.
  }
  signalQueueChange();
}

export async function exportOfflineDraftJson(inspectionId, userId) {
  const { drafts } = await getPendingSyncSummary(userId);
  const draft = drafts.find((d) => d.inspectionId === inspectionId);
  if (!draft) return null;
  return JSON.stringify(draft, null, 2);
}

// -----------------------------------------------------------------------------
// MESIN SINKRONISASI OTOMATIS (AUTO-SYNC ENGINE)
// -----------------------------------------------------------------------------

let activeSync;

export async function performAutoSync(apiInstance, trigger = 'AUTO', userId, signal) {
  // Wait for any in-flight sync, then drain again so work enqueued mid-sync
  // (for example a draft saved right before final submit) is also sent.
  while (activeSync) {
    try {
      await activeSync;
    } catch {
      // The next drain reports fresh errors.
    }
  }
  const run = drainQueue(apiInstance, trigger, userId, signal).finally(() => {
    if (activeSync === run) activeSync = null;
  });
  activeSync = run;
  return run;
}

async function drainQueue(apiInstance, trigger, userId, signal) {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { skipped: true, reason: 'offline' };
  }
  let syncedDrafts = 0;
  let syncedPhotos = 0;
  const errors = [];

  const { drafts, photos } = await getPendingSyncSummary(userId);
  if (!drafts.length && !photos.length) return { skipped: true, reason: 'empty' };
  for (const d of drafts) {
    if (signal?.aborted) break;
    try {
      await apiInstance.put(`/inspections/${d.inspectionId}/draft`, d.payload, { timeout: REQUEST_TIMEOUT, signal });
      await removeOfflineDraft(d.inspectionId, d);
      syncedDrafts += 1;
    } catch (err) {
      errors.push({ type: 'draft', id: d.inspectionId, error: err?.message });
      if (isConnectionFailure(err) || signal?.aborted) break;
    }
  }

  const PHOTO_CONCURRENCY = 3;
  let connectionInterrupted = false;
  for (let i = 0; i < photos.length && !signal?.aborted && !connectionInterrupted; i += PHOTO_CONCURRENCY) {
    const batch = photos.slice(i, i + PHOTO_CONCURRENCY);
    await Promise.all(
      batch.map(async (p) => {
        try {
          const fd = new FormData();
          fd.append('photo', p.file);
          if (p.caption) fd.append('caption', p.caption);
          if (p.uploadId) fd.append('uploadId', p.uploadId);
          if (p.docCategory) fd.append('docCategory', p.docCategory);
          if (p.docCategoryId) fd.append('docCategoryId', String(p.docCategoryId));
          await apiInstance.post(`/inspections/${p.inspectionId}/photos`, fd, {
            timeout: REQUEST_TIMEOUT,
            signal
          });
          await removeOfflinePhoto(p.id);
          syncedPhotos += 1;
        } catch (err) {
          errors.push({ type: 'photo', id: p.id, error: err?.message });
          connectionInterrupted ||= isConnectionFailure(err);
        }
      })
    );
  }

  // Jika ada data yang berhasil disinkronisasi, pancarkan event global
  if (syncedDrafts > 0 || syncedPhotos > 0) {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('urd-offline-synced', {
          detail: { syncedDrafts, syncedPhotos, errors }
        })
      );
    }
  }

  const totalSynced = syncedDrafts + syncedPhotos;
  const finalStatus = errors.length === 0 ? 'SUCCESS' : (totalSynced > 0 ? 'PARTIAL' : 'FAILED');

  // Catat log riwayat sinkronisasi
  await recordSyncLog({
    status: finalStatus,
    syncedDrafts,
    syncedPhotos,
    errors,
    trigger
  }).catch(() => {});

  return {
    success: true,
    status: finalStatus,
    syncedDrafts,
    syncedPhotos,
    totalSynced,
    errors
  };
}

// -----------------------------------------------------------------------------
// EVENT LISTENER JARINGAN OTOMATIS (GLOBAL ONLINE LISTENER)
// -----------------------------------------------------------------------------

export function setupAutoSyncListener(apiInstance, userId) {
  const controller = new AbortController();
  let queuedTimer;
  const sync = () => {
    if (document.visibilityState !== 'hidden') {
      void performAutoSync(apiInstance, 'AUTO', userId, controller.signal).catch(() => {});
    }
  };
  const scheduleSync = () => {
    clearTimeout(queuedTimer);
    queuedTimer = window.setTimeout(sync, 1500);
  };

  window.addEventListener('online', sync);
  window.addEventListener('focus', sync);
  window.addEventListener('urd-offline-queue-changed', scheduleSync);
  document.addEventListener('visibilitychange', sync);
  const retryTimer = window.setInterval(sync, 15000);
  sync();

  return () => {
    controller.abort();
    clearTimeout(queuedTimer);
    clearInterval(retryTimer);
    window.removeEventListener('online', sync);
    window.removeEventListener('focus', sync);
    window.removeEventListener('urd-offline-queue-changed', scheduleSync);
    document.removeEventListener('visibilitychange', sync);
  };
}
