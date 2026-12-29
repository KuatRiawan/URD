import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { ErrorBoundary } from './ErrorBoundary.jsx';

function Bomb({ explode }) {
  if (explode) throw new Error('boom');
  return <div>Konten pulih</div>;
}

describe('ErrorBoundary resetKey', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('recovers from error state when resetKey changes', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { rerender } = render(
      <ErrorBoundary resetKey="route-a">
        <Bomb explode />
      </ErrorBoundary>
    );
    expect(screen.getByText('Terjadi Kendala Tampilan')).toBeInTheDocument();

    rerender(
      <ErrorBoundary resetKey="route-b">
        <Bomb explode={false} />
      </ErrorBoundary>
    );
    expect(screen.getByText('Konten pulih')).toBeInTheDocument();
    expect(screen.queryByText('Terjadi Kendala Tampilan')).not.toBeInTheDocument();
  });
});
