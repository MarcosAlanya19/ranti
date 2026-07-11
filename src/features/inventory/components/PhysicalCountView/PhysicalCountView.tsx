import { useState } from 'react';
import { physicalCountLineSchema } from '@/features/inventory/domain';
import { PHYSICAL_COUNT_STATUS, usePhysicalCount } from '@/features/inventory/hooks';
import type { BatchStockLine } from '@/features/inventory/repository';
import { Skeleton } from '@/shared/components/Skeleton';
import { Table } from '@/shared/components/Table';
import { Button, Text } from '@/shared/components/ui';

export function PhysicalCountView() {
  const {
    status,
    batches,
    accuracy,
    hasDiscrepancies,
    loadBatches,
    setCounted,
    registerAdjustments,
  } = usePhysicalCount();
  const [lineErrors, setLineErrors] = useState<Record<string, string>>({});
  const [confirming, setConfirming] = useState(false);

  function handleCountedChange(batchUuid: string, rawValue: string) {
    const result = physicalCountLineSchema.shape.countedStock.safeParse(rawValue);
    if (!result.success) {
      setLineErrors((current) => ({
        ...current,
        [batchUuid]: result.error.issues[0]?.message ?? 'Cantidad inválida',
      }));
      return;
    }
    setLineErrors((current) => {
      const rest = { ...current };
      delete rest[batchUuid];
      return rest;
    });
    setCounted(batchUuid, result.data);
  }

  async function handleConfirm() {
    setConfirming(false);
    await registerAdjustments();
  }

  const hasLineErrors = Object.keys(lineErrors).length > 0;

  return (
    <div className="flex flex-col gap-6">
      <Button
        onClick={() => void loadBatches()}
        isLoading={status === PHYSICAL_COUNT_STATUS.Loading}
      >
        Cargar stock actual
      </Button>

      {status === PHYSICAL_COUNT_STATUS.Loading && <Skeleton lines={4} className="h-10 w-full" />}

      {batches.length > 0 && (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1 rounded-lg border border-slate-200 bg-white p-4 text-center">
              <Text variant="label" className="text-slate-500">
                % de líneas exactas
              </Text>
              <Text as="p" variant="heading" className="text-3xl">
                {accuracy.lineAccuracyPercent}%
              </Text>
              <Text variant="label" className="text-slate-500">
                {accuracy.accurateLines} de {accuracy.totalLines} lotes
              </Text>
            </div>
            <div className="flex flex-col gap-1 rounded-lg border border-slate-200 bg-white p-4 text-center">
              <Text variant="label" className="text-slate-500">
                % de precisión por cantidad
              </Text>
              <Text as="p" variant="heading" className="text-3xl">
                {accuracy.quantityPrecisionPercent}%
              </Text>
            </div>
          </div>

          <div>
            <Table<BatchStockLine>
              columns={[
                { key: 'productName', header: 'Producto' },
                { key: 'batchNumber', header: 'Lote' },
                { key: 'calculatedStock', header: 'Stock calculado' },
                {
                  key: 'countedStock',
                  header: 'Stock contado',
                  render: (batch) => (
                    <div className="flex flex-col items-start gap-1">
                      <input
                        type="number"
                        aria-label={`Cantidad contada de ${batch.productName} (${batch.batchNumber})`}
                        defaultValue={batch.calculatedStock}
                        onChange={(event) =>
                          handleCountedChange(batch.batchUuid, event.target.value)
                        }
                        className="w-24 rounded-md border border-slate-300 px-2 py-1"
                      />
                      {lineErrors[batch.batchUuid] && (
                        <Text as="p" variant="error">
                          {lineErrors[batch.batchUuid]}
                        </Text>
                      )}
                    </div>
                  ),
                },
              ]}
              rows={batches}
              getRowKey={(batch) => batch.batchUuid}
              emptyMessage="No hay lotes para contar."
            />
          </div>

          {!confirming ? (
            <Button
              disabled={!hasDiscrepancies || hasLineErrors}
              isLoading={status === PHYSICAL_COUNT_STATUS.Saving}
              onClick={() => setConfirming(true)}
            >
              Registrar ajustes
            </Button>
          ) : (
            <div className="flex flex-col gap-3 rounded-md border border-warning/40 bg-warning/10 p-4">
              <Text variant="body">
                Se registrarán {accuracy.totalLines - accuracy.accurateLines} ajuste(s) en el
                kardex. Esta acción no se puede deshacer. ¿Confirmas?
              </Text>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  onClick={() => void handleConfirm()}
                  isLoading={status === PHYSICAL_COUNT_STATUS.Saving}
                >
                  Confirmar
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setConfirming(false)}>
                  Cancelar
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
