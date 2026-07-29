import type { KeyboardEvent, ReactNode } from 'react';

interface TableColumn<T> {
  key: string;
  header: string;
  align?: 'left' | 'right' | 'center';
  render?: (row: T) => ReactNode;
  cellClassName?: string | ((row: T) => string);
  headerClassName?: string;
}

interface TableProps<T> {
  columns: TableColumn<T>[];
  rows: T[];
  getRowKey: (row: T) => string;
  emptyMessage: ReactNode;
  footer?: ReactNode;
  headClassName?: string;
  rowClassName?: string | ((row: T) => string);
  onRowClick?: (row: T) => void;
}

// Shared by header <th> and body <td>: right-aligned columns are almost
// always numeric (prices, counts, stock), so tabular-nums rides along with
// the alignment instead of every consumer re-declaring it per cell.
const ALIGN_CLASSES: Record<NonNullable<TableColumn<unknown>['align']>, string> = {
  left: 'text-left',
  right: 'text-right tabular-nums',
  center: 'text-center',
};

function joinClasses(...classes: Array<string | undefined | false>): string {
  return classes.filter(Boolean).join(' ');
}

function resolveClassName<T>(className: string | ((row: T) => string) | undefined, row: T): string {
  if (typeof className === 'function') return className(row);
  return className ?? '';
}

// No sorting/pagination/filtering here — those stay consumer concerns.
export function Table<T>({
  columns,
  rows,
  getRowKey,
  emptyMessage,
  footer,
  headClassName,
  rowClassName,
  onRowClick,
}: TableProps<T>) {
  if (rows.length === 0) {
    return (
      <div className="rounded-xl border border-border bg-surface overflow-hidden">
        <div className="flex justify-center px-6 py-12 text-sm text-text-2">{emptyMessage}</div>
      </div>
    );
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTableRowElement>, row: T) {
    if (!onRowClick) return;
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    onRowClick(row);
  }

  return (
    <div className="rounded-xl border border-border bg-surface overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr
              className={joinClasses(
                'border-b border-border bg-surface-2 text-xs font-medium text-text-3',
                headClassName,
              )}
            >
              {columns.map((column) => (
                <th
                  key={column.key}
                  className={joinClasses(
                    `px-4 py-3 ${ALIGN_CLASSES[column.align ?? 'left']}`,
                    column.headerClassName,
                  )}
                >
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => {
              const isLastRow = index === rows.length - 1;
              return (
                <tr
                  key={getRowKey(row)}
                  className={joinClasses(
                    !isLastRow && 'border-b border-border',
                    'transition-colors hover:bg-surface-2/60',
                    onRowClick &&
                      'cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                    resolveClassName(rowClassName, row),
                  )}
                  {...(onRowClick
                    ? {
                        role: 'button' as const,
                        tabIndex: 0,
                        onClick: () => onRowClick(row),
                        onKeyDown: (event: KeyboardEvent<HTMLTableRowElement>) => handleKeyDown(event, row),
                      }
                    : {})}
                >
                  {columns.map((column) => (
                    <td
                      key={column.key}
                      className={joinClasses(
                        `px-4 py-3 ${ALIGN_CLASSES[column.align ?? 'left']}`,
                        resolveClassName(column.cellClassName, row),
                      )}
                    >
                      {column.render
                        ? column.render(row)
                        : String((row as Record<string, unknown>)[column.key] ?? '')}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
          {footer && <tfoot>{footer}</tfoot>}
        </table>
      </div>
    </div>
  );
}
