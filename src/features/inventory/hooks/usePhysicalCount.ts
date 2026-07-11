import { useCallback, useMemo, useState } from 'react';
import { useAuth } from '@/features/auth/hooks';
import { MOVEMENT_TYPES } from '@/shared/constants';
import { notify } from '@/shared/services/toast';
import { PHYSICAL_COUNT_STATUS } from '../constants';
import type { PhysicalCountStatus } from '../constants';
import { buildMovement, calculateStockAccuracy } from '../domain';
import type { StockCountLine } from '../domain';
import * as repository from '../repository';
import type { BatchStockLine } from '../repository';

export function usePhysicalCount() {
  const { profile } = useAuth();
  const [status, setStatus] = useState<PhysicalCountStatus>(PHYSICAL_COUNT_STATUS.Idle);
  const [batches, setBatches] = useState<BatchStockLine[]>([]);
  const [countedByBatch, setCountedByBatch] = useState<Record<string, number>>({});

  const loadBatches = useCallback(async () => {
    if (!profile) return;
    setStatus(PHYSICAL_COUNT_STATUS.Loading);
    try {
      const rows = await repository.getAllStockByBatch(profile.branchUuid);
      setBatches(rows);
      setCountedByBatch({});
      setStatus(PHYSICAL_COUNT_STATUS.Ready);
    } catch (caught) {
      setStatus(PHYSICAL_COUNT_STATUS.Error);
      notify.error(caught instanceof Error ? caught.message : 'No se pudo cargar el conteo físico.');
    }
  }, [profile]);

  const setCounted = useCallback((batchUuid: string, countedStock: number) => {
    setCountedByBatch((current) => ({ ...current, [batchUuid]: countedStock }));
  }, []);

  const lines: StockCountLine[] = useMemo(
    () =>
      batches.map((batch) => ({
        batchUuid: batch.batchUuid,
        calculatedStock: batch.calculatedStock,
        countedStock: countedByBatch[batch.batchUuid] ?? batch.calculatedStock,
      })),
    [batches, countedByBatch],
  );

  const accuracy = useMemo(() => calculateStockAccuracy(lines), [lines]);
  const hasDiscrepancies = accuracy.totalLines > 0 && accuracy.accurateLines < accuracy.totalLines;

  const registerAdjustments = useCallback(async () => {
    if (!profile) {
      notify.error('No se pudo identificar al usuario o la sede.');
      return;
    }
    const discrepant = accuracy.lines.filter((line) => !line.isAccurate);
    if (discrepant.length === 0) {
      notify.info('No hay diferencias que registrar.');
      return;
    }

    setStatus(PHYSICAL_COUNT_STATUS.Saving);
    try {
      const movements = discrepant.map((line) =>
        buildMovement({
          type: MOVEMENT_TYPES.Adjustment,
          batchUuid: line.batchUuid,
          branchUuid: profile.branchUuid,
          quantity: line.difference,
          userUuid: profile.uuid,
        }),
      );
      await repository.createCountAdjustments(movements);
      notify.success('Ajustes de conteo registrados correctamente.');
      await loadBatches();
    } catch (caught) {
      setStatus(PHYSICAL_COUNT_STATUS.Error);
      notify.error(caught instanceof Error ? caught.message : 'Ocurrió un error al registrar los ajustes.');
    }
  }, [accuracy.lines, loadBatches, profile]);

  return {
    status,
    batches,
    accuracy,
    hasDiscrepancies,
    loadBatches,
    setCounted,
    registerAdjustments,
  };
}
