import { describe, expect, it } from 'vitest';
import { packagingCost, toBaseEntry } from '../domain/purchasePackaging';

describe('toBaseEntry', () => {
  it('turns boxes into base units and the cost of a box into a cost per unit', () => {
    expect(toBaseEntry({ quantity: 2, unitCost: 8.5 }, 100)).toEqual({ quantity: 200, unitCost: 0.085 });
  });

  it('leaves an entry by base unit unchanged', () => {
    expect(toBaseEntry({ quantity: 7, unitCost: 1.25 }, 1)).toEqual({ quantity: 7, unitCost: 1.25 });
  });

  it('keeps the money paid when the cost per unit does not divide evenly', () => {
    const { quantity, unitCost } = toBaseEntry({ quantity: 1, unitCost: 10 }, 3);
    expect(unitCost).toBe(3.33333333);
    expect(Math.round(quantity * unitCost * 100) / 100).toBe(10);
  });
});

describe('packagingCost', () => {
  it('rebuilds the cost of one box from the cost per unit', () => {
    expect(packagingCost(0.085, 100)).toBe(8.5);
  });
});
