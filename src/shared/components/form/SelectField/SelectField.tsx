import type { RegisterOptions } from 'react-hook-form';
import { useFormContext } from 'react-hook-form';
import { Select } from '@/shared/components/Select';
import type { SelectOption } from '@/shared/components/Select';
import { Text } from '@/shared/components/ui';

interface SelectFieldProps {
  name: string;
  label: string;
  options: SelectOption[];
  placeholder?: string;
  rules?: RegisterOptions;
}

export function SelectField({ name, label, options, placeholder, rules }: SelectFieldProps) {
  const {
    register,
    formState: { errors },
  } = useFormContext();

  const fieldError = errors[name];
  const errorMessage = typeof fieldError?.message === 'string' ? fieldError.message : undefined;

  return (
    <div className="flex flex-col gap-1">
      <Text as="label" variant="label" htmlFor={name} className="block">
        {label}
      </Text>
      <Select
        id={name}
        options={options}
        placeholder={placeholder}
        aria-invalid={fieldError ? true : undefined}
        className="w-full"
        {...register(name, rules)}
      />
      {errorMessage && <Text as="p" variant="error">{errorMessage}</Text>}
    </div>
  );
}
