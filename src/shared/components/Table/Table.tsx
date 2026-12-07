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
// whitespace-nowrap is part of that contract: a number split across two lines
// ("S/" above "6.00") destroys the column's scan line, and it's what a
// shrink-to-content width hint on the <th> would otherwise cause.
const ALIGN_CLASSES: Record<NonNullable<TableColumn<unknown>['align']>, string> = {
  left: 'text-left',
  right: 'text-right tabular-nums whitespace-nowrap',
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
      <div className="overflow-hidden rounded-xl border border-border bg-surface shadow-sm">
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
    <div className="overflow-hidden rounded-xl border border-border bg-surface shadow-sm">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr
              className={joinClasses(
                // border-strong, not border: the header is the table's baseline
                // and needs to read as a rule, not a hairline. text-2 over
                // text-3 so column labels are legible rather than decorative.
                'border-b border-border-strong bg-surface-2 text-xs font-medium text-text-2',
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
              const customClassName = resolveClassName(rowClassName, row);
              return (
                <tr
                  key={getRowKey(row)}
                  className={joinClasses(
                    !isLastRow && 'border-b border-border',
                    // Zebra banding is a reading aid, not decoration: these rows
                    // can run past 1500px, and a 1px border alone is not
                    // enough to carry the eye from a name to its far-right
                    // numbers. hover is forced (`!`) because Tailwind's variant
                    // emission order isn't guaranteed to put it after `even:`.
                    // A row with its own background (an urgent batch) keeps it.
                    !customClassName.includes('bg-') && 'even:bg-surface-2/40',
                    'transition-colors hover:bg-surface-2!',
                    onRowClick &&
                      'cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                    customClassName,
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
