import type { ElementType, ReactNode } from 'react';

type TextVariant = 'heading' | 'subheading' | 'body' | 'label' | 'error';
type TextElement = 'h1' | 'h2' | 'p' | 'span' | 'label';

interface TextProps {
  as?: TextElement;
  variant?: TextVariant;
  className?: string;
  id?: string;
  htmlFor?: string;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<TextVariant, string> = {
  heading: 'text-2xl font-semibold text-slate-800',
  subheading: 'text-lg font-medium text-slate-700',
  body: 'text-base text-slate-700',
  label: 'text-sm font-medium text-slate-700',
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
