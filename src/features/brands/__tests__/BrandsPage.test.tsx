// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BrandsPage } from '../components/BrandsPage';

const mockUseBrands = vi.fn();
vi.mock('@/features/brands/hooks', () => ({ useBrands: () => mockUseBrands() }));

const saveBrand = vi.fn();
const deleteBrand = vi.fn();

describe('BrandsPage', () => {
  beforeEach(() => {
    saveBrand.mockReset().mockResolvedValue({ ok: true, value: undefined });
    deleteBrand.mockReset().mockResolvedValue({ ok: true, value: undefined });
    mockUseBrands.mockReturnValue({
      brands: [{ uuid: 'b1', name: 'Bayer', productCount: 3 }],
      isLoading: false,
      saveBrand,
      deleteBrand,
      isSaving: false,
      isDeleting: false,
    });
  });

  it('creates a brand and closes the form', async () => {
    const user = userEvent.setup();
    render(<BrandsPage />);

    await user.click(screen.getByRole('button', { name: 'Nueva marca' }));
    await user.type(screen.getByLabelText('Nombre'), 'Portugal');
    await user.click(screen.getByRole('button', { name: 'Crear marca' }));

    expect(saveBrand).toHaveBeenCalledWith(null, { name: 'Portugal' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows the duplicate error next to the name and keeps the form open', async () => {
    saveBrand.mockResolvedValue({ ok: false, error: new Error('Ya existe una marca con ese nombre') });
    const user = userEvent.setup();
    render(<BrandsPage />);

    await user.click(screen.getByRole('button', { name: 'Nueva marca' }));
    await user.type(screen.getByLabelText('Nombre'), 'bayer');
    await user.click(screen.getByRole('button', { name: 'Crear marca' }));

    expect(await screen.findByText('Ya existe una marca con ese nombre')).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Nueva marca' })).toBeInTheDocument();
  });

  it('asks before deleting', async () => {
    const user = userEvent.setup();
    render(<BrandsPage />);

    await user.click(screen.getByRole('button', { name: 'Eliminar Bayer' }));
    expect(deleteBrand).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Confirmar' }));

    expect(deleteBrand).toHaveBeenCalledWith('b1');
  });
});
