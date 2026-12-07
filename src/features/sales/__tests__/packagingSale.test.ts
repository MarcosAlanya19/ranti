import { describe, expect, it, vi } from 'vitest';
import { sumMoney } from '@/shared/money';
import {
  InsufficientStockError,
  addToCart,
  baseQuantityInCart,
  baseUnitPrice,
  cartLineKey,
  cartTotal,
  pickBatchesFEFO,
  removeFromCart,
  splitCartLineTotal,
  subtractAllocations,
  toSoldLine,
  updateQuantity,
} from '../domain';
import { mapPosProductRow, mapSaleItemDetailRow } from '../repository';

vi.mock('@/lib/powersync', () => ({ getPowerSync: vi.fn() }));

const BOX = { uuid: 'box', label: 'Caja × 100 unidades', factor: 100 };
const LOOSE = { productUuid: 'p1', productName: 'Paracetamol', unitPrice: 0.1, quantity: 3 };
const BOXED = { productUuid: 'p1', productName: 'Paracetamol', unitPrice: 8.5, quantity: 1, packaging: BOX };

describe('a cart with presentations', () => {
  it('keeps a box and loose units of one product as separate lines', () => {
    const cart = addToCart(addToCart([], LOOSE, 200), BOXED, 200);

    expect(cart.map(cartLineKey)).toEqual(['p1', 'p1:box']);
    expect(baseQuantityInCart(cart, 'p1')).toBe(103);
    expect(cartTotal(cart)).toBe(8.8);
  });

  it('merges a second box into the first', () => {
    const cart = addToCart(addToCart([], BOXED, 200), BOXED, 200);
    expect(cart).toEqual([{ ...BOXED, quantity: 2 }]);
  });

  it('checks stock against all the lines of the product together', () => {
    const cart = addToCart([], LOOSE, 102);

    expect(() => addToCart(cart, BOXED, 102)).toThrow(InsufficientStockError);
    expect(() => updateQuantity(addToCart(cart, BOXED, 103), 'p1', 4, 103)).toThrow(InsufficientStockError);
  });

  it('removes and updates only the matching line', () => {
    const cart = [LOOSE, BOXED];

    expect(removeFromCart(cart, 'p1')).toEqual([BOXED]);
    expect(updateQuantity(cart, 'p1:box', 2, 500)).toEqual([LOOSE, { ...BOXED, quantity: 2 }]);
  });
});

describe('storing a presentation in base units', () => {
  it('keeps the price charged when the rate per unit has no exact cents', () => {
    expect(baseUnitPrice(BOXED)).toBe(0.085);
    expect(baseUnitPrice(LOOSE)).toBe(0.1);
  });

  it('charges the same total when one box comes from two batches', () => {
    const parts = splitCartLineTotal(8.5, [33, 67]);
    expect(sumMoney(parts)).toBe(8.5);
  });

  it('does not offer the next line the stock this one took', () => {
    const batches = [
      { batchUuid: 'a', productUuid: 'p1', batchNumber: 'A', expiryDate: '2027-01-01', stock: 60 },
      { batchUuid: 'b', productUuid: 'p1', batchNumber: 'B', expiryDate: '2027-06-01', stock: 60 },
    ];
    const box = pickBatchesFEFO(batches, 100);
    const loose = pickBatchesFEFO(subtractAllocations(batches, box), 5);

    expect(box).toEqual([
      { batchUuid: 'a', quantity: 60 },
      { batchUuid: 'b', quantity: 40 },
    ]);
    expect(loose).toEqual([{ batchUuid: 'b', quantity: 5 }]);
  });
});

describe('toSoldLine', () => {
  it('reads whole presentations back as they were sold', () => {
    expect(toSoldLine({ quantity: 200, unitPrice: 0.085, lineTotal: 17 }, 100)).toEqual({
      quantity: 2,
      unitPrice: 8.5,
      isWholePackaging: true,
    });
  });

  it('stays in base units for part of a presentation or a loose sale', () => {
    const stored = { quantity: 60, unitPrice: 0.085, lineTotal: 5.1 };
    expect(toSoldLine(stored, 100)).toEqual({ quantity: 60, unitPrice: 0.085, isWholePackaging: false });
    expect(toSoldLine(stored, null)).toEqual({ quantity: 60, unitPrice: 0.085, isWholePackaging: false });
  });
});

describe('mapping rows', () => {
  const packagingColumns = {
    packaging_uuid: 'box',
    packaging_label: null,
    packaging_type_name: 'Caja',
    conversion_factor: 100,
    base_unit: 'unidad',
  };
  const NO_BATCHES = { sellable: [], expired: [] };
  const posRow = {
    ...packagingColumns,
    id: 'p1',
    name: 'Paracetamol',
    unit_price: 0.1,
    stock: 250,
    min_stock: null,
    packaging_price: 8.5,
    advisory_name: null,
    advisory_message: null,
    advisory_severity: null,
  };

  it('prices a presentation with its own price, or by its content when it has none', () => {
    expect(mapPosProductRow(posRow, NO_BATCHES)).toMatchObject({ unitPrice: 8.5, packaging: BOX });
    expect(mapPosProductRow({ ...posRow, packaging_price: null }, NO_BATCHES).unitPrice).toBe(10);
    expect(mapPosProductRow({ ...posRow, packaging_price: 0 }, NO_BATCHES).unitPrice).toBe(0);
  });

  it('prefers the human label and leaves the base-unit row without packaging', () => {
    expect(mapPosProductRow({ ...posRow, packaging_label: 'Caja grande' }, NO_BATCHES).packaging?.label).toBe('Caja grande');
    expect(
      mapPosProductRow({ ...posRow, packaging_uuid: null, conversion_factor: null, packaging_price: null }, NO_BATCHES),
    ).toMatchObject({ unitPrice: 0.1, packaging: null });
  });

  it('labels a sale line that holds only part of a box', () => {
    const itemRow = {
      ...packagingColumns,
      id: 'i1',
      unit_price: 0.085,
      product_name: 'Paracetamol',
      batch_number: 'A',
    };

    expect(mapSaleItemDetailRow({ ...itemRow, quantity: 100, line_total: 8.5 })).toMatchObject({
      quantity: 1,
      unitPrice: 8.5,
      packagingLabel: 'Caja × 100 unidades',
    });
    expect(mapSaleItemDetailRow({ ...itemRow, quantity: 60, line_total: 5.1 })).toMatchObject({
      quantity: 60,
      packagingLabel: 'Parte de Caja × 100 unidades',
    });
  });
});
