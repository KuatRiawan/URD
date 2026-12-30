import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { StepPoUnits } from './StepPoUnits.jsx';

const CATEGORIES = [
  { id: 1, code: 'PAA', name: 'Pesawat Angkat dan Angkut' },
  { id: 6, code: 'LE', name: 'Eskalator dan Elevator' }
];

function UnitsHarness({ clientMode = 'EXISTING', clientObjects = [], initialUnits = [] }) {
  const [createForm, setCreateForm] = useState({
    clientId: 'client-1',
    objectIds: [],
    units: initialUnits
  });
  const [newUnitRow, setNewUnitRow] = useState({
    categoryId: 1,
    name: '',
    capacity: '',
    installLocation: '',
    quantity: 1
  });

  return (
    <StepPoUnits
      clientMode={clientMode}
      createForm={createForm}
      setCreateForm={setCreateForm}
      clientObjects={clientObjects}
      toggleObjectSelection={(id) =>
        setCreateForm((prev) => ({
          ...prev,
          objectIds: prev.objectIds.includes(id)
            ? prev.objectIds.filter((x) => x !== id)
            : [...prev.objectIds, id]
        }))
      }
      newUnitRow={newUnitRow}
      setNewUnitRow={setNewUnitRow}
      categories={CATEGORIES}
      handleAddInlineUnit={() => {
        if (!newUnitRow.name.trim()) return;
        setCreateForm((prev) => ({
          ...prev,
          units: [...prev.units, { ...newUnitRow }]
        }));
        setNewUnitRow({ ...newUnitRow, name: '', quantity: 1 });
      }}
      removeInlineUnit={(idx) =>
        setCreateForm((prev) => ({
          ...prev,
          units: prev.units.filter((_, i) => i !== idx)
        }))
      }
      handleOpenCsvImport={vi.fn()}
    />
  );
}

describe('StepPoUnits clean multi-unit flow', () => {
  it('filters registered units via search and toggles to quick-add tab', () => {
    render(
      <UnitsHarness
        clientObjects={[
          { id: 'obj-1', name: 'Forklift Toyota', category_code: 'PAA', serial_number: 'FT-01' },
          { id: 'obj-2', name: 'Eskalator Lantai 2', category_code: 'LE', serial_number: 'ES-02' }
        ]}
      />
    );

    const search = screen.getByRole('searchbox', { name: /Cari unit terdaftar/i });
    fireEvent.change(search, { target: { value: 'Eskalator' } });
    expect(screen.getByText('Eskalator Lantai 2')).toBeInTheDocument();
    expect(screen.queryByText('Forklift Toyota')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('checkbox'));
    expect(screen.getByText('Total: 1 unit')).toBeInTheDocument();

    // Pindah ke tab Tambah Unit Baru & buka detail opsional
    fireEvent.click(screen.getByRole('tab', { name: /Tambah Unit Baru/i }));
    expect(screen.queryByLabelText(/Kapasitas/i)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Detail opsional/i }));
    expect(screen.getByLabelText(/Kapasitas/i)).toBeInTheDocument();
  });

  it('supports inline qty stepper on added units', () => {
    render(
      <UnitsHarness
        clientMode="NEW"
        initialUnits={[{ categoryId: 1, name: 'Overhead Crane', quantity: 2, capacity: '10 Ton' }]}
      />
    );

    expect(screen.getByText('Total: 2 unit')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Tambah jumlah Overhead Crane/i }));
    expect(screen.getByText('Total: 3 unit')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Kurangi jumlah Overhead Crane/i }));
    expect(screen.getByText('Total: 2 unit')).toBeInTheDocument();
  });
});
