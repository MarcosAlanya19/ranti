import { useState } from 'react';
import { physicalCountLineSchema } from '@/features/inventory/domain';
import { PHYSICAL_COUNT_STATUS, usePhysicalCount } from '@/features/inventory/hooks';
import type { BatchStockLine } from '@/features/inventory/repository';
import { Input } from '@/shared/components/Input';
import { Skeleton } from '@/shared/components/Skeleton';
import { Table } from '@/shared/components/Table';
import { Button, Text } from '@/shared/components/ui';

interface PhysicalCountViewProps {
  onSaved: () => void;
}

// A blind count, in two steps: first what is on the shelf, then how it compares. The
// system's figure stays hidden while counting, because seeing it makes people confirm
// it instead of counting, and OE.1 would measure that.
export function PhysicalCountView({ onSaved }: PhysicalCountViewProps) {
  const {
    status,
    batches,
    countedByBatch,
    eligibleBatches,
    accuracy,
    loadBatches,
    setCounted,
    clearCounted,
    saveAudit,
    isSaving,
    error,
  } = usePhysicalCount();
  const [lineErrors, setLineErrors] = useState<Record<string, string>>({});
  const [isReviewing, setIsReviewing] = useState(false);
  const [showSoldOut, setShowSoldOut] = useState(false);

  function setLineError(batchUuid: string, message: string | null) {
    setLineErrors((current) => {
      const rest = { ...current };
      delete rest[batchUuid];
      return message === null ? rest : { ...rest, [batchUuid]: message };
    });
  }

  function handleCountedChange(batchUuid: string, rawValue: string) {
    // Empty is "not counted", which is different from having counted zero.
    if (rawValue.trim() === '') {
      setLineError(batchUuid, null);
      clearCounted(batchUuid);
      return;
    }
    const result = physicalCountLineSchema.shape.countedStock.safeParse(rawValue);
    if (!result.success) {
      setLineError(batchUuid, result.error.issues[0]?.message ?? 'Cantidad inválida');
      clearCounted(batchUuid);
      return;
    }
    setLineError(batchUuid, null);
    setCounted(batchUuid, result.data);
  }

  function handleLoad() {
    setLineErrors({});
    setIsReviewing(false);
    void loadBatches();
  }

  async function handleSave() {
    const result = await saveAudit();
    if (!result.ok) return;
    onSaved();
  }

  const hasLineErrors = Object.keys(lineErrors).length > 0;
  const canReview = accuracy.totalLines > 0 && !hasLineErrors;
  const isPartial = accuracy.totalLines < eligibleBatches;
  const soldOutCount = batches.filter((batch) => batch.calculatedStock === 0).length;
  const visibleBatches = isReviewing
    ? batches.filter((batch) => countedByBatch[batch.batchUuid] !== undefined)
    : batches.filter((batch) => showSoldOut || batch.calculatedStock !== 0);

  return (
    <div className="flex flex-col gap-6">
      {!isReviewing && (
        <Button onClick={handleLoad} isLoading={status === PHYSICAL_COUNT_STATUS.Loading}>
          {batches.length > 0 ? 'Empezar de nuevo' : 'Empezar conteo'}
        </Button>
      )}

      {status === PHYSICAL_COUNT_STATUS.Loading && <Skeleton lines={4} className="h-10 w-full" />}

      {status === PHYSICAL_COUNT_STATUS.Ready && batches.length === 0 && (
        <Text variant="body">No hay lotes para contar en esta sede.</Text>
      )}

      {batches.length > 0 && (
        <>
          {isReviewing ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1 rounded-lg border border-border bg-surface p-4 text-center">
                <Text variant="label" className="text-text-2">
                  % de líneas exactas
                </Text>
                <Text as="p" variant="heading" className="text-3xl">
                  {accuracy.lineAccuracyPercent}%
                </Text>
                <Text variant="label" className="text-text-2">
                  {accuracy.accurateLines} de {accuracy.totalLines} lotes contados
                </Text>
              </div>
              <div className="flex flex-col gap-1 rounded-lg border border-border bg-surface p-4 text-center">
                <Text variant="label" className="text-text-2">
                  % de precisión por cantidad
                </Text>
                <Text as="p" variant="heading" className="text-3xl">
                  {accuracy.quantityPrecisionPercent}%
                </Text>
              </div>
            </div>
          ) : (
            <Text variant="body" className="text-text-2">
              Escribe lo que hay en el estante. Deja vacío lo que no cuentes y escribe 0 si no queda nada. Evita vender
              mientras dura el conteo.
            </Text>
          )}

          <Text as="p" variant="label" className={isReviewing && isPartial ? 'text-warning-strong!' : ''}>
            Contados {accuracy.totalLines} de {eligibleBatches} lotes
            {isReviewing && isPartial ? '. El resultado solo representa a los contados.' : ''}
          </Text>

          <Table<BatchStockLine>
            columns={[
              { key: 'productName', header: 'Producto' },
              { key: 'batchNumber', header: 'Lote' },
              ...(isReviewing
                ? [
                    {
                      key: 'countedStock',
                      header: 'Contado',
                      align: 'right' as const,
                      render: (batch: BatchStockLine) => countedByBatch[batch.batchUuid],
                    },
                    { key: 'calculatedStock', header: 'Sistema', align: 'right' as const },
                    {
                      key: 'difference',
                      header: 'Diferencia',
                      align: 'right' as const,
                      cellClassName: (batch: BatchStockLine) =>
                        countedByBatch[batch.batchUuid] === batch.calculatedStock ? '' : 'font-medium text-danger',
                      render: (batch: BatchStockLine) => countedByBatch[batch.batchUuid] - batch.calculatedStock,
                    },
                  ]
                : [
                    {
                      key: 'countedStock',
                      header: 'Cantidad contada',
                      render: (batch: BatchStockLine) => (
                        <div className="flex flex-col items-start gap-1">
                          <div className="w-28">
                            <Input
                              type="number"
                              min="0"
                              aria-label={`Cantidad contada de ${batch.productName} (${batch.batchNumber})`}
                              defaultValue={countedByBatch[batch.batchUuid] ?? ''}
                              onChange={(event) => handleCountedChange(batch.batchUuid, event.target.value)}
                            />
                          </div>
                          {lineErrors[batch.batchUuid] && (
                            <Text as="p" variant="error">
                              {lineErrors[batch.batchUuid]}
                            </Text>
                          )}
                        </div>
                      ),
                    },
                  ]),
            ]}
            rows={visibleBatches}
            getRowKey={(batch) => batch.batchUuid}
            emptyMessage="Todos los lotes están agotados."
          />

          {!isReviewing && soldOutCount > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="self-start"
              aria-pressed={showSoldOut}
              onClick={() => setShowSoldOut(!showSoldOut)}
            >
              {showSoldOut ? 'Ocultar lotes agotados' : `Encontré un lote agotado (${soldOutCount})`}
            </Button>
          )}

          {error && (
            <Text variant="error" role="alert">
              {error.message}
            </Text>
          )}

          {isReviewing ? (
            <div className="flex gap-2">
              <Button isLoading={isSaving} onClick={() => void handleSave()}>
                Guardar auditoría
              </Button>
              <Button variant="secondary" onClick={() => setIsReviewing(false)}>
                Seguir contando
              </Button>
            </div>
          ) : (
            <Button disabled={!canReview} onClick={() => setIsReviewing(true)}>
              Comparar con el sistema
            </Button>
          )}
        </>
      )}
    </div>
  );
}
