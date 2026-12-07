import { useCallback, useState } from 'react';
import { useAuth } from '@/features/auth/hooks';
import { MOVEMENT_TYPES } from '@/shared/constants';
import { todayIsoDate } from '@/shared/datetime';
import { useAsyncAction } from '@/shared/hooks';
import { notify } from '@/shared/services/toast';
import { buildBatch, buildMovement, findBatchByNumber, repeatedBatchMessage, toBaseEntry } from '../domain';
import type { NewBatch, PurchaseEntryFormValues, PurchasePackaging } from '../domain';
import * as repository from '../repository';
import type { BatchWithStock } from '../repository';

export function usePurchaseEntry() {
  const { profile } = useAuth();
  const [batches, setBatches] = useState<BatchWithStock[]>([]);
  const [packagings, setPackagings] = useState<PurchasePackaging[]>([]);

  const loadProduct = useCallback(
    async (productUuid: string) => {
      if (!profile) return;
      const [loadedBatches, loadedPackagings] = await Promise.all([
        repository.getBatchesWithStock(productUuid, profile.branchUuid),
        repository.getPurchasePackagings(productUuid),
      ]);
      setBatches(loadedBatches);
      setPackagings(loadedPackagings);
    },
    [profile],
  );

  const submitEntry = useCallback(
    async (values: PurchaseEntryFormValues) => {
      if (!profile) throw new Error('No se pudo identificar al usuario o la sede.');

      const packaging = packagings.find((candidate) => candidate.uuid === values.packagingUuid);
      // Falling back to base units here would turn 2 boxes into 2 units, silently.
      if (values.packagingUuid && !packaging) {
        throw new Error('La presentación elegida ya no está disponible. Vuelve a seleccionar el producto.');
      }
      const base = toBaseEntry(values, packaging?.factor ?? 1);

      let batch: NewBatch | null = null;
      let batchUuid: string;

      if (values.batchMode === 'new') {
        const today = todayIsoDate();
        // Read again: the batch may have arrived from another device since the form opened.
        const registered = await repository.getBatchesWithStock(values.productUuid, profile.branchUuid);
        const repeated = findBatchByNumber(registered, values.batchNumber);
        if (repeated) throw new Error(repeatedBatchMessage(repeated, today));
        batch = buildBatch(
          {
            productUuid: values.productUuid,
            branchUuid: profile.branchUuid,
            batchNumber: values.batchNumber,
            expiryDate: values.expiryDate,
            unitCost: base.unitCost,
          },
          today,
        );
        batchUuid = batch.uuid;
      } else {
        batchUuid = values.batchUuid;
      }

      const movement = buildMovement({
        type: MOVEMENT_TYPES.PurchaseEntry,
        batchUuid,
        branchUuid: profile.branchUuid,
        quantity: base.quantity,
        userUuid: profile.uuid,
        unitCost: base.unitCost,
      });

      await repository.createPurchaseEntry({ batch, movement });
      notify.success('Entrada de compra registrada correctamente.');
    },
    [packagings, profile],
  );

  const { execute: submit, isLoading, error } = useAsyncAction(submitEntry);

  return { batches, packagings, loadProduct, submit, isLoading, error };
}
