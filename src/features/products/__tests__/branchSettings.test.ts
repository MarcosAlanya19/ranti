import { describe, expect, it } from 'vitest';
import {
  createBranchSettingDrafts,
  fallbackPackagingPrice,
  hasInvalidDraft,
  resolveBranchSettingWrites,
  settingKey,
} from '../domain';
import type { BranchSetting } from '../domain';

const SAVED: BranchSetting = { uuid: 's1', branchUuid: 'centro', packagingUuid: null, unitPrice: 0.9, minStock: 20 };

function drafts() {
  return createBranchSettingDrafts([SAVED], ['centro', 'mercado'], ['box']);
}

describe('branch settings', () => {
  it('writes nothing when nothing changed', () => {
    expect(resolveBranchSettingWrites([SAVED], drafts())).toEqual({ inserts: [], updates: [] });
  });

  it('inserts only the cells that were filled, accepting a decimal comma', () => {
    const next = drafts();
    next[settingKey('mercado', 'box')].unitPrice = '8,50';

    expect(resolveBranchSettingWrites([SAVED], next)).toEqual({
      inserts: [{ branchUuid: 'mercado', packagingUuid: 'box', unitPrice: 8.5, minStock: null }],
      updates: [],
    });
  });

  it('goes back to the general price by clearing the cell, keeping the other value', () => {
    const next = drafts();
    next[settingKey('centro', null)].unitPrice = ' ';

    expect(resolveBranchSettingWrites([SAVED], next).updates).toEqual([{ ...SAVED, unitPrice: null }]);
  });

  it('keeps a zero as a value, not as empty', () => {
    const next = drafts();
    next[settingKey('mercado', null)].minStock = '0';
    expect(resolveBranchSettingWrites([SAVED], next).inserts[0].minStock).toBe(0);
  });

  it.each([
    ['unitPrice', '-1'],
    ['unitPrice', 'abc'],
    ['unitPrice', '1.2.3'],
    ['minStock', '2.5'],
  ] as const)('rejects %s "%s"', (field, value) => {
    const next = drafts();
    next[settingKey('centro', null)][field] = value;
    expect(hasInvalidDraft(next)).toBe(true);
  });

  it('prices a presentation by its own price, else by its content at the branch price', () => {
    expect(fallbackPackagingPrice({ unitPrice: 8.5, conversionFactor: 100 }, 0.12, 0.1)).toBe(8.5);
    expect(fallbackPackagingPrice({ unitPrice: null, conversionFactor: 100 }, 0.12, 0.1)).toBe(12);
    expect(fallbackPackagingPrice({ unitPrice: null, conversionFactor: 100 }, null, 0.1)).toBe(10);
  });
});
