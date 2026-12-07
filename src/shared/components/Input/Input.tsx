import { forwardRef } from 'react';
import type { InputHTMLAttributes } from 'react';
import { FIELD_CLASSES } from '@/shared/components/fieldClasses';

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
    'w-full px-3',
    FIELD_CLASSES,
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  return <input ref={ref} className={classes} {...rest} />;
});
