// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { CategoriesPage } from '../components/CategoriesPage';

const mockUseCategories = vi.fn();

vi.mock('@/features/categories/hooks', () => ({
  useCategories: () => mockUseCategories(),
}));

const CATEGORY = { uuid: 'c1', name: 'Analgésicos' };

function baseHook(overrides: Record<string, unknown> = {}) {
  return {
    categories: [],
    isLoading: false,
    createCategory: vi.fn().mockResolvedValue(undefined),
    updateCategory: vi.fn().mockResolvedValue(undefined),
    deleteCategory: vi.fn().mockResolvedValue(undefined),
    isCreating: false,
    isUpdating: false,
    isDeleting: false,
    ...overrides,
  };
}

describe('CategoriesPage', () => {
  it('shows the Spanish empty message when there are no categories', () => {
    mockUseCategories.mockReturnValue(baseHook());
    render(<CategoriesPage />);
    expect(screen.getByText('Todavía no se registraron categorías.')).toBeInTheDocument();
  });

  it('renders a row per category', () => {
    mockUseCategories.mockReturnValue(baseHook({ categories: [CATEGORY] }));
    render(<CategoriesPage />);
    expect(screen.getByText('Analgésicos')).toBeInTheDocument();
  });

  it('shows a Skeleton while loading', () => {
    mockUseCategories.mockReturnValue(baseHook({ isLoading: true }));
    render(<CategoriesPage />);
    expect(screen.getByRole('status', { name: 'Cargando' })).toBeInTheDocument();
  });

  it('requires a non-empty name before submitting', async () => {
    mockUseCategories.mockReturnValue(baseHook());
    const user = userEvent.setup();
    render(<CategoriesPage />);

    await user.click(screen.getByLabelText('Nombre'));
    await user.tab();

    expect(await screen.findByText('El nombre es obligatorio')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Nueva categoría' })).toBeDisabled();
  });

  it('calls createCategory with the typed name on submit', async () => {
    const createCategory = vi.fn().mockResolvedValue(undefined);
    mockUseCategories.mockReturnValue(baseHook({ createCategory }));
    const user = userEvent.setup();
    render(<CategoriesPage />);

    await user.type(screen.getByLabelText('Nombre'), 'Vitaminas');
    await user.click(screen.getByRole('button', { name: 'Nueva categoría' }));

    expect(createCategory).toHaveBeenCalledWith({ name: 'Vitaminas' });
  });

  it('switches to edit mode when "Editar" is clicked, prefilling the name', async () => {
    mockUseCategories.mockReturnValue(baseHook({ categories: [CATEGORY] }));
    const user = userEvent.setup();
    render(<CategoriesPage />);

    await user.click(screen.getByRole('button', { name: 'Editar' }));

    expect(screen.getByLabelText('Nombre')).toHaveValue('Analgésicos');
    expect(screen.getByRole('button', { name: 'Guardar cambios' })).toBeInTheDocument();
  });

  it('calls updateCategory with the category uuid on edit submit', async () => {
    const updateCategory = vi.fn().mockResolvedValue(undefined);
    mockUseCategories.mockReturnValue(baseHook({ categories: [CATEGORY], updateCategory }));
    const user = userEvent.setup();
    render(<CategoriesPage />);

    await user.click(screen.getByRole('button', { name: 'Editar' }));
    await user.clear(screen.getByLabelText('Nombre'));
    await user.type(screen.getByLabelText('Nombre'), 'Analgésicos y antiinflamatorios');
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    expect(updateCategory).toHaveBeenCalledWith('c1', { name: 'Analgésicos y antiinflamatorios' });
  });

  it('calls deleteCategory when "Eliminar" is clicked', async () => {
    const deleteCategory = vi.fn().mockResolvedValue(undefined);
    mockUseCategories.mockReturnValue(baseHook({ categories: [CATEGORY], deleteCategory }));
    const user = userEvent.setup();
    render(<CategoriesPage />);

    await user.click(screen.getByRole('button', { name: 'Eliminar' }));

    expect(deleteCategory).toHaveBeenCalledWith('c1');
  });
});
