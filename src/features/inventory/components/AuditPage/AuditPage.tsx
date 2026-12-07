import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { useAudits } from '@/features/inventory/hooks';
import type { Audit } from '@/features/inventory/repository';
import { Modal } from '@/shared/components/Modal';
import { PageLayout } from '@/shared/components/PageLayout';
import { Skeleton } from '@/shared/components/Skeleton';
import { Table } from '@/shared/components/Table';
import { Button } from '@/shared/components/ui';
import { ROUTES } from '@/shared/constants';
import { formatDateTime } from '@/shared/datetime';
import { PhysicalCountView } from '../PhysicalCountView';

export function AuditPage() {
  const { audits, isLoading } = useAudits();
  const [isModalOpen, setIsModalOpen] = useState(false);

  function closeModal() {
    setIsModalOpen(false);
  }

  return (
    <PageLayout
      title="Auditoría de inventario"
      description="Snapshots de conteo físico. Las correcciones se hacen en Ajustes"
      actions={<Button onClick={() => setIsModalOpen(true)}>Nueva auditoría</Button>}
    >
      <Modal open={isModalOpen} onClose={closeModal} title="Nueva auditoría" size="lg">
        <PhysicalCountView onSaved={closeModal} />
      </Modal>

      {isLoading ? (
        <Skeleton lines={4} className="h-10 w-full" />
      ) : (
        <Table<Audit>
          columns={[
            { key: 'createdAt', header: 'Fecha', render: (audit) => formatDateTime(audit.createdAt) },
            {
              key: 'countedBatches',
              header: 'Lotes contados',
              render: (audit) =>
                audit.eligibleBatches === null
                  ? audit.countedBatches
                  : `${audit.countedBatches} de ${audit.eligibleBatches}`,
            },
            {
              key: 'lineAccuracy',
              header: 'Precisión líneas (%)',
              render: (audit) => `${audit.lineAccuracy}%`,
            },
            {
              key: 'quantityAccuracy',
              header: 'Precisión cantidades (%)',
              render: (audit) => `${audit.quantityAccuracy}%`,
            },
            { key: 'differences', header: 'Diferencias' },
            {
              key: 'resolve',
              header: '',
              render: () => (
                <NavLink to={ROUTES.ADJUSTMENTS} className="text-primary underline">
                  Resolver en Ajustes
                </NavLink>
              ),
            },
          ]}
          rows={audits}
          getRowKey={(audit) => audit.uuid}
          emptyMessage="Aún no se registraron auditorías."
        />
      )}
    </PageLayout>
  );
}
