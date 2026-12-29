import { it, expect, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { CertificateMonitoringView } from './components/CertificateMonitoringView.jsx';
import { UpdateDistributionModal } from '../distributions/components/UpdateDistributionModal.jsx';
import { api } from '../../lib/api/axios.js';

vi.mock('../../lib/api/axios.js', () => ({ api: { get: vi.fn(), patch: vi.fn() } }));

it('Admin dapat menandai, memfilter, lalu menyelesaikan pengecekan di kedua tata letak', async () => {
  const row = { id: 'uji', application_no: 'SK-11', status: 'DIAJUKAN', perlu_dicek: false };
  api.get.mockImplementation(async (url, { params }) => ({
    data: { total: 1, items: url === '/clients' || (params.perlu_dicek && !row.perlu_dicek) ? [] : [{ ...row }] }
  }));
  api.patch.mockImplementation(async (_, body) => { Object.assign(row, body); });
  const view = render(<CertificateMonitoringView />, { wrapper: MemoryRouter });
  await screen.findAllByText('SK-11');
  expect(screen.queryAllByText('Tandai perlu dicek')).toHaveLength(0);
  view.rerender(<CertificateMonitoringView canManage />);
  const actions = screen.getAllByText('Tandai perlu dicek');
  expect(actions).toHaveLength(2);
  fireEvent.click(actions[0]);
  await screen.findAllByText('Selesaikan pengecekan');
  expect(api.patch).toHaveBeenCalledWith('/suket/uji/review', { perlu_dicek:true });
  fireEvent.click(screen.getByLabelText('Hanya yang perlu dicek'));
  await waitFor(() => expect(api.get).toHaveBeenCalledWith('/suket/monitoring',
    { params: expect.objectContaining({ perlu_dicek: 'true' }) }));
  fireEvent.click((await screen.findAllByText('Selesaikan pengecekan'))[1]);
  await waitFor(() => expect(screen.queryAllByText('SK-11')).toHaveLength(0));
  expect(row).toMatchObject({status:'DIAJUKAN',perlu_dicek:false});
});

it('Tanggal aktual wajib dan koreksi tanggal meminta alasan', () => {
  const props = { open:true, selectedItem:{status:'DIKIRIM',dispatched_at:'2026-10-12'},
    updateStatus:'DITERIMA', dispatchMedia:'EMAIL', dispatchDate:'2026-10-12', reason:'' };
  const view = render(<UpdateDistributionModal {...props} />);
  expect(screen.getByLabelText(/Tanggal kirim aktual/)).toBeRequired();
  expect(screen.queryByLabelText(/Alasan koreksi/)).toBeNull();
  view.rerender(<UpdateDistributionModal {...props} dispatchDate="2026-10-13" />);
  expect(screen.getByLabelText(/Alasan koreksi/)).toBeRequired();
});
