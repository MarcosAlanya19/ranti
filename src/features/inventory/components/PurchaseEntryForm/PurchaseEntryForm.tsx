import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import type { ChangeEvent } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { purchaseEntrySchema } from '@/features/inventory/domain';
import type { PurchaseEntryFormValues } from '@/features/inventory/domain';
import { usePurchaseEntry } from '@/features/inventory/hooks';
import type { Product } from '@/features/inventory/repository';
import { Form, SelectField, TextField } from '@/shared/components/form';
import { Button, Text } from '@/shared/components/ui';
import { unitLabel } from '@/shared/units';
import { ProductPicker } from '../ProductPicker';

const DEFAULT_VALUES: PurchaseEntryFormValues = {
  batchMode: 'new',
  productUuid: '',
  batchUuid: '',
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
  const { batches, loadBatches, submit, isLoading } = usePurchaseEntry();

  const form = useForm<PurchaseEntryFormValues>({
    resolver: zodResolver(purchaseEntrySchema),
    mode: 'onTouched',
    defaultValues: DEFAULT_VALUES,
  });
  const { control, setValue, formState } = form;
  const batchMode = useWatch({ control, name: 'batchMode' });

  function selectProduct(product: Product) {
    setSelectedProduct(product);
    setValue('productUuid', product.uuid, { shouldValidate: true });
    setValue('batchUuid', '', { shouldValidate: true });
    void loadBatches(product.uuid);
  }

  // Starts from the batch's last cost so an unchanged price needs no typing.
  function prefillUnitCost(batchUuid: string) {
    const batch = batches.find((candidate) => candidate.batchUuid === batchUuid);
    if (batch) setValue('unitCost', batch.lastUnitCost, { shouldValidate: true });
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
      <ProductPicker selectedProduct={selectedProduct} onSelect={selectProduct} />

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
          options={batches.map((batch) => ({
            value: batch.batchUuid,
            label: `${batch.batchNumber} (stock: ${batch.stock})`,
          }))}
          rules={{ onChange: (event: ChangeEvent<HTMLSelectElement>) => prefillUnitCost(event.target.value) }}
        />
      ) : (
        <>
          <TextField name="batchNumber" label="Número de lote" />
          <TextField name="expiryDate" label="Fecha de vencimiento" type="date" />
        </>
      )}

      <TextField
        name="unitCost"
        label="Costo unitario (S/)"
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
              selectedProduct ? (
                <Text as="span" variant="label" className="text-text-3">
                  {unitLabel(selectedProduct.baseUnit)}
                </Text>
              ) : undefined
            }
          />
        </div>
      </div>

      <Button type="submit" disabled={!formState.isValid} isLoading={isLoading} fullWidth>
        Registrar entrada
      </Button>
    </Form>
  );
}
