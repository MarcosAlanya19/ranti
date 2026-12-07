import { useCallback, useMemo, useState } from 'react';
import { useAuth } from '@/features/auth/hooks';
import { nowIso } from '@/shared/datetime';
import { useAsyncAction } from '@/shared/hooks';
import { notify } from '@/shared/services/toast';
import { PHYSICAL_COUNT_STATUS } from '../constants';
import type { PhysicalCountStatus } from '../constants';
import { buildAuditSnapshot, calculateStockAccuracy, countEligibleBatches, toCountLines } from '../domain';
import * as repository from '../repository';
import type { BatchStockLine } from '../repository';

export function usePhysicalCount() {
  const { profile } = useAuth();
  const [status, setStatus] = useState<PhysicalCountStatus>(PHYSICAL_COUNT_STATUS.Idle);
  const [batches, setBatches] = useState<BatchStockLine[]>([]);
  // Only what was typed. A missing key means "not counted", never "as expected".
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

  const clearCounted = useCallback((batchUuid: string) => {
    setCountedByBatch((current) => {
      const rest = { ...current };
      delete rest[batchUuid];
      return rest;
    });
  }, []);

  const lines = useMemo(() => toCountLines(batches, countedByBatch), [batches, countedByBatch]);
  const eligibleBatches = countEligibleBatches(batches, lines);

  const accuracy = useMemo(() => calculateStockAccuracy(lines), [lines]);

  // Snapshot only, no adjustment movements — corrections happen in Ajustes.
  const saveAuditAction = useCallback(async () => {
    if (!profile) throw new Error('No se pudo identificar al usuario o la sede.');
    if (accuracy.totalLines === 0) throw new Error('Cuenta al menos un lote antes de guardar la auditoría.');

    const audit = buildAuditSnapshot(lines, {
      uuid: crypto.randomUUID(),
      branchUuid: profile.branchUuid,
      userUuid: profile.uuid,
      createdAt: nowIso(),
      eligibleBatches,
    });
    await repository.createAudit(audit);
    notify.success('Auditoría guardada correctamente.');
  }, [accuracy.totalLines, eligibleBatches, lines, profile]);

  const { execute: saveAudit, isLoading: isSaving, error } = useAsyncAction(saveAuditAction);

  return {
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
  };
}
