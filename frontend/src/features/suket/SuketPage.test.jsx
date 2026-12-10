import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router';
import { FeedbackProvider } from '../../components/ui/FeedbackProvider.jsx';
import { api } from '../../lib/api/axios.js';
import { SuketPage } from './SuketPage.jsx';

vi.mock('../../app/providers/AuthProvider.jsx', () => ({
  useAuth: () => ({ user: { id: 'admin-1', role: 'ADMIN_KANTOR' } })
}));

vi.mock('../../lib/api/axios.js', () => ({
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn() }
}));

describe('SuketPage registration queue', () => {
  it('opens the selected LHPP task with the matching object prefilled', async () => {
    api.get.mockImplementation((path) => {
      if (path === '/suket') return Promise.resolve({ data: { items: [] } });
      if (path === '/objects') {
        return Promise.resolve({
          data: { items: [{ id: 'object-1', name: 'Forklift', client_name: 'PT Klien', serial_number: 'SN-1' }] }
        });
      }
      if (path === '/lhpp') {
        return Promise.resolve({
          data: {
            items: [
              { id: 'lhpp-1', object_id: 'object-1', lhpp_no: 'LHPP/2026/001', object_name: 'Forklift', status: 'FINAL' }
            ]
          }
        });
      }
      if (path === '/dashboard/work-queue') {
        return Promise.resolve({
          data: {
            items: [
              {
                id: 'suket-pending-1',
                type: 'SUKET_RECORDING',
                title: 'Suket Disnaker Belum Dicatat: Forklift',
                description: 'LHPP LHPP/2026/001 terbit tapi belum memiliki registrasi Suket.',
                objectId: 'object-1',
                lhppId: 'lhpp-1',
                lhppNo: 'LHPP/2026/001'
              }
            ]
          }
        });
      }
      return Promise.reject(new Error(`Unexpected API request: ${path}`));
    });

    render(
      <FeedbackProvider>
        <MemoryRouter initialEntries={['/app/suket?view=register&lhppId=lhpp-1&objectId=object-1']}>
          <Routes>
            <Route path="/app/suket" element={<SuketPage />} />
          </Routes>
        </MemoryRouter>
      </FeedbackProvider>
    );

    const task = await screen.findByText('Suket Disnaker Belum Dicatat: Forklift');
    expect(task.closest('[data-highlighted="true"]')).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: 'Catat Suket' }));

    expect(await screen.findByRole('dialog', { name: 'Catat Pengajuan Suket K3' })).toBeInTheDocument();
    expect(screen.getByLabelText('Objek Uji K3 *')).toHaveValue('object-1');
    expect(screen.getByLabelText('Referensi Dokumen LHPP')).toHaveValue('lhpp-1');
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/dashboard/work-queue'));
  });
});