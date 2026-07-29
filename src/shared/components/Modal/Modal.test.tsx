// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Modal } from './Modal';

describe('Modal', () => {
  it('renders its content and title when open', () => {
    render(
      <Modal open onClose={vi.fn()} title="Nueva venta">
        <p>Contenido</p>
      </Modal>,
    );

    expect(screen.getByRole('dialog', { name: 'Nueva venta' })).toBeInTheDocument();
    expect(screen.getByText('Contenido')).toBeInTheDocument();
  });

  it('renders nothing when closed', () => {
    render(
      <Modal open={false} onClose={vi.fn()} title="Nueva venta">
        <p>Contenido</p>
      </Modal>,
    );

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('calls onClose on backdrop click', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    const { container } = render(
      <Modal open onClose={onClose} title="Nueva venta">
        <p>Contenido</p>
      </Modal>,
    );

    await user.click(container.querySelector('.absolute.inset-0') as HTMLElement);

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('calls onClose on Escape', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(
      <Modal open onClose={onClose} title="Nueva venta">
        <p>Contenido</p>
      </Modal>,
    );

    await user.keyboard('{Escape}');

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('calls onClose when the header close button is clicked', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(
      <Modal open onClose={onClose} title="Nueva venta">
        <p>Contenido</p>
      </Modal>,
    );

    await user.click(screen.getByRole('button', { name: 'Cerrar' }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('fills the viewport when size is "full" instead of floating as a card', () => {
    render(
      <Modal open onClose={vi.fn()} title="Nueva venta" size="full">
        <p>Contenido</p>
      </Modal>,
    );

    const panel = screen.getByRole('dialog', { name: 'Nueva venta' });
    expect(panel.className).toContain('inset-0');
    expect(panel.className).toContain('absolute');
    expect(panel.className).not.toContain('max-w-');
    expect(panel.className).not.toContain('rounded-xl');
  });
});
