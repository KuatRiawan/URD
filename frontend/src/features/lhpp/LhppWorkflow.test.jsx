import { beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { LhppPage } from './LhppPage.jsx';
import { api } from '../../lib/api/axios.js';

vi.mock('../../lib/api/axios.js', () => ({
  api: { get: vi.fn(), post: vi.fn() }
}));

const auth = vi.hoisted(() => ({ user: null }));
vi.mock('../../app/providers/AuthProvider.jsx', () => ({ useAuth: () => auth }));

vi.mock('../../components/ui/FeedbackProvider.jsx', () => {
  const toast = vi.fn();
  const confirm = vi.fn();
  return { useToast: () => toast, useConfirm: () => confirm, useFeedback: () => ({ toast, confirm }) };
});

const incoming = {
  id: 'report',
  status: 'MENUNGGU_REVIEW_ADMIN',
  object_name: 'Forklift A',
  source_file_id: 'file-1',
  source_file_name: 'Forklift.docx'
};

beforeEach(() => {
  vi.resetAllMocks();
  auth.user = { id: 'admin', role: 'ADMIN_KANTOR' };
});

it('prioritizes the unfinished BAP and keeps both distribution and Dinas actions available', async () => {
  api.get.mockImplementation(async (url) => ({
    data: url === '/lhpp/report' ? { lhpp: {
      ...incoming, status: 'MENUNGGU_DISTRIBUSI_ADMIN',
      bap_id: 'bap', bap_status: 'DRAF', object_id: 'forklift'
    } } : { items: [] }
  }));

  render(<MemoryRouter initialEntries={['/app/lhpp?lhppId=report']}><LhppPage /></MemoryRouter>);
  const panel = within(await screen.findByRole('region', { name: 'Tindak lanjut LHPP' }));
  const actions = panel.getAllByRole('button');
  expect(actions.map((button) => button.textContent.trim())).toEqual([
    'Buka BAP Unit', 'Catat Pengiriman', 'Catat Pengajuan ke Disnaker'
  ]);
  expect(panel.getByText('BAP unit masih perlu difinalisasi.')).toBeVisible();
  const distribution = await screen.findByRole('region', { name: 'Pengiriman LHPP' });
  distribution.scrollIntoView = vi.fn();
  fireEvent.click(actions[1]);
  expect(distribution).toHaveFocus();
});

it('opens a submitted LHPP directly outside the current filter and forwards it to the qualified AK3', async () => {
  let detail = incoming;
  api.get.mockImplementation(async (url) => {
    if (url === '/lhpp') return { data: { items: [] } };
    if (url === '/lhpp/report') return { data: { lhpp: detail } };
    if (url === '/lhpp/eligible-ak3') return { data: { items: [{ id: 'ak3', full_name: 'Pengesah Uji' }] } };
    throw new Error(url);
  });
  api.post.mockImplementation(async () => {
    detail = { ...detail, status: 'MENUNGGU_PENGESAHAN_AK3', specialist_ak3_id: 'ak3' };
    return { data: { lhpp: detail } };
  });

  render(<MemoryRouter initialEntries={['/app/lhpp?status=DRAF&lhppId=report']}><LhppPage /></MemoryRouter>);
  const dialog = await screen.findByRole('dialog');
  const forward = within(dialog).getByRole('button', { name: 'Teruskan ke Ahli K3' });
  expect(within(dialog).getByRole('button', { name: 'Buka Berkas untuk Diperiksa' })).toBeVisible();
  await waitFor(() => expect(forward).toBeEnabled());
  fireEvent.click(forward);

  await waitFor(() => expect(api.post).toHaveBeenCalledWith('/lhpp/report/admin-review', {
    decision: 'APPROVE', specialistAk3Id: 'ak3', note: undefined
  }));
  await waitFor(() => expect(within(dialog).queryByRole('button', { name: 'Teruskan ke Ahli K3' })).toBeNull());
});

it('uploads and sends the selected file in order, keeping the uploaded file available if sending fails', async () => {
  auth.user = { id: 'inspector', role: 'INSPECTOR' };
  let detail = {
    ...incoming, status: 'DRAF', inspector_id: 'inspector', source_file_id: null, source_file_name: null,
    bap_inspection_date: '2026-12-18'
  };
  api.get.mockImplementation(async (url) => ({
    data: url === '/lhpp/report' ? { lhpp: detail } : { items: [] }
  }));
  api.post.mockImplementation(async (url) => {
    if (url.endsWith('/document')) {
      detail = { ...detail, source_file_id: 'file-1', source_file_name: 'Forklift.docx' };
      return {};
    }
    throw { response: { data: { error: { message: 'Isi tanggal pemeriksaan sebelum mengirim LHPP.' } } } };
  });

  render(<MemoryRouter initialEntries={['/app/lhpp?lhppId=report']}><LhppPage /></MemoryRouter>);
  const dialog = within(await screen.findByRole('dialog'));
  fireEvent.change(dialog.getByLabelText('Pilih berkas LHPP (Word atau PDF)'), {
    target: { files: [new File(['sample'], 'Forklift.docx')] }
  });
  expect(dialog.getByLabelText('Tanggal Pemeriksaan Aktual')).toHaveValue('2026-12-18');
  fireEvent.click(dialog.getByRole('button', { name: 'Unggah dan Kirim ke Admin' }));

  expect(await dialog.findByRole('alert')).toHaveTextContent('Isi tanggal pemeriksaan sebelum mengirim LHPP.');
  expect(api.post.mock.calls.map(([url]) => url))
    .toEqual(['/lhpp/report/document', '/lhpp/report/submit-to-admin']);
  expect(api.post).toHaveBeenLastCalledWith('/lhpp/report/submit-to-admin', { inspectionDate: '2026-12-18' });
  await waitFor(() => expect(dialog.getByRole('button', { name: 'Kirim ke Admin' })).toBeEnabled());
});

it('uses server totals and resets pagination when the LHPP search changes', async () => {
  api.get.mockResolvedValue({ data: { items: [incoming], total: 53 } });
  render(<MemoryRouter><LhppPage /></MemoryRouter>);
  fireEvent.click(await screen.findByRole('button', { name: 'Berikutnya' }));
  await waitFor(() => expect(api.get).toHaveBeenCalledWith('/lhpp', {
    params: expect.objectContaining({ page: 2, limit: 20 })
  }));
  fireEvent.change(screen.getByRole('searchbox', { name: 'Cari LHPP' }), { target: { value: 'Forklift' } });
  await waitFor(() => expect(api.get).toHaveBeenCalledWith('/lhpp', {
    params: expect.objectContaining({ page: 1, q: 'Forklift' })
  }));
});

it('shows the latest revision before upload with one preview for the inspector', async () => {
  auth.user = { id: 'inspector', role: 'INSPECTOR' };
  api.get.mockImplementation(async url => ({
    data: url === '/lhpp/report' ? { lhpp: {
      ...incoming, inspector_id: 'inspector', status: 'REVISI_INSPECTOR',
      review_notes: 'Sesuaikan nomor seri pada foto.'
    } } : { items: [] }
  }));
  render(<MemoryRouter initialEntries={['/app/lhpp?lhppId=report']}><LhppPage /></MemoryRouter>);
  const dialog = within(await screen.findByRole('dialog'));
  const note = dialog.getByText('Sesuaikan nomor seri pada foto.');
  const file = dialog.getByLabelText('Pilih berkas LHPP (Word atau PDF)');
  expect(note.compareDocumentPosition(file) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(dialog.getByRole('button', { name: 'Lihat Berkas Terunggah' })).toBeVisible();
  expect(dialog.getByRole('button', { name: 'Tutup dialog' })).toBeVisible();
  expect(dialog.queryByRole('button', { name: 'Tutup' })).toBeNull();
  expect(dialog.queryByText(/Dokumentasi Pemeriksaan/i)).toBeNull();
  expect(dialog.queryByText(/Tambah Foto Dokumentasi Lapangan/i)).toBeNull();
  expect(dialog.queryByText('Tinjau berkas Inspector')).toBeNull();
});

it('displays inspector SLA status directly on the LHPP list cards and table', async () => {
  api.get.mockResolvedValue({
    data: {
      total: 2,
      items: [
        {
          ...incoming,
          id: 'lhpp-late',
          lhpp_no: 'LHPP-001',
          inspectorDuration: { color: 'red', label: 'Terlambat', days: 24, stopped: false, hasOpenRevision: true }
        },
        {
          ...incoming,
          id: 'lhpp-ok',
          lhpp_no: 'LHPP-002',
          inspectorDuration: { color: 'green', label: 'Normal', days: 3, stopped: true, hasOpenRevision: false }
        }
      ]
    }
  });

  render(<MemoryRouter><LhppPage /></MemoryRouter>);
  expect((await screen.findAllByText('Terlambat · 24 hari')).length).toBeGreaterThan(0);
  expect(screen.getAllByText('Revisi berjalan').length).toBeGreaterThan(0);
  expect(screen.getAllByText('Normal · 3 hari').length).toBeGreaterThan(0);
  expect(screen.getAllByText('Selesai dikirim').length).toBeGreaterThan(0);
});
