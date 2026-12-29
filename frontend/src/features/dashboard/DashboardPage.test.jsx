import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DashboardPage } from './DashboardPage.jsx';
import { api } from '../../lib/api/axios.js';

vi.mock('../../app/providers/AuthProvider.jsx', () => ({
  useAuth: () => ({ user: { id: 'user-1', fullName: 'Admin Kantor', role: 'ADMIN_KANTOR' } })
}));

vi.mock('../../lib/api/axios.js', () => ({
  api: { get: vi.fn() }
}));

vi.mock('./components/InspectorDashboardView.jsx', () => ({
  InspectorDashboardView: () => <div>InspectorView</div>
}));
vi.mock('./components/MarketingDashboardView.jsx', () => ({
  MarketingDashboardView: () => <div>MarketingView</div>
}));
vi.mock('./components/SuperAdminDashboardView.jsx', () => ({
  SuperAdminDashboardView: () => <div>SuperAdminView</div>
}));
vi.mock('./components/ManagementDashboardView.jsx', () => ({
  ManagementDashboardView: ({ data }) => <div>ManagementView:{JSON.stringify(data)}</div>
}));

describe('DashboardPage offline cache and refresh failure', () => {
  beforeEach(() => {
    localStorage.clear();
    api.get.mockReset();
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.clearAllMocks();
  });

  it('reads the cached summary for the active period and shows the offline banner', async () => {
    localStorage.setItem(
      'urd_offline_dashboard_user-1:30D',
      JSON.stringify({ data: { cachedMetric: 7 }, cachedAt: Date.now() })
    );
    api.get.mockRejectedValue(Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' }));

    render(<DashboardPage />);

    expect(await screen.findByText('ManagementView:{"cachedMetric":7}')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Mode Offline');
  });

  it('keeps latest data visible with an inline retry banner when refresh fails', async () => {
    api.get
      .mockResolvedValueOnce({ data: { metric: 1 } })
      .mockRejectedValueOnce({ response: { status: 500, data: { error: { message: 'Layanan sibuk' } } } })
      .mockResolvedValueOnce({ data: { metric: 2 } });

    render(<DashboardPage />);
    expect(await screen.findByText('ManagementView:{"metric":1}')).toBeInTheDocument();

    fireEvent(window, new Event('online'));

    const retry = await screen.findByRole('button', { name: 'Coba Lagi' });
    expect(screen.getByRole('alert')).toHaveTextContent('Gagal memperbarui data terbaru: Layanan sibuk');
    expect(screen.getByText('ManagementView:{"metric":1}')).toBeInTheDocument();

    fireEvent.click(retry);
    await waitFor(() => {
      expect(screen.getByText('ManagementView:{"metric":2}')).toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: 'Coba Lagi' })).not.toBeInTheDocument();
  });
});
