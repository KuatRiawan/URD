import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { FeedbackProvider } from '../../components/ui/FeedbackProvider.jsx';
import { RemindersPage } from './RemindersPage.jsx';
import { ObjectsPage } from '../objects/ObjectsPage.jsx';
import { ClientsPage } from '../clients/ClientsPage.jsx';
import { api } from '../../lib/api/axios.js';

vi.mock('../../lib/api/axios.js', () => ({
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() }
}));

const auth = vi.hoisted(() => ({ user: { id: 'mkt-1', role: 'MARKETING' } }));
vi.mock('../../app/providers/AuthProvider.jsx', () => ({ useAuth: () => auth }));

beforeEach(() => {
  vi.resetAllMocks();
  auth.user = { id: 'mkt-1', role: 'MARKETING' };
});

function renderWithFeedback(element, initialEntries = ['/']) {
  return render(
    <FeedbackProvider>
      <MemoryRouter initialEntries={initialEntries}>{element}</MemoryRouter>
    </FeedbackProvider>
  );
}

describe('Konfirmasi Booking Perpanjangan', () => {
  it('RemindersPage meminta konfirmasi sebelum membuat Booking perpanjangan', async () => {
    api.get.mockImplementation(async (url) => {
      if (url === '/reminders') {
        return {
          data: {
            unitReminders: [
              {
                object_id: 'obj-1',
                object_name: 'Forklift 3 Ton',
                serial_number: 'SN-FL-01',
                client_name: 'PT Uji Perpanjangan',
                effective_valid_until: '2026-12-20T00:00:00.000Z',
                days_remaining: -10,
                expiry_state: 'SUDAH_KEDALUWARSA'
              }
            ],
            missingValidityItems: [],
            competencyItems: []
          }
        };
      }
      if (url === '/reminders/client-channels') return { data: null };
      if (url === '/reminders/client-log') return { data: { items: [] } };
      return { data: {} };
    });
    api.post.mockResolvedValue({
      data: { order: { order_no: 'ORD/202612/0099' } }
    });

    renderWithFeedback(<RemindersPage />, ['/app/reminders']);

    const trigger = (await screen.findAllByRole('button', { name: /Buat Booking Perpanjangan/i }))[0];
    fireEvent.click(trigger);

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Buat Booking Perpanjangan?');
    expect(dialog).toHaveTextContent('Forklift 3 Ton');
    expect(dialog).toHaveTextContent('SN-FL-01');
    expect(dialog).toHaveTextContent('PT Uji Perpanjangan');
    expect(api.post).not.toHaveBeenCalled();

    // Batal -> tidak memanggil API
    fireEvent.click(within(dialog).getByRole('button', { name: 'Batal' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(api.post).not.toHaveBeenCalled();

    // Konfirmasi -> memanggil API
    fireEvent.click(trigger);
    const confirmDialog = await screen.findByRole('dialog');
    fireEvent.click(within(confirmDialog).getByRole('button', { name: 'Ya, Buat Booking' }));

    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith('/reminders/units/obj-1/create-renewal-order')
    );
  });

  it('ObjectsPage meminta konfirmasi dan menampilkan notifikasi sukses saat dikonfirmasi', async () => {
    api.get.mockImplementation(async (url) => {
      if (url === '/objects/categories') return { data: { categories: [{ id: 1, code: 'PAA', name: 'PAA' }] } };
      if (url === '/clients') return { data: { items: [{ id: 'cli-1', name: 'PT Maju Jaya' }] } };
      if (url === '/objects') {
        return {
          data: {
            total: 1,
            items: [
              {
                id: 'obj-2',
                name: 'Overhead Crane 5T',
                category_code: 'PAA',
                category_name: 'PAA',
                serial_number: 'SN-OC-05',
                client_name: 'PT Maju Jaya',
                active_suket_no: 'SKT-005',
                active_suket_valid_until: '2026-01-01T00:00:00.000Z'
              }
            ]
          }
        };
      }
      return { data: {} };
    });
    api.post.mockResolvedValue({
      data: { order: { order_no: 'ORD/202612/0100' } }
    });

    renderWithFeedback(
      <Routes>
        <Route path="/app/objects" element={<ObjectsPage />} />
        <Route path="/app/orders" element={<div>Halaman Booking</div>} />
      </Routes>,
      ['/app/objects']
    );

    const trigger = await screen.findByRole('button', { name: /Buat Booking perpanjangan untuk Overhead Crane 5T/i });
    fireEvent.click(trigger);

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Buat Booking Perpanjangan?');
    expect(dialog).toHaveTextContent('Overhead Crane 5T');
    expect(api.post).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Batal' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(api.post).not.toHaveBeenCalled();

    fireEvent.click(trigger);
    const confirmDialog = await screen.findByRole('dialog');
    fireEvent.click(within(confirmDialog).getByRole('button', { name: 'Ya, Buat Booking' }));

    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith('/reminders/units/obj-2/create-renewal-order')
    );
    expect(await screen.findByText(/Draf Booking perpanjangan berhasil dibuat: ORD\/202612\/0100/i)).toBeVisible();
    expect(await screen.findByText('Halaman Booking')).toBeVisible();
  });

  it('ClientsPage meminta konfirmasi sebelum membuat Booking perpanjangan dari detail klien', async () => {
    api.get.mockImplementation(async (url) => {
      if (url === '/clients') {
        return {
          data: {
            total: 1,
            items: [{ id: 'cli-1', name: 'PT Sejahtera', is_active: true }]
          }
        };
      }
      if (url === '/clients/cli-1') {
        return {
          data: {
            client: { id: 'cli-1', name: 'PT Sejahtera', is_active: true },
            contacts: [],
            locations: [],
            orders: [],
            objects: [
              {
                id: 'obj-3',
                name: 'Boiler 1000 Kg',
                category_code: 'PUBT',
                serial_number: 'SN-BL-03'
              }
            ]
          }
        };
      }
      return { data: {} };
    });
    api.post.mockResolvedValue({
      data: { order: { order_no: 'ORD/202612/0101' } }
    });

    renderWithFeedback(
      <Routes>
        <Route path="/app/clients/:clientId" element={<ClientsPage />} />
        <Route path="/app/orders" element={<div>Halaman Booking</div>} />
      </Routes>,
      ['/app/clients/cli-1']
    );

    const equipTab = await screen.findByRole('button', { name: /Inventaris Alat/i });
    fireEvent.click(equipTab);

    const trigger = await screen.findByRole('button', { name: /Booking Perpanjangan/i });
    fireEvent.click(trigger);

    const confirmDialog = await screen.findByRole('dialog', { name: 'Buat Booking Perpanjangan?' });
    expect(confirmDialog).toHaveTextContent('Buat Booking Perpanjangan?');
    expect(confirmDialog).toHaveTextContent('Boiler 1000 Kg');
    expect(confirmDialog).toHaveTextContent('SN-BL-03');
    expect(api.post).not.toHaveBeenCalled();

    fireEvent.click(within(confirmDialog).getByRole('button', { name: 'Batal' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Buat Booking Perpanjangan?' })).toBeNull());
    expect(api.post).not.toHaveBeenCalled();

    fireEvent.click(trigger);
    const confirmDialog2 = await screen.findByRole('dialog', { name: 'Buat Booking Perpanjangan?' });
    fireEvent.click(within(confirmDialog2).getByRole('button', { name: 'Ya, Buat Booking' }));

    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith('/reminders/units/obj-3/create-renewal-order')
    );
    expect(await screen.findByText('Halaman Booking')).toBeVisible();
  });
});
