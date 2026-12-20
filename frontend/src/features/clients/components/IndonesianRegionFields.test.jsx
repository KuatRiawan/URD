import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../../lib/api/axios.js';
import { IndonesianRegionFields } from './IndonesianRegionFields.jsx';

vi.mock('../../../lib/api/axios.js', () => ({ api: { get: vi.fn() } }));

function RegionForm() {
  const [region, setRegion] = useState({ provinceId: '31', regencyId: '3171' });
  return (
    <IndonesianRegionFields
      {...region}
      onChange={(provinceId, regencyId) => setRegion({ provinceId, regencyId })}
    />
  );
}

describe('IndonesianRegionFields', () => {
  beforeEach(() => {
    api.get.mockReset().mockImplementation(async (path) => {
      if (path === '/clients/regions/provinces') {
        return { data: { items: [{ id: '31', name: 'DKI Jakarta' }, { id: '32', name: 'Jawa Barat' }] } };
      }
      if (path.endsWith('/31/cities')) {
        return { data: { items: [{ id: '3171', name: 'Jakarta Selatan' }] } };
      }
      if (path.endsWith('/32/cities')) {
        return { data: { items: [{ id: '3273', name: 'Kota Bandung' }] } };
      }
      throw new Error(`Unexpected API request: ${path}`);
    });
  });

  it('loads dependent cities and clears the selected city when province changes', async () => {
    render(<RegionForm />);
    const [provinceSelect, citySelect] = screen.getAllByRole('combobox');

    await waitFor(() => expect(citySelect).toHaveValue('3171'));
    expect(screen.getByRole('option', { name: 'Jakarta Selatan' })).toBeInTheDocument();

    fireEvent.change(provinceSelect, { target: { value: '32' } });
    expect(citySelect).toHaveValue('');

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith('/clients/regions/provinces/32/cities');
      expect(screen.getByRole('option', { name: 'Kota Bandung' })).toBeInTheDocument();
    });
    expect(screen.queryByRole('option', { name: 'Jakarta Selatan' })).not.toBeInTheDocument();
  });
});
