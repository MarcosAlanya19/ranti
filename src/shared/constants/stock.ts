// At or below this quantity, remaining stock is flagged with the warning
// token. Shared rather than owned by a feature: the POS product list and the
// products catalog must agree on what "running low" means, and the cross-
// feature import rule would otherwise force one to reach into the other.
// Applies to products that do not set their own minimum (products.min_stock).
export const LOW_STOCK_THRESHOLD = 5;

export function isLowStock(stock: number, minStock: number | null | undefined): boolean {
  return stock <= (minStock ?? LOW_STOCK_THRESHOLD);
}
