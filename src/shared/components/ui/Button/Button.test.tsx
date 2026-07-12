// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Button } from './Button';

describe('Button', () => {
  it('renders its children', () => {
    render(<Button>Guardar</Button>);
    expect(screen.getByRole('button', { name: 'Guardar' })).toBeInTheDocument();
  });

  it('applies the variant and size classes', () => {
    render(
      <Button variant="danger" size="sm">
        Eliminar
      </Button>,
    );
    const button = screen.getByRole('button', { name: 'Eliminar' });
    expect(button.className).toContain('bg-danger');
    expect(button.className).toContain('text-sm');
  });

  it('applies the ghost variant and icon size classes', () => {
    render(
      <Button variant="ghost" size="icon" aria-label="Mostrar contraseña">
        x
      </Button>,
    );
    const button = screen.getByRole('button', { name: 'Mostrar contraseña' });
    expect(button.className).toContain('bg-transparent');
    expect(button.className).toContain('hover:bg-surface-2');
    expect(button.className).toContain('p-2');
  });

  it('disables the button and shows a spinner while isLoading', () => {
    render(<Button isLoading>Guardando</Button>);
    const button = screen.getByRole('button', { name: 'Guardando' });
    expect(button).toBeDisabled();
    expect(button.querySelector('svg.animate-spin')).toBeInTheDocument();
  });

  it('fires the click handler when enabled', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Enviar</Button>);

    await user.click(screen.getByRole('button', { name: 'Enviar' }));

    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('blocks clicks when disabled', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(
      <Button disabled onClick={onClick}>
        Enviar
      </Button>,
    );

    await user.click(screen.getByRole('button', { name: 'Enviar' }));

    expect(onClick).not.toHaveBeenCalled();
  });
});
