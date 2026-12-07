import type { ButtonHTMLAttributes, ComponentType, ReactNode } from 'react';
import { Button } from '../Button';

type IconButtonVariant = 'outline' | 'danger';

interface IconButtonProps
  extends Pick<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick' | 'disabled' | 'type'> {
  icon?: ReactNode;
  Icon?: ComponentType<{ size?: number }>;
  label: string;
  variant?: IconButtonVariant;
  isLoading?: boolean;
}

// Icon-only actions have no visible text, so a screen reader (or a mouse
// hovering for a tooltip) has nothing to go on unless something supplies a
// name — making `label` required forces every call site to set both
// aria-label and title instead of leaving accessibility optional.

// Button's "danger" variant is a solid-fill button meant for labeled
// destructive actions (confirm-delete dialogs) — wrong look for an icon-only
// control. Always render Button's "ghost" variant instead and recolor with
// `!`-suffixed utilities, which win outright instead of depending on
// Tailwind's own (non-source-order) class ordering — see Button's SHAPE_CLASSES
// comment for the same concern.
// `bg-surface!`/`hover:bg-surface-2!` are forced because Button's ghost variant
// bakes in `bg-transparent`, which sorts after `bg-surface` in Tailwind's
// alphabetical output and would otherwise win regardless of order here.
// Both carry a border: without one, an icon in a table row reads as decoration and not as
// something to click.
const VARIANT_CLASSES: Record<IconButtonVariant, string> = {
  outline: 'border border-border-strong bg-surface! hover:bg-surface-2! hover:text-text active:bg-border!',
  danger: 'border border-danger/40 bg-surface! text-danger! hover:bg-danger/10! active:bg-danger/20!',
};

// 44x44 meets the minimum touch target size for handheld/tablet use (POS, etc.).
const BASE_CLASSES =
  'h-11 w-11 rounded-lg! transition-colors focus-visible:outline-none focus-visible:ring-2 ' +
  'focus-visible:ring-primary/40 disabled:pointer-events-none disabled:opacity-50!';

export function IconButton({
  icon,
  Icon,
  label,
  variant = 'outline',
  type = 'button',
  ...rest
}: IconButtonProps) {
  return (
    <Button
      type={type}
      variant="ghost"
      size="icon"
      aria-label={label}
      title={label}
      className={`${BASE_CLASSES} ${VARIANT_CLASSES[variant]}`}
      {...rest}
    >
      {Icon ? <Icon /> : icon}
    </Button>
  );
}
