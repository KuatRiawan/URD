import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { MobileBottomNav } from './MobileBottomNav.jsx';
import { SidebarNav } from './SidebarNav.jsx';
import { getMobileNavConfig, getVisibleNav } from './navConfig.js';
import { GlobalSearchDialog } from '../search/GlobalSearchDialog.jsx';

// Mock useAuth
vi.mock('../../app/providers/AuthProvider.jsx', () => ({
  useAuth: () => ({
    user: {
      id: 'mock-user-1',
      fullName: 'Budi Santoso',
      role: 'ADMIN_SISTEM',
      email: 'admin.sistem@upayariksadaya.com'
    }
  })
}));

describe('MobileBottomNav and MobileNavDrawer Integration', () => {
  it('opens the drawer, traps focus, and restores focus when closed', async () => {
    render(
      <MemoryRouter initialEntries={['/app/dashboard']}>
        <MobileBottomNav />
      </MemoryRouter>
    );

    // Initial state: Drawer should not be visible
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // Click "Lainnya" tab
    const moreBtn = screen.getByRole('button', { name: /Tampilkan menu lainnya/i });
    expect(moreBtn).toBeInTheDocument();
    moreBtn.focus();
    fireEvent.click(moreBtn);

    // After click: Drawer dialog should open and be visible
    const dialog = screen.getByRole('dialog', { name: /Menu Lengkap Layanan PT Upaya Riksa Daya/i });
    expect(dialog).toBeInTheDocument();
    await waitFor(() => expect(document.activeElement.getAttribute('aria-label')).toMatch(/Ubah tema tampilan/i));

    // Verify secondary menu items are rendered inside the drawer
    expect(screen.getByText(/Master Data & Klien/i)).toBeInTheDocument();
    expect(screen.getByText(/Data Klien/i)).toBeInTheDocument();
    expect(screen.getByText(/Objek Uji K3/i)).toBeInTheDocument();

    // Click close button inside drawer
    const closeBtn = screen.getByRole('button', { name: /Tutup menu/i });
    fireEvent.click(closeBtn);

    // Drawer should now be closed
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => expect(document.activeElement).toBe(moreBtn));
  });

  it('keeps four primary destinations and routes every role menu to a known page', () => {
    const knownRoutes = new Set([
      '/app/dashboard', '/app/orders', '/app/schedule', '/app/lhpp',
      '/app/lhpp-monitoring', '/app/certificate-monitoring',
      '/app/issues', '/app/history', '/app/objects', '/app/clients', '/app/bap',
      '/app/distributions', '/app/suket', '/app/reminders', '/app/audit-logs',
      '/app/notifications', '/app/settings', '/app/users'
    ]);

    for (const role of ['MARKETING', 'ADMIN_KANTOR', 'AHLI_K3', 'INSPECTOR', 'PIMPINAN', 'ADMIN_SISTEM']) {
      const desktop = getVisibleNav(role);
      expect(new Set(desktop.map(item => item.to)).size).toBe(desktop.length);
      expect(desktop.every(item => knownRoutes.has(item.to.split('?')[0]))).toBe(true);
      if (role === 'AHLI_K3' || role === 'INSPECTOR') {
        expect(desktop.find(item => item.to === '/app/schedule').submenus).toBeUndefined();
      }
      const config = getMobileNavConfig(role);
      const routes = [
        ...config.primary.map(({ to }) => to),
        ...config.moreGroups.flatMap(({ items }) => items.map(({ to }) => to))
      ];
      expect(config.primary).toHaveLength(4);
      expect(new Set(routes).size).toBe(routes.length);
      expect(routes.every((route) => knownRoutes.has(route.split('?')[0]))).toBe(true);
    }
  });

  it('prioritizes core operational destinations with concise labels and zero pathname overlap per role', () => {
    const expectedPrimary = {
      INSPECTOR: [
        { to: '/app/dashboard', label: 'Tugas' },
        { to: '/app/bap', label: 'BAP' },
        { to: '/app/lhpp', label: 'LHPP' },
        { to: '/app/schedule', label: 'Jadwal' }
      ],
      AHLI_K3: [
        { to: '/app/dashboard', label: 'Tugas' },
        { to: '/app/bap', label: 'BAP' },
        { to: '/app/lhpp', label: 'LHPP' },
        { to: '/app/schedule', label: 'Jadwal' }
      ],
      ADMIN_KANTOR: [
        { to: '/app/dashboard', label: 'Dasbor' },
        { to: '/app/lhpp', label: 'LHPP' },
        { to: '/app/suket', label: 'Suket' },
        { to: '/app/orders', label: 'Booking' }
      ],
      MARKETING: [
        { to: '/app/dashboard', label: 'Dasbor' },
        { to: '/app/orders', label: 'Booking' },
        { to: '/app/schedule', label: 'Jadwal' },
        { to: '/app/clients', label: 'Klien' }
      ],
      MANAGER: [
        { to: '/app/dashboard', label: 'Dasbor' },
        { to: '/app/lhpp', label: 'LHPP' },
        { to: '/app/orders', label: 'Booking' },
        { to: '/app/schedule', label: 'Jadwal' }
      ],
      PIMPINAN: [
        { to: '/app/dashboard', label: 'Dasbor' },
        { to: '/app/lhpp', label: 'LHPP' },
        { to: '/app/orders', label: 'Booking' },
        { to: '/app/schedule', label: 'Jadwal' }
      ],
      ADMIN_SISTEM: [
        { to: '/app/dashboard', label: 'Dasbor' },
        { to: '/app/users', label: 'Pengguna' },
        { to: '/app/orders', label: 'Booking' },
        { to: '/app/lhpp', label: 'LHPP' }
      ]
    };

    for (const [role, expected] of Object.entries(expectedPrimary)) {
      const config = getMobileNavConfig(role);
      expect(config.primary.map(({ to, label }) => ({ to, label }))).toEqual(expected);
      const primaryPaths = new Set(config.primary.map(({ to }) => to.split('?')[0]));
      const morePaths = config.moreGroups.flatMap(({ items }) =>
        items.map(({ to }) => to.split('?')[0])
      );
      expect(morePaths.some((p) => primaryPaths.has(p))).toBe(false);
    }
  });

  it('expands nested Konfigurasi Sistem PJK3 sub-bab in SidebarNav and toggles it cleanly', () => {
    const items = getVisibleNav('ADMIN_SISTEM');

    render(
      <MemoryRouter initialEntries={['/app/settings?tab=role_specific&subtab=lhpp_templates']}>
        <SidebarNav items={items} />
      </MemoryRouter>
    );

    const templateItem = screen.getByRole('menuitem', { name: 'Template Dokumen LHPP' });
    expect(templateItem).toBeInTheDocument();
    expect(templateItem).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('menuitem', { name: 'Profil Lembaga PJK3' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Katalog Klasifikasi Alat' })).toBeInTheDocument();

    const subToggle = screen.getByRole('button', { name: /Tampilkan sub-bab Konfigurasi Sistem PJK3/i });
    expect(subToggle).toHaveAttribute('aria-expanded', 'true');

    fireEvent.click(subToggle);
    expect(subToggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('menuitem', { name: 'Template Dokumen LHPP' })).not.toBeInTheDocument();

    fireEvent.click(subToggle);
    expect(subToggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('menuitem', { name: 'Template Dokumen LHPP' })).toBeInTheDocument();
  });

  it('propagates pending badge counts into Lainnya drawer and auto-expands items with pending actions', async () => {
    render(
      <MemoryRouter initialEntries={['/app/dashboard']}>
        <MobileBottomNav
          pendingDots={{
            '/app/issues?tab=ACTION_NEEDED': 3,
            '/app/reminders?tab=expiring': 2
          }}
        />
      </MemoryRouter>
    );

    const moreBtn = screen.getByRole('button', { name: /Tampilkan menu lainnya/i });
    expect(moreBtn).toHaveTextContent('5');

    fireEvent.click(moreBtn);
    const dialog = await screen.findByRole('dialog', { name: /Menu Lengkap Layanan PT Upaya Riksa Daya/i });
    expect(dialog).toBeInTheDocument();

    // Parent & submenu yang punya tindakan otomatis terbuka dan menampilkan badge count yang jelas
    expect(screen.getByText('Perlu Tindak Lanjut').closest('a')).toHaveTextContent('3');
    expect(screen.getByText('Jatuh Tempo Suket').closest('a')).toHaveTextContent('2');
  });

  it('renders GlobalSearchDialog without ESC badge or footer helper text', () => {
    render(
      <MemoryRouter>
        <GlobalSearchDialog isOpen={true} onClose={vi.fn()} />
      </MemoryRouter>
    );

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.queryByText('ESC')).not.toBeInTheDocument();
    expect(screen.queryByText(/Pencarian Cepat Antar-Modul/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Tekan ESC untuk menutup/i)).not.toBeInTheDocument();
  });
});

