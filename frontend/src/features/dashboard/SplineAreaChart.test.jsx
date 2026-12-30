import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { SplineAreaChart } from './SplineAreaChart.jsx';
import { IndonesiaMapWidget } from './IndonesiaMapWidget.jsx';

const SAMPLE_TREND = [
  { month_label: 'Okt', order_count: 10, completed_count: 6 },
  { month_label: 'Nov', order_count: 18, completed_count: 12 },
  { month_label: 'Des', order_count: 24, completed_count: 19 }
];

describe('Animasi grafik dashboard', () => {
  it('SplineAreaChart memakai GPU CSS pathLength draw-in dan staggered dot entrance', () => {
    const { container } = render(<SplineAreaChart monthlyTrend={SAMPLE_TREND} period="ALL" />);

    const lines = container.querySelectorAll('path.urd-spline-line');
    expect(lines.length).toBe(4); // 2 soft glow + 2 main curves
    lines.forEach((line) => {
      expect(line.getAttribute('pathLength')).toBe('1');
    });

    const dotWrappers = container.querySelectorAll('g.urd-spline-dot-enter');
    expect(dotWrappers.length).toBe(6); // 3 order dots + 3 completed dots
    expect(dotWrappers[0].style.animationDelay).toBe('230ms'); // completed dot #0
    expect(dotWrappers[1].style.animationDelay).toBe('180ms'); // order dot #0
    expect(dotWrappers[5].style.animationDelay).toBe('680ms'); // order dot #2

    // Hormati prefers-reduced-motion pada CSS scoped
    const styleEl = container.querySelector('style');
    expect(styleEl?.textContent).toContain('prefers-reduced-motion: reduce');
  });

  it('SplineAreaChart mengaktifkan scale dot halus dan crosshair meluncur saat hover', () => {
    const { container } = render(<SplineAreaChart monthlyTrend={SAMPLE_TREND} period="ALL" />);
    expect(screen.getByText('Okt')).toBeVisible();
    expect(screen.getByText('Nov')).toBeVisible();
    expect(screen.getByText('Des')).toBeVisible();

    const hitboxes = container.querySelectorAll('rect.cursor-pointer');
    expect(hitboxes.length).toBe(3);

    fireEvent.mouseEnter(hitboxes[2]);
    expect(screen.getByText('24 Booking')).toBeVisible();
    expect(screen.getByText('19 Unit')).toBeVisible();

    expect(container.querySelectorAll('circle.urd-spline-dot-active').length).toBe(2);
    expect(container.querySelectorAll('circle.urd-spline-dot-dim').length).toBe(4);
    expect(container.querySelector('line.urd-spline-guide')).not.toBeNull();
  });

  it('SplineAreaChart tidak overshoot di bawah nol pada lonjakan data dan memakai skala Y genap', () => {
    const flatThenJump = [
      { month_label: '30 Nov', order_count: 0, completed_count: 0 },
      { month_label: '07 Dec', order_count: 0, completed_count: 0 },
      { month_label: '14 Dec', order_count: 0, completed_count: 0 },
      { month_label: '21 Dec', order_count: 1, completed_count: 0 },
      { month_label: '28 Dec', order_count: 6, completed_count: 2 }
    ];
    const { container } = render(<SplineAreaChart monthlyTrend={flatThenJump} period="30D" />);

    // Skala sumbu Y genap untuk puncak 6 -> 0, 2, 4, 6, 8
    ['0', '2', '4', '6', '8'].forEach((tick) => {
      expect(screen.getByText(tick)).toBeVisible();
    });

    // Pastikan seluruh koordinat Y kurva Bezier berada pada atau di atas garis dasar (bottomY = 250)
    const lines = container.querySelectorAll('path.urd-spline-line');
    lines.forEach((line) => {
      const d = line.getAttribute('d') || '';
      const coords = [...d.matchAll(/(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)/g)].map((m) => Number(m[2]));
      expect(coords.length).toBeGreaterThan(0);
      coords.forEach((y) => {
        expect(y).toBeLessThanOrEqual(250.01);
        expect(y).toBeGreaterThanOrEqual(17.99);
      });
    });
  });

  it('SplineAreaChart mendukung tinggi SVG kustom agar kartu grafik terisi penuh', () => {
    const { container } = render(<SplineAreaChart monthlyTrend={SAMPLE_TREND} period="30D" height={355} />);
    expect(container.querySelector('svg')?.getAttribute('viewBox')).toBe('0 0 760 355');
  });

  it('IndonesiaMapWidget menampilkan ringkasan angka dan progress bar proporsi wilayah', () => {
    render(
      <MemoryRouter>
        <IndonesiaMapWidget
          regions={[
            { region_name: 'Bekasi', client_count: 4, order_count: 7, unit_count: 15 },
            { region_name: 'Jakarta', client_count: 2, order_count: 3, unit_count: 5 }
          ]}
        />
      </MemoryRouter>
    );
    expect(screen.getByText('2 Wilayah')).toBeVisible();
    expect(screen.getByText('20 Unit Alat')).toBeVisible();
    expect(screen.getByText('10 Booking')).toBeVisible();
    expect(screen.getAllByText('75%').length).toBeGreaterThan(0);
    expect(screen.getAllByText('25%').length).toBeGreaterThan(0);
  });
});
