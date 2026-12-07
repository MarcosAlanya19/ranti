// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import type { Product } from '@/features/inventory/repository';
import { ProductPicker } from './ProductPicker';

const ROWS = [
  { id: 'p1', code: 'PAR500', name: 'Paracetamol 500 mg', description: null, unit_price: 0.2, base_unit: 'unidad' },
];

vi.mock('@powersync/react', () => ({
  useQuery: (_sql: string, parameters: string[]) => ({
    data: parameters[0] === '%par%' ? ROWS : [],
    isLoading: false,
  }),
}));

function Harness() {
  const [product, setProduct] = useState<Product | null>(null);
  return <ProductPicker selectedProduct={product} onSelect={setProduct} onClear={() => setProduct(null)} />;
}

function renderPicker() {
  render(
    <MemoryRouter>
      <Harness />
    </MemoryRouter>,
  );
  return userEvent.setup();
}

describe('ProductPicker', () => {
  it('tells to click a result, then replaces the search with the chosen product', async () => {
    const user = renderPicker();

    await user.type(screen.getByLabelText('Producto'), 'par');
    expect(await screen.findByText('Haz clic en el producto para elegirlo.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Paracetamol 500 mg' }));
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
    expect(screen.getByText('PAR500')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Cambiar/ })).toHaveFocus();
  });

  it('goes back to an empty search when changing the product', async () => {
    const user = renderPicker();

    await user.type(screen.getByLabelText('Producto'), 'par');
    await user.click(await screen.findByRole('button', { name: 'Paracetamol 500 mg' }));
    await user.click(screen.getByRole('button', { name: /^Cambiar/ }));

    expect(screen.getByLabelText('Producto')).toHaveValue('');
    expect(screen.getByLabelText('Producto')).toHaveFocus();
  });

  it('says so when nothing matches', async () => {
    const user = renderPicker();

    await user.type(screen.getByLabelText('Producto'), 'xyz');
    expect(await screen.findByText('No hay productos con ese nombre o código.')).toBeInTheDocument();
  });
});
