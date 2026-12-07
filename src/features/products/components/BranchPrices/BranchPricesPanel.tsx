import { useState } from 'react';
import { useAssignedBranches, useAuth } from '@/features/auth/hooks';
import {
  createBranchSettingDrafts,
  derivePackagingLabel,
  fallbackPackagingPrice,
  hasInvalidDraft,
  isValidMinStockText,
  isValidPriceText,
  parsePriceText,
  resolveBranchSettingWrites,
  settingKey,
} from '@/features/products/domain';
import type { BranchSettingDraft } from '@/features/products/domain';
import { useBranchSettings, usePackagingTypeOptions, useProductPackagings } from '@/features/products/hooks';
import type { ProductWithStock } from '@/features/products/hooks';
import { Drawer } from '@/shared/components/Drawer';
import { Input } from '@/shared/components/Input';
import { Skeleton } from '@/shared/components/Skeleton';
import { Button, Text } from '@/shared/components/ui';
import { LOW_STOCK_THRESHOLD } from '@/shared/constants';
import { formatPEN } from '@/shared/money';
import { unitLabel } from '@/shared/units';

interface BranchPricesPanelProps {
  product: ProductWithStock;
  onClose: () => void;
}

// Waits for the data so the form below can seed its drafts once, from a lazy useState —
// the same split ProductPanel and ProductForm use.
export function BranchPricesPanel({ product, onClose }: BranchPricesPanelProps) {
  const { profile } = useAuth();
  const branches = useAssignedBranches(profile?.uuid);
  const packagings = useProductPackagings(product.uuid);
  const branchSettings = useBranchSettings(product.uuid);

  if (packagings.isLoading || branchSettings.isLoading || branches.length === 0) {
    return (
      <Drawer open onClose={onClose} title={`Precios por sede: ${product.name}`} size="lg">
        <Skeleton lines={4} className="h-10 w-full" />
      </Drawer>
    );
  }
  return (
    <BranchPricesForm
      product={product}
      branches={branches}
      packagings={packagings.rows.filter((packaging) => packaging.forSale)}
      branchSettings={branchSettings}
      onClose={onClose}
    />
  );
}

interface BranchPricesFormProps extends BranchPricesPanelProps {
  branches: ReturnType<typeof useAssignedBranches>;
  packagings: ReturnType<typeof useProductPackagings>['rows'];
  branchSettings: ReturnType<typeof useBranchSettings>;
}

const CELL = 'px-3 py-2 text-left align-top';

// One row per way of selling the product and one column per branch. An empty cell shows,
// as its placeholder, the value that applies.
function BranchPricesForm({ product, branches, packagings, branchSettings, onClose }: BranchPricesFormProps) {
  const { settings, save, isSaving, error } = branchSettings;
  const packagingTypes = usePackagingTypeOptions();
  const [drafts, setDrafts] = useState(() =>
    createBranchSettingDrafts(
      settings,
      branches.map((branch) => branch.uuid),
      packagings.map((packaging) => packaging.uuid),
    ),
  );

  function update(key: string, changes: Partial<BranchSettingDraft>) {
    setDrafts((current) => ({ ...current, [key]: { ...current[key], ...changes } }));
  }

  async function handleSave() {
    const result = await save(resolveBranchSettingWrites(settings, drafts));
    if (result.ok) onClose();
  }

  const unitName = `Por ${unitLabel(product.baseUnit)}`;
  const rows = [
    { packagingUuid: null as string | null, label: unitName, general: product.unitPrice, fallback: () => product.unitPrice },
    ...packagings.map((packaging) => ({
      packagingUuid: packaging.uuid as string | null,
      label:
        packaging.label?.trim() ||
        derivePackagingLabel(
          packagingTypes.find((type) => type.code === packaging.packagingType)?.label ?? 'Presentación',
          packaging.conversionFactor,
          product.baseUnit,
        ),
      general: fallbackPackagingPrice(packaging, null, product.unitPrice),
      fallback: (branchUuid: string) =>
        fallbackPackagingPrice(
          packaging,
          parsePriceText(drafts[settingKey(branchUuid, null)].unitPrice),
          product.unitPrice,
        ),
    })),
  ];
  const generalMinStock = product.minStock ?? LOW_STOCK_THRESHOLD;

  return (
    <Drawer
      open
      onClose={onClose}
      title={`Precios por sede: ${product.name}`}
      size="lg"
      footer={
        <div className="flex gap-2">
          <Button onClick={() => void handleSave()} disabled={hasInvalidDraft(drafts)} isLoading={isSaving}>
            Guardar
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <Text variant="body" className="text-text-2">
          Deja vacío lo que sea igual al valor general. El valor general se cambia en «Editar».
        </Text>
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full text-sm">
            <thead className="border-b border-border bg-surface-2 text-text-2">
              <tr>
                <th className={CELL}>Precio de venta (S/)</th>
                <th className={CELL}>General</th>
                {branches.map((branch) => (
                  <th key={branch.uuid} className={CELL}>
                    {branch.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.packagingUuid ?? 'base'} className="border-b border-border">
                  <th scope="row" className={`${CELL} font-medium`}>
                    {row.label}
                  </th>
                  <td className={`${CELL} whitespace-nowrap tabular-nums text-text-2`}>{formatPEN(row.general)}</td>
                  {branches.map((branch) => {
                    const key = settingKey(branch.uuid, row.packagingUuid);
                    const { unitPrice } = drafts[key];
                    const isValid = isValidPriceText(unitPrice);
                    return (
                      <td key={branch.uuid} className={`${CELL} min-w-28`}>
                        <Input
                          inputMode="decimal"
                          aria-label={`Precio ${row.label} en ${branch.name}`}
                          aria-invalid={!isValid}
                          placeholder={row.fallback(branch.uuid).toFixed(2)}
                          value={unitPrice}
                          onChange={(event) => update(key, { unitPrice: event.target.value })}
                        />
                        {!isValid && <Text variant="error">Escribe un precio válido</Text>}
                      </td>
                    );
                  })}
                </tr>
              ))}
              <tr>
                <th scope="row" className={`${CELL} font-medium`}>
                  Stock mínimo
                </th>
                <td className={`${CELL} tabular-nums text-text-2`}>{generalMinStock}</td>
                {branches.map((branch) => {
                  const key = settingKey(branch.uuid, null);
                  const { minStock } = drafts[key];
                  const isValid = isValidMinStockText(minStock);
                  return (
                    <td key={branch.uuid} className={`${CELL} min-w-28`}>
                      <Input
                        inputMode="numeric"
                        aria-label={`Stock mínimo en ${branch.name}`}
                        aria-invalid={!isValid}
                        placeholder={String(generalMinStock)}
                        value={minStock}
                        onChange={(event) => update(key, { minStock: event.target.value })}
                      />
                      {!isValid && <Text variant="error">Escribe un número entero</Text>}
                    </td>
                  );
                })}
              </tr>
            </tbody>
          </table>
        </div>
        {error && (
          <Text variant="error" role="alert">
            {error.message}
          </Text>
        )}
      </div>
    </Drawer>
  );
}
