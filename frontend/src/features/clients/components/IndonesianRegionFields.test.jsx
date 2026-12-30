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
        return {
          data: {
            items: [
              { id: '31', name: 'DKI Jakarta' },
              { id: '32', name: 'Jawa Barat' }
            ]
          }
        };
      }
      if (path.endsWith('/31/cities')) {
        return { data: { items: [{ id: '3171', name: 'Jakarta Selatan' }] } };
      }
      if (path.endsWith('/32/cities')) {
        return {
          data: {
            items: [
              { id: '3273', name: 'Kota Bandung' },
              { id: '3275', name: 'Kota Bekasi' }
            ]
          }
        };
      }
      throw new Error(`Unexpected API request: ${path}`);
    });
  });

  it('supports searchable province and city selection and clears city when province changes', async () => {
    render(<RegionForm />);
    const provinceInput = screen.getByRole('combobox', { name: /Provinsi/i });
    const cityInput = screen.getByRole('combobox', { name: /Kota\/Kabupaten/i });

    await waitFor(() => expect(cityInput).toHaveValue('Jakarta Selatan'));

    // Cari provinsi dengan mengetik lalu pilih
    fireEvent.focus(provinceInput);
    fireEvent.change(provinceInput, { target: { value: 'Jawa' } });
    const jabarOption = await screen.findByRole('option', { name: 'Jawa Barat' });
    expect(screen.queryByRole('option', { name: 'DKI Jakarta' })).not.toBeInTheDocument();

    fireEvent.mouseDown(jabarOption);
    expect(provinceInput).toHaveValue('Jawa Barat');
    expect(cityInput).toHaveValue('');

    // Kota Jawa Barat dimuat dan bisa dicari langsung
    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith('/clients/regions/provinces/32/cities');
    });

    fireEvent.focus(cityInput);
    fireEvent.change(cityInput, { target: { value: 'Bandung' } });
    const bandungOption = await screen.findByRole('option', { name: 'Kota Bandung' });
    expect(screen.queryByRole('option', { name: 'Kota Bekasi' })).not.toBeInTheDocument();

    fireEvent.mouseDown(bandungOption);
    expect(cityInput).toHaveValue('Kota Bandung');
  });
});
