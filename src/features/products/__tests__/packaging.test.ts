import { describe, expect, it } from 'vitest';
import { BASE_UNITS } from '@/shared/units';
import {
  COMPOSED_FROM,
  addPackagingRow,
  computeRowIssues,
  createPackagingDraftRow,
  derivePackagingLabel,
  findDuplicatePackagingIds,
  hasAdvancedOptions,
  isUsable,
  removePackagingRow,
  resolveConversionFactor,
  resolvePackagingLabelDisplay,
  updatePackagingRow,
} from '../domain';
import type { PackagingDraftRow } from '../domain';

function directRow(overrides: Partial<PackagingDraftRow> = {}): PackagingDraftRow {
  return {
    ...createPackagingDraftRow(),
    id: overrides.id ?? 'row-1',
    isNew: false,
    packagingType: 'caja',
    factorInput: 100,
    composedFrom: COMPOSED_FROM.Direct,
    ...overrides,
  };
}

describe('addPackagingRow', () => {
  it('appends a new, usable-by-default draft row', () => {
    const rows = addPackagingRow([]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ isNew: true, removed: false, forPurchase: true, forSale: true });
  });
});

describe('removePackagingRow', () => {
  it('drops a never-saved row entirely', () => {
    const draft = createPackagingDraftRow();
    const rows = removePackagingRow([draft], draft.id);
    expect(rows).toHaveLength(0);
  });

  it('soft-deletes an existing (isNew=false) row instead of dropping it', () => {
    const existing = directRow({ id: 'existing-1' });
    const rows = removePackagingRow([existing], 'existing-1');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: 'existing-1', removed: true });
  });
});

describe('updatePackagingRow', () => {
  it('patches only the targeted row', () => {
    const a = directRow({ id: 'a', packagingType: 'caja' });
    const b = directRow({ id: 'b', packagingType: 'blister' });
    const rows = updatePackagingRow([a, b], 'a', { packagingType: 'frasco' });
    expect(rows.find((r) => r.id === 'a')?.packagingType).toBe('frasco');
    expect(rows.find((r) => r.id === 'b')?.packagingType).toBe('blister');
  });
});

describe('resolveConversionFactor', () => {
  it('returns the factor for a direct row', () => {
    const row = directRow({ factorInput: 50 });
    expect(resolveConversionFactor(row, [row])).toBe(50);
  });

  // Postgres stores conversion_factor as numeric(14,3). An unrounded direct
  // factor would pass the client's duplicate check and then collide in the
  // database, where 23505 is treated as success and the row is lost.
  it('rounds a DIRECT factor to 3 decimals so the client agrees with Postgres', () => {
    const row = directRow({ factorInput: 100.0005 });
    expect(resolveConversionFactor(row, [row])).toBe(100.001);
  });

  it('resolves N x <direct source row> to an ABSOLUTE number, not a reference', () => {
    const source = directRow({ id: 'blister', packagingType: 'blister', factorInput: 10 });
    const composed = directRow({ id: 'caja', composedFrom: 'blister', factorInput: 6 });
    // 6 blisters of 10 units = 60 units, stored flat.
    expect(resolveConversionFactor(composed, [source, composed])).toBe(60);
  });

  it('rounds the composed result to 3 decimals (numeric(14,3))', () => {
    const source = directRow({ id: 'src', factorInput: 0.1 });
    const composed = directRow({ id: 'dst', composedFrom: 'src', factorInput: 3 });
    expect(resolveConversionFactor(composed, [source, composed])).toBe(0.3);
  });

  it('rejects a composition source that is not itself direct (cycles impossible by construction)', () => {
    const grandparent = directRow({ id: 'gp', factorInput: 10 });
    const parent = directRow({ id: 'p', composedFrom: 'gp', factorInput: 2 }); // composed, not direct
    const child = directRow({ id: 'c', composedFrom: 'p', factorInput: 3 });
    expect(() => resolveConversionFactor(child, [grandparent, parent, child])).toThrow();
  });

  it('throws when the composition source no longer exists', () => {
    const row = directRow({ composedFrom: 'missing-row' });
    expect(() => resolveConversionFactor(row, [row])).toThrow();
  });
});

describe('isUsable', () => {
  it('rejects a row with both for_purchase and for_sale false', () => {
    const row = directRow({ forPurchase: false, forSale: false });
    expect(isUsable(row)).toBe(false);
  });

  it('accepts a row usable in at least one direction', () => {
    expect(isUsable(directRow({ forPurchase: true, forSale: false }))).toBe(true);
    expect(isUsable(directRow({ forPurchase: false, forSale: true }))).toBe(true);
  });
});

describe('hasAdvancedOptions', () => {
  it('is false for a freshly created row (default price/name/flags)', () => {
    expect(hasAdvancedOptions(createPackagingDraftRow())).toBe(false);
  });

  it('is true once a row carries its own price', () => {
    expect(hasAdvancedOptions(directRow({ unitPrice: 5 }))).toBe(true);
  });

  it('is true once a row carries a custom name', () => {
    expect(hasAdvancedOptions(directRow({ label: 'Sixpack' }))).toBe(true);
  });

  it('is true when for_purchase deviates from the true/true default', () => {
    expect(hasAdvancedOptions(directRow({ forPurchase: false }))).toBe(true);
  });

  it('is true when for_sale deviates from the true/true default', () => {
    expect(hasAdvancedOptions(directRow({ forSale: false }))).toBe(true);
  });

  it('ignores blank/whitespace-only names, same rule the label column itself uses', () => {
    expect(hasAdvancedOptions(directRow({ label: '   ' }))).toBe(false);
  });
});

describe('findDuplicatePackagingIds', () => {
  it('flags two rows sharing the same packaging type AND the same resolved factor', () => {
    const a = directRow({ id: 'a', packagingType: 'caja', factorInput: 100 });
    const b = directRow({ id: 'b', packagingType: 'caja', factorInput: 100 });
    const duplicates = findDuplicatePackagingIds([a, b]);
    expect(duplicates.has('a')).toBe(true);
    expect(duplicates.has('b')).toBe(true);
  });

  it('does not flag a duplicate that only matches after composition resolves to the same absolute factor', () => {
    const blister = directRow({ id: 'blister', packagingType: 'blister', factorInput: 10 });
    const direct = directRow({ id: 'direct-100', packagingType: 'caja', factorInput: 100 });
    const composed = directRow({
      id: 'composed-100',
      packagingType: 'caja',
      composedFrom: 'blister',
      factorInput: 10,
    });
    const duplicates = findDuplicatePackagingIds([blister, direct, composed]);
    expect(duplicates.has('direct-100')).toBe(true);
    expect(duplicates.has('composed-100')).toBe(true);
  });

  it('does not flag rows with different packaging types even at the same factor', () => {
    const a = directRow({ id: 'a', packagingType: 'caja', factorInput: 100 });
    const b = directRow({ id: 'b', packagingType: 'blister', factorInput: 100 });
    expect(findDuplicatePackagingIds([a, b]).size).toBe(0);
  });

  it('ignores removed rows', () => {
    const a = directRow({ id: 'a', packagingType: 'caja', factorInput: 100, removed: true });
    const b = directRow({ id: 'b', packagingType: 'caja', factorInput: 100 });
    expect(findDuplicatePackagingIds([a, b]).size).toBe(0);
  });
});

describe('computeRowIssues', () => {
  it('blocks a row missing a packaging type', () => {
    const row = directRow({ packagingType: '' });
    expect(computeRowIssues([row])[row.id]).toBeTruthy();
  });

  it('blocks a row with both for_purchase and for_sale false', () => {
    const row = directRow({ forPurchase: false, forSale: false });
    expect(computeRowIssues([row])[row.id]).toBe('Debe permitir compra o venta');
  });

  it('blocks duplicate rows', () => {
    const a = directRow({ id: 'a' });
    const b = directRow({ id: 'b' });
    const issues = computeRowIssues([a, b]);
    expect(issues.a).toBeTruthy();
    expect(issues.b).toBeTruthy();
  });

  it('produces no issues for a single valid direct row', () => {
    const row = directRow();
    expect(computeRowIssues([row])).toEqual({});
  });

  it('skips removed rows entirely', () => {
    const row = directRow({ packagingType: '', removed: true });
    expect(computeRowIssues([row])).toEqual({});
  });
});

describe('derivePackagingLabel', () => {
  it('combines the type label and the resolved factor in the product base unit', () => {
    expect(derivePackagingLabel('Caja', 100, BASE_UNITS.Unidad)).toBe('Caja × 100 unidades');
  });

  it('uses the metric unit symbol as-is (no pluralization) for non-Unidad base units', () => {
    expect(derivePackagingLabel('Bidón', 5, BASE_UNITS.Liter)).toBe('Bidón × 5 l');
  });
});

describe('resolvePackagingLabelDisplay', () => {
  it('uses the derived label as the primary when label is null, with no secondary', () => {
    const display = resolvePackagingLabelDisplay(null, 'Caja × 100 unidades');
    expect(display).toEqual({ primary: 'Caja × 100 unidades', secondary: null });
  });

  it('uses the derived label as the primary when label is blank/whitespace-only', () => {
    const display = resolvePackagingLabelDisplay('   ', 'Caja × 100 unidades');
    expect(display).toEqual({ primary: 'Caja × 100 unidades', secondary: null });
  });

  it('lets the human label win as primary, keeping the derived form visible as secondary', () => {
    const display = resolvePackagingLabelDisplay('Sixpack', 'Caja × 100 unidades');
    expect(display).toEqual({ primary: 'Sixpack', secondary: 'Caja × 100 unidades' });
  });

  it('trims the human label before using it as primary', () => {
    const display = resolvePackagingLabelDisplay('  Sixpack  ', 'Caja × 100 unidades');
    expect(display.primary).toBe('Sixpack');
  });
});
