// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useSearchParams } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { KardexView } from './KardexView';

function LocationParams() {
  const [params] = useSearchParams();
  return <span data-testid="product-param">{params.get('product') ?? ''}</span>;
}

function renderView(initialEntry = '/inventory') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <KardexView />
      <LocationParams />
    </MemoryRouter>,
  );
}

const mockUseQuery = vi.fn();

vi.mock('@powersync/react', () => ({
  useQuery: (sql: string, parameters: unknown[]) => mockUseQuery(sql, parameters),
}));

vi.mock('@/features/auth/hooks', () => ({
  useAuth: () => ({ profile: { uuid: 'user-1', branchUuid: 'branch-1', role: 'seller', fullName: 'Test' } }),
}));

const PRODUCT_ROW = {
  id: 'p1',
  code: 'C1',
  name: 'Paracetamol',
  description: null,
  unit_price: 2.5,
  base_unit: 'unidad',
};

// Newest-first, mirroring getKardex's ORDER BY created_at DESC.
const MOVEMENT_ROWS = [
  {
    id: 'm4',
    batch_uuid: 'b1',
    batch_number: 'L1',
    movement_type: 'shrinkage',
    quantity: -3,
    reference_uuid: null,
    created_at: '2026-07-10T13:00:00.000Z',
  },
  {
    id: 'm3',
    batch_uuid: 'b1',
    batch_number: 'L1',
    movement_type: 'adjustment',
    quantity: -1,
    reference_uuid: null,
    created_at: '2026-07-10T12:00:00.000Z',
  },
  {
    id: 'm2',
    batch_uuid: 'b1',
    batch_number: 'L1',
    movement_type: 'sale',
    quantity: -2,
    reference_uuid: 'ref-1',
    created_at: '2026-07-10T11:00:00.000Z',
  },
  {
    id: 'm1',
    batch_uuid: 'b1',
    batch_number: 'L1',
    movement_type: 'purchase_entry',
    quantity: 10,
    reference_uuid: null,
    created_at: '2026-07-10T10:00:00.000Z',
  },
];

describe('KardexView', () => {
  it('shows a prompt before a product is selected', () => {
    mockUseQuery.mockReturnValue({ data: [], isLoading: false });

    renderView();

    expect(screen.getByText('Selecciona un producto para ver su kardex.')).toBeInTheDocument();
  });

  it('maps each movement type to its Spanish label and shows signed quantities', async () => {
    mockUseQuery.mockImplementation((sql: string) => {
      if (sql.includes('FROM products')) return { data: [PRODUCT_ROW], isLoading: false };
      return { data: MOVEMENT_ROWS, isLoading: false };
    });
    const user = userEvent.setup();

    renderView();
    await user.type(screen.getByLabelText('Producto'), 'Para');
    await screen.findByRole('button', { name: 'Paracetamol' }, { timeout: 1000 });
    await user.click(screen.getByRole('button', { name: 'Paracetamol' }));

    expect(screen.getByText('Entrada')).toBeInTheDocument();
    expect(screen.getByText('Venta')).toBeInTheDocument();
    expect(screen.getByText('Ajuste')).toBeInTheDocument();
    expect(screen.getByText('Merma')).toBeInTheDocument();
    expect(screen.getByText('+10')).toBeInTheDocument();
    expect(screen.getByText('-2')).toBeInTheDocument();
    expect(screen.getByText('-3')).toBeInTheDocument();
  });

  it('sets ?product= in the URL once a product is selected', async () => {
    mockUseQuery.mockImplementation((sql: string) => {
      if (sql.includes('FROM products')) return { data: [PRODUCT_ROW], isLoading: false };
      return { data: [], isLoading: false };
    });
    const user = userEvent.setup();

    renderView();
    await user.type(screen.getByLabelText('Producto'), 'Para');
    await screen.findByRole('button', { name: 'Paracetamol' }, { timeout: 1000 });
    await user.click(screen.getByRole('button', { name: 'Paracetamol' }));

    expect(screen.getByTestId('product-param')).toHaveTextContent('p1');
  });

  it('restores the kardex from ?product= on reload, without needing a new selection', () => {
    mockUseQuery.mockImplementation((sql: string) => {
      if (sql.includes('WHERE id = ?')) return { data: [PRODUCT_ROW], isLoading: false };
      if (sql.includes('FROM products')) return { data: [], isLoading: false };
      return { data: MOVEMENT_ROWS, isLoading: false };
    });

    renderView('/inventory?tab=kardex&product=p1');

    expect(screen.queryByText('Selecciona un producto para ver su kardex.')).not.toBeInTheDocument();
    expect(screen.getByText('Entrada')).toBeInTheDocument();
    expect(screen.getByText('Paracetamol')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cambiar producto: Paracetamol' })).not.toHaveFocus();
  });

  it('goes back to the search, without a kardex, when the product is changed', async () => {
    mockUseQuery.mockImplementation((sql: string) => {
      if (sql.includes('FROM products')) return { data: [PRODUCT_ROW], isLoading: false };
      return { data: MOVEMENT_ROWS, isLoading: false };
    });
    const user = userEvent.setup();

    renderView('/inventory?product=p1');
    await user.click(screen.getByRole('button', { name: 'Cambiar producto: Paracetamol' }));

    expect(screen.getByLabelText('Producto')).toHaveFocus();
    expect(screen.getByTestId('product-param')).toHaveTextContent('');
    expect(screen.getByText('Selecciona un producto para ver su kardex.')).toBeInTheDocument();
  });
});
