import { PageLayout } from '@/shared/components/PageLayout';
import { KardexView } from '../KardexView';

export function KardexPage() {
  return (
    <PageLayout title="Kardex" description="Movimientos por producto y lote">
      <KardexView />
    </PageLayout>
  );
}
