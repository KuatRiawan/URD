import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { StepPoIdentity } from '../orders/components/StepPoIdentity.jsx';
import { StepDataUmum } from './components/StepDataUmum.jsx';
import { StepDocumentation } from './components/StepDocumentation.jsx';
import { IndonesianRegionFields } from '../clients/components/IndonesianRegionFields.jsx';
import { api } from '../../lib/api/axios.js';
import * as imageUtils from '../../lib/utils/image.js';

describe('Field & Booking UX improvements', () => {
  it('StepPoIdentity defaults Jenis Pemeriksaan to empty placeholder option', () => {
    render(
      <StepPoIdentity
        createForm={{ bookingDocumentType: 'PO_SP', poNumber: '', poDate: '2027-01-02', inspectionTypeCode: '' }}
        setCreateForm={vi.fn()}
      />
    );
    const select = screen.getByLabelText(/Jenis Pemeriksaan/i);
    expect(select.value).toBe('');
    expect(screen.getByRole('option', { name: 'Pilih jenis pemeriksaan...' })).toBeInTheDocument();
  });

  it('IndonesianRegionFields sets autoComplete="new-password" to prevent Chrome address autofill overlay', async () => {
    vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url.includes('/provinces')) return Promise.resolve({ data: { items: [{ id: '32', name: 'Jawa Barat' }] } });
      return Promise.resolve({ data: { items: [] } });
    });

    render(<IndonesianRegionFields provinceId="" regencyId="" onChange={vi.fn()} />);
    const inputs = await screen.findAllByRole('combobox');
    expect(inputs.length).toBeGreaterThanOrEqual(2);
    inputs.forEach((input) => {
      expect(input).toHaveAttribute('autocomplete', 'new-password');
      expect(input).toHaveAttribute('spellcheck', 'false');
    });
    vi.restoreAllMocks();
  });

  it('StepDataUmum leaves Lokasi Unit empty with "-" placeholder by default', () => {
    render(
      <StepDataUmum
        inspection={{ client_name: 'PT Uji', install_location: 'Area PPIC Lama' }}
        draftGeneralData={{}}
        setDraftGeneralData={vi.fn()}
      />
    );
    const locInput = screen.getByLabelText('Lokasi Unit');
    expect(locInput.value).toBe('');
    expect(locInput).toHaveAttribute('placeholder', '-');
  });

  it('StepDocumentation rotates a photo 90 degrees and persists via onReplacePhoto', async () => {
    const rotatedFile = new File(['rot'], 'foto-1.jpg', { type: 'image/jpeg' });
    vi.spyOn(api, 'get').mockResolvedValue({ data: new Blob(['orig'], { type: 'image/jpeg' }) });
    vi.spyOn(imageUtils, 'rotateImageFile').mockResolvedValue(rotatedFile);
    const onReplacePhoto = vi.fn().mockResolvedValue(true);

    render(
      <StepDocumentation
        photos={[{ id: 'p-1', caption: 'Tampak Depan', originalName: 'foto-1.jpg', storageKey: 'k1' }]}
        docCategories={[]}
        online
        onReplacePhoto={onReplacePhoto}
      />
    );

    const rotateBtn = screen.getByRole('button', { name: /Putar foto 1 90 derajat/i });
    fireEvent.click(rotateBtn);

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith('/dashboard/files/p-1', expect.objectContaining({ responseType: 'blob' }));
      expect(imageUtils.rotateImageFile).toHaveBeenCalled();
      expect(onReplacePhoto).toHaveBeenCalledWith('p-1', rotatedFile);
    });
    vi.restoreAllMocks();
  });
});
