import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { PrivacyNoticePage } from './PrivacyNoticePage.jsx';

describe('PrivacyNoticePage (UU PDP No. 27 Tahun 2022)', () => {
  it('menampilkan seluruh bagian pemberitahuan privasi, kontak resmi URD, dan tautan kembali ke login saat belum masuk', () => {
    render(
      <MemoryRouter>
        <PrivacyNoticePage />
      </MemoryRouter>
    );

    expect(screen.getByText(/Pemberitahuan Privasi Sistem Informasi Riksa Uji URD/i)).toBeTruthy();
    expect(screen.getByText(/1\. Jenis Data Pribadi yang Diproses/i)).toBeTruthy();
    expect(screen.getByText(/2\. Tujuan & Dasar Pemrosesan Data/i)).toBeTruthy();
    expect(screen.getByText(/3\. Pembatasan Akses & Pengungkapan Data/i)).toBeTruthy();
    expect(screen.getByText(/4\. Penyimpanan, Keamanan, dan Retensi Data/i)).toBeTruthy();
    expect(screen.getByText(/5\. Hak Subjek Data Pribadi/i)).toBeTruthy();
    expect(screen.getByText(/6\. Kanal Permohonan/i)).toBeTruthy();
    expect(screen.getByText(/Jl\. Pondasi No\. 50B/i)).toBeTruthy();
    expect(screen.getByText(/\(021\) 489 1409/i)).toBeTruthy();
    expect(screen.getByText(/urd@upayariksadaya\.com/i)).toBeTruthy();

    const backLink = screen.getByRole('link', { name: /Kembali ke Halaman Masuk/i });
    expect(backLink.getAttribute('href')).toBe('/login');
  });

  it('menampilkan tombol Kembali (bukan ke login) saat dibuka dari dalam aplikasi', () => {
    render(
      <MemoryRouter
        initialEntries={[{ pathname: '/privacy', state: { from: '/app/settings?tab=profile' } }]}
      >
        <PrivacyNoticePage />
      </MemoryRouter>
    );

    expect(screen.getByRole('button', { name: /^Kembali$/i })).toBeTruthy();
    expect(screen.queryByRole('link', { name: /Kembali ke Halaman Masuk/i })).toBeNull();
  });
});
