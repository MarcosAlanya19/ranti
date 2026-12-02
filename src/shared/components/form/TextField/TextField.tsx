import type { ReactNode } from 'react';
import type { RegisterOptions } from 'react-hook-form';
import { useFormContext } from 'react-hook-form';
import { FormField } from '@/shared/components/form/FormField';
import { Input } from '@/shared/components/Input';

interface TextFieldProps {
  name: string;
  label: string;
  type?: string;
  autoComplete?: string;
  placeholder?: string;
  // Persistent hint below the input (not a placeholder) — see FormField.
  helperText?: string;
  rules?: RegisterOptions;
  trailing?: ReactNode;
}

export function TextField({
  name,
  label,
  type = 'text',
  autoComplete,
  placeholder,
  helperText,
  rules,
  trailing,
}: TextFieldProps) {
  const { register } = useFormContext();

  return (
    <FormField name={name} label={label} helperText={helperText}>
      {({ id, ...aria }) => (
        <div className="relative">
          <Input
            id={id}
            type={type}
            autoComplete={autoComplete}
            placeholder={placeholder}
            {...aria}
            {...register(name, rules)}
            className={trailing ? 'pr-10' : undefined}
          />
          {trailing && (
            <div className="absolute inset-y-0 right-0 flex items-center pr-2">{trailing}</div>
          )}
        </div>
      )}
    </FormField>
  );
}
