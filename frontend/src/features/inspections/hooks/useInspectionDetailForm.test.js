import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { useInspectionDetailForm } from './useInspectionDetailForm.js';
import { api } from '../../../lib/api/axios.js';
import { loadLocalDraft } from '../../../lib/utils/draft-storage.js';

vi.mock('../../../lib/api/axios.js', () => ({
  api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn() }
}));

vi.mock('../../../lib/utils/draft-storage.js', () => ({
  clearLocalDraft: vi.fn(),
  loadLocalDraft: vi.fn(),
  saveLocalDraft: vi.fn()
}));

vi.mock('../../../lib/utils/image.js', () => ({
  compressImage: vi.fn()
}));

vi.mock('../../../lib/utils/offline-sync.js', () => ({
  enqueueOfflineDraft: vi.fn().mockResolvedValue(undefined),
  enqueueOfflinePhoto: vi.fn(),
  getPendingSyncSummary: vi.fn().mockResolvedValue({ drafts: [], photos: [], totalPending: 0 }),
  isConnectionFailure: () => false,
  performAutoSync: vi.fn().mockResolvedValue({ skipped: true })
}));

vi.mock('./useInspectionSignatures.js', () => ({
  useInspectionSignatures: () => ({ initSignatures: vi.fn() })
}));

describe('useInspectionDetailForm draft restore', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('restores checklist results that only contain a date value', async () => {
    loadLocalDraft.mockReturnValue({
      results: {
        'item-1': {
          itemId: 'item-1',
          choiceValue: null,
          numberValue: '',
          textValue: '',
          dateValue: '2026-12-28',
          note: ''
        }
      },
      savedAt: Date.now()
    });
    api.get.mockResolvedValue({
      data: {
        inspection: { id: 'insp-1', status: 'DRAF', updated_at: '2026-12-28T01:00:00Z' },
        items: [{ id: 'item-1', seq: 1, section: 'Data Umum', label: 'Tanggal Uji', input_type: 'DATE' }],
        results: [],
        docCategories: [],
        photos: []
      }
    });

    const { result } = renderHook(() =>
      useInspectionDetailForm({
        inspectionId: 'insp-1',
        user: { id: 'inspector-1', role: 'INSPECTOR' },
        onSaved: vi.fn(),
        confirm: vi.fn().mockResolvedValue(true)
      })
    );

    await waitFor(() => {
      expect(result.current.draftResults['item-1']?.dateValue).toBe('2026-12-28');
    });
    expect(result.current.feedback).toContain('berhasil dipulihkan');
  });
});
