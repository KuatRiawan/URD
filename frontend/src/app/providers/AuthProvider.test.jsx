import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AuthProvider, useAuth } from './AuthProvider.jsx';
import { api } from '../../lib/api/axios.js';
import { clearOfflineUserData } from '../../lib/utils/offline-sync.js';
import { clearInspectionCache } from '../../lib/utils/inspection-offline-cache.js';

vi.mock('../../lib/api/axios.js', () => ({
  api: { post: vi.fn() },
  setAccessToken: vi.fn(),
  setOnUnauthorized: vi.fn(),
  performRefresh: vi.fn().mockResolvedValue({ user: { id: 'u-1', fullName: 'Pengguna Uji' } })
}));

vi.mock('../../lib/utils/offline-sync.js', () => ({
  clearOfflineUserData: vi.fn().mockResolvedValue(undefined)
}));

vi.mock('../../lib/utils/inspection-offline-cache.js', () => ({
  clearInspectionCache: vi.fn()
}));

function LogoutProbe() {
  const { user, logout } = useAuth();
  return (
    <div>
      <span>{user ? user.fullName : 'tamu'}</span>
      <button type="button" onClick={logout}>Keluar</button>
    </div>
  );
}

describe('AuthProvider logout', () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.clearAllMocks();
  });

  it('clears local session and offline data even when the logout request fails', async () => {
    localStorage.setItem('urd_auth_user', JSON.stringify({ id: 'u-1', fullName: 'Pengguna Uji' }));
    api.post.mockRejectedValueOnce(new Error('Server tidak terjangkau'));

    render(
      <AuthProvider>
        <LogoutProbe />
      </AuthProvider>
    );

    expect(await screen.findByText('Pengguna Uji')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Keluar' }));

    await waitFor(() => {
      expect(clearOfflineUserData).toHaveBeenCalledTimes(1);
    });
    expect(api.post).toHaveBeenCalledWith('/auth/logout');
    expect(clearInspectionCache).toHaveBeenCalled();
    expect(localStorage.getItem('urd_auth_user')).toBeNull();
    expect(screen.getByText('tamu')).toBeInTheDocument();
  });
});
