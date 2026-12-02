import { useId } from 'react';
import type { ReactNode } from 'react';
import { useFormContext } from 'react-hook-form';
import { Text } from '@/shared/components/ui';

// What FormField hands each control it wraps: a unique id for label
// association, plus the aria attributes pre-computed from formState. The
// control still owns register(name, rules) itself — that's react-hook-form
// wiring specific to each control type (e.g. TextField's valueAsNumber),
// not label/error/helper presentation.
export interface FormFieldControlProps {
  id: string;
  'aria-invalid': true | undefined;
  'aria-describedby': string | undefined;
}

interface FormFieldProps {
  name: string;
  label: string;
  // Persistent hint rendered below the control, not a placeholder — stays
  // visible whether or not the field currently has an error.
  helperText?: string;
  children: (control: FormFieldControlProps) => ReactNode;
}

// Shared label + helper text + error markup for every form control, extracted
// from TextField/SelectField (which used to duplicate all three, verbatim).
// Mirrors the Input/Select extraction one layer up: TextField/SelectField now
// only supply their control via the render-prop `children`, and FormField
// owns everything about how a label is wired to its error.
//
// A `required` flag can be added later (rendering an indicator next to the
// label) without reshaping this API — it is deliberately not added yet since
// the project hasn't decided how required fields should be marked.
export function FormField({ name, label, helperText, children }: FormFieldProps) {
  // useId, not id={name}: a bare field name collides when the same `name`
  // renders more than once on a page (e.g. a repeating row), breaking the
  // label -> input association for every instance after the first.
  const id = useId();
  const {
    formState: { errors },
  } = useFormContext();

  const fieldError = errors[name];
  const errorMessage = typeof fieldError?.message === 'string' ? fieldError.message : undefined;

  const helperId = helperText ? `${id}-helper` : undefined;
  const errorId = errorMessage ? `${id}-error` : undefined;
  const describedBy = [helperId, errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div className="flex flex-col gap-1">
      <Text as="label" variant="label" htmlFor={id} className="block">
        {label}
      </Text>
      {children({
        id,
        'aria-invalid': fieldError ? true : undefined,
        'aria-describedby': describedBy,
      })}
      {helperText && (
        <Text as="p" variant="label" id={helperId} className="text-text-3">
          {helperText}
        </Text>
      )}
      {errorMessage && (
        // role="alert" is what gets this announced to a screen reader the
        // moment it appears (mode: 'onTouched' means sighted users already
        // see it render) — aria-describedby alone only helps once the input
        // itself is focused.
        <Text as="p" variant="error" id={errorId} role="alert">
          {errorMessage}
        </Text>
      )}
    </div>
  );
}
