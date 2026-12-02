// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { EntriesPage } from './EntriesPage';

const mockUseEntriesHistory = vi.fn();

vi.mock('@/features/inventory/hooks', () => ({
  useEntriesHistory: () => mockUseEntriesHistory(),
}));
vi.mock('../PurchaseEntryForm', () => ({
  PurchaseEntryForm: ({ onSaved }: { onSaved?: () => void }) => (
    <button onClick={onSaved}>mock-save</button>
  ),
}));

const ENTRY = {
  uuid: 'entry-1',
  createdAt: '2026-07-11T10:00:00.000Z',
  productName: 'Paracetamol',
  batchNumber: 'L-1',
  quantity: 60,
  unitCost: 5,
  total: 300,
  baseUnit: 'unidad',
};

describe('EntriesPage', () => {
  it('shows the Spanish empty state when there are no entries', () => {
    mockUseEntriesHistory.mockReturnValue({ entries: [], isLoading: false });

    render(<EntriesPage />);

    expect(screen.getByText('Aún no se registraron entradas.')).toBeInTheDocument();
  });

  it('shows a Skeleton while loading', () => {
    mockUseEntriesHistory.mockReturnValue({ entries: [], isLoading: true });

    render(<EntriesPage />);

    expect(screen.getByRole('status', { name: 'Cargando' })).toBeInTheDocument();
  });

  it('lists an entry with a signed quantity, unit cost and total', () => {
    mockUseEntriesHistory.mockReturnValue({ entries: [ENTRY], isLoading: false });

    render(<EntriesPage />);

    expect(screen.getByText('Paracetamol')).toBeInTheDocument();
    expect(screen.getByText('L-1')).toBeInTheDocument();
    expect(screen.getByText('+60 unidades')).toBeInTheDocument();
    expect(screen.getByText('S/ 5.00')).toBeInTheDocument();
    expect(screen.getByText('S/ 300.00')).toBeInTheDocument();
  });

  it('opens the "Nueva entrada" modal with the purchase entry form and closes it on save', async () => {
    mockUseEntriesHistory.mockReturnValue({ entries: [], isLoading: false });
    const user = userEvent.setup();

    render(<EntriesPage />);
    await user.click(screen.getByRole('button', { name: 'Nueva entrada' }));
    expect(screen.getByRole('dialog', { name: 'Nueva entrada' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'mock-save' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
