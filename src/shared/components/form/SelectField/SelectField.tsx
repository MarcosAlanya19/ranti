import type { RegisterOptions } from 'react-hook-form';
import { useFormContext } from 'react-hook-form';
import { FormField } from '@/shared/components/form/FormField';
import { Select } from '@/shared/components/Select';
import type { SelectOption } from '@/shared/components/Select';

interface SelectFieldProps {
  name: string;
  label: string;
  options: SelectOption[];
  placeholder?: string;
  // Persistent hint below the select (not a placeholder) — see FormField.
  helperText?: string;
  rules?: RegisterOptions;
}

export function SelectField({ name, label, options, placeholder, helperText, rules }: SelectFieldProps) {
  const { register } = useFormContext();

  return (
    <FormField name={name} label={label} helperText={helperText}>
      {({ id, ...aria }) => (
        <Select
          id={id}
          options={options}
          placeholder={placeholder}
          {...aria}
          className="w-full"
          {...register(name, rules)}
        />
      )}
    </FormField>
  );
}
