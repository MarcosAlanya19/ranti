import { useCallback, useState } from 'react';
import { useAuth } from '@/features/auth/hooks';
import { MOVEMENT_TYPES } from '@/shared/constants';
import { useAsyncAction } from '@/shared/hooks';
import { notify } from '@/shared/services/toast';
import { buildMovement } from '../domain';
import * as repository from '../repository';
import type { BatchWithStock } from '../repository';

export type AdjustmentMovementType = typeof MOVEMENT_TYPES.Adjustment | typeof MOVEMENT_TYPES.Shrinkage;

export interface AdjustmentSubmitValues {
  batchUuid: string;
  quantity: number;
}

const SUCCESS_MESSAGES: Record<AdjustmentMovementType, string> = {
  [MOVEMENT_TYPES.Adjustment]: 'Ajuste registrado correctamente.',
  [MOVEMENT_TYPES.Shrinkage]: 'Merma registrada correctamente.',
};

// Covers both adjustment and shrinkage forms — only the sign rule (in buildMovement)
// and the success copy differ between the two.
export function useAdjustment(type: AdjustmentMovementType) {
  const { profile } = useAuth();
  const [batches, setBatches] = useState<BatchWithStock[]>([]);

  const loadBatches = useCallback(
    async (productUuid: string) => {
      if (!profile) return;
      setBatches(await repository.getBatchesWithStock(productUuid, profile.branchUuid));
    },
    [profile],
  );

  const submitAdjustment = useCallback(
    async (values: AdjustmentSubmitValues) => {
      if (!profile) throw new Error('No se pudo identificar al usuario o la sede.');

      const movement = buildMovement({
        type,
        batchUuid: values.batchUuid,
        branchUuid: profile.branchUuid,
        quantity: values.quantity,
        userUuid: profile.uuid,
      });

      await repository.createMovement(movement);
      notify.success(SUCCESS_MESSAGES[type]);
    },
    [profile, type],
  );

  const { execute: submit, isLoading, error } = useAsyncAction(submitAdjustment);

  return { batches, loadBatches, submit, isLoading, error };
}
