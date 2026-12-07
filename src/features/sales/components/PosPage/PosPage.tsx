import { useState } from 'react';
import { isAdmin } from '@/features/auth/domain';
import { useAuth, useBranchName } from '@/features/auth/hooks';
import { saleReference } from '@/features/sales/domain';
import { useSale, useSaleDetail, useSalesHistory } from '@/features/sales/hooks';
import type { SaleItemDetail, SaleListItem } from '@/features/sales/repository';
import { Drawer } from '@/shared/components/Drawer';
import { EmptyState } from '@/shared/components/EmptyState';
import { PageLayout } from '@/shared/components/PageLayout';
import { Pagination } from '@/shared/components/Pagination';
import { Skeleton } from '@/shared/components/Skeleton';
import { Table } from '@/shared/components/Table';
import { Button, Text } from '@/shared/components/ui';
import { elapsedSeconds, formatDateTime, formatMmSs } from '@/shared/datetime';
import { formatPEN } from '@/shared/money';
import { NewSaleModal } from '../NewSaleModal';

function totalLabel(totalCount: number): string {
  return `${totalCount} venta${totalCount === 1 ? '' : 's'}`;
}

const ITEM_COLUMNS = [
  {
    key: 'productName',
    header: 'Producto',
    render: (row: SaleItemDetail) => (
      <div className="flex flex-col">
        <span>{row.productName}</span>
        {row.packagingLabel && <span className="text-xs text-text-3">{row.packagingLabel}</span>}
      </div>
    ),
  },
  { key: 'batchNumber', header: 'Lote', render: (row: SaleItemDetail) => row.batchNumber },
  {
    key: 'quantity',
    header: 'Cantidad',
    align: 'right' as const,
    render: (row: SaleItemDetail) => String(row.quantity),
  },
  {
    key: 'unitPrice',
    header: 'Precio unit.',
    align: 'right' as const,
    render: (row: SaleItemDetail) => formatPEN(row.unitPrice),
  },
  {
    key: 'subtotal',
    header: 'Subtotal',
    align: 'right' as const,
    render: (row: SaleItemDetail) => formatPEN(row.subtotal),
  },
];

// Sale meta (fecha/sede/duración/cajero) comes straight off the already-
// loaded history row — only the item lines need their own reactive query.
function SaleDetailBody({ sale }: { sale: SaleListItem }) {
  const { items, payments, isLoading } = useSaleDetail(sale.uuid);

  return (
    <div className="flex flex-col gap-4">
      <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
        <dt className="text-text-2">Fecha</dt>
        <dd className="text-right">{formatDateTime(sale.startedAt)}</dd>
        {sale.branchName && (
          <>
            <dt className="text-text-2">Sede</dt>
            <dd className="text-right">{sale.branchName}</dd>
          </>
        )}
        <dt className="text-text-2">Duración</dt>
        <dd className="text-right tabular-nums">
          {formatMmSs(elapsedSeconds(sale.startedAt, sale.finishedAt))}
        </dd>
        {sale.cashierName && (
          <>
            <dt className="text-text-2">Cajero</dt>
            <dd className="text-right">{sale.cashierName}</dd>
          </>
        )}
        <dt className="text-text-2">Pago</dt>
        <dd className="text-right tabular-nums">
          {payments.length === 0
            ? 'Sin registrar'
            : payments.map((payment) => (
                <div key={payment.uuid}>
                  {payment.methodName}: {formatPEN(payment.amount)}
                </div>
              ))}
        </dd>
      </dl>

      {isLoading ? (
        <Skeleton lines={3} className="h-10 w-full" />
      ) : items.length === 0 ? (
        <EmptyState title="Sin ítems" description="Esta venta no tiene productos registrados." />
      ) : (
        <Table<SaleItemDetail>
          columns={ITEM_COLUMNS}
          rows={items}
          getRowKey={(row) => row.uuid}
          emptyMessage="Sin ítems"
        />
      )}
    </div>
  );
}

export function PosPage() {
  const { profile } = useAuth();
  const branchName = useBranchName(profile?.branchUuid);
  const sale = useSale();
  const { sales, isLoading, page, setPage, pageCount, totalCount } = useSalesHistory();
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedSale, setSelectedSale] = useState<SaleListItem | null>(null);
  const showBranchColumn = profile ? isAdmin(profile) : false;

  function openNewSale() {
    sale.startSale();
    setModalOpen(true);
  }

  function closeModal() {
    setModalOpen(false);
    sale.discardSale();
  }

  const columns = [
    {
      key: 'reference',
      header: 'Venta',
      render: (row: SaleListItem) => saleReference(row.uuid),
    },
    {
      key: 'startedAt',
      header: 'Fecha',
      render: (row: SaleListItem) => formatDateTime(row.startedAt),
    },
    ...(showBranchColumn
      ? [
          {
            key: 'branchName',
            header: 'Sede',
            render: (row: SaleListItem) => row.branchName ?? '—',
          },
        ]
      : []),
    {
      key: 'itemCount',
      header: 'Ítems',
      align: 'right' as const,
      render: (row: SaleListItem) => String(row.itemCount),
    },
    {
      key: 'totalAmount',
      header: 'Total',
      align: 'right' as const,
      render: (row: SaleListItem) => formatPEN(row.totalAmount),
    },
    {
      key: 'duration',
      header: 'Duración',
      align: 'right' as const,
      render: (row: SaleListItem) => formatMmSs(elapsedSeconds(row.startedAt, row.finishedAt)),
    },
  ];

  return (
    <PageLayout
      title="Punto de venta"
      description="Historial de ventas de la sede"
      actions={<Button onClick={openNewSale}>Nueva venta</Button>}
      footer={
        <Pagination
          page={page}
          pageCount={pageCount}
          onPageChange={setPage}
          totalLabel={totalLabel(totalCount)}
        />
      }
    >
      {isLoading ? (
        <Skeleton lines={4} className="h-10 w-full" />
      ) : (
        <Table<SaleListItem>
          columns={columns}
          rows={sales}
          getRowKey={(row) => row.uuid}
          emptyMessage="Aún no hay ventas registradas."
          onRowClick={setSelectedSale}
        />
      )}

      <NewSaleModal
        open={modalOpen}
        onClose={closeModal}
        sale={sale}
        branchUuid={profile?.branchUuid ?? ''}
        branchName={branchName}
      />

      <Drawer
        open={selectedSale !== null}
        onClose={() => setSelectedSale(null)}
        title={selectedSale ? `Venta ${saleReference(selectedSale.uuid)}` : ''}
        footer={
          selectedSale && (
            <div className="flex items-end justify-between">
              <Text as="span" variant="label" className="font-normal text-text-2">
                Total
              </Text>
              <Text as="span" variant="heading" className="tabular-nums">
                {formatPEN(selectedSale.totalAmount)}
              </Text>
            </div>
          )
        }
      >
        {selectedSale && <SaleDetailBody sale={selectedSale} />}
      </Drawer>
    </PageLayout>
  );
}
