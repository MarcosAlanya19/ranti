import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import type { ChangeEvent } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import {
  findBatchByNumber,
  packagingCost,
  purchaseEntrySchema,
  repeatedBatchMessage,
  toBaseEntry,
} from '@/features/inventory/domain';
import type { PurchaseEntryFormValues } from '@/features/inventory/domain';
import { usePurchaseEntry } from '@/features/inventory/hooks';
import type { Product } from '@/features/inventory/repository';
import { Form, SelectField, TextField } from '@/shared/components/form';
import { Button, Text } from '@/shared/components/ui';
import { isExpired, todayIsoDate } from '@/shared/datetime';
import { formatQuantity, unitLabel } from '@/shared/units';
import { ProductPicker } from '../ProductPicker';

const DEFAULT_VALUES: PurchaseEntryFormValues = {
  batchMode: 'new',
  productUuid: '',
  batchUuid: '',
  packagingUuid: '',
  batchNumber: '',
  expiryDate: '',
  unitCost: 0,
  quantity: 1,
};

interface PurchaseEntryFormProps {
  onSaved?: () => void;
}

export function PurchaseEntryForm({ onSaved }: PurchaseEntryFormProps) {
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const { batches, packagings, loadProduct, submit, isLoading, error } = usePurchaseEntry();

  const form = useForm<PurchaseEntryFormValues>({
    resolver: zodResolver(purchaseEntrySchema),
    mode: 'onTouched',
    defaultValues: DEFAULT_VALUES,
  });
  const { control, setValue, formState } = form;
  const [batchMode, packagingUuid, batchUuid, batchNumber, quantity, unitCost] = useWatch({
    control,
    name: ['batchMode', 'packagingUuid', 'batchUuid', 'batchNumber', 'quantity', 'unitCost'],
  });
  const packaging = selectedProduct ? packagings.find((candidate) => candidate.uuid === packagingUuid) : undefined;

  const today = todayIsoDate();
  const productBatches = selectedProduct ? batches : [];
  // More of an expired batch could not be sold, so it is not offered.
  const restockable = productBatches.filter((batch) => !isExpired(batch.expiryDate, today));
  const repeatedBatch = batchMode === 'new' ? findBatchByNumber(productBatches, batchNumber) : undefined;

  function selectProduct(product: Product) {
    setSelectedProduct(product);
    setValue('productUuid', product.uuid, { shouldValidate: true });
    setValue('batchUuid', '', { shouldValidate: true });
    setValue('packagingUuid', '');
    void loadProduct(product.uuid);
  }

  function clearProduct() {
    setSelectedProduct(null);
    setValue('productUuid', '', { shouldValidate: true });
    setValue('batchUuid', '', { shouldValidate: true });
    setValue('packagingUuid', '');
  }

  // Starts from the batch's last cost so an unchanged price needs no typing. The stored
  // cost is per base unit; the field asks for the cost of one of what is being bought.
  function prefillUnitCost(nextBatchUuid: string, nextPackagingUuid: string) {
    const batch = batches.find((candidate) => candidate.batchUuid === nextBatchUuid);
    if (!batch) return;
    const factor = packagings.find((candidate) => candidate.uuid === nextPackagingUuid)?.factor ?? 1;
    setValue('unitCost', packagingCost(batch.lastUnitCost, factor), { shouldValidate: true });
  }

  function restock(nextBatchUuid: string) {
    setValue('batchMode', 'existing');
    setValue('batchUuid', nextBatchUuid, { shouldValidate: true });
    if (!unitCost) prefillUnitCost(nextBatchUuid, packagingUuid);
  }

  async function onSubmit(values: PurchaseEntryFormValues) {
    if (!selectedProduct) return;

    const result = await submit(values);
    if (!result.ok) return;
    setSelectedProduct(null);
    form.reset(DEFAULT_VALUES);
    onSaved?.();
  }

  return (
    <Form form={form} onSubmit={onSubmit} className="space-y-4">
      <ProductPicker selectedProduct={selectedProduct} onSelect={selectProduct} onClear={clearProduct} />

      <div className="flex gap-2">
        <Button
          type="button"
          size="sm"
          variant={batchMode === 'new' ? 'primary' : 'secondary'}
          onClick={() => setValue('batchMode', 'new', { shouldValidate: true })}
        >
          Lote nuevo
        </Button>
        <Button
          type="button"
          size="sm"
          variant={batchMode === 'existing' ? 'primary' : 'secondary'}
          onClick={() => setValue('batchMode', 'existing', { shouldValidate: true })}
        >
          Lote existente
        </Button>
      </div>

      {batchMode === 'existing' ? (
        <SelectField
          name="batchUuid"
          label="Lote"
          placeholder="-- Selecciona un lote --"
          options={restockable.map((batch) => ({
            value: batch.batchUuid,
            label: `${batch.batchNumber} (stock: ${batch.stock})`,
          }))}
          rules={{
            onChange: (event: ChangeEvent<HTMLSelectElement>) => prefillUnitCost(event.target.value, packagingUuid),
          }}
        />
      ) : (
        <>
          <TextField name="batchNumber" label="Número de lote" />
          {repeatedBatch && (
            <div className="space-y-2">
              <Text variant="error" role="alert">
                {repeatedBatchMessage(repeatedBatch, today)}
              </Text>
              {restockable.includes(repeatedBatch) && (
                <Button type="button" size="sm" variant="secondary" onClick={() => restock(repeatedBatch.batchUuid)}>
                  Agregar al lote {repeatedBatch.batchNumber}
                </Button>
              )}
            </div>
          )}
          <TextField name="expiryDate" label="Fecha de vencimiento" type="date" />
        </>
      )}

      {selectedProduct && packagings.length > 0 && (
        <SelectField
          name="packagingUuid"
          label="¿Cómo lo compras?"
          options={[
            { value: '', label: `Por ${unitLabel(selectedProduct.baseUnit)}` },
            ...packagings.map((option) => ({ value: option.uuid, label: option.label })),
          ]}
          rules={{
            onChange: (event: ChangeEvent<HTMLSelectElement>) => prefillUnitCost(batchUuid, event.target.value),
          }}
        />
      )}

      <TextField
        name="unitCost"
        label={packaging ? `Costo de 1 ${packaging.label} (S/)` : 'Costo unitario (S/)'}
        type="number"
        helperText={batchMode === 'existing' ? 'Costo de esta compra. Cámbialo si el precio varió.' : undefined}
        rules={{ valueAsNumber: true }}
      />

      <div className="flex items-end gap-2">
        <div className="flex-1">
          <TextField
            name="quantity"
            label="Cantidad"
            type="number"
            rules={{ valueAsNumber: true }}
            trailing={
              selectedProduct && !packaging ? (
                <Text as="span" variant="label" className="text-text-3">
                  {unitLabel(selectedProduct.baseUnit)}
                </Text>
              ) : undefined
            }
          />
        </div>
      </div>

      {selectedProduct && packaging && quantity > 0 && unitCost >= 0 && (
        <Text as="p" variant="label" className="font-normal">
          Ingresan {formatQuantity(toBaseEntry({ quantity, unitCost }, packaging.factor).quantity, selectedProduct.baseUnit)}{' '}
          a S/ {Number(toBaseEntry({ quantity, unitCost }, packaging.factor).unitCost.toFixed(4))} por{' '}
          {unitLabel(selectedProduct.baseUnit)}.
        </Text>
      )}

      {error && (
        <Text variant="error" role="alert">
          {error.message}
        </Text>
      )}

      <Button type="submit" disabled={!formState.isValid || repeatedBatch !== undefined} isLoading={isLoading} fullWidth>
        Registrar entrada
      </Button>
    </Form>
  );
}
