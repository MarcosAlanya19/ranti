// @vitest-environment jsdom
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EntryNotice } from './EntryNotice';

const ALCOHOL = { uuid: 'p1', name: 'Alcohol', baseUnit: 'unidad', stock: 0 };
const PARACETAMOL = {
  batchUuid: 'a1',
  productName: 'Paracetamol',
  batchNumber: 'PAR-1',
  expiryDate: '2026-12-20',
  daysRemaining: 13,
};
let state: { hasSynced: boolean; isLoading: boolean; products: unknown[]; alerts: unknown[] };

vi.mock('@powersync/react', () => ({ useStatus: () => ({ hasSynced: state.hasSynced }) }));
vi.mock('@/features/alerts/hooks', () => ({
  usePendingAlerts: () => ({ alerts: state.alerts, isLoading: state.isLoading }),
}));
vi.mock('@/features/products/hooks', () => ({
  LOW_STOCK_SEARCH: '?stock=bajo',
  useLowStockProducts: () => ({ products: state.products, isLoading: state.isLoading }),
}));

function Location() {
  const { pathname, search } = useLocation();
  return <output>{pathname + search}</output>;
}

function notice(branch = 'b1', canOpenProducts = true, user = 'u1') {
  return (
    <MemoryRouter initialEntries={['/sales']}>
      <EntryNotice
        key={branch}
        userUuid={user}
        branchUuid={branch}
        branchName="Sede Huanta"
        canOpenProducts={canOpenProducts}
      />
      <Location />
    </MemoryRouter>
  );
}

describe('EntryNotice', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime('2026-12-07T15:00:00Z');
    localStorage.clear();
    state = { hasSynced: true, isLoading: false, products: [ALCOHOL], alerts: [PARACETAMOL] };
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('lists what to restock and what is about to expire on entering', () => {
    render(notice());
    const dialog = within(screen.getByRole('dialog', { name: 'Avisos de Sede Huanta' }));
    expect(dialog.getByRole('region', { name: 'Por reponer (1)' })).toHaveTextContent('AlcoholAgotado');
    expect(dialog.getByRole('region', { name: 'Por vencer (1)' })).toHaveTextContent(
      'ParacetamolLote PAR-1, vence 20 dic. 202613 días',
    );
  });

  // Each call is a reload of the page.
  function isShownOnEntering(...args: Parameters<typeof notice>): boolean {
    const { unmount } = render(notice(...args));
    const shown = screen.queryByRole('dialog') !== null;
    unmount();
    return shown;
  }

  it('is shown once a day for each person and branch', () => {
    const { unmount } = render(notice());
    fireEvent.click(screen.getByRole('button', { name: 'Entendido' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    unmount();

    expect(isShownOnEntering()).toBe(false);
    expect(isShownOnEntering('b2')).toBe(true);
    expect(isShownOnEntering('b1', true, 'u2')).toBe(true);

    // 11 p. m. in Lima is already the next day in UTC, and still the same day here.
    vi.setSystemTime('2026-12-08T04:00:00Z');
    expect(isShownOnEntering()).toBe(false);
    vi.setSystemTime('2026-12-08T13:00:00Z');
    expect(isShownOnEntering()).toBe(true);
  });

  it('comes back after a reload while nobody has closed it', () => {
    expect(isShownOnEntering()).toBe(true);
    expect(isShownOnEntering()).toBe(true);
  });

  it('shows only the part that has something, and nothing without alerts', () => {
    state.alerts = [];
    const { unmount } = render(notice());
    expect(screen.queryByRole('region', { name: /Por vencer/ })).not.toBeInTheDocument();
    unmount();

    state.products = [];
    render(notice());
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('waits for the data, and for what the first sync brings', () => {
    state = { hasSynced: false, isLoading: true, products: [ALCOHOL], alerts: [] };
    const { rerender } = render(notice());
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    state = { hasSynced: true, isLoading: false, products: [], alerts: [] };
    rerender(notice());
    act(() => void vi.advanceTimersByTime(5_000));
    state.alerts = [PARACETAMOL];
    rerender(notice());
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('does not interrupt later, when a product runs out in the middle of the day', () => {
    state = { ...state, products: [], alerts: [] };
    const { rerender } = render(notice());
    act(() => void vi.advanceTimersByTime(15_000));
    state.products = [ALCOHOL];
    rerender(notice());
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('opens each list and closes, without Productos for a seller', () => {
    const { unmount } = render(notice());
    fireEvent.click(screen.getByRole('button', { name: 'Ver productos' }));
    expect(screen.getByText('/products?stock=bajo')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    unmount();

    render(notice('b1', false, 'seller'));
    expect(screen.queryByRole('button', { name: 'Ver productos' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Ver lotes' }));
    expect(screen.getByText('/stock')).toBeInTheDocument();
  });
});
