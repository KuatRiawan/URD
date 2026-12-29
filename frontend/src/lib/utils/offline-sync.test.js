import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  enqueueOfflineDraft,
  listOfflineDrafts,
  removeOfflineDraft,
  performAutoSync,
  getPendingSyncSummary,
  recordSyncLog,
  listSyncLogs,
  clearSyncLogs,
  clearOfflineUserData,
  exportOfflineDraftJson
} from './offline-sync.js';

const userId = 'qa-inspector';

describe('Offline Sync Utility (PT Upaya Riksa Daya)', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('stores and retrieves offline drafts via fallback when indexedDB is unavailable', async () => {
    const inspectionId = 'insp-test-001';
    const payload = {
      findings: [{ item: 'Visual check', result: 'BAIK' }],
      generalNotes: 'Pemeriksaan lapangan aman'
    };

    await enqueueOfflineDraft(inspectionId, payload, userId);

    const drafts = await listOfflineDrafts();
    expect(drafts.length).toBeGreaterThanOrEqual(1);
    const found = drafts.find((d) => d.inspectionId === inspectionId);
    expect(found).toBeDefined();
    expect(found.payload.generalNotes).toBe('Pemeriksaan lapangan aman');

    const summary = await getPendingSyncSummary(userId);
    expect(summary.pendingDraftsCount).toBeGreaterThanOrEqual(1);

    await removeOfflineDraft(inspectionId);
    const afterRemove = await listOfflineDrafts();
    const foundAfter = afterRemove.find((d) => d.inspectionId === inspectionId);
    expect(foundAfter).toBeUndefined();
  });

  it('auto-sync drains drafts to backend API instance and dispatches event', async () => {
    const inspectionId = 'insp-sync-002';
    const payload = { test: true };
    await enqueueOfflineDraft(inspectionId, payload, userId);

    const mockApi = {
      put: vi.fn().mockResolvedValue({ data: { success: true } }),
      post: vi.fn().mockResolvedValue({ data: { success: true } })
    };

    const dispatchSpy = vi.spyOn(window, 'dispatchEvent');

    const syncResult = await performAutoSync(mockApi, 'AUTO', userId);
    expect(syncResult.success).toBe(true);
    expect(syncResult.syncedDrafts).toBeGreaterThanOrEqual(1);
    expect(mockApi.put).toHaveBeenCalledWith(
      `/inspections/${inspectionId}/draft`,
      payload,
      expect.objectContaining({ timeout: 12000 })
    );

    expect(dispatchSpy).toHaveBeenCalled();
  });

  it('retains failed items in queue when network error occurs and retries on subsequent sync', async () => {
    const inspectionId = 'insp-sync-fail-003';
    const payload = { testRetry: true };
    await enqueueOfflineDraft(inspectionId, payload, userId);

    const failingApi = {
      put: vi.fn().mockRejectedValue(new Error('Network connection timeout')),
      post: vi.fn()
    };

    const firstResult = await performAutoSync(failingApi, 'AUTO', userId);
    expect(firstResult.success).toBe(true);
    expect(firstResult.syncedDrafts).toBe(0);
    expect(firstResult.errors.length).toBe(1);

    // Verify draft is STILL in queue (not dropped)
    const pendingAfterFailure = await listOfflineDrafts();
    const stillPresent = pendingAfterFailure.find((d) => d.inspectionId === inspectionId);
    expect(stillPresent).toBeDefined();

    // Now network recovers: succeeding API
    const succeedingApi = {
      put: vi.fn().mockResolvedValue({ data: { success: true } }),
      post: vi.fn()
    };

    const secondResult = await performAutoSync(succeedingApi, 'AUTO', userId);
    expect(secondResult.syncedDrafts).toBeGreaterThanOrEqual(1);

    // Verify draft is now removed from queue
    const pendingAfterRecovery = await listOfflineDrafts();
    const removedAfterRecovery = pendingAfterRecovery.find((d) => d.inspectionId === inspectionId);
    expect(removedAfterRecovery).toBeUndefined();
  });

  it('keeps edits saved while an earlier revision is syncing and scopes the queue to its owner', async () => {
    const id = 'insp-revision';
    await enqueueOfflineDraft(id, { generalData: { name: 'First' } }, userId);
    expect((await getPendingSyncSummary('other-inspector')).totalPending).toBe(0);

    const api = {
      put: vi.fn().mockImplementation(async () => {
        await enqueueOfflineDraft(id, { generalData: { name: 'Latest' } }, userId);
      })
    };
    await performAutoSync(api, 'AUTO', userId);
    expect((await getPendingSyncSummary(userId)).drafts[0].payload.generalData.name).toBe('Latest');
  });

  it('skips auto-sync when device is explicitly offline', async () => {
    Object.defineProperty(navigator, 'onLine', {
      value: false,
      configurable: true
    });

    const mockApi = { put: vi.fn(), post: vi.fn() };
    const result = await performAutoSync(mockApi, 'AUTO', userId);
    expect(result.skipped).toBe(true);
    expect(result.reason).toBe('offline');
    expect(mockApi.put).not.toHaveBeenCalled();

    // Restore online
    Object.defineProperty(navigator, 'onLine', {
      value: true,
      configurable: true
    });
  });

  it('records, lists, and clears sync history logs and exports draft JSON', async () => {
    const entry = {
      status: 'SUCCESS',
      syncedDrafts: 2,
      syncedPhotos: 3,
      errors: [],
      trigger: 'MANUAL'
    };

    const recorded = await recordSyncLog(entry);
    expect(recorded.id).toBeDefined();
    expect(recorded.status).toBe('SUCCESS');

    const logs = await listSyncLogs();
    expect(logs.length).toBeGreaterThanOrEqual(1);
    expect(logs[0].totalSynced).toBe(5);

    // Test JSON export helper
    const testId = 'insp-export-test';
    await enqueueOfflineDraft(testId, { testField: 'val123' }, userId);
    const jsonStr = await exportOfflineDraftJson(testId, userId);
    expect(jsonStr).toContain('val123');

    // Test clear logs
    await clearSyncLogs();
    const logsAfterClear = await listSyncLogs();
    expect(logsAfterClear.length).toBe(0);
  });

  it('clearOfflineUserData removes offline drafts, caches, logs, and active session pointers', async () => {
    localStorage.setItem('urd:inspection-draft:u1:insp-1', '{}');
    localStorage.setItem('urd_offline_draft_insp-1', '{}');
    localStorage.setItem('urd_offline_dashboard_u1', '{}');
    localStorage.setItem('urd_offline_inspection_u1_insp-1', '{}');
    localStorage.setItem('urd_sync_logs', '[]');
    localStorage.setItem('urd_auth_user', '{"id":"u1"}');
    localStorage.setItem('unrelated_key', 'keep-me');
    sessionStorage.setItem('urd_active_inspection_id', 'insp-1');

    await clearOfflineUserData();

    expect(localStorage.getItem('urd:inspection-draft:u1:insp-1')).toBeNull();
    expect(localStorage.getItem('urd_offline_draft_insp-1')).toBeNull();
    expect(localStorage.getItem('urd_offline_dashboard_u1')).toBeNull();
    expect(localStorage.getItem('urd_offline_inspection_u1_insp-1')).toBeNull();
    expect(localStorage.getItem('urd_sync_logs')).toBeNull();
    expect(sessionStorage.getItem('urd_active_inspection_id')).toBeNull();
    expect(localStorage.getItem('unrelated_key')).toBe('keep-me');
  });

  it('waits for an in-flight sync and drains drafts enqueued while it was running', async () => {
    await enqueueOfflineDraft('insp-inflight', { step: 1 }, userId);
    let resolveFirstPut;
    const firstPut = new Promise((resolve) => {
      resolveFirstPut = resolve;
    });
    const api = {
      put: vi
        .fn()
        .mockImplementationOnce(() => firstPut)
        .mockResolvedValue({ data: { success: true } }),
      post: vi.fn()
    };

    const firstSync = performAutoSync(api, 'AUTO', userId);
    await vi.waitFor(() => expect(api.put).toHaveBeenCalledTimes(1));

    await enqueueOfflineDraft('insp-late', { step: 2 }, userId);
    const secondSync = performAutoSync(api, 'AUTO', userId);
    resolveFirstPut({ data: { success: true } });

    const [firstResult, secondResult] = await Promise.all([firstSync, secondSync]);
    expect(firstResult.syncedDrafts).toBe(1);
    expect(secondResult.syncedDrafts).toBe(1);
    expect(api.put).toHaveBeenCalledTimes(2);
    expect(api.put).toHaveBeenLastCalledWith(
      '/inspections/insp-late/draft',
      { step: 2 },
      expect.objectContaining({ timeout: 12000 })
    );
    expect((await getPendingSyncSummary(userId)).totalPending).toBe(0);
  });
});

