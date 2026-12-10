import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router';
import { DistributionTable } from './DistributionTable.jsx';
import { UpdateDistributionModal } from './UpdateDistributionModal.jsx';

const distribution = {
  id: 'distribution-1',
  document_id: 'lhpp-1',
  object_id: 'object-1',
  document_type: 'LHPP',
  document_no: 'LHPP/2026/001',
  target_destination: 'DISNAKER',
  status: 'DIKIRIM',
  client_name: 'PT Klien',
  object_name: 'Overhead Crane',
  serial_number: 'SN-1',
  order_id: 'order-1',
  order_no: 'ORD-1'
};

describe('DistributionTable', () => {
  it('links a sent LHPP to Suket registration with its object context and highlights the object', () => {
    render(
      <MemoryRouter>
        <DistributionTable
          distributions={[distribution]}
          highlightObjectId="object-1"
          canManageDistribution
          onOpenUpdateModal={vi.fn()}
          onPreviewBast={vi.fn()}
          onDownloadBast={vi.fn()}
        />
      </MemoryRouter>
    );

    const registrationLinks = screen.getAllByRole('link', { name: 'Catat Suket' });
    expect(registrationLinks).toHaveLength(2);
    expect(registrationLinks[0]).toHaveAttribute(
      'href',
      '/app/suket?view=register&lhppId=lhpp-1&objectId=object-1'
    );
    expect(document.querySelectorAll('[data-highlighted="true"]')).toHaveLength(2);
  });

  it('does not offer Suket registration for client documents or unsent LHPP', () => {
    render(
      <MemoryRouter>
        <DistributionTable
          distributions={[
            { ...distribution, id: 'client-bap', document_type: 'BAP', target_destination: 'KLIEN' },
            { ...distribution, id: 'ready-lhpp', status: 'SIAP_DIKIRIM' }
          ]}
          canManageDistribution
          onOpenUpdateModal={vi.fn()}
          onPreviewBast={vi.fn()}
          onDownloadBast={vi.fn()}
        />
      </MemoryRouter>
    );

    expect(screen.queryByRole('link', { name: 'Catat Suket' })).not.toBeInTheDocument();
  });

  it('offers receipt status while explaining the required delivery evidence', () => {
    render(
      <UpdateDistributionModal
        open
        onClose={vi.fn()}
        selectedItem={distribution}
        updateStatus="DITERIMA"
        setUpdateStatus={vi.fn()}
        dispatchMedia="KURIR_FISIK"
        setDispatchMedia={vi.fn()}
        trackingNumber=""
        setTrackingNumber={vi.fn()}
        dispatchNotes=""
        setDispatchNotes={vi.fn()}
        submitting={false}
        onSubmit={vi.fn()}
      />
    );

    expect(screen.getByLabelText('Status Baru Pengiriman')).toHaveValue('DITERIMA');
    expect(screen.getByText(/Resi atau catatan penerima wajib dicantumkan/)).toBeInTheDocument();
  });
});