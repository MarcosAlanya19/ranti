import { useCallback, useState } from 'react';
import { useAuth } from '@/features/auth/hooks';
import { MOVEMENT_TYPES } from '@/shared/constants';
import { nowIso } from '@/shared/datetime';
import { useAsyncAction } from '@/shared/hooks';
import { notify } from '@/shared/services/toast';
import { buildBatch, buildMovement } from '../domain';
import type { NewBatch, PurchaseEntryFormValues } from '../domain';
import * as repository from '../repository';
import type { BatchWithStock } from '../repository';

export function usePurchaseEntry() {
  const { profile } = useAuth();
  const [batches, setBatches] = useState<BatchWithStock[]>([]);

  const loadBatches = useCallback(
    async (productUuid: string) => {
      if (!profile) return;
      setBatches(await repository.getBatchesWithStock(productUuid, profile.branchUuid));
    },
    [profile],
  );

  const submitEntry = useCallback(
    async (values: PurchaseEntryFormValues) => {
      if (!profile) throw new Error('No se pudo identificar al usuario o la sede.');

      let batch: NewBatch | null = null;
      let batchUuid: string;

      if (values.batchMode === 'new') {
        batch = buildBatch(
          {
            productUuid: values.productUuid,
            branchUuid: profile.branchUuid,
            batchNumber: values.batchNumber,
            expiryDate: values.expiryDate,
            unitCost: values.unitCost,
          },
          nowIso().slice(0, 10),
        );
        batchUuid = batch.uuid;
      } else {
        batchUuid = values.batchUuid;
      }

      const movement = buildMovement({
        type: MOVEMENT_TYPES.PurchaseEntry,
        batchUuid,
        branchUuid: profile.branchUuid,
        quantity: values.quantity,
        userUuid: profile.uuid,
        unitCost: values.unitCost,
      });

      await repository.createPurchaseEntry({ batch, movement });
      notify.success('Entrada de compra registrada correctamente.');
    },
    [profile],
  );

  const { execute: submit, isLoading, error } = useAsyncAction(submitEntry);

  return { batches, loadBatches, submit, isLoading, error };
}
