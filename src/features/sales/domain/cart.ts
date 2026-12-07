import { deriveUnitRate, multiplyMoney, roundMoney, sumMoney } from '@/shared/money';
import { InsufficientStockError } from './fefo';

export const ADVISORY_SEVERITY = {
  Info: 'info',
  Warning: 'warning',
} as const;

export type AdvisorySeverity = (typeof ADVISORY_SEVERITY)[keyof typeof ADVISORY_SEVERITY];

// Informs and never blocks: nothing in the sale reads it except the screen.
export interface SaleAdvisory {
  name: string;
  message: string;
  severity: AdvisorySeverity;
}

export interface CartLine {
  productUuid: string;
  productName: string;
  unitPrice: number;
  quantity: number;
  // Carried by the line because the product may leave the filtered list meanwhile.
  advisory?: SaleAdvisory | null;
}

// Merges into the existing line for the same product; throws InsufficientStockError
// when the resulting quantity would exceed availableStock (checked at the domain boundary).
export function addToCart(cart: CartLine[], line: CartLine, availableStock: number): CartLine[] {
  if (line.quantity <= 0) {
    throw new Error(`Quantity must be positive, got ${line.quantity}`);
  }

  const existing = cart.find((c) => c.productUuid === line.productUuid);
  const nextQuantity = (existing?.quantity ?? 0) + line.quantity;
  if (nextQuantity > availableStock) {
    throw new InsufficientStockError(line.productUuid, nextQuantity, availableStock);
  }

  if (existing) {
    return cart.map((c) =>
      c.productUuid === line.productUuid ? { ...c, quantity: nextQuantity } : c,
    );
  }
  return [...cart, { ...line, quantity: nextQuantity }];
}

export function removeFromCart(cart: CartLine[], productUuid: string): CartLine[] {
  return cart.filter((c) => c.productUuid !== productUuid);
}

export function updateQuantity(
  cart: CartLine[],
  productUuid: string,
  quantity: number,
  availableStock: number,
): CartLine[] {
  if (quantity <= 0) {
    throw new Error(`Quantity must be positive, got ${quantity}`);
  }
  if (quantity > availableStock) {
    throw new InsufficientStockError(productUuid, quantity, availableStock);
  }
  return cart.map((c) => (c.productUuid === productUuid ? { ...c, quantity } : c));
}

export function cartLineTotal(line: CartLine): number {
  return multiplyMoney(line.unitPrice, line.quantity);
}

export function cartTotal(cart: CartLine[]): number {
  return sumMoney(cart.map(cartLineTotal));
}

// FEFO can split one cart line's quantity across several batches (see fefo.ts).
// Each split sale_items row must reconcile back to the line's already-computed
// amount exactly — naively multiplying unitPrice by each split's quantity can
// drift by a cent, which is the exact numeric(10,2) reconstruction bug this
// column exists to avoid. The rate approximates each share; the last share
// absorbs the rounding remainder so the sum always equals `amount`.
export function splitCartLineTotal(amount: number, quantities: number[]): number[] {
  const totalQuantity = quantities.reduce((sum, quantity) => sum + quantity, 0);
  const unitRate = deriveUnitRate(amount, totalQuantity);
  const shares = quantities.slice(0, -1).map((quantity) => roundMoney(unitRate * quantity));
  return [...shares, roundMoney(amount - sumMoney(shares))];
}
