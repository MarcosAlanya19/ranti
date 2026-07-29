import type { UseFormReturn } from 'react-hook-form';
import type { CategoryFormValues } from '@/features/categories/domain';
import { Form, TextField } from '@/shared/components/form';
import { Button } from '@/shared/components/ui';

interface CategoryFormProps {
  form: UseFormReturn<CategoryFormValues>;
  onSubmit: (values: CategoryFormValues) => void;
  onCancel: () => void;
  isEditing: boolean;
  isLoading: boolean;
}

// Presentational, rendered inside the shared Modal (see CategoriesPage): the
// page owns the useForm instance so switching between create/edit is one
// imperative form.reset() call on click, not a useEffect reacting to a
// changed prop (see PurchaseEntryForm's selectProduct) — mirrors ProductForm.
export function CategoryForm({ form, onSubmit, onCancel, isEditing, isLoading }: CategoryFormProps) {
  const { formState } = form;

  return (
    <Form form={form} onSubmit={onSubmit} className="grid grid-cols-1 gap-4">
      <TextField name="name" label="Nombre" />
      <TextField name="description" label="Descripción" />
      <div className="flex gap-2">
        <Button type="submit" disabled={!formState.isValid} isLoading={isLoading}>
          {isEditing ? 'Guardar cambios' : 'Crear categoría'}
        </Button>
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancelar
        </Button>
      </div>
    </Form>
  );
}
