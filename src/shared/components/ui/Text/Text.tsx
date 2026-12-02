import type { AriaRole, ElementType, ReactNode } from 'react';

type TextVariant = 'heading' | 'subheading' | 'body' | 'label' | 'error';
type TextElement = 'h1' | 'h2' | 'p' | 'span' | 'label';

interface TextProps {
  as?: TextElement;
  variant?: TextVariant;
  className?: string;
  id?: string;
  htmlFor?: string;
  // Lets the "error" variant be announced via role="alert" — Text has no
  // opinion on aria semantics otherwise, it's the caller's call when needed.
  role?: AriaRole;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<TextVariant, string> = {
  heading: 'text-2xl font-semibold text-text',
  subheading: 'text-lg font-medium text-text',
  body: 'text-base text-text',
  label: 'text-sm font-medium text-text-2',
  error: 'text-sm text-danger',
};

const DEFAULT_ELEMENT: Record<TextVariant, TextElement> = {
  heading: 'h1',
  subheading: 'h2',
  body: 'p',
  label: 'label',
  error: 'p',
};

export function Text({ as, variant = 'body', className, children, ...rest }: TextProps) {
  const Component = (as ?? DEFAULT_ELEMENT[variant]) as ElementType;
  const classes = [VARIANT_CLASSES[variant], className ?? ''].filter(Boolean).join(' ');

  return (
    <Component className={classes} {...rest}>
      {children}
    </Component>
  );
}
