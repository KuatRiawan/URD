import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { AnimatedCounter } from './AnimatedCounter.jsx';

describe('AnimatedCounter', () => {
  const originalMatchMedia = window.matchMedia;

  afterEach(() => {
    vi.restoreAllMocks();
    if (originalMatchMedia === undefined) {
      delete window.matchMedia;
    } else {
      Object.defineProperty(window, 'matchMedia', {
        writable: true,
        configurable: true,
        value: originalMatchMedia
      });
    }
  });

  const mockMatchMedia = (matches) => {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      configurable: true,
      value: vi.fn().mockReturnValue({
        matches,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn()
      })
    });
  };

  it('menampilkan fallback untuk nilai kosong atau tidak valid', () => {
    const { rerender } = render(<AnimatedCounter value={null} fallback="-" />);
    expect(screen.getByText('-')).toBeVisible();

    rerender(<AnimatedCounter value={undefined} fallback="0" />);
    expect(screen.getByText('0')).toBeVisible();

    rerender(<AnimatedCounter value="bukan-angka" fallback="N/A" />);
    expect(screen.getByText('N/A')).toBeVisible();
  });

  it('menampilkan angka langsung dengan prefix/suffix pada mode test default', () => {
    render(<AnimatedCounter value={42} prefix="~" suffix=" unit" />);
    expect(screen.getByText('~42 unit')).toBeVisible();
    expect(screen.getByText('~42 unit')).toHaveClass('tabular-nums');
  });

  it('menghormati prefers-reduced-motion: reduce dengan langsung menampilkan target', () => {
    mockMatchMedia(true);

    render(<AnimatedCounter value={150} forceAnimate />);
    expect(screen.getByText('150')).toBeVisible();
  });

  it('menganimasikan angka secara bertahap dari 0 hingga target dengan requestAnimationFrame', () => {
    mockMatchMedia(false);

    const frames = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      frames.push(cb);
      return frames.length;
    });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});

    render(<AnimatedCounter value={100} duration={400} forceAnimate />);
    expect(screen.getByText('0')).toBeVisible();

    act(() => {
      frames.shift()?.(0);
    });
    act(() => {
      // Pada t=200ms (50% progress), ease-out cubic = 1 - (0.5)^3 = 0.875 -> 88
      frames.shift()?.(200);
    });
    expect(screen.getByText('88')).toBeVisible();

    act(() => {
      frames.shift()?.(400);
    });
    expect(screen.getByText('100')).toBeVisible();
  });
});
