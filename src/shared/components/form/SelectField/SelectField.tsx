import type { RegisterOptions } from 'react-hook-form';
import { useFormContext } from 'react-hook-form';
import { Text } from '@/shared/components/ui';

interface SelectOption {
  value: string;
  label: string;
}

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
      <select
        id={name}
        aria-invalid={fieldError ? true : undefined}
        {...register(name, rules)}
        className="w-full rounded-md border border-slate-300 px-3 py-2 text-slate-800 focus:border-primary-600 focus:outline-none"
      >
        {placeholder && (
          <option value="" disabled>
            {placeholder}
          </option>
        )}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {errorMessage && <Text as="p" variant="error">{errorMessage}</Text>}
    </div>
  );
}
