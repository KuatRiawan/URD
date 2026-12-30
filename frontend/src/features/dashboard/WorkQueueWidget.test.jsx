import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { expect, it, vi } from 'vitest';
import { WorkQueueWidget } from './WorkQueueWidget.jsx';
import { api } from '../../lib/api/axios.js';

vi.mock('../../lib/api/axios.js', () => ({ api: { get: vi.fn() } }));

it('retries a failed queue and reloads it only when a new summary arrives', async () => {
  api.get.mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({ data: { items: [] } })
    .mockResolvedValueOnce({ data: { items: [
      { id: 'qa', type: 'LHPP_REVIEW', title: 'QC', link: '/app/lhpp', actionLabel: 'Buka QC' }
    ] } });
  const view = summary => <MemoryRouter><WorkQueueWidget summary={summary} /></MemoryRouter>;
  const initial = {};
  const { rerender } = render(view(initial));
  expect(screen.getByRole('status')).toHaveAttribute('aria-busy', 'true');
  fireEvent.click(await screen.findByRole('button', { name: 'Coba Lagi' }));
  expect(await screen.findByText('Tidak Ada Antrean Mendesak')).toBeVisible();
  rerender(view(initial));
  expect(api.get).toHaveBeenCalledTimes(2);
  rerender(view({}));
  expect(await screen.findByRole('link', { name: 'Buka QC' })).toHaveAttribute('href', '/app/lhpp');
  expect(api.get).toHaveBeenCalledTimes(3);
  const badgeRail = screen.getByText('Pemeriksaan LHPP').closest('div');
  expect(badgeRail?.className).toContain('sm:w-[124px]');
});
