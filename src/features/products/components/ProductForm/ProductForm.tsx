import type { UseFormReturn } from 'react-hook-form';
import type { ProductFormValues } from '@/features/products/domain';
import type { CategoryOption } from '@/features/products/repository';
import { Form, SelectField, TextField } from '@/shared/components/form';
import { Button } from '@/shared/components/ui';

interface ProductFormProps {
  form: UseFormReturn<ProductFormValues>;
  categoryOptions: CategoryOption[];
  onSubmit: (values: ProductFormValues) => void;
  onCancel: () => void;
  isEditing: boolean;
  isLoading: boolean;
}

// Presentational, rendered inside the shared Modal (see ProductsPage) — status
// stays out of this form on purpose (PRODUCT_STATUS defaults new rows to
// active; toggling an existing row is the table's Desactivar/Activar action).
export function ProductForm({
  form,
  categoryOptions,
  onSubmit,
  onCancel,
  isEditing,
  isLoading,
}: ProductFormProps) {
  const { formState } = form;
  const categorySelectOptions = [
    { value: '', label: 'Sin categoría' },
    ...categoryOptions.map((category) => ({ value: category.uuid, label: category.name })),
  ];

  return (
    <Form form={form} onSubmit={onSubmit} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <TextField name="name" label="Nombre" />
      <TextField name="code" label="Código" />
      <SelectField name="categoryUuid" label="Categoría" options={categorySelectOptions} />
      <TextField name="presentation" label="Presentación" />
      <TextField name="unitPrice" label="Precio de venta (S/)" type="number" rules={{ valueAsNumber: true }} />
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" disabled={!formState.isValid} isLoading={isLoading}>
          {isEditing ? 'Guardar cambios' : 'Crear producto'}
        </Button>
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancelar
        </Button>
      </div>
    </Form>
  );
}
