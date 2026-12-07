import { useCallback, useEffect, useId, type ReactNode } from 'react';
import { Text } from '@/shared/components/ui';

interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'lg' | 'full';
}

// Mirrors Modal's size/SIZE_CLASSES idiom. `sm` is the original 440px sheet
// and MUST stay the default so every existing caller (e.g. PosPage's sale
// drawer) renders unchanged. `lg` is "almost the full window" on a laptop —
// wide enough for a row of packaging fields, which is the whole reason the
// product panel needed more than 440px. `full` drops the sm: breakpoint
// override entirely, so the sheet is 100vw at any width.
const SIZE_CLASSES: Record<NonNullable<DrawerProps['size']>, string> = {
  sm: 'w-full sm:w-[440px]',
  lg: 'w-full sm:w-[min(100vw,960px)]',
  full: 'w-full',
};

// Right-anchored sibling of Modal: same open/close/focus discipline, but a
// side sheet instead of a centered card. Renders nothing while closed, so a
// fresh DOM node mounts every time it reopens and any state in `children`
// resets for free (mirrors Modal).
export function Drawer({ open, onClose, title, children, footer, size = 'sm' }: DrawerProps) {
  const titleId = useId();

  // Escape is a keyboard event outside the backdrop's click-catcher below —
  // the sanctioned external-binding case, cleanup-only, only while open.
  useEffect(() => {
    if (!open) return;
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [open, onClose]);

  // Callback ref, not an effect: fires once when the panel mounts (a fresh
  // node every time `open` flips true), so no extra "focus on open" effect.
  const focusPanel = useCallback((node: HTMLDivElement | null) => {
    if (node && !node.contains(document.activeElement)) node.focus();
  }, []);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="absolute inset-0 animate-backdrop-in bg-backdrop motion-reduce:animate-none"
        onClick={onClose}
      />
      <div
        ref={focusPanel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`relative z-10 flex h-full flex-col border-l border-border bg-surface shadow-lg animate-drawer-in motion-reduce:animate-none focus:outline-none ${SIZE_CLASSES[size]}`}
      >
        <div className="flex flex-none items-center justify-between gap-3 border-b border-border p-4">
          <Text as="h2" id={titleId} variant="subheading">
            {title}
          </Text>
          <button
            type="button"
            aria-label="Cerrar"
            onClick={onClose}
            className="flex h-8 w-8 flex-none items-center justify-center rounded-lg text-text-2 hover:bg-surface-2"
          >
            &times;
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">{children}</div>
        {footer && <div className="flex-none border-t border-border p-4">{footer}</div>}
      </div>
    </div>
  );
}
