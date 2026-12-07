import { useQuery } from '@powersync/react';
import { useMemo } from 'react';
import { DEFAULT_PAYMENT_METHOD } from '../constants';
import { mapPaymentMethodRow, paymentMethodsQuery } from '../repository';
import type { PaymentMethod } from '../repository';

const FALLBACK: PaymentMethod[] = [DEFAULT_PAYMENT_METHOD];

// Cash is always available: a device that has not synced the catalog yet must
// still be able to sell.
export function usePaymentMethods(): PaymentMethod[] {
  const { sql, parameters } = paymentMethodsQuery();
  const { data } = useQuery(sql, parameters);
  return useMemo(() => (data.length > 0 ? data.map(mapPaymentMethodRow) : FALLBACK), [data]);
}
