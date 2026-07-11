import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import type { DefaultValues, FieldValues, Resolver, UseFormReturn } from 'react-hook-form';
import { useForm } from 'react-hook-form';
import { Form } from './Form';

interface RenderWithFormOptions<TFieldValues extends FieldValues> {
  defaultValues?: DefaultValues<TFieldValues>;
  resolver?: Resolver<TFieldValues>;
  onSubmit?: (values: TFieldValues) => void;
}

interface RenderWithFormResult<TFieldValues extends FieldValues> extends ReturnType<typeof render> {
  form: UseFormReturn<TFieldValues>;
}

// Test-only helper: mounts children inside a react-hook-form <Form> so
// TextField/PasswordField (which read useFormContext) can be exercised in
// isolation, without every test wiring up register()/formState by hand.
export function renderWithForm<TFieldValues extends FieldValues>(
  children: ReactNode,
  options: RenderWithFormOptions<TFieldValues> = {},
): RenderWithFormResult<TFieldValues> {
  let form!: UseFormReturn<TFieldValues>;

  function Wrapper() {
    form = useForm<TFieldValues>({
      defaultValues: options.defaultValues,
      resolver: options.resolver,
    });
    return (
      <Form form={form} onSubmit={options.onSubmit ?? (() => undefined)}>
        {children}
      </Form>
    );
  }

  const utils = render(<Wrapper />);
  return { ...utils, form };
}
