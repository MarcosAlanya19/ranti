// Real metrological units only — no dosage forms ("tableta"/"cápsula") or
// serving vessels ("taza"); those are vertical-specific and belong in a
// per-vertical attributes column instead (see docs/DESIGN_NOTES.md).
export const BASE_UNITS = {
  Unidad: 'unidad',
  Gram: 'g',
  Kilogram: 'kg',
  Milliliter: 'ml',
  Liter: 'l',
} as const;

export type BaseUnit = (typeof BASE_UNITS)[keyof typeof BASE_UNITS];

// Metric symbols never pluralize; only "unidad" has a plural form.
const UNIT_LABEL: Record<BaseUnit, string> = {
  [BASE_UNITS.Unidad]: 'unidad',
  [BASE_UNITS.Gram]: 'g',
  [BASE_UNITS.Kilogram]: 'kg',
  [BASE_UNITS.Milliliter]: 'ml',
  [BASE_UNITS.Liter]: 'l',
};

const UNIT_OPTION_LABEL: Record<BaseUnit, string> = {
  [BASE_UNITS.Unidad]: 'Unidad',
  [BASE_UNITS.Gram]: 'Gramo (g)',
  [BASE_UNITS.Kilogram]: 'Kilogramo (kg)',
  [BASE_UNITS.Milliliter]: 'Mililitro (ml)',
  [BASE_UNITS.Liter]: 'Litro (l)',
};

export const BASE_UNIT_OPTIONS = Object.values(BASE_UNITS).map((value) => ({
  value,
  label: UNIT_OPTION_LABEL[value],
}));

// Short label for a column header or input suffix (e.g. "kg", "unidad").
export function unitLabel(unit: BaseUnit): string {
  return UNIT_LABEL[unit];
}

// Just the unit word, agreeing in number with `quantity` — for table cells that
// style the quantity and its unit differently instead of printing one string.
export function quantityUnitLabel(quantity: number, unit: BaseUnit): string {
  if (unit !== BASE_UNITS.Unidad) return UNIT_LABEL[unit];
  return Math.abs(quantity) === 1 ? 'unidad' : 'unidades';
}

// Kardex-style movement lines, where the sign carries the direction and must
// stay outside the pluralized quantity: -1 formats as "-1 unidad", not
// "-1 unidades".
export function formatSignedQuantity(quantity: number, unit: BaseUnit): string {
  const magnitude = formatQuantity(Math.abs(quantity), unit);
  return quantity < 0 ? `-${magnitude}` : `+${magnitude}`;
}

// Guards the repository boundary: base_unit is NOT NULL in Postgres, but the
// local SQLite column stays null until PowerSync re-syncs the bucket with the
// new sync rules, so a raw cast would render "42 undefined" in that window.
export function toBaseUnit(value: unknown): BaseUnit {
  return Object.values(BASE_UNITS).includes(value as BaseUnit)
    ? (value as BaseUnit)
    : BASE_UNITS.Unidad;
}

// e.g. formatQuantity(99, BASE_UNITS.Unidad) -> "99 unidades"; formatQuantity(2.5, BASE_UNITS.Kilogram) -> "2.5 kg".
export function formatQuantity(quantity: number, unit: BaseUnit): string {
  if (unit !== BASE_UNITS.Unidad) return `${quantity} ${UNIT_LABEL[unit]}`;
  return `${quantity} ${Math.abs(quantity) === 1 ? 'unidad' : 'unidades'}`;
}

// SUNAT catálogo 03 codes for e-invoicing (dead-until-used: no invoicing
// phase reads this yet, see product_packagings.unit_price comment in
// 013_catalog_model.sql for the related sunat_code column on packaging_types).
export const BASE_UNIT_SUNAT_CODES: Record<BaseUnit, string> = {
  [BASE_UNITS.Unidad]: 'NIU',
  [BASE_UNITS.Gram]: 'GRM',
  [BASE_UNITS.Kilogram]: 'KGM',
  [BASE_UNITS.Milliliter]: 'MLT',
  [BASE_UNITS.Liter]: 'LTR',
};
