import { useCallback, useEffect, useId, type ReactNode } from 'react';
import { Text } from '@/shared/components/ui';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'full';
}

const SIZE_CLASSES: Record<NonNullable<ModalProps['size']>, string> = {
  sm: 'relative w-full max-h-[85vh] max-w-sm overflow-y-auto rounded-xl border border-border p-6',
  md: 'relative w-full max-h-[85vh] max-w-lg overflow-y-auto rounded-xl border border-border p-6',
  lg: 'relative w-full max-h-[85vh] max-w-3xl overflow-y-auto rounded-xl border border-border p-6',
  full: 'absolute inset-0 flex flex-col',
};

// Renders nothing while closed; the panel is a fresh DOM node every time it
// reopens, so component state inside `children` resets for free.
export function Modal({ open, onClose, title, children, size = 'md' }: ModalProps) {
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
  // Skipped when a descendant already has focus (e.g. an autoFocus field
  // inside children), so it only claims focus as the dialog's own fallback.
  const focusPanel = useCallback((node: HTMLDivElement | null) => {
    if (node && !node.contains(document.activeElement)) node.focus();
  }, []);

  if (!open) return null;

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center ${size === 'full' ? '' : 'p-4'}`}
    >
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
        className={`z-10 bg-surface shadow-lg animate-modal-in motion-reduce:animate-none focus:outline-none ${SIZE_CLASSES[size]}`}
      >
        <div
          className={
            size === 'full'
              ? 'flex flex-none items-center justify-between gap-3 border-b border-border p-4'
              : 'mb-4 flex items-center justify-between gap-3'
          }
        >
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
        {size === 'full' ? <div className="min-h-0 flex-1 bg-page">{children}</div> : children}
      </div>
    </div>
  );
}
