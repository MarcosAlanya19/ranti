// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmDialog } from './ConfirmDialog';

describe('ConfirmDialog', () => {
  it('renders the title and message when open', () => {
    render(
      <ConfirmDialog
        open
        title="Eliminar categoría"
        message="¿Eliminar la categoría «Vitaminas»?"
        onConfirm={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByRole('dialog', { name: 'Eliminar categoría' })).toBeInTheDocument();
    expect(screen.getByText('¿Eliminar la categoría «Vitaminas»?')).toBeInTheDocument();
  });

  it('renders nothing when closed', () => {
    render(
      <ConfirmDialog open={false} title="Eliminar" message="¿Seguro?" onConfirm={vi.fn()} onClose={vi.fn()} />,
    );

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('calls onConfirm when the confirm button is clicked', async () => {
    const onConfirm = vi.fn();
    const user = userEvent.setup();
    render(<ConfirmDialog open title="Eliminar" message="¿Seguro?" onConfirm={onConfirm} onClose={vi.fn()} />);

    await user.click(screen.getByRole('button', { name: 'Confirmar' }));

    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('calls onClose when the cancel button is clicked', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<ConfirmDialog open title="Eliminar" message="¿Seguro?" onConfirm={vi.fn()} onClose={onClose} />);

    await user.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('calls onClose on Escape', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<ConfirmDialog open title="Eliminar" message="¿Seguro?" onConfirm={vi.fn()} onClose={onClose} />);

    await user.keyboard('{Escape}');

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('uses the danger Button variant for the confirm action when variant="danger"', () => {
    render(
      <ConfirmDialog
        open
        variant="danger"
        title="Eliminar"
        message="¿Seguro?"
        onConfirm={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByRole('button', { name: 'Confirmar' }).className).toContain('bg-danger');
  });

  it('respects custom confirm/cancel labels', () => {
    render(
      <ConfirmDialog
        open
        title="Eliminar"
        message="¿Seguro?"
        confirmLabel="Sí, eliminar"
        cancelLabel="No"
        onConfirm={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByRole('button', { name: 'Sí, eliminar' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'No' })).toBeInTheDocument();
  });
});
