import currency from 'currency.js';

// Only module allowed to import 'currency.js' directly (enforced in eslint.config.js).
// All PEN amounts use 2-decimal precision; currency.js avoids IEEE-754 float drift.
export const MONEY_PRECISION = 2;
// SUNAT distinguishes Valor Unitario de Venta (computed unit rate, up to 8
// decimals) from Precio Unitario de Venta (money actually charged, 2
// decimals): rates are derived from money and never accumulated, money is
// stored and summed directly.
export const RATE_PRECISION = 8;

const pen = (amount: currency.Any) => currency(amount, { precision: MONEY_PRECISION });
const rate = (amount: currency.Any) => currency(amount, { precision: RATE_PRECISION });

export function addMoney(a: number, b: number): number {
  return pen(a).add(b).value;
}

export function multiplyMoney(amount: number, factor: number): number {
  return pen(amount).multiply(factor).value;
}

export function sumMoney(amounts: number[]): number {
  return amounts.reduce((total, amount) => total.add(amount), pen(0)).value;
}

// Half-up rounding to 2 decimals, matching currency.js's default rounding mode.
export function roundMoney(amount: number): number {
  return pen(amount).value;
}

// Half-up rounding to 8 decimals — same currency.js approach as roundMoney, at rate precision.
export function roundRate(amount: number): number {
  return rate(amount).value;
}

export function deriveUnitRate(amount: number, quantity: number): number {
  if (quantity === 0) return 0;
  return roundRate(amount / quantity);
}

// Intl's es-PE/PEN formatter separates the "S/" symbol from the digits with a
// non-breaking space (U+00A0); normalized here to a regular ASCII space to
// match the "S/ 12.50" shape already used across the UI (and its tests).
const NON_BREAKING_SPACE = String.fromCharCode(0xa0);
const penFormatter = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' });

export function formatPEN(amount: number): string {
  return penFormatter.format(amount).split(NON_BREAKING_SPACE).join(String.fromCharCode(0x20));
}
