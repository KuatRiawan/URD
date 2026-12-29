import { expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ActionMenu } from './ActionMenu.jsx';

it('keeps the action menu usable when the viewport changes', () => {
  const select = vi.fn();
  const error = vi.fn();
  window.addEventListener('error', error);
  try {
    render(<ActionMenu items={[{ label: 'Detail', onClick: select }]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Aksi lainnya' }));
    fireEvent(window, new Event('resize'));
    expect(error).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Detail' }));
    expect(select).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).toBeNull();
  } finally {
    window.removeEventListener('error', error);
  }
});
