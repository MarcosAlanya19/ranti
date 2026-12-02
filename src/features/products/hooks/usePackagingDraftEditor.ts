import { useCallback, useMemo, useState } from 'react';
import { multiplyMoney } from '@/shared/money';
import {
  addPackagingRow,
  computeRowIssues,
  packagingFactorField,
  packagingPriceField,
  removePackagingRow,
  resolveConversionFactor,
  updatePackagingRow,
} from '../domain';
import type { PackagingDraftRow } from '../domain';
import type { PackagingUpsertRow, ProductPackaging } from '../repository';

// Existing rows are ALWAYS 'direct': composition is an input affordance that
// is never persisted (domain/packaging.ts), so a reloaded row only ever knows
// its own already-absolute factor, never how it was originally composed.
export function toDraftRow(row: ProductPackaging): PackagingDraftRow {
  return {
    id: row.uuid,
    isNew: false,
    removed: false,
    packagingType: row.packagingType,
    factorInput: row.conversionFactor,
    composedFrom: 'direct',
    forPurchase: row.forPurchase,
    forSale: row.forSale,
    unitPrice: row.unitPrice,
    label: row.label ?? '',
  };
}

function clearError(errors: Record<string, string>, id: string): Record<string, string> {
  if (!(id in errors)) return errors;
  return Object.fromEntries(Object.entries(errors).filter(([key]) => key !== id));
}

// ONE draft-row editor for BOTH create and edit, and it never saves by
// itself — the form's single submit owns the write. `initialRows` is [] when
// creating and the
// product's existing rows (mapped through toDraftRow) when editing; either
// way it is computed ONCE by the caller and handed in via a lazy useState
// seed. ProductPanel is what makes "once" true: it gates on
// useProductPackagings' isLoading and only mounts the component that calls
// this hook after that resolves, with `key={product.uuid ?? 'create'}` so a
// fresh mount is what "reload from the database, discard local edits" means —
// no reseed-on-prop-change effect required (Drawer also renders nothing while
// closed, so every open is already a fresh mount).
//
// Does NOT save. createProduct/updateProduct each do that in their own single
// writeTransaction (repository.ts) — this hook only resolves the draft into
// the shapes that transaction needs: toUpsertRows() for INSERT/UPDATE,
// removedIds for the soft-delete loop.
export function usePackagingDraftEditor(initialRows: PackagingDraftRow[], unitPrice: number) {
  const [rows, setRows] = useState<PackagingDraftRow[]>(initialRows);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const rowIssues = useMemo(() => computeRowIssues(rows), [rows]);
  const errors = useMemo(() => ({ ...rowIssues, ...fieldErrors }), [rowIssues, fieldErrors]);
  const visibleRows = useMemo(() => rows.filter((row) => !row.removed), [rows]);
  const hasBlockingErrors = visibleRows.some((row) => Boolean(errors[row.id]));

  const addRow = useCallback(() => setRows((current) => addPackagingRow(current)), []);

  const removeRow = useCallback((id: string) => {
    setRows((current) => removePackagingRow(current, id));
    setFieldErrors((current) => clearError(current, id));
  }, []);

  const patchRow = useCallback((id: string, changes: Partial<PackagingDraftRow>) => {
    setRows((current) => updatePackagingRow(current, id, changes));
  }, []);

  const handleFactorChange = useCallback((id: string, rawValue: string) => {
    const result = packagingFactorField.safeParse(rawValue);
    if (!result.success) {
      setFieldErrors((current) => ({
        ...current,
        [id]: result.error.issues[0]?.message ?? 'Factor inválido',
      }));
      return;
    }
    setFieldErrors((current) => clearError(current, id));
    setRows((current) => updatePackagingRow(current, id, { factorInput: result.data }));
  }, []);

  // Empty means NULL: "proportional to conversion_factor * products.unit_price"
  // (013_catalog_model.sql) — a real, meaningful value, not a missing one.
  const handlePriceChange = useCallback((id: string, rawValue: string) => {
    const trimmed = rawValue.trim();
    if (trimmed === '') {
      setFieldErrors((current) => clearError(current, id));
      setRows((current) => updatePackagingRow(current, id, { unitPrice: null }));
      return;
    }
    const result = packagingPriceField.safeParse(trimmed);
    if (!result.success) {
      setFieldErrors((current) => ({
        ...current,
        [id]: result.error.issues[0]?.message ?? 'Precio inválido',
      }));
      return;
    }
    setFieldErrors((current) => clearError(current, id));
    setRows((current) => updatePackagingRow(current, id, { unitPrice: result.data }));
  }, []);

  const resolvedFactor = useCallback(
    (row: PackagingDraftRow): number | null => {
      try {
        return resolveConversionFactor(row, rows);
      } catch {
        return null;
      }
    },
    [rows],
  );

  // Always driven by the live (watched) unit price, in both modes — unlike
  // the two hooks this replaces, which disagreed here (create used the live
  // draft value, edit used the stale product.unitPrice loaded before any
  // edits). One hook, one behavior: the proportional preview should reflect
  // what the user is about to submit, not what was true when the panel opened.
  const displayPrice = useCallback(
    (row: PackagingDraftRow): number | null => {
      if (row.unitPrice !== null) return row.unitPrice;
      const factor = resolvedFactor(row);
      if (factor === null) return null;
      return multiplyMoney(unitPrice, factor);
    },
    [unitPrice, resolvedFactor],
  );

  // Resolved into the shape createProduct/updateProduct's single
  // writeTransaction consumes directly: conversion_factor always absolute
  // (composedFrom is an input affordance only, see domain/packaging.ts),
  // sort_order the row's index.
  const toUpsertRows = useCallback((): PackagingUpsertRow[] => {
    return visibleRows.map((row, index) => ({
      id: row.id,
      isNew: row.isNew,
      packagingType: row.packagingType,
      conversionFactor: resolveConversionFactor(row, rows),
      // Blank/whitespace-only means NULL — "derive it" (same rule the label
      // column's own check constraint enforces).
      label: row.label.trim() ? row.label.trim() : null,
      forPurchase: row.forPurchase,
      forSale: row.forSale,
      unitPrice: row.unitPrice,
      sortOrder: index,
    }));
  }, [rows, visibleRows]);

  // A row that was never saved is dropped outright by removePackagingRow
  // (isNew rows have nothing to soft-delete); only a previously-persisted row
  // ever ends up here.
  const removedIds = useMemo(
    () => rows.filter((row) => row.removed && !row.isNew).map((row) => row.id),
    [rows],
  );

  return {
    rows: visibleRows,
    errors,
    hasBlockingErrors,
    addRow,
    removeRow,
    updateRow: patchRow,
    handleFactorChange,
    handlePriceChange,
    resolvedFactor,
    displayPrice,
    toUpsertRows,
    removedIds,
  };
}
