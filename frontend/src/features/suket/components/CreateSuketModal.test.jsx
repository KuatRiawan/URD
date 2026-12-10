import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CreateSuketModal } from './CreateSuketModal.jsx';

const baseForm = {
  objectId: 'object-1',
  lhppId: '',
  applicationNo: '',
  suketNo: '',
  status: 'BERKAS_DISIAPKAN',
  submittedDate: '',
  issuedDate: '',
  validUntil: '',
  issuer: 'Disnaker',
  requirementNotes: ''
};

function renderModal({ createForm = baseForm, setCreateForm = vi.fn() } = {}) {
  return {
    setCreateForm,
    ...render(
      <CreateSuketModal
        open
        onClose={vi.fn()}
        handleCreateSuket={vi.fn((event) => event.preventDefault())}
        createForm={createForm}
        setCreateForm={setCreateForm}
        objects={[
          { id: 'object-1', name: 'Forklift', client_name: 'Klien', serial_number: 'SN-1' },
          { id: 'object-2', name: 'Crane', client_name: 'Klien', serial_number: 'SN-2' }
        ]}
        lhppList={[
          { id: 'lhpp-final', object_id: 'object-1', lhpp_no: 'LHPP-1', object_name: 'Forklift', status: 'FINAL' },
          { id: 'lhpp-distributed', object_id: 'object-1', lhpp_no: 'LHPP-2-DISTRIBUTED', object_name: 'Forklift', status: 'SELESAI_DISTRIBUSI' },
          { id: 'lhpp-draft', object_id: 'object-1', lhpp_no: 'LHPP-DRAFT', object_name: 'Forklift', status: 'DRAF' },
          { id: 'lhpp-other', object_id: 'object-2', lhpp_no: 'LHPP-3', object_name: 'Crane', status: 'FINAL' }
        ]}
        submitting={false}
      />
    )
  };
}

describe('CreateSuketModal', () => {
  it('only offers eligible LHPP belonging to the selected object', () => {
    renderModal();

    expect(screen.getByRole('option', { name: /LHPP-1/ })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /LHPP-2-DISTRIBUTED/ })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /LHPP-DRAFT/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /LHPP-3/ })).not.toBeInTheDocument();
  });

  it('clears an LHPP reference when the selected object changes', () => {
    const setCreateForm = vi.fn();
    renderModal({ createForm: { ...baseForm, lhppId: 'lhpp-final' }, setCreateForm });

    fireEvent.change(screen.getByLabelText(/Objek Uji K3/), { target: { value: 'object-2' } });
    const updateForm = setCreateForm.mock.calls[0][0];
    expect(updateForm({ ...baseForm, lhppId: 'lhpp-final' }).lhppId).toBe('');
  });
});