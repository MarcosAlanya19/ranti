import type { ReactNode } from 'react';
import { Text } from '@/shared/components/ui';

interface PageLayoutProps {
  title: string;
  description?: string;
  actions?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}

export function PageLayout({ title, description, actions, footer, children }: PageLayoutProps) {
  return (
    <div className="flex flex-1 flex-col gap-6">
      <div className="-mx-5 flex flex-wrap items-start justify-between gap-3 border-b border-border px-5 pb-5">
        <div className="flex flex-col gap-1">
          <Text as="h1" variant="heading">
            {title}
          </Text>
          {description && (
            <Text as="p" variant="body" className="text-text-2">
              {description}
            </Text>
          )}
        </div>
        {actions && <div className="flex flex-none items-center gap-2">{actions}</div>}
      </div>

      {/* flex-1 lets short content push the footer to the bottom of the viewport,
          while sticky keeps it visible once the content is tall enough to scroll. */}
      <div className="flex min-h-0 flex-1 flex-col gap-6">{children}</div>

      {footer && (
        <div className="sticky bottom-0 -mx-5 -mb-6 border-t border-border bg-surface px-5 py-3">
          {footer}
        </div>
      )}
    </div>
  );
}
