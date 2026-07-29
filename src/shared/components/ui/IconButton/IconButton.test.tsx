// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { IconButton } from './IconButton';

function DummyIcon({ size = 16 }: { size?: number }) {
  return <svg data-testid="dummy-icon" width={size} height={size} />;
}

describe('IconButton', () => {
  it('sets aria-label and title from the required label prop', () => {
    render(<IconButton Icon={DummyIcon} label="Editar Paracetamol" />);
    const button = screen.getByRole('button', { name: 'Editar Paracetamol' });
    expect(button).toHaveAttribute('title', 'Editar Paracetamol');
  });

  it('renders an icon element passed via the icon prop', () => {
    render(<IconButton icon={<DummyIcon />} label="Eliminar" />);
    expect(screen.getByTestId('dummy-icon')).toBeInTheDocument();
  });

  it('fires the click handler when enabled', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(<IconButton Icon={DummyIcon} label="Editar" onClick={onClick} />);

    await user.click(screen.getByRole('button', { name: 'Editar' }));

    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('blocks clicks when disabled', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(<IconButton Icon={DummyIcon} label="Editar" onClick={onClick} disabled />);

    await user.click(screen.getByRole('button', { name: 'Editar' }));

    expect(onClick).not.toHaveBeenCalled();
  });

  it('applies danger styling when variant is danger', () => {
    render(<IconButton Icon={DummyIcon} label="Eliminar" variant="danger" />);
    const button = screen.getByRole('button', { name: 'Eliminar' });
    expect(button.className).toContain('text-danger');
    expect(button.className).toContain('hover:bg-danger/10');
  });

  it('has a visible keyboard focus ring and a defined hit area', () => {
    render(<IconButton Icon={DummyIcon} label="Editar" />);
    const button = screen.getByRole('button', { name: 'Editar' });
    expect(button.className).toContain('focus-visible:ring-2');
    expect(button.className).toContain('h-11');
    expect(button.className).toContain('w-11');
  });

  it('dims and drops hover when disabled', () => {
    render(<IconButton Icon={DummyIcon} label="Editar" disabled />);
    const button = screen.getByRole('button', { name: 'Editar' });
    expect(button.className).toContain('disabled:opacity-50');
    expect(button.className).toContain('disabled:pointer-events-none');
  });
});
