import type { ButtonHTMLAttributes } from 'react';

type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost' | 'tint';
type ButtonSize = 'sm' | 'md' | 'icon';
type ButtonShape = 'default' | 'pill';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  shape?: ButtonShape;
  isLoading?: boolean;
  fullWidth?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: 'bg-primary-600 text-on-primary hover:bg-primary-700',
  secondary: 'bg-surface text-primary-700 border border-primary-300 hover:bg-primary-50',
  danger: 'bg-danger text-white hover:brightness-110',
  ghost: 'bg-transparent text-text-2 hover:bg-surface-2',
  // Matches the sidebar's active-nav-item look (AppLayout.tsx) — used for
  // toggle/chip controls that need a "selected" resting state, not just hover.
  tint: 'bg-primary-tint text-primary',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'px-3 py-1.5 text-sm',
  md: 'px-4 py-2 text-base',
  icon: 'p-2',
};

// A single shape source avoids ever putting two conflicting radius utilities
// (e.g. rounded-md + rounded-full) on one element — Tailwind's utilities are
// emitted alphabetically, so the later one silently wins regardless of order.
const SHAPE_CLASSES: Record<ButtonShape, string> = {
  default: 'rounded-md',
  pill: 'rounded-full',
};

function Spinner() {
  return (
    <svg
      className="h-4 w-4 animate-spin"
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path
        className="opacity-75"
        fill="currentColor"
        d="M4 12a8 8 0 0 1 8-8V0C5.373 0 0 5.373 0 12h4Z"
      />
    </svg>
  );
}

export function Button({
  variant = 'primary',
  size = 'md',
  shape = 'default',
  isLoading = false,
  fullWidth = false,
  disabled,
  className,
  children,
  ...rest
}: ButtonProps) {
  const classes = [
    'inline-flex items-center justify-center gap-2 font-medium transition-colors',
    'disabled:cursor-not-allowed disabled:opacity-60',
    VARIANT_CLASSES[variant],
    SIZE_CLASSES[size],
    SHAPE_CLASSES[shape],
    fullWidth ? 'w-full' : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button className={classes} disabled={disabled || isLoading} {...rest}>
      {isLoading && <Spinner />}
      {children}
    </button>
  );
}
