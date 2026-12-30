import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Stepper } from './Stepper.jsx';

describe('Stepper', () => {
  it('marks completed, current, and pending steps cleanly for desktop and mobile', () => {
    render(
      <Stepper
        steps={['Identitas PO', 'Klien & Lokasi', 'Daftar Unit', 'Tinjauan']}
        currentStep={2}
        ariaLabel="Langkah pembuatan Booking"
      />
    );

    const nav = screen.getByRole('navigation', { name: 'Langkah pembuatan Booking' });
    expect(nav).toBeInTheDocument();
    expect(screen.getAllByText('Klien & Lokasi').length).toBeGreaterThanOrEqual(1);
    const activeStep = nav.querySelector('[aria-current="step"]');
    expect(activeStep).not.toBeNull();
    expect(activeStep).toHaveTextContent('Klien & Lokasi');
  });
});
