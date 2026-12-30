import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { SidebarNav } from '../../components/layout/SidebarNav.jsx';
import { getVisibleNav, PO_SUBMENUS } from '../../components/layout/navConfig.js';
import { OrderDetailModal } from './components/OrderDetailModal.jsx';
import { CreatePoWizardModal } from './components/CreatePoWizardModal.jsx';
import { StepPoIdentity } from './components/StepPoIdentity.jsx';

// Mock AuthProvider
vi.mock('../../app/providers/AuthProvider.jsx', () => ({
  useAuth: () => ({
    user: {
      id: 'mock-user-admin',
      fullName: 'Admin Kantor URD',
      role: 'ADMIN_KANTOR',
      email: 'admin.kantor@upayariksadaya.com'
    }
  })
}));

describe('Booking Sidebar Dropdown & Modal Verification', () => {
  it('switches the document number label between PO and SPK and exposes inspection type', () => {
    function ControlledIdentity() {
      const [createForm, setCreateForm] = React.useState({
        bookingDocumentType: 'PO_SP',
        poNumber: '',
        poDate: '',
        inspectionTypeCode: 'BERKALA',
      });
      return <StepPoIdentity createForm={createForm} setCreateForm={setCreateForm} />;
    }

    render(<ControlledIdentity />);

    expect(screen.getByRole('option', { name: 'Dari PO/SPK' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Non PO' })).toBeInTheDocument();
    expect(screen.getByLabelText(/Nomor PO\/SPK \*/i)).toBeRequired();
    expect(screen.getByLabelText('Tanggal Booking *')).toBeInTheDocument();
    expect(screen.getByLabelText(/Jenis Pemeriksaan \*/i)).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Pemeriksaan Pertama' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Pemeriksaan Berkala' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Pemeriksaan Khusus' })).toBeInTheDocument();
    expect(screen.queryByText('Jenis Layanan Riksa Uji *')).not.toBeInTheDocument();
    expect(screen.queryByText('Saluran Permohonan *')).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Sumber Booking \*/i), { target: { value: 'NON_PO' } });

    expect(screen.getByLabelText(/Nomor PO\/SPK \(Opsional\)/i)).not.toBeRequired();
    expect(screen.getByLabelText(/Nomor PO\/SPK \(Opsional\)/i)).toHaveAttribute('placeholder', 'Opsional');
  });

  it('SidebarNav renders Booking with expandable submenus', () => {
    const navItems = getVisibleNav('ADMIN_KANTOR');
    const poItem = navItems.find((item) => item.to === '/app/orders');

    expect(poItem).toBeDefined();
    expect(poItem.label).toBe('Booking');
    expect(poItem.submenus).toHaveLength(7);

    render(
      <MemoryRouter initialEntries={['/app/orders?status=TERJADWAL']}>
        <SidebarNav items={navItems} />
      </MemoryRouter>
    );

    // Parent item is rendered
    const parentBtn = screen.getByRole('button', { name: /Booking/i });
    expect(parentBtn).toBeInTheDocument();
    expect(parentBtn).toHaveAttribute('aria-expanded', 'true');

    // All 7 submenus are visible
    expect(screen.getByRole('menuitem', { name: /Semua Booking/i })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /Booking Baru/i })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /Terjadwal/i })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /Diperiksa/i })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /Tunggu Dokumen/i })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /Selesai/i })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /Dibatalkan/i })).toBeInTheDocument();

    // Clicking parent button collapses the submenu
    fireEvent.click(parentBtn);
    expect(screen.queryByRole('menuitem', { name: /Semua Booking/i })).not.toBeInTheDocument();

    // Clicking parent button again expands it
    fireEvent.click(parentBtn);
    expect(screen.getByRole('menuitem', { name: /Semua Booking/i })).toBeInTheDocument();
  });

  it('shows the pending-work dot on the relevant sidebar section and sub-page, and clears when resolved', () => {
    const navItems = getVisibleNav('ADMIN_KANTOR');
    const { rerender } = render(
      <MemoryRouter initialEntries={['/app/orders?status=TERJADWAL']}>
        <SidebarNav
          items={navItems}
          pendingDots={{ '/app/orders?status=ORDER_BARU': true }}
        />
      </MemoryRouter>
    );

    // Parent menu + sub-page Booking Baru keduanya menampilkan indikator pekerjaan menunggu
    expect(screen.getAllByLabelText('Ada pekerjaan menunggu')).toHaveLength(2);
    const bookingBaruItem = screen.getByRole('menuitem', { name: /Booking Baru/i });
    expect(bookingBaruItem.querySelector('[aria-label="Ada pekerjaan menunggu"]')).toBeInTheDocument();

    // Submenu aktif tanpa pending work tidak menampilkan dot dekoratif
    const terjadwalItem = screen.getByRole('menuitem', { name: /Terjadwal/i });
    expect(terjadwalItem.querySelector('[aria-label="Ada pekerjaan menunggu"]')).not.toBeInTheDocument();

    // Setelah pekerjaan diselesaikan (pendingDots menjadi false), semua dot hilang
    rerender(
      <MemoryRouter initialEntries={['/app/orders?status=TERJADWAL']}>
        <SidebarNav
          items={navItems}
          pendingDots={{ '/app/orders?status=ORDER_BARU': false }}
        />
      </MemoryRouter>
    );
    expect(screen.queryByLabelText('Ada pekerjaan menunggu')).not.toBeInTheDocument();

    // Mendukung angka count pada parent & submenu (termasuk batas 99+)
    rerender(
      <MemoryRouter initialEntries={['/app/orders?status=TERJADWAL']}>
        <SidebarNav
          items={navItems}
          pendingDots={{
            '/app/orders?status=ORDER_BARU': 5,
            '/app/lhpp?status=MENUNGGU_REVIEW_ADMIN': 120
          }}
        />
      </MemoryRouter>
    );
    expect(screen.getAllByLabelText('5 pekerjaan menunggu')).toHaveLength(2);
    expect(screen.getAllByText('5')).toHaveLength(2);
    expect(screen.getByLabelText('120 pekerjaan menunggu')).toBeInTheDocument();
    expect(screen.getByText('99+')).toBeInTheDocument();
  });

  it('groups secondary Admin PO actions while preserving the edit form', () => {
    const activeOrder = {
      id: 'order-1',
      order_no: 'ORD-1',
      po_number: 'PO-1',
      client_name: 'PT Klien',
      service_type: 'PEMERIKSAAN_BERKALA',
      status: 'ORDER_BARU'
    };
    const handleOpenCsvImport = vi.fn();

    render(
      <MemoryRouter>
        <OrderDetailModal
          open
          onClose={vi.fn()}
          activeOrder={activeOrder}
          detailData={{ order: activeOrder, objects: [], assignments: [], history: [], revisions: [] }}
          unitProgress={{ totalUnits: 0, completed: 0 }}
          canManage
          canManageSchedule={false}
          canManageStatus={false}
          user={{ role: 'ADMIN_KANTOR' }}
          inspectors={[]}
          scheduleConflicts={[]}
          scheduleForm={{ startAt: '', endAt: '', reason: '', notes: '' }}
          setScheduleForm={vi.fn()}
          selectedInspectorIds={[]}
          setSelectedInspectorIds={vi.fn()}
          statusNote=""
          setStatusNote={vi.fn()}
          submitting={false}
          error=""
          setError={vi.fn()}
          handleOpenCsvImport={handleOpenCsvImport}
        />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Aksi Booking' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Ubah Data Booking' }));
    expect(screen.getByText('Ubah Rincian Booking')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Aksi Booking' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Impor Unit CSV' }));
    expect(handleOpenCsvImport).toHaveBeenCalledWith('order-1');
  });

  it('CreatePoWizardModal renders with centered modal hierarchy and accessible footer', () => {
    const mockOnClose = vi.fn();
    const mockHandleWizardNext = vi.fn();
    const mockHandleCreateOrder = vi.fn();

    const createForm = {
      poNumber: 'PO-TEST-001',
      poDate: '2026-11-17',
      bookingDocumentType: 'PO_SP',
      inspectionTypeCode: 'PERTAMA',
      source: 'DOKUMEN_PO',
      clientId: '',
      objectIds: [],
      units: [],
    };

    render(
      <MemoryRouter>
        <CreatePoWizardModal
          open={true}
          onClose={mockOnClose}
          poWizardStep={1}
          setPoWizardStep={vi.fn()}
          createForm={createForm}
          setCreateForm={vi.fn()}
          clientMode="EXISTING"
          setClientMode={vi.fn()}
          clients={[]}
          clientObjects={[]}
          clientLocations={[]}
          clientContacts={[]}
          categories={[]}
          inspectors={[]}
          newUnitRow={{}}
          setNewUnitRow={vi.fn()}
          handleClientChange={vi.fn()}
          toggleObjectSelection={vi.fn()}
          handleAddInlineUnit={vi.fn()}
          removeInlineUnit={vi.fn()}
          handleOpenCsvImport={vi.fn()}
          handleWizardNext={mockHandleWizardNext}
          handleCreateOrder={mockHandleCreateOrder}
          submitting={false}
          error=""
          setError={vi.fn()}
        />
      </MemoryRouter>
    );

    // Dialog is visible
    const dialog = screen.getByRole('dialog', { name: /Buat Booking/i });
    expect(dialog).toBeInTheDocument();

    // Header context & close button
    expect(screen.getByText(/Langkah 1 dari 4: Info Booking/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Tutup dialog/i })).toBeInTheDocument();

    // Content fields are rendered
    expect(screen.getByLabelText(/Nomor PO\/SPK \*/i)).toBeRequired();
    expect(screen.getByLabelText(/Tanggal Booking \*/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/Masa Berlaku Dokumen/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Jenis Layanan Riksa Uji \*/i)).not.toBeInTheDocument();

    // Footer buttons: Batal and Lanjut
    const cancelBtn = screen.getByRole('button', { name: /Batal/i });
    const nextBtn = screen.getByRole('button', { name: /Lanjut/i });
    expect(cancelBtn).toBeInTheDocument();
    expect(nextBtn).toBeInTheDocument();

    // Clicking Lanjut fires next step handler
    fireEvent.click(nextBtn);
    expect(mockHandleWizardNext).toHaveBeenCalledTimes(1);

    // Clicking Batal fires close
    fireEvent.click(cancelBtn);
    expect(mockOnClose).toHaveBeenCalledTimes(1);
  });
});
