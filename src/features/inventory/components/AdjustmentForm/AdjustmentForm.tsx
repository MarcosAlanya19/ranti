import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { adjustmentSchema, shrinkageSchema } from '@/features/inventory/domain';
import type { AdjustmentFormValues, ShrinkageFormValues } from '@/features/inventory/domain';
import { useAdjustment } from '@/features/inventory/hooks';
import type { Product } from '@/features/inventory/repository';
import { Form, SelectField, TextField } from '@/shared/components/form';
import { Button, Text } from '@/shared/components/ui';
import { MOVEMENT_TYPES } from '@/shared/constants';
import { unitLabel } from '@/shared/units';
import { ProductPicker } from '../ProductPicker';

type AdjustmentType = typeof MOVEMENT_TYPES.Adjustment | typeof MOVEMENT_TYPES.Shrinkage;
type AdjustmentFormState = AdjustmentFormValues | ShrinkageFormValues;

const TYPE_LABEL: Record<AdjustmentType, string> = {
  [MOVEMENT_TYPES.Adjustment]: 'Ajuste',
  [MOVEMENT_TYPES.Shrinkage]: 'Merma',
};

const DEFAULT_VALUES: AdjustmentFormState = { productUuid: '', batchUuid: '', quantity: 0 };

interface AdjustmentFormProps {
  onSaved?: () => void;
}

export function AdjustmentForm({ onSaved }: AdjustmentFormProps) {
  const [movementType, setMovementType] = useState<AdjustmentType>(MOVEMENT_TYPES.Adjustment);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const { batches, loadBatches, submit, isLoading } = useAdjustment(movementType);

  // Same fields both ways — only the zod schema (sign rule) differs by movementType.
  const schema = movementType === MOVEMENT_TYPES.Shrinkage ? shrinkageSchema : adjustmentSchema;
  const form = useForm<AdjustmentFormState>({
    resolver: zodResolver(schema),
    mode: 'onTouched',
    defaultValues: DEFAULT_VALUES,
  });
  const { setValue, formState } = form;

  function selectProduct(product: Product) {
    setSelectedProduct(product);
    setValue('productUuid', product.uuid, { shouldValidate: true });
    setValue('batchUuid', '', { shouldValidate: true });
    void loadBatches(product.uuid);
  }

  function clearProduct() {
    setSelectedProduct(null);
    setValue('productUuid', '', { shouldValidate: true });
    setValue('batchUuid', '', { shouldValidate: true });
  }

  function selectType(type: AdjustmentType) {
    setMovementType(type);
    setValue('quantity', 0, { shouldValidate: true });
  }

  async function onSubmit(values: AdjustmentFormState) {
    const result = await submit({ batchUuid: values.batchUuid, quantity: values.quantity });
    if (!result.ok) return;
    setSelectedProduct(null);
    form.reset(DEFAULT_VALUES);
    onSaved?.();
  }

  return (
    <Form form={form} onSubmit={onSubmit} className="space-y-4">
      <div className="flex gap-2">
        {(Object.keys(TYPE_LABEL) as AdjustmentType[]).map((type) => (
          <Button
            key={type}
            type="button"
            size="sm"
            variant={movementType === type ? 'primary' : 'secondary'}
            onClick={() => selectType(type)}
          >
            {TYPE_LABEL[type]}
          </Button>
        ))}
      </div>

      <ProductPicker selectedProduct={selectedProduct} onSelect={selectProduct} onClear={clearProduct} />

      <SelectField
        name="batchUuid"
        label="Lote"
        placeholder="-- Selecciona un lote --"
        options={(selectedProduct ? batches : []).map((batch) => ({
          value: batch.batchUuid,
          label: `${batch.batchNumber} (stock: ${batch.stock})`,
        }))}
      />

      <TextField
        name="quantity"
        label={movementType === MOVEMENT_TYPES.Shrinkage ? 'Cantidad mermada' : 'Cantidad de ajuste (+/-)'}
        type="number"
        rules={{ valueAsNumber: true }}
        trailing={
          selectedProduct && (
            <Text as="span" variant="label" className="text-text-3">
              {unitLabel(selectedProduct.baseUnit)}
            </Text>
          )
        }
      />

      <Button type="submit" disabled={!formState.isValid} isLoading={isLoading} fullWidth>
        Registrar {TYPE_LABEL[movementType].toLowerCase()}
      </Button>
    </Form>
  );
}
