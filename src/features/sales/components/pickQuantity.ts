import type { CartLine } from '@/features/sales/domain';
import { BASE_UNITS, formatQuantity } from '@/shared/units';

// Counted as it is sold when the batch covers whole boxes, in base units otherwise.
export function pickQuantity(quantity: number, line: CartLine): string {
  const packages = line.packaging ? quantity / line.packaging.factor : 0;
  if (line.packaging && Number.isInteger(packages)) return `${packages} × ${line.packaging.label}`;
  return formatQuantity(quantity, line.baseUnit ?? BASE_UNITS.Unidad);
}
