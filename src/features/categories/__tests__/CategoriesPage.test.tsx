// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { CategoriesPage } from '../components/CategoriesPage';

const mockUseCategories = vi.fn();

vi.mock('@/features/categories/hooks', () => ({
  useCategories: () => mockUseCategories(),
}));

const CATEGORY = {
  uuid: 'c1',
  name: 'Analgésicos',
  description: 'Medicamentos para el dolor',
  productCount: 3,
};

function baseHook(overrides: Record<string, unknown> = {}) {
  return {
    categories: [],
    isLoading: false,
    createCategory: vi.fn().mockResolvedValue({ ok: true, value: undefined }),
    updateCategory: vi.fn().mockResolvedValue({ ok: true, value: undefined }),
    deleteCategory: vi.fn().mockResolvedValue({ ok: true, value: undefined }),
    isCreating: false,
    isUpdating: false,
    isDeleting: false,
    ...overrides,
  };
}

describe('CategoriesPage', () => {
  it('shows the header description and an empty state when there are no categories', () => {
    mockUseCategories.mockReturnValue(baseHook());
    render(<CategoriesPage />);
    expect(screen.getByText('Organizá el catálogo de productos')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Aún no hay categorías' })).toBeInTheDocument();
    expect(
      screen.getByText('Creá tu primera categoría para organizar el catálogo.'),
    ).toBeInTheDocument();
  });

  it('renders a row per category with its description and product count', () => {
    mockUseCategories.mockReturnValue(baseHook({ categories: [CATEGORY] }));
    render(<CategoriesPage />);

    const table = screen.getByRole('table');
    expect(within(table).getByText('Analgésicos')).toBeInTheDocument();
    expect(within(table).getByText('Medicamentos para el dolor')).toBeInTheDocument();
    expect(within(table).getByText('3')).toBeInTheDocument();
  });

  it('shows a Skeleton while loading', () => {
    mockUseCategories.mockReturnValue(baseHook({ isLoading: true }));
    render(<CategoriesPage />);
    expect(screen.getByRole('status', { name: 'Cargando' })).toBeInTheDocument();
  });

  it('opens the create modal with an empty form when "Nueva categoría" is clicked', async () => {
    mockUseCategories.mockReturnValue(baseHook());
    const user = userEvent.setup();
    render(<CategoriesPage />);

    await user.click(screen.getAllByRole('button', { name: 'Nueva categoría' })[0]);

    expect(screen.getByRole('dialog', { name: 'Nueva categoría' })).toBeInTheDocument();
  });

  it('opens the edit modal pre-filled when a row\'s "Editar" is clicked', async () => {
    mockUseCategories.mockReturnValue(baseHook({ categories: [CATEGORY] }));
    const user = userEvent.setup();
    render(<CategoriesPage />);

    await user.click(screen.getByRole('button', { name: 'Editar Analgésicos' }));

    expect(screen.getByRole('dialog', { name: 'Editar categoría' })).toBeInTheDocument();
    expect(screen.getByDisplayValue('Analgésicos')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Medicamentos para el dolor')).toBeInTheDocument();
  });

  it('requires a non-empty name before the create button is enabled', async () => {
    mockUseCategories.mockReturnValue(baseHook());
    const user = userEvent.setup();
    render(<CategoriesPage />);

    await user.click(screen.getAllByRole('button', { name: 'Nueva categoría' })[0]);
    await user.click(screen.getByLabelText('Nombre'));
    await user.tab();

    expect(await screen.findByText('El nombre es obligatorio')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Crear categoría' })).toBeDisabled();
  });

  it('calls createCategory with the typed values on submit', async () => {
    const createCategory = vi.fn().mockResolvedValue({ ok: true, value: undefined });
    mockUseCategories.mockReturnValue(baseHook({ createCategory }));
    const user = userEvent.setup();
    render(<CategoriesPage />);

    await user.click(screen.getAllByRole('button', { name: 'Nueva categoría' })[0]);
    await user.type(screen.getByLabelText('Nombre'), 'Vitaminas');
    await user.type(screen.getByLabelText('Descripción'), 'Suplementos');
    await user.click(screen.getByRole('button', { name: 'Crear categoría' }));

    expect(createCategory).toHaveBeenCalledWith({ name: 'Vitaminas', description: 'Suplementos' });
  });

  it('calls updateCategory with the category uuid on edit submit', async () => {
    const updateCategory = vi.fn().mockResolvedValue({ ok: true, value: undefined });
    mockUseCategories.mockReturnValue(baseHook({ categories: [CATEGORY], updateCategory }));
    const user = userEvent.setup();
    render(<CategoriesPage />);

    await user.click(screen.getByRole('button', { name: 'Editar Analgésicos' }));
    await user.clear(screen.getByLabelText('Nombre'));
    await user.type(screen.getByLabelText('Nombre'), 'Analgésicos y antiinflamatorios');
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    expect(updateCategory).toHaveBeenCalledWith('c1', {
      name: 'Analgésicos y antiinflamatorios',
      description: 'Medicamentos para el dolor',
    });
  });

  it('opens a confirm dialog and calls deleteCategory when confirmed', async () => {
    const deleteCategory = vi.fn().mockResolvedValue({ ok: true, value: undefined });
    mockUseCategories.mockReturnValue(baseHook({ categories: [CATEGORY], deleteCategory }));
    const user = userEvent.setup();
    render(<CategoriesPage />);

    await user.click(screen.getByRole('button', { name: 'Eliminar Analgésicos' }));
    expect(screen.getByText(/¿Eliminar la categoría «Analgésicos»\?/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Confirmar' }));

    expect(deleteCategory).toHaveBeenCalledWith('c1');
  });

  it('does not call deleteCategory when the confirm dialog is cancelled', async () => {
    const deleteCategory = vi.fn().mockResolvedValue({ ok: true, value: undefined });
    mockUseCategories.mockReturnValue(baseHook({ categories: [CATEGORY], deleteCategory }));
    const user = userEvent.setup();
    render(<CategoriesPage />);

    await user.click(screen.getByRole('button', { name: 'Eliminar Analgésicos' }));
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(deleteCategory).not.toHaveBeenCalled();
  });
});
