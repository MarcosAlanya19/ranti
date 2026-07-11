import { multiplyMoney, sumMoney } from '@/shared/money';
import { InsufficientStockError } from './fefo';

export interface CartLine {
  productUuid: string;
  productName: string;
  unitPrice: number;
  quantity: number;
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

export function cartTotal(cart: CartLine[]): number {
  return sumMoney(cart.map((line) => multiplyMoney(line.unitPrice, line.quantity)));
}
