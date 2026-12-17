import { beforeEach, expect, it, vi } from 'vitest';
import { clearInspectionCache, prepareOfflineInspections, readInspectionCache } from './inspection-offline-cache.js';

beforeEach(() => localStorage.clear());

it('only reads existing drafts on the selected activities and scopes them to their account', async () => {
  const api = {
    get: vi.fn().mockResolvedValue({ data: { inspection: { id: 'draft-a', activity_id: 'activity-a' } } }),
    post: vi.fn()
  };
  const assignedUnits = [
    { object_id: 'same-unit', activity_id: 'activity-a', inspection_id: 'draft-a', inspection_status: 'DRAF' },
    { object_id: 'same-unit', activity_id: 'activity-b' }
  ];
  expect(await prepareOfflineInspections({ api, userId: 'inspector-a', assignedUnits, force: true }))
    .toEqual({ ready: 1, attempted: 1, withoutDraft: 1 });
  expect(api.get).toHaveBeenCalledExactlyOnceWith('/inspections/draft-a', { timeout: 8000 });
  expect(api.post).not.toHaveBeenCalled();
  expect(readInspectionCache('inspector-a', 'draft-a').data.inspection.activity_id).toBe('activity-a');
  expect(readInspectionCache('inspector-b', 'draft-a')).toBeNull();
  clearInspectionCache();
  expect(readInspectionCache('inspector-a', 'draft-a')).toBeNull();
});
