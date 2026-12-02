// At or below this quantity, remaining stock is flagged with the warning
// token. Shared rather than owned by a feature: the POS product list and the
// products catalog must agree on what "running low" means, and the cross-
// feature import rule would otherwise force one to reach into the other.
export const LOW_STOCK_THRESHOLD = 5;
