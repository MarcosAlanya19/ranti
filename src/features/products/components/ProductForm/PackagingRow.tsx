import { useId, useState } from 'react';
import { TrashIcon } from '@/app/icons';
import type { PackagingDraftRow } from '@/features/products/domain';
import {
  COMPOSED_FROM,
  compositionSourceRows,
  derivePackagingLabel,
  hasAdvancedOptions,
  resolvePackagingLabelDisplay,
} from '@/features/products/domain';
import type { PackagingTypeOption } from '@/features/products/repository';
import { Input } from '@/shared/components/Input';
import { Select } from '@/shared/components/Select';
import { IconButton, Text } from '@/shared/components/ui';
import { formatPEN } from '@/shared/money';
import { formatQuantity, quantityUnitLabel } from '@/shared/units';
import type { BaseUnit } from '@/shared/units';

interface PackagingRowProps {
  row: PackagingDraftRow;
  rows: PackagingDraftRow[];
  baseUnit: BaseUnit;
  packagingTypeOptions: PackagingTypeOption[];
  resolvedFactor: number | null;
  displayPrice: number | null;
  error?: string;
  onChangePackagingType: (value: string) => void;
  onChangeComposedFrom: (value: string) => void;
  onChangeFactor: (rawValue: string) => void;
  onChangePrice: (rawValue: string) => void;
  onChangeLabel: (value: string) => void;
  onChangeForPurchase: (value: boolean) => void;
  onChangeForSale: (value: boolean) => void;
  onRemove: () => void;
}

function packagingTypeLabel(options: PackagingTypeOption[], code: string): string {
  return options.find((option) => option.code === code)?.label ?? code;
}

// One editable row inside ProductForm's inline presentations section, read as
// a sentence — "1 caja trae 10 blísters" — instead of a grid of
// database-vocabulary fields (the owner's own words: "una caja son 10
// blísters"). The visible words ("trae", the unit noun) are prose, not
// labels, so every inline control still carries its own aria-label; the
// derived "= 100 unidades" text is secondary context only, never anyone's
// accessible name. Presentational: every mutation goes back up through the
// callbacks, which usePackagingDraftEditor owns.
export function PackagingRow({
  row,
  rows,
  baseUnit,
  packagingTypeOptions,
  resolvedFactor,
  displayPrice,
  error,
  onChangePackagingType,
  onChangeComposedFrom,
  onChangeFactor,
  onChangePrice,
  onChangeLabel,
  onChangeForPurchase,
  onChangeForSale,
  onRemove,
}: PackagingRowProps) {
  // Lazy: only the row's state AT MOUNT decides the starting disclosure — an
  // existing row already carrying a price/name/non-default flag must not open
  // hidden. Re-deriving this on every change would instead fight the user:
  // setting a price then blanking it again would silently collapse under them.
  const [expanded, setExpanded] = useState(() => hasAdvancedOptions(row));
  const panelId = useId();

  const typeSelectOptions = [
    { value: '', label: 'Elige una presentación' },
    ...packagingTypeOptions.map((option) => ({ value: option.code, label: option.label })),
  ];

  // Derived only once the factor resolves — an unresolved composition has
  // nothing meaningful to derive from yet.
  const derivedLabel =
    resolvedFactor === null
      ? null
      : derivePackagingLabel(
          packagingTypeLabel(packagingTypeOptions, row.packagingType),
          resolvedFactor,
          baseUnit,
        );
  const labelDisplay = derivedLabel === null ? null : resolvePackagingLabelDisplay(row.label, derivedLabel);

  // A real choice only exists once another direct row can be composed from;
  // with nothing to switch to, a one-option dropdown is just noise, so the
  // base unit reads as plain text instead (see domain/packaging.ts: a
  // composition source is always another DIRECT row).
  const otherDirectRows = compositionSourceRows(rows, row.id);
  const showComposedFromSelect = otherDirectRows.length > 0;
  const isComposedFromAnotherRow =
    row.composedFrom !== COMPOSED_FROM.Direct;
  const baseUnitNoun = quantityUnitLabel(row.factorInput, baseUnit);

  const composedFromOptions = [
    { value: COMPOSED_FROM.Direct, label: baseUnitNoun },
    ...otherDirectRows.map((source) => ({
      value: source.id,
      label: packagingTypeLabel(packagingTypeOptions, source.packagingType),
    })),
  ];
  // Falls back to Direct so the <select> never has to display a value that
  // isn't one of its own options (e.g. the row it composed from was removed —
  // computeRowIssues is what actually flags that as an error).
  const composedFromValue = composedFromOptions.some((option) => option.value === row.composedFrom)
    ? row.composedFrom
    : COMPOSED_FROM.Direct;

  return (
    <div className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span aria-hidden="true" className="tabular-nums text-text">
            1
          </span>
          <Select
            aria-label="Presentación"
            options={typeSelectOptions}
            value={row.packagingType}
            onChange={(event) => onChangePackagingType(event.target.value)}
          />
          <Text as="span" variant="body">
            trae
          </Text>
          <div className="w-20">
            <Input
              type="number"
              aria-label="Cantidad"
              defaultValue={row.factorInput}
              onChange={(event) => onChangeFactor(event.target.value)}
              className="tabular-nums"
            />
          </div>
          {showComposedFromSelect ? (
            <Select
              aria-label="Se cuenta en"
              options={composedFromOptions}
              value={composedFromValue}
              onChange={(event) => onChangeComposedFrom(event.target.value)}
            />
          ) : (
            <Text as="span" variant="body">
              {baseUnitNoun}
            </Text>
          )}
          {isComposedFromAnotherRow && resolvedFactor !== null && (
            <Text as="span" variant="label" className="tabular-nums text-text-3">
              {`= ${formatQuantity(resolvedFactor, baseUnit)}`}
            </Text>
          )}
        </div>

        <IconButton icon={<TrashIcon />} label="Quitar presentación" variant="outline" onClick={onRemove} />
      </div>

      {error && (
        <Text as="p" variant="error">
          {error}
        </Text>
      )}

      <button
        type="button"
        className="self-start text-sm text-text-3 hover:text-text-2 hover:underline"
        aria-expanded={expanded}
        aria-controls={panelId}
        onClick={() => setExpanded((current) => !current)}
      >
        {expanded ? 'Menos opciones' : 'Más opciones'}
      </button>

      {expanded && (
        <div id={panelId} className="grid grid-cols-1 gap-3 border-t border-border pt-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1">
            <Text as="label" variant="label">
              Nombre (opcional)
            </Text>
            <Input
              type="text"
              aria-label="Nombre de la presentación"
              defaultValue={row.label}
              placeholder={derivedLabel ?? undefined}
              onChange={(event) => onChangeLabel(event.target.value)}
            />
            {labelDisplay?.secondary && (
              <Text as="p" variant="label" className="text-text-3">
                {labelDisplay.secondary}
              </Text>
            )}
          </div>

          <div className="flex flex-col gap-1">
            <Text as="label" variant="label">
              Precio propio (S/, opcional)
            </Text>
            <Input
              type="number"
              aria-label="Precio propio"
              defaultValue={row.unitPrice ?? ''}
              placeholder={displayPrice === null ? '' : formatPEN(displayPrice)}
              onChange={(event) => onChangePrice(event.target.value)}
            />
            {row.unitPrice === null && displayPrice !== null && (
              <Text as="p" variant="label" className="tabular-nums text-text-2">
                Precio proporcional: {formatPEN(displayPrice)}
              </Text>
            )}
          </div>

          <div className="flex gap-4 sm:col-span-2">
            <label className="flex items-center gap-2 text-sm text-text-2">
              <input
                type="checkbox"
                checked={row.forPurchase}
                onChange={(event) => onChangeForPurchase(event.target.checked)}
              />
              Para compra
            </label>
            <label className="flex items-center gap-2 text-sm text-text-2">
              <input
                type="checkbox"
                checked={row.forSale}
                onChange={(event) => onChangeForSale(event.target.checked)}
              />
              Para venta
            </label>
          </div>
        </div>
      )}
    </div>
  );
}
