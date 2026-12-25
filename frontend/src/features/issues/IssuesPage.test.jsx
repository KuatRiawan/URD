import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { IssuesPage } from './IssuesPage.jsx';
import { FeedbackProvider } from '../../components/ui/FeedbackProvider.jsx';
import { api } from '../../lib/api/axios.js';

const user = vi.hoisted(() => ({ id: 'user-1', role: 'INSPECTOR' }));
vi.mock('../../app/providers/AuthProvider.jsx', () => ({
  useAuth: () => ({ user })
}));

vi.mock('../../lib/api/axios.js', () => ({ api: { get: vi.fn(), post: vi.fn(), patch: vi.fn() } }));

describe('IssuesPage recovery states', () => {
  afterEach(() => {
    user.role = 'INSPECTOR';
    cleanup();
    vi.clearAllMocks();
  });

  const renderPage = () => render(
    <FeedbackProvider>
      <MemoryRouter><IssuesPage /></MemoryRouter>
    </FeedbackProvider>
  );

  it('Marketing dapat memantau tanpa kontrol tulis atau unduh bukti', async () => {
    user.role = 'MARKETING';
    api.get.mockImplementation(async path => ({ data: path === '/issues'
      ? { items: [{ id: 'kdl-1', status: 'DILAPORKAN', title: 'Kendala uji' }] }
      : { events: [{ id: 'ev-1', event_type: 'BUKTI_DITAMBAHKAN', note: 'Bukti ditambahkan: undefined' }],
          evidence: [{ id: 'f-1', original_name: 'bukti.png' }] } }));
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Lihat Rincian' }));
    expect(await screen.findByText('Bukti ditambahkan')).toBeInTheDocument();
    expect(screen.queryByText(/undefined/)).toBeNull();
    expect(screen.queryByRole('button', { name: /Laporkan Kendala|Unduh bukti|Simpan tindak lanjut/ })).toBeNull();
  });

  it('keeps issue reports visible when the separate booking list request fails', async () => {
    api.get.mockImplementation((path) => {
      if (path === '/issues') return Promise.resolve({ data: { items: [{
        id: 'issue-1', issue_no: 'KDL-001', issue_type: 'OTHER', status: 'DILAPORKAN',
        priority: 'NORMAL', title: 'Kendala lokasi', description: 'Lokasi berubah saat tim tiba.',
        order_no: 'ORD-001', client_name: 'Klien Uji', reporter_name: 'Inspector Uji', created_at: '2026-10-31T09:00:00Z'
      }] } });
      return Promise.reject(new Error('Booking tidak tersedia'));
    });

    renderPage();

    expect(await screen.findByText('Kendala lokasi')).toBeInTheDocument();
    expect(screen.queryByText('Gagal memuat laporan kendala.')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Laporkan Kendala' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Daftar Booking belum dapat dimuat');
  });

  it('does not present an empty state when loading issue reports fails', async () => {
    api.get.mockImplementation((path) => path === '/issues'
      ? Promise.reject({ response: { data: { message: 'Layanan kendala sedang tidak tersedia.' } } })
      : Promise.resolve({ data: { items: [] } }));

    renderPage();

    expect(await screen.findByText('Layanan kendala sedang tidak tersedia.')).toBeInTheDocument();
    expect(screen.queryByText('Belum ada laporan kendala')).not.toBeInTheDocument();
  });
});

it('retries the evidence upload without creating a second report', async () => {
  api.get.mockImplementation(async path => ({
    data: path === '/orders' ? { items: [{ id: 'order-1', order_no: 'ORD/01' }] } : { items: [] }
  }));
  api.post.mockResolvedValueOnce({ data: { issue: { id: 'issue-1', issue_no: 'KDL-001' } } })
    .mockRejectedValueOnce(new Error('Offline')).mockResolvedValueOnce({ data: {} });
  const view = render(<FeedbackProvider><MemoryRouter><IssuesPage /></MemoryRouter></FeedbackProvider>);
  try {
    await screen.findByText('Belum ada laporan kendala');
    expect(api.get.mock.calls.filter(([url]) => url === '/orders')).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Laporkan Kendala' }));
    await screen.findByRole('option', { name: /ORD\/01/ });
    fireEvent.change(screen.getByLabelText(/Booking terkait/), { target: { value: 'order-1' } });
    fireEvent.change(screen.getByLabelText(/Judul/), { target: { value: 'Akses tertutup' } });
    fireEvent.change(screen.getByLabelText(/Keterangan dan/), { target: { value: 'Perlu izin masuk.' } });
    fireEvent.change(screen.getByLabelText(/Tambahkan bukti/), {
      target: { files: [new File(['data'], 'bukti.pdf', { type: 'application/pdf' })] }
    });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan Laporan' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('KDL-001 sudah tersimpan');
    fireEvent.click(await screen.findByRole('button', { name: 'Unggah ulang bukti' }));
    await screen.findByText(/KDL-001 tersimpan dan diteruskan/);
    expect(api.post.mock.calls.map(([url]) => url)).toEqual(['/issues', '/issues/issue-1/evidence', '/issues/issue-1/evidence']);
  } finally {
    view.unmount();
  }
});
