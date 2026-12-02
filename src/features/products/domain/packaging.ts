import { z } from 'zod';
import { formatQuantity } from '@/shared/units';
import type { BaseUnit } from '@/shared/units';

// Composition is an INPUT AFFORDANCE ONLY (see 014_catalog_cleanup.sql /
// product_packagings_usable_check comments): the user may enter a row as a
// direct factor in base units, or as "N x <another presentation>". Either way
// the ABSOLUTE factor is what gets persisted — composedFrom never reaches the
// database, so changing the source later cannot silently redefine this row.
// A single sentinel, not a two-value enum: `composedFrom` is either this
// marker or another draft row's id. A separate "base" variant existed while
// the editor asked "se compone de" as its own question; the sentence layout
// removed that question, leaving the variant unreachable and behaving almost
// identically to Direct — dead code that its own tests made look alive.
export const COMPOSED_FROM = {
  Direct: 'direct',
} as const;

// One row of the packaging editor's in-memory draft. Distinct from the
// persisted `ProductPackaging` shape in repository.ts: this carries the
// editor-only composition affordance and the isNew/removed bookkeeping the
// save transaction needs to decide INSERT vs UPDATE vs soft-delete.
export interface PackagingDraftRow {
  id: string;
  isNew: boolean;
  removed: boolean;
  packagingType: string;
  // Direct factor when composedFrom is DIRECT; the multiplier N when composed
  // ("N x <source>"). Never negative/zero — enforced by packagingFactorField.
  factorInput: number;
  // COMPOSED_FROM.Direct, or the id of another DIRECT row in the same draft.
  composedFrom: string;
  forPurchase: boolean;
  forSale: boolean;
  unitPrice: number | null;
  // Free-text human name ("Sixpack", "Caja chica") — always a string in the
  // draft (never null) so it's a plain controlled input; resolved to
  // trimmed-or-null at toUpsertRows() time, mirroring products.label
  // (014_catalog_cleanup.sql: NULL means "derive it").
  label: string;
}

export function createPackagingDraftRow(): PackagingDraftRow {
  return {
    id: crypto.randomUUID(),
    isNew: true,
    removed: false,
    packagingType: '',
    factorInput: 1,
    composedFrom: COMPOSED_FROM.Direct,
    // Defaults to usable in both directions — product_packagings_usable_check
    // rejects a row that is neither, and unchecking both is not how a
    // presentation is turned off (that is what removing the row does).
    forPurchase: true,
    forSale: true,
    unitPrice: null,
    label: '',
  };
}

export function addPackagingRow(rows: PackagingDraftRow[]): PackagingDraftRow[] {
  return [...rows, createPackagingDraftRow()];
}

// A row that was never saved is simply dropped; a persisted row is
// soft-deleted (removed=true) so the save transaction still uploads a
// deleted_at UPDATE for it. This is also what keeps `isNew` a reliable signal
// for createProduct/updateProduct: `removed` only ever appears on isNew=false
// rows.
export function removePackagingRow(rows: PackagingDraftRow[], id: string): PackagingDraftRow[] {
  return rows.flatMap((row) => {
    if (row.id !== id) return [row];
    return row.isNew ? [] : [{ ...row, removed: true }];
  });
}

export function updatePackagingRow(
  rows: PackagingDraftRow[],
  id: string,
  changes: Partial<PackagingDraftRow>,
): PackagingDraftRow[] {
  return rows.map((row) => (row.id === id ? { ...row, ...changes } : row));
}

// Matches product_packagings.conversion_factor's numeric(14,3) — composing
// float factors (e.g. a third of a third) must not drift past what Postgres
// will actually store, or the client's duplicate check could disagree with it.
export function roundFactor(value: number): number {
  return Math.round(value * 1000) / 1000;
}

// Only DIRECT rows may be referenced as a composition source (enforced by the
// UI only ever offering direct rows, see compositionSourceRows) — that is what
// makes a composition cycle impossible by construction: a composed row can
// never itself appear in another row's source list.
export function resolveConversionFactor(row: PackagingDraftRow, rows: PackagingDraftRow[]): number {
  // Rounded on BOTH paths, not just the composed one: an unrounded 100.0005
  // passes the client's duplicate check against a stored 100.0004, then
  // Postgres rounds both to 100.001 and rejects the insert with 23505 — which
  // the upload connector treats as success, leaving a phantom row that exists
  // on this device only. Rounding here is what keeps the two agreeing.
  if (row.composedFrom === COMPOSED_FROM.Direct) return roundFactor(row.factorInput);

  const source = rows.find((candidate) => candidate.id === row.composedFrom);
  if (!source || source.composedFrom !== COMPOSED_FROM.Direct) {
    throw new Error(`Packaging row ${row.id} references an invalid composition source`);
  }
  return roundFactor(row.factorInput * source.factorInput);
}

export function compositionSourceRows(
  rows: PackagingDraftRow[],
  excludeId: string,
): PackagingDraftRow[] {
  return rows.filter(
    (row) => row.id !== excludeId && !row.removed && row.composedFrom === COMPOSED_FROM.Direct,
  );
}

export function isUsable(row: PackagingDraftRow): boolean {
  return row.forPurchase || row.forSale;
}

// Backs the packaging row's "más opciones" disclosure (own price, the two
// usability flags, a custom name): an existing row that already carries any
// of these must start expanded, or editing it would silently hide what was
// already set. Blank/whitespace-only label counts as unset — same rule
// resolvePackagingLabelDisplay and the label column's own check constraint use.
export function hasAdvancedOptions(row: PackagingDraftRow): boolean {
  return (
    row.unitPrice !== null || Boolean(row.label.trim()) || !row.forPurchase || !row.forSale
  );
}

// Mirrors product_packagings' (product_uuid, packaging_type, conversion_factor)
// unique constraint (014_catalog_cleanup.sql). Local SQLite does NOT enforce
// it, so a duplicate insert succeeds offline and only surfaces on upload as a
// 23505 that the connector deliberately treats as success (uploadMapping.ts) —
// the result would be a phantom presentation invisible on every other device.
// Must be caught here, before the write, not discovered after.
export function findDuplicatePackagingIds(rows: PackagingDraftRow[]): Set<string> {
  const groups = new Map<string, string[]>();

  for (const row of rows) {
    if (row.removed || !row.packagingType) continue;
    let factor: number;
    try {
      factor = resolveConversionFactor(row, rows);
    } catch {
      continue; // an unresolved composition is a different error, not a duplicate
    }
    if (!Number.isFinite(factor) || factor <= 0) continue;

    const key = `${row.packagingType}:${factor}`;
    groups.set(key, [...(groups.get(key) ?? []), row.id]);
  }

  const duplicates = new Set<string>();
  for (const ids of groups.values()) {
    if (ids.length > 1) ids.forEach((id) => duplicates.add(id));
  }
  return duplicates;
}

// One blocking message per row (mirrors PhysicalCountView's Record<rowId,
// string>), covering everything except a transient invalid keystroke — that is
// validated separately, field-by-field, via packagingFactorField/packagingPriceField.
export function computeRowIssues(rows: PackagingDraftRow[]): Record<string, string> {
  const duplicates = findDuplicatePackagingIds(rows);
  const issues: Record<string, string> = {};

  for (const row of rows) {
    if (row.removed) continue;

    if (!row.packagingType) {
      issues[row.id] = 'Selecciona un tipo de presentación';
      continue;
    }
    if (!isUsable(row)) {
      issues[row.id] = 'Debe permitir compra o venta';
      continue;
    }
    if (row.composedFrom !== COMPOSED_FROM.Direct) {
      const source = rows.find((candidate) => candidate.id === row.composedFrom);
      if (!source || source.removed || source.composedFrom !== COMPOSED_FROM.Direct) {
        issues[row.id] = 'La presentación de origen ya no está disponible';
        continue;
      }
    }
    if (!Number.isFinite(row.factorInput) || row.factorInput <= 0) {
      issues[row.id] = 'El factor debe ser mayor a 0';
      continue;
    }
    if (duplicates.has(row.id)) {
      issues[row.id] = 'Ya existe una presentación con el mismo tipo y ese factor.';
    }
  }

  return issues;
}

// Narrow field-level parses for raw input strings, same shape as
// PhysicalCountView's physicalCountLineSchema.shape.countedStock.safeParse.
export const packagingFactorField = z.coerce
  .number({ error: 'El factor debe ser un número' })
  .positive('El factor debe ser mayor a 0');

export const packagingPriceField = z.coerce
  .number({ error: 'El precio debe ser un número' })
  .min(0, 'El precio no puede ser negativo');

// PACKAGING LABEL ------------------------------------------------------------
//
// product_packagings.label is an optional human name ("Sixpack"); NULL means
// "derive it" (014_catalog_cleanup.sql). This is the derivation: the type's
// display name and the resolved factor, expressed in the product's own base
// unit — e.g. "Caja × 100 unidades". No derivation will ever produce
// "Sixpack", which is the whole reason the column exists.
export function derivePackagingLabel(
  packagingTypeLabel: string,
  factor: number,
  baseUnit: BaseUnit,
): string {
  return `${packagingTypeLabel} × ${formatQuantity(factor, baseUnit)}`;
}

export interface PackagingLabelDisplay {
  primary: string;
  // Only set when a human label wins — the derived form stays visible as
  // secondary context so nobody loses track of what "Sixpack" actually
  // contains. When the label is blank, the derived form IS the primary, and
  // showing it again as secondary would just be redundant.
  secondary: string | null;
}

// Blank/whitespace-only counts as NULL — same rule as the label column's own
// `btrim(label) <> ''` check constraint.
export function resolvePackagingLabelDisplay(
  label: string | null,
  derivedLabel: string,
): PackagingLabelDisplay {
  const trimmed = label?.trim();
  if (trimmed) return { primary: trimmed, secondary: derivedLabel };
  return { primary: derivedLabel, secondary: null };
}
