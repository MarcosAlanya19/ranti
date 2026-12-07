import { deriveUnitRate, multiplyMoney, roundMoney, sumMoney } from '@/shared/money';
import type { BaseUnit } from '@/shared/units';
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

// A presentation the product is sold in ("Caja × 100 unidades").
export interface SalePackaging {
  uuid: string;
  label: string;
  // Base units inside ONE of these. Always whole: the kardex counts integers.
  factor: number;
}

export interface CartLine {
  productUuid: string;
  productName: string;
  // Price and count of ONE of what is being sold: a box when packaging is set,
  // a base unit otherwise.
  unitPrice: number;
  quantity: number;
  packaging?: SalePackaging | null;
  // Carried by the line because the product may leave the filtered list meanwhile.
  advisory?: SaleAdvisory | null;
  baseUnit?: BaseUnit;
}

// Identifies what is being sold: "1 caja" and "3 pastillas" of one product are two
// lines, while a second box merges into the first.
export function cartLineKey(line: Pick<CartLine, 'productUuid' | 'packaging'>): string {
  return line.packaging ? `${line.productUuid}:${line.packaging.uuid}` : line.productUuid;
}

// Stock, FEFO and the kardex only ever see base units.
export function baseQuantity(line: Pick<CartLine, 'quantity' | 'packaging'>): number {
  return line.quantity * (line.packaging?.factor ?? 1);
}

// Every presentation of a product draws from the same pool, so the limit applies to
// the sum of its lines and not to each one.
export function baseQuantityInCart(cart: CartLine[], productUuid: string): number {
  return cart
    .filter((line) => line.productUuid === productUuid)
    .reduce((sum, line) => sum + baseQuantity(line), 0);
}

function assertWithinStock(cart: CartLine[], productUuid: string, availableStock: number): void {
  const requested = baseQuantityInCart(cart, productUuid);
  if (requested > availableStock) {
    throw new InsufficientStockError(productUuid, requested, availableStock);
  }
}

// Merges into the existing line for the same product and presentation; throws
// InsufficientStockError when the product's lines together would exceed
// availableStock, in base units (checked at the domain boundary).
export function addToCart(cart: CartLine[], line: CartLine, availableStock: number): CartLine[] {
  if (line.quantity <= 0) {
    throw new Error(`Quantity must be positive, got ${line.quantity}`);
  }

  const key = cartLineKey(line);
  const exists = cart.some((c) => cartLineKey(c) === key);
  const next = exists
    ? cart.map((c) => (cartLineKey(c) === key ? { ...c, quantity: c.quantity + line.quantity } : c))
    : [...cart, line];
  assertWithinStock(next, line.productUuid, availableStock);
  return next;
}

export function removeFromCart(cart: CartLine[], key: string): CartLine[] {
  return cart.filter((line) => cartLineKey(line) !== key);
}

export function updateQuantity(
  cart: CartLine[],
  key: string,
  quantity: number,
  availableStock: number,
): CartLine[] {
  if (quantity <= 0) {
    throw new Error(`Quantity must be positive, got ${quantity}`);
  }
  const target = cart.find((line) => cartLineKey(line) === key);
  if (!target) return cart;
  const next = cart.map((line) => (line === target ? { ...line, quantity } : line));
  assertWithinStock(next, target.productUuid, availableStock);
  return next;
}

export function cartLineTotal(line: CartLine): number {
  return multiplyMoney(line.unitPrice, line.quantity);
}

export function cartTotal(cart: CartLine[]): number {
  return sumMoney(cart.map(cartLineTotal));
}

// sale_items always stores base units, so a box's price becomes a rate per unit
// (S/ 8.50 / 100 = 0.085). It is informative: line_total is what was charged.
export function baseUnitPrice(line: CartLine): number {
  return line.packaging ? deriveUnitRate(cartLineTotal(line), baseQuantity(line)) : line.unitPrice;
}

export interface SoldLine {
  quantity: number;
  unitPrice: number;
  // False when FEFO split a presentation across batches and this row holds only
  // part of it: the quantity is then in base units.
  isWholePackaging: boolean;
}

// Reads a stored line (base units) back the way it was sold.
export function toSoldLine(
  stored: { quantity: number; unitPrice: number; lineTotal: number },
  factor: number | null,
): SoldLine {
  const packages = factor ? stored.quantity / factor : 0;
  if (packages > 0 && Number.isInteger(packages)) {
    return { quantity: packages, unitPrice: roundMoney(stored.lineTotal / packages), isWholePackaging: true };
  }
  return { quantity: stored.quantity, unitPrice: stored.unitPrice, isWholePackaging: false };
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
