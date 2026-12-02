// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AdjustmentsPage } from './AdjustmentsPage';

const mockUseAdjustmentsHistory = vi.fn();

vi.mock('@/features/inventory/hooks', () => ({
  useAdjustmentsHistory: () => mockUseAdjustmentsHistory(),
}));
vi.mock('../AdjustmentForm', () => ({
  AdjustmentForm: ({ onSaved }: { onSaved?: () => void }) => (
    <button onClick={onSaved}>mock-save</button>
  ),
}));

const SHRINKAGE = {
  uuid: 'adj-1',
  createdAt: '2026-07-11T10:00:00.000Z',
  productName: 'Ibuprofeno',
  batchNumber: 'L-2',
  movementType: 'shrinkage',
  quantity: -3,
  baseUnit: 'unidad',
};

const ADJUSTMENT = {
  uuid: 'adj-2',
  createdAt: '2026-07-11T11:00:00.000Z',
  productName: 'Amoxicilina',
  batchNumber: 'L-3',
  movementType: 'adjustment',
  quantity: 5,
  baseUnit: 'unidad',
};

describe('AdjustmentsPage', () => {
  it('shows the Spanish empty state when there are no adjustments', () => {
    mockUseAdjustmentsHistory.mockReturnValue({ adjustments: [], isLoading: false });

    render(<AdjustmentsPage />);

    expect(screen.getByText('Aún no se registraron ajustes ni mermas.')).toBeInTheDocument();
  });

  it('shows a Skeleton while loading', () => {
    mockUseAdjustmentsHistory.mockReturnValue({ adjustments: [], isLoading: true });

    render(<AdjustmentsPage />);

    expect(screen.getByRole('status', { name: 'Cargando' })).toBeInTheDocument();
  });

  it('renders a "Merma" badge with a negative quantity for shrinkage', () => {
    mockUseAdjustmentsHistory.mockReturnValue({ adjustments: [SHRINKAGE], isLoading: false });

    render(<AdjustmentsPage />);

    expect(screen.getByText('Ibuprofeno')).toBeInTheDocument();
    const badge = screen.getByText('Merma');
    expect(badge.className).toContain('bg-danger/10');
    const quantity = screen.getByText('-3 unidades');
    expect(quantity.className).toContain('text-danger');
  });

  it('renders an "Ajuste" badge with a signed positive quantity for adjustment', () => {
    mockUseAdjustmentsHistory.mockReturnValue({ adjustments: [ADJUSTMENT], isLoading: false });

    render(<AdjustmentsPage />);

    const badge = screen.getByText('Ajuste');
    expect(badge.className).toContain('bg-warning/10');
    const quantity = screen.getByText('+5 unidades');
    expect(quantity.className).toContain('text-success');
  });

  it('opens the "Nuevo ajuste" modal with the adjustment form and closes it on save', async () => {
    mockUseAdjustmentsHistory.mockReturnValue({ adjustments: [], isLoading: false });
    const user = userEvent.setup();

    render(<AdjustmentsPage />);
    await user.click(screen.getByRole('button', { name: 'Nuevo ajuste' }));
    expect(screen.getByRole('dialog', { name: 'Nuevo ajuste' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'mock-save' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
