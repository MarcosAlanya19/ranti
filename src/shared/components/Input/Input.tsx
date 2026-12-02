import { forwardRef } from 'react';
import type { InputHTMLAttributes } from 'react';

type InputProps = InputHTMLAttributes<HTMLInputElement>;

// Standalone counterpart to the form/TextField pair, mirroring Select/SelectField:
// TextField binds this to react-hook-form, while callers with a value that is not
// part of a schema (an inline "create related record" input, a filter box) use it
// directly instead of re-declaring the class string and drifting from it.
export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { className, ...rest },
  ref,
) {
  const classes = [
    'w-full rounded-md border border-border px-3 py-2 text-text',
    'focus:border-primary-600 focus:outline-none',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  return <input ref={ref} className={classes} {...rest} />;
});
