import { Button, Text } from '@/shared/components/ui';

interface PaginationProps {
  page: number;
  pageCount: number;
  onPageChange: (page: number) => void;
  totalLabel?: string;
}

// Pure presentational — no data fetching; the consumer owns page/pageCount state.
export function Pagination({ page, pageCount, onPageChange, totalLabel }: PaginationProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      {totalLabel ? (
        <Text as="span" variant="label" className="font-normal text-text-2">
          {totalLabel}
        </Text>
      ) : (
        <span />
      )}
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
          Anterior
        </Button>
        <Text as="span" variant="label" className="font-normal text-text-2">
          {`Página ${page} de ${pageCount}`}
        </Text>
        <Button
          variant="ghost"
          size="sm"
          disabled={page >= pageCount}
          onClick={() => onPageChange(page + 1)}
        >
          Siguiente
        </Button>
      </div>
    </div>
  );
}
