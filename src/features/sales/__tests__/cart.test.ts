import { describe, expect, it } from 'vitest';
import { addToCart, cartTotal, removeFromCart, updateQuantity } from '../domain/cart';
import { InsufficientStockError } from '../domain/fefo';

describe('addToCart', () => {
  it('adds a new line to an empty cart', () => {
    const cart = addToCart([], { productUuid: 'p1', productName: 'Paracetamol', unitPrice: 1.5, quantity: 2 }, 10);

    expect(cart).toEqual([{ productUuid: 'p1', productName: 'Paracetamol', unitPrice: 1.5, quantity: 2 }]);
  });

  it('merges quantity into the existing line for the same product without mutating it', () => {
    const initial = [{ productUuid: 'p1', productName: 'Paracetamol', unitPrice: 1.5, quantity: 2 }];

    const cart = addToCart(initial, { productUuid: 'p1', productName: 'Paracetamol', unitPrice: 1.5, quantity: 3 }, 10);

    expect(cart).toEqual([{ productUuid: 'p1', productName: 'Paracetamol', unitPrice: 1.5, quantity: 5 }]);
    expect(cart).not.toBe(initial);
    expect(initial[0].quantity).toBe(2);
  });

  it('rejects a non-positive quantity', () => {
    expect(() => addToCart([], { productUuid: 'p1', productName: 'X', unitPrice: 1, quantity: 0 }, 10)).toThrow(
      'Quantity must be positive',
    );
  });

  it('throws InsufficientStockError when the merged quantity exceeds available stock', () => {
    const initial = [{ productUuid: 'p1', productName: 'X', unitPrice: 1, quantity: 8 }];

    expect(() => addToCart(initial, { productUuid: 'p1', productName: 'X', unitPrice: 1, quantity: 5 }, 10)).toThrow(
      InsufficientStockError,
    );
  });
});

describe('removeFromCart', () => {
  it('removes the matching line and returns a new array', () => {
    const initial = [
      { productUuid: 'p1', productName: 'A', unitPrice: 1, quantity: 1 },
      { productUuid: 'p2', productName: 'B', unitPrice: 2, quantity: 1 },
    ];

    const cart = removeFromCart(initial, 'p1');

    expect(cart).toEqual([{ productUuid: 'p2', productName: 'B', unitPrice: 2, quantity: 1 }]);
    expect(cart).not.toBe(initial);
  });
});

describe('updateQuantity', () => {
  it('updates the quantity of the matching line', () => {
    const initial = [{ productUuid: 'p1', productName: 'A', unitPrice: 1, quantity: 1 }];

    const cart = updateQuantity(initial, 'p1', 4, 10);

    expect(cart[0].quantity).toBe(4);
    expect(initial[0].quantity).toBe(1);
  });

  it('rejects a non-positive quantity', () => {
    const initial = [{ productUuid: 'p1', productName: 'A', unitPrice: 1, quantity: 1 }];

    expect(() => updateQuantity(initial, 'p1', 0, 10)).toThrow('Quantity must be positive');
  });

  it('throws InsufficientStockError when the requested quantity exceeds available stock', () => {
    const initial = [{ productUuid: 'p1', productName: 'A', unitPrice: 1, quantity: 1 }];

    expect(() => updateQuantity(initial, 'p1', 11, 10)).toThrow(InsufficientStockError);
  });
});

describe('cartTotal', () => {
  it('avoids the classic 0.1 + 0.2 floating point drift', () => {
    const cart = [
      { productUuid: 'p1', productName: 'A', unitPrice: 0.1, quantity: 1 },
      { productUuid: 'p2', productName: 'B', unitPrice: 0.2, quantity: 1 },
    ];

    expect(cartTotal(cart)).toBe(0.3);
  });

  it('multiplies unit price by quantity per line before summing', () => {
    const cart = [{ productUuid: 'p1', productName: 'A', unitPrice: 3.33, quantity: 3 }];

    expect(cartTotal(cart)).toBe(9.99);
  });

  it('returns 0 for an empty cart', () => {
    expect(cartTotal([])).toBe(0);
  });
});
