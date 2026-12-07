import { useQuery } from '@powersync/react';
import { useState } from 'react';
import { useAuth } from '@/features/auth/hooks';
import { getKardex, mapKardexRow, mapProductRow, productByUuidQuery } from '@/features/inventory/repository';
import type { KardexEntry, Product } from '@/features/inventory/repository';
import { Skeleton } from '@/shared/components/Skeleton';
import { Table } from '@/shared/components/Table';
import { Text } from '@/shared/components/ui';
import { MOVEMENT_TYPES } from '@/shared/constants';
import type { MovementType } from '@/shared/constants';
import { formatDate } from '@/shared/datetime';
import { useSearchParamState } from '@/shared/hooks';
import { BASE_UNITS, unitLabel } from '@/shared/units';
import { ProductPicker } from '../ProductPicker';

type KardexRowWithTotal = KardexEntry & { runningTotal: number };

const MOVEMENT_LABEL: Record<MovementType, string> = {
  [MOVEMENT_TYPES.PurchaseEntry]: 'Entrada',
  [MOVEMENT_TYPES.Sale]: 'Venta',
  [MOVEMENT_TYPES.Adjustment]: 'Ajuste',
  [MOVEMENT_TYPES.Shrinkage]: 'Merma',
};

const MOVEMENT_BADGE_CLASSES: Record<MovementType, string> = {
  [MOVEMENT_TYPES.PurchaseEntry]: 'bg-success/10 text-success-strong',
  [MOVEMENT_TYPES.Sale]: 'bg-surface-2 text-text-2',
  [MOVEMENT_TYPES.Adjustment]: 'bg-warning/10 text-warning-strong',
  [MOVEMENT_TYPES.Shrinkage]: 'bg-danger/10 text-danger',
};

// Rows arrive newest-first (query order); running total is accumulated oldest-first
// then re-reversed, so each row shows the balance immediately after that movement.
function withRunningTotal(entries: KardexEntry[]): Array<KardexEntry & { runningTotal: number }> {
  const chronological = [...entries].reverse();
  let total = 0;
  const withTotals = chronological.map((entry) => {
    total += entry.quantity;
    return { ...entry, runningTotal: total };
  });
  return withTotals.reverse();
}

export function KardexView() {
  const { profile } = useAuth();
  const [productUuid, setProductUuid] = useSearchParamState('product');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  function handleSelectProduct(product: Product) {
    setSelectedProduct(product);
    setProductUuid(product.uuid);
  }

  function handleClearProduct() {
    setSelectedProduct(null);
    setProductUuid('');
  }

  const { sql, parameters } = getKardex(productUuid, profile?.branchUuid ?? '');
  const { data, isLoading } = useQuery(sql, parameters);
  const entries = productUuid ? withRunningTotal(data.map(mapKardexRow)) : [];

  // Local state avoids picker-selection flicker; the reactive query survives reload.
  const { sql: productSql, parameters: productParameters } = productByUuidQuery(productUuid);
  const { data: productData } = useQuery(productSql, productParameters);
  const resolvedProduct = productData.map(mapProductRow)[0] ?? null;
  const displayProduct = productUuid ? (selectedProduct ?? resolvedProduct) : null;
  const unit = unitLabel(displayProduct?.baseUnit ?? BASE_UNITS.Unidad);

  return (
    <div className="flex flex-col gap-4">
      <ProductPicker selectedProduct={displayProduct} onSelect={handleSelectProduct} onClear={handleClearProduct} />

      {!productUuid ? (
        <Text as="p" variant="body">
          Selecciona un producto para ver su kardex.
        </Text>
      ) : isLoading ? (
        <Skeleton lines={4} className="h-10 w-full" />
      ) : (
        <div>
          <Table<KardexRowWithTotal>
            columns={[
              { key: 'createdAt', header: 'Fecha', render: (entry) => formatDate(entry.createdAt) },
              {
                key: 'movementType',
                header: 'Tipo',
                render: (entry) => (
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${MOVEMENT_BADGE_CLASSES[entry.movementType]}`}
                  >
                    {MOVEMENT_LABEL[entry.movementType]}
                  </span>
                ),
              },
              { key: 'batchNumber', header: 'Lote' },
              {
                key: 'quantity',
                header: `Cantidad (${unit})`,
                render: (entry) => (entry.quantity > 0 ? `+${entry.quantity}` : entry.quantity),
              },
              { key: 'runningTotal', header: `Saldo (${unit})` },
            ]}
            rows={entries}
            getRowKey={(entry) => entry.uuid}
            emptyMessage="Este producto no tiene movimientos registrados."
          />
        </div>
      )}
    </div>
  );
}
