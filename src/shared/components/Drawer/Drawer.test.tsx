// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Drawer } from './Drawer';

describe('Drawer', () => {
  it('renders its content and title when open', () => {
    render(
      <Drawer open onClose={vi.fn()} title="Venta V-1A2B3C4D">
        <p>Contenido</p>
      </Drawer>,
    );

    expect(screen.getByRole('dialog', { name: 'Venta V-1A2B3C4D' })).toBeInTheDocument();
    expect(screen.getByText('Contenido')).toBeInTheDocument();
  });

  it('renders nothing when closed', () => {
    render(
      <Drawer open={false} onClose={vi.fn()} title="Venta V-1A2B3C4D">
        <p>Contenido</p>
      </Drawer>,
    );

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('calls onClose on backdrop click', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    const { container } = render(
      <Drawer open onClose={onClose} title="Venta V-1A2B3C4D">
        <p>Contenido</p>
      </Drawer>,
    );

    await user.click(container.querySelector('.absolute.inset-0') as HTMLElement);

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('calls onClose on Escape', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(
      <Drawer open onClose={onClose} title="Venta V-1A2B3C4D">
        <p>Contenido</p>
      </Drawer>,
    );

    await user.keyboard('{Escape}');

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('calls onClose when the header close button is clicked', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(
      <Drawer open onClose={onClose} title="Venta V-1A2B3C4D">
        <p>Contenido</p>
      </Drawer>,
    );

    await user.click(screen.getByRole('button', { name: 'Cerrar' }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('moves focus into the panel on open', () => {
    render(
      <Drawer open onClose={vi.fn()} title="Venta V-1A2B3C4D">
        <p>Contenido</p>
      </Drawer>,
    );

    expect(screen.getByRole('dialog', { name: 'Venta V-1A2B3C4D' })).toHaveFocus();
  });

  it('renders the footer when given', () => {
    render(
      <Drawer open onClose={vi.fn()} title="Venta V-1A2B3C4D" footer={<p>Total: S/ 25.00</p>}>
        <p>Contenido</p>
      </Drawer>,
    );

    expect(screen.getByText('Total: S/ 25.00')).toBeInTheDocument();
  });

  it('defaults to the original 440px sheet when size is not given', () => {
    render(
      <Drawer open onClose={vi.fn()} title="Venta V-1A2B3C4D">
        <p>Contenido</p>
      </Drawer>,
    );

    expect(screen.getByRole('dialog', { name: 'Venta V-1A2B3C4D' }).className).toContain(
      'sm:w-[440px]',
    );
  });

  it('widens to the "almost full window" sheet when size is "lg"', () => {
    render(
      <Drawer open onClose={vi.fn()} title="Venta V-1A2B3C4D" size="lg">
        <p>Contenido</p>
      </Drawer>,
    );

    const panel = screen.getByRole('dialog', { name: 'Venta V-1A2B3C4D' });
    expect(panel.className).toContain('sm:w-[min(100vw,960px)]');
    expect(panel.className).not.toContain('sm:w-[440px]');
  });

  it('drops the sm breakpoint override entirely when size is "full"', () => {
    render(
      <Drawer open onClose={vi.fn()} title="Venta V-1A2B3C4D" size="full">
        <p>Contenido</p>
      </Drawer>,
    );

    const panel = screen.getByRole('dialog', { name: 'Venta V-1A2B3C4D' });
    expect(panel.className).toContain('w-full');
    expect(panel.className).not.toContain('sm:w-');
  });
});
