import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PRODUCT_STATUS } from '@/features/products/domain';
import type { ProductFormValues } from '@/features/products/domain';
import { PRODUCT_TYPES } from '@/shared/constants';
import { BASE_UNITS } from '@/shared/units';
import { createProduct, updateProduct } from '../repository';
import type { PackagingUpsertRow } from '../repository';

const executeMock = vi.fn();
// No top-level `execute` on the mocked db on purpose: if createProduct ever
// fell back to a plain db.execute() instead of routing every insert through
// tx.execute() inside writeTransaction, this mock would throw instead of
// silently letting a two-call (non-transactional) implementation pass.
const writeTransactionMock = vi.fn(
  async (callback: (tx: { execute: typeof executeMock }) => Promise<void>) => {
    await callback({ execute: executeMock });
  },
);

vi.mock('@/lib/powersync', () => ({
  getPowerSync: () => ({ writeTransaction: writeTransactionMock }),
}));

const VALUES: ProductFormValues = {
  code: 'C1',
  name: 'Paracetamol',
  description: '',
  unitPrice: 10,
  categoryUuid: '',
  status: PRODUCT_STATUS.Active,
  baseUnit: BASE_UNITS.Unidad,
  productType: PRODUCT_TYPES.Good,
  saleAdvisory: '',
  brandUuid: '',
  minStock: '',
};

const PACKAGINGS: PackagingUpsertRow[] = [
  {
    id: 'pp1',
    isNew: true,
    packagingType: 'caja',
    conversionFactor: 100,
    label: 'Sixpack',
    forPurchase: true,
    forSale: true,
    unitPrice: null,
    sortOrder: 0,
  },
  {
    id: 'pp2',
    isNew: true,
    packagingType: 'blister',
    conversionFactor: 10,
    label: null,
    forPurchase: true,
    forSale: false,
    unitPrice: 5,
    sortOrder: 1,
  },
];

describe('createProduct', () => {
  beforeEach(() => {
    executeMock.mockClear();
    writeTransactionMock.mockClear();
  });

  it('issues ONE writeTransaction containing the product insert and both packaging inserts', async () => {
    await createProduct(VALUES, PACKAGINGS);

    expect(writeTransactionMock).toHaveBeenCalledTimes(1);
    // 1 product INSERT + 2 packaging INSERTs, all through the SAME tx.execute.
    expect(executeMock).toHaveBeenCalledTimes(3);

    const [productSql, productParams] = executeMock.mock.calls[0] as [string, unknown[]];
    expect(productSql).toContain('INSERT INTO products');
    const productUuid = productParams[0];
    expect(typeof productUuid).toBe('string');
    expect(productParams).toEqual([
      productUuid,
      'C1',
      'Paracetamol',
      null,
      10,
      null,
      PRODUCT_STATUS.Active,
      BASE_UNITS.Unidad,
      PRODUCT_TYPES.Good,
      null,
      null,
      null,
    ]);

    const [packagingSql1, packagingParams1] = executeMock.mock.calls[1] as [string, unknown[]];
    expect(packagingSql1).toContain('INSERT INTO product_packagings');
    expect(packagingSql1).toContain('label');
    expect(packagingParams1).toEqual([
      'pp1',
      productUuid,
      'caja',
      100,
      BASE_UNITS.Unidad,
      'Sixpack',
      1,
      1,
      null,
      0,
    ]);

    const [packagingSql2, packagingParams2] = executeMock.mock.calls[2] as [string, unknown[]];
    expect(packagingSql2).toContain('INSERT INTO product_packagings');
    // label is NULL here (round-trips a row with no human label just as well).
    expect(packagingParams2).toEqual([
      'pp2',
      productUuid,
      'blister',
      10,
      BASE_UNITS.Unidad,
      null,
      1,
      0,
      5,
      1,
    ]);
  });

  it('stores advisory, brand and minimum stock, and clears them when left empty', async () => {
    await createProduct({ ...VALUES, saleAdvisory: 'receta_medica', brandUuid: 'b1', minStock: '0' });
    const [insertSql, insertParams] = executeMock.mock.calls[0] as [string, unknown[]];
    expect(insertSql).toContain('sale_advisory');
    // A minimum of 0 is a choice ("only when it runs out"), not an empty field.
    expect(insertParams.slice(-3)).toEqual(['receta_medica', 'b1', 0]);

    await updateProduct('p1', VALUES);
    const [updateSql, updateParams] = executeMock.mock.calls[1] as [string, unknown[]];
    expect(updateSql).toContain('sale_advisory = ?');
    expect(updateParams.slice(-4)).toEqual([null, null, null, 'p1']);
  });

  it('still creates the product inside a single writeTransaction when there are no presentations', async () => {
    await createProduct(VALUES);

    expect(writeTransactionMock).toHaveBeenCalledTimes(1);
    expect(executeMock).toHaveBeenCalledTimes(1);
  });
});

describe('updateProduct', () => {
  beforeEach(() => {
    executeMock.mockClear();
    writeTransactionMock.mockClear();
  });

  it('issues ONE writeTransaction with the product update, a packaging insert, a packaging update and a packaging soft-delete', async () => {
    const packagings: PackagingUpsertRow[] = [
      // A brand new row (INSERT).
      {
        id: 'new1',
        isNew: true,
        packagingType: 'display',
        conversionFactor: 6,
        label: null,
        forPurchase: true,
        forSale: true,
        unitPrice: null,
        sortOrder: 1,
      },
      // An edit to a row that already existed (UPDATE) — including a label
      // change, proving label (unlike base_unit) IS part of the UPDATE.
      {
        id: 'existing1',
        isNew: false,
        packagingType: 'blister',
        conversionFactor: 20,
        label: 'Caja chica',
        forPurchase: true,
        forSale: false,
        unitPrice: 5,
        sortOrder: 0,
      },
    ];

    await updateProduct('p1', VALUES, packagings, ['removed1']);

    expect(writeTransactionMock).toHaveBeenCalledTimes(1);
    // 1 product UPDATE + 1 packaging INSERT + 1 packaging UPDATE + 1 soft-delete UPDATE.
    expect(executeMock).toHaveBeenCalledTimes(4);

    const [productSql, productParams] = executeMock.mock.calls[0] as [string, unknown[]];
    expect(productSql).toContain('UPDATE products');
    expect(productParams).toEqual([
      'C1',
      'Paracetamol',
      null,
      10,
      null,
      PRODUCT_STATUS.Active,
      BASE_UNITS.Unidad,
      PRODUCT_TYPES.Good,
      null,
      null,
      null,
      'p1',
    ]);

    const [insertSql, insertParams] = executeMock.mock.calls[1] as [string, unknown[]];
    expect(insertSql).toContain('INSERT INTO product_packagings');
    expect(insertParams).toEqual(['new1', 'p1', 'display', 6, BASE_UNITS.Unidad, null, 1, 1, null, 1]);

    const [updateSql, updateParams] = executeMock.mock.calls[2] as [string, unknown[]];
    expect(updateSql).toContain('UPDATE product_packagings');
    // base_unit is frozen for the row's lifetime — never part of an UPDATE.
    expect(updateSql).not.toContain('base_unit');
    // label IS part of the UPDATE — it's editable for the row's whole lifetime.
    expect(updateSql).toContain('label');
    expect(updateParams).toEqual(['blister', 20, 'Caja chica', 1, 0, 5, 0, 'existing1']);

    const [deleteSql, deleteParams] = executeMock.mock.calls[3] as [string, unknown[]];
    expect(deleteSql).toContain('UPDATE product_packagings');
    expect(deleteSql).toContain('deleted_at');
    expect(deleteParams[1]).toBe('removed1');
  });

  it('still updates the product inside a single writeTransaction when there are no presentation changes', async () => {
    await updateProduct('p1', VALUES);

    expect(writeTransactionMock).toHaveBeenCalledTimes(1);
    expect(executeMock).toHaveBeenCalledTimes(1);
  });
});
