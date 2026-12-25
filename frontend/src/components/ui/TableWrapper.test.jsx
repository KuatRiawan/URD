import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { TableBody, TableCell, TableRow, TableWrapper } from './TableWrapper.jsx';

describe('TableWrapper', () => {
  it('exposes a named keyboard-scrollable region around operational tables', () => {
    render(
      <TableWrapper label="Daftar Booking">
        <TableBody><TableRow><TableCell>Booking URD-001</TableCell></TableRow></TableBody>
      </TableWrapper>
    );

    const region = screen.getByRole('region', { name: 'Daftar Booking' });
    expect(region).toHaveAttribute('tabindex', '0');
    expect(region).toContainElement(screen.getByRole('table'));
  });

  it('uses an Indonesian default label when a table does not provide one', () => {
    render(<TableWrapper><TableBody><TableRow><TableCell>Data</TableCell></TableRow></TableBody></TableWrapper>);
    expect(screen.getByRole('region', { name: 'Tabel data operasional' })).toBeInTheDocument();
  });
});
