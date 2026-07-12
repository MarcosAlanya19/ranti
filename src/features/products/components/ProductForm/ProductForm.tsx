import type { UseFormReturn } from 'react-hook-form';
import { PRODUCT_STATUS } from '@/features/products/domain';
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

const STATUS_OPTIONS = [
  { value: PRODUCT_STATUS.Active, label: 'Activo' },
  { value: PRODUCT_STATUS.Inactive, label: 'Inactivo' },
];

// Presentational: see features/categories/components/CategoryForm.tsx for why
// the useForm instance is lifted to the parent instead of reset via useEffect.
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
      <TextField name="code" label="Código" />
      <TextField name="name" label="Nombre" />
      <TextField name="presentation" label="Presentación" />
      <TextField name="unitPrice" label="Precio (S/)" type="number" rules={{ valueAsNumber: true }} />
      <SelectField name="categoryUuid" label="Categoría" options={categorySelectOptions} />
      <SelectField name="status" label="Estado" options={STATUS_OPTIONS} />
      <div className="sm:col-span-2">
        <TextField name="description" label="Descripción" />
      </div>
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" disabled={!formState.isValid} isLoading={isLoading}>
          {isEditing ? 'Guardar cambios' : 'Crear producto'}
        </Button>
        {isEditing && (
          <Button type="button" variant="secondary" onClick={onCancel}>
            Cancelar
          </Button>
        )}
      </div>
    </Form>
  );
}
