import type { ReactNode } from 'react';
import { Text } from '@/shared/components/ui';

interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}

// Generic "nothing here yet" placeholder — swaps in for a Table (or any
// list) whenever it has zero rows, so every empty list reads the same way.
export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border-strong bg-surface px-6 py-16 text-center">
      {icon && (
        <div className="mb-1 flex h-12 w-12 items-center justify-center rounded-full bg-surface-2 text-text-3">
          {icon}
        </div>
      )}
      <Text as="h2" variant="subheading">
        {title}
      </Text>
      {description && (
        <Text as="p" variant="body" className="max-w-sm text-text-2">
          {description}
        </Text>
      )}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}
