// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useSearchParams } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { InventoryPage } from './InventoryPage';

vi.mock('../PurchaseEntryForm', () => ({ PurchaseEntryForm: () => <div>PurchaseEntryForm</div> }));
vi.mock('../AdjustmentForm', () => ({ AdjustmentForm: () => <div>AdjustmentForm</div> }));
vi.mock('../KardexView', () => ({ KardexView: () => <div>KardexView</div> }));
vi.mock('../PhysicalCountView', () => ({ PhysicalCountView: () => <div>PhysicalCountView</div> }));

function TabParam() {
  const [params] = useSearchParams();
  return <span data-testid="tab-param">{params.get('tab') ?? ''}</span>;
}

function renderPage(initialEntry = '/inventory') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <InventoryPage />
      <TabParam />
    </MemoryRouter>,
  );
}

describe('InventoryPage', () => {
  it('defaults to Entradas without a ?tab param in the URL', () => {
    renderPage();

    expect(screen.getByText('PurchaseEntryForm')).toBeInTheDocument();
    expect(screen.getByTestId('tab-param')).toHaveTextContent('');
  });

  it('sets ?tab= and swaps the visible tab when a tab button is clicked', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole('button', { name: 'Kardex' }));

    expect(screen.getByText('KardexView')).toBeInTheDocument();
    expect(screen.getByTestId('tab-param')).toHaveTextContent('kardex');
  });

  it('falls back to the default tab when ?tab= is not a recognized value', () => {
    renderPage('/inventory?tab=bogus');

    expect(screen.getByText('PurchaseEntryForm')).toBeInTheDocument();
  });

  it('restores the active tab from the URL (reload simulation)', () => {
    renderPage('/inventory?tab=physical_count');

    expect(screen.getByText('PhysicalCountView')).toBeInTheDocument();
  });
});
