import { useState } from 'react';
import { useAdjustmentsHistory } from '@/features/inventory/hooks';
import type { AdjustmentHistoryLine } from '@/features/inventory/repository';
import { Modal } from '@/shared/components/Modal';
import { PageLayout } from '@/shared/components/PageLayout';
import { Skeleton } from '@/shared/components/Skeleton';
import { Table } from '@/shared/components/Table';
import { Button } from '@/shared/components/ui';
import { MOVEMENT_TYPES } from '@/shared/constants';
import { formatDateTime } from '@/shared/datetime';
import { formatSignedQuantity } from '@/shared/units';
import { AdjustmentForm } from '../AdjustmentForm';

const TYPE_LABEL: Record<AdjustmentHistoryLine['movementType'], string> = {
  [MOVEMENT_TYPES.Adjustment]: 'Ajuste',
  [MOVEMENT_TYPES.Shrinkage]: 'Merma',
};

// Component-layer mapping (repository stays label/color-free, see DESIGN_NOTES.md).
const TYPE_BADGE_CLASSES: Record<AdjustmentHistoryLine['movementType'], string> = {
  [MOVEMENT_TYPES.Adjustment]: 'bg-warning/10 text-warning-strong',
  [MOVEMENT_TYPES.Shrinkage]: 'bg-danger/10 text-danger',
};

export function AdjustmentsPage() {
  const { adjustments, isLoading } = useAdjustmentsHistory();
  const [isModalOpen, setIsModalOpen] = useState(false);

  function closeModal() {
    setIsModalOpen(false);
  }

  return (
    <PageLayout
      title="Ajustes"
      description="Historial de correcciones de stock y mermas"
      actions={<Button onClick={() => setIsModalOpen(true)}>Nuevo ajuste</Button>}
    >
      <Modal open={isModalOpen} onClose={closeModal} title="Nuevo ajuste">
        <AdjustmentForm onSaved={closeModal} />
      </Modal>

      {isLoading ? (
        <Skeleton lines={4} className="h-10 w-full" />
      ) : (
        <Table<AdjustmentHistoryLine>
          columns={[
            { key: 'createdAt', header: 'Fecha', render: (entry) => formatDateTime(entry.createdAt) },
            { key: 'productName', header: 'Producto' },
            { key: 'batchNumber', header: 'Lote' },
            {
              key: 'movementType',
              header: 'Tipo',
              render: (entry) => (
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-medium ${TYPE_BADGE_CLASSES[entry.movementType]}`}
                >
                  {TYPE_LABEL[entry.movementType]}
                </span>
              ),
            },
            {
              key: 'quantity',
              header: 'Cantidad',
              render: (entry) => (
                <span className={`font-medium ${entry.quantity < 0 ? 'text-danger' : 'text-success-strong'}`}>
                  {formatSignedQuantity(entry.quantity, entry.baseUnit)}
                </span>
              ),
            },
          ]}
          rows={adjustments}
          getRowKey={(entry) => entry.uuid}
          emptyMessage="Aún no se registraron ajustes ni mermas."
        />
      )}
    </PageLayout>
  );
}
