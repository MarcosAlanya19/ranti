import { describe, expect, it } from 'vitest';
import { describeOperations, explainError } from '../domain';

const put = (type: string, data: Record<string, unknown> = {}) => ({ op: 'PUT', type, id: 'x', data });

describe('describeOperations', () => {
  it('names what the person did, whatever rows it touched', () => {
    expect(
      describeOperations([put('sales', { total_amount: 12.5 }), put('sale_items'), put('inventory_movements')]),
    ).toBe('Venta de S/ 12.50');
    expect(describeOperations([put('batches'), put('inventory_movements', { movement_type: 'purchase_entry' })])).toBe(
      'Entrada de compra',
    );
    expect(describeOperations([put('brands', { name: 'Bayer' })])).toBe('Marca: Bayer');
    expect(describeOperations([put('something_new')])).toBe('Registro');
    expect(describeOperations([])).toBe('Registro');
  });
});

describe('explainError', () => {
  it('says what to do when there is something to do', () => {
    expect(explainError('PGRST205')).toContain('falta aplicar una migración');
    expect(explainError('42501')).toContain('reintenta con su cuenta');
    expect(explainError('23514')).toContain('valor que el servidor no acepta');
    expect(explainError(null)).toBe('El servidor lo rechazó.');
  });
});
