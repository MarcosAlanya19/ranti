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

// Presentational: the parent (CategoriesPage) owns the useForm instance so
// switching between create/edit is one imperative form.reset() call on click,
// not a useEffect reacting to a changed prop (see PurchaseEntryForm's selectProduct).
export function CategoryForm({ form, onSubmit, onCancel, isEditing, isLoading }: CategoryFormProps) {
  const { formState } = form;

  return (
    <Form form={form} onSubmit={onSubmit} className="flex flex-wrap items-end gap-3">
      <div className="w-64">
        <TextField name="name" label="Nombre" />
      </div>
      <Button type="submit" disabled={!formState.isValid} isLoading={isLoading}>
        {isEditing ? 'Guardar cambios' : 'Nueva categoría'}
      </Button>
      {isEditing && (
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancelar
        </Button>
      )}
    </Form>
  );
}
