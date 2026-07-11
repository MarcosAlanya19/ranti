import type { ReactNode } from 'react';
import type { RegisterOptions } from 'react-hook-form';
import { useFormContext } from 'react-hook-form';
import { Text } from '@/shared/components/ui';

interface TextFieldProps {
  name: string;
  label: string;
  type?: string;
  autoComplete?: string;
  rules?: RegisterOptions;
  trailing?: ReactNode;
}

export function TextField({
  name,
  label,
  type = 'text',
  autoComplete,
  rules,
  trailing,
}: TextFieldProps) {
  const {
    register,
    formState: { errors },
  } = useFormContext();

  const fieldError = errors[name];
  const errorMessage = typeof fieldError?.message === 'string' ? fieldError.message : undefined;

  return (
    <div>
      <Text as="label" variant="label" htmlFor={name} className="mb-1 block">
        {label}
      </Text>
      <div className="relative">
        <input
          id={name}
          type={type}
          autoComplete={autoComplete}
          aria-invalid={fieldError ? true : undefined}
          {...register(name, rules)}
          className={`w-full rounded-md border border-slate-300 px-3 py-2 text-slate-800 focus:border-primary-600 focus:outline-none ${trailing ? 'pr-10' : ''}`}
        />
        {trailing && (
          <div className="absolute inset-y-0 right-0 flex items-center pr-2">{trailing}</div>
        )}
      </div>
      {errorMessage && (
        <Text as="p" variant="error" className="mt-1">
          {errorMessage}
        </Text>
      )}
    </div>
  );
}
