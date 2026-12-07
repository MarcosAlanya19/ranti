import { useState } from 'react';
import { useEntriesHistory } from '@/features/inventory/hooks';
import type { PurchaseEntryHistoryLine } from '@/features/inventory/repository';
import { Modal } from '@/shared/components/Modal';
import { PageLayout } from '@/shared/components/PageLayout';
import { Skeleton } from '@/shared/components/Skeleton';
import { Table } from '@/shared/components/Table';
import { Button } from '@/shared/components/ui';
import { formatDateTime } from '@/shared/datetime';
import { formatPEN } from '@/shared/money';
import { formatSignedQuantity } from '@/shared/units';
import { PurchaseEntryForm } from '../PurchaseEntryForm';

export function EntriesPage() {
  const { entries, isLoading } = useEntriesHistory();
  const [isModalOpen, setIsModalOpen] = useState(false);

  function closeModal() {
    setIsModalOpen(false);
  }

  return (
    <PageLayout
      title="Entradas"
      description="Historial de ingresos de stock por lote"
      actions={<Button onClick={() => setIsModalOpen(true)}>Nueva entrada</Button>}
    >
      <Modal open={isModalOpen} onClose={closeModal} title="Nueva entrada">
        <PurchaseEntryForm onSaved={closeModal} />
      </Modal>

      {isLoading ? (
        <Skeleton lines={4} className="h-10 w-full" />
      ) : (
        <Table<PurchaseEntryHistoryLine>
          columns={[
            { key: 'createdAt', header: 'Fecha', render: (entry) => formatDateTime(entry.createdAt) },
            { key: 'productName', header: 'Producto' },
            { key: 'batchNumber', header: 'Lote' },
            {
              key: 'quantity',
              header: 'Cantidad',
              render: (entry) => (
                <span className="font-medium text-success-strong">
                  {formatSignedQuantity(entry.quantity, entry.baseUnit)}
                </span>
              ),
            },
            {
              key: 'unitCost',
              header: 'Costo unit.',
              render: (entry) => formatPEN(entry.unitCost),
            },
            {
              key: 'total',
              header: 'Total',
              render: (entry) => formatPEN(entry.total),
            },
          ]}
          rows={entries}
          getRowKey={(entry) => entry.uuid}
          emptyMessage="Aún no se registraron entradas."
        />
      )}
    </PageLayout>
  );
}
