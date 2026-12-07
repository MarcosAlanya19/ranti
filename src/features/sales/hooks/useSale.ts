import { useCallback, useState } from 'react';
import { useAuth } from '@/features/auth/hooks';
import { nowIso } from '@/shared/datetime';
import { notify } from '@/shared/services/toast';
import { DEFAULT_PAYMENT_METHOD, SALE_STATUS } from '../constants';
import type { SaleStatus } from '../constants';
import {
  InsufficientStockError,
  PAYMENT_ERROR,
  addToCart,
  buildSaleMovement,
  cartLineTotal,
  cartTotal,
  pickBatchesFEFO,
  removeFromCart,
  resolvePayments,
  splitCartLineTotal,
  updateQuantity,
} from '../domain';
import type { CartLine, PaymentError, PaymentSplit, SaleAdvisory, SaleMovementInput } from '../domain';
import * as repository from '../repository';
import type { CreateSaleItemInput } from '../repository';
import { usePaymentMethods } from './usePaymentMethods';

export interface NewCartLine {
  productUuid: string;
  productName: string;
  unitPrice: number;
  advisory?: SaleAdvisory | null;
}

export interface SaleTicketData {
  saleUuid: string;
  items: CartLine[];
  total: number;
  startedAt: string;
  finishedAt: string;
  payments: { methodName: string; amount: number }[];
}

const PAYMENT_ERROR_MESSAGES: Record<PaymentError, string> = {
  [PAYMENT_ERROR.AmountRequired]: 'Ingresa un monto mayor a 0 en cada método.',
  [PAYMENT_ERROR.ExceedsTotal]: 'Los montos superan el total de la venta.',
};

function toSpanishErrorMessage(caught: unknown): string {
  if (caught instanceof InsufficientStockError) {
    return `Stock insuficiente: se pidieron ${caught.requested} y hay ${caught.available} disponibles.`;
  }
  return caught instanceof Error ? caught.message : 'Ocurrió un error al procesar la venta.';
}

export function useSale() {
  const { profile } = useAuth();
  const [status, setStatus] = useState<SaleStatus>(SALE_STATUS.Idle);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [startedAt, setStartedAt] = useState<string | null>(null);
  const [ticket, setTicket] = useState<SaleTicketData | null>(null);
  const paymentMethods = usePaymentMethods();
  const [paymentMethod, setPaymentMethod] = useState(DEFAULT_PAYMENT_METHOD.code);
  const [paymentSplits, setPaymentSplits] = useState<PaymentSplit[]>([]);

  const resetPayment = useCallback(() => {
    setPaymentMethod(DEFAULT_PAYMENT_METHOD.code);
    setPaymentSplits([]);
  }, []);

  const addPaymentSplit = useCallback((method: string) => {
    setPaymentSplits((current) => [...current, { id: crypto.randomUUID(), method, amount: '' }]);
  }, []);

  const updatePaymentSplit = useCallback((id: string, changes: Partial<Omit<PaymentSplit, 'id'>>) => {
    setPaymentSplits((current) => current.map((split) => (split.id === id ? { ...split, ...changes } : split)));
  }, []);

  const removePaymentSplit = useCallback((id: string) => {
    setPaymentSplits((current) => current.filter((split) => split.id !== id));
  }, []);

  const total = cartTotal(cart);
  const paymentResolution = resolvePayments(total, paymentMethod, paymentSplits);

  // OE.3 indicator: the timer starts here, on the user's click — never in an effect.
  const startSale = useCallback(() => {
    setStartedAt(nowIso());
    setCart([]);
    setTicket(null);
    resetPayment();
    setStatus(SALE_STATUS.InProgress);
  }, [resetPayment]);

  const addProduct = useCallback(
    async (product: NewCartLine, quantity: number) => {
      if (!profile) return;
      try {
        const batches = await repository.getAvailableBatches(product.productUuid, profile.branchUuid);
        const availableStock = batches.reduce((sum, batch) => sum + batch.stock, 0);
        setCart((current) => addToCart(current, { ...product, quantity }, availableStock));
      } catch (caught) {
        notify.error(toSpanishErrorMessage(caught));
      }
    },
    [profile],
  );

  const removeItem = useCallback((productUuid: string) => {
    setCart((current) => removeFromCart(current, productUuid));
  }, []);

  const setQuantity = useCallback(
    async (productUuid: string, quantity: number) => {
      if (!profile) return;
      try {
        const batches = await repository.getAvailableBatches(productUuid, profile.branchUuid);
        const availableStock = batches.reduce((sum, batch) => sum + batch.stock, 0);
        setCart((current) => updateQuantity(current, productUuid, quantity, availableStock));
      } catch (caught) {
        notify.error(toSpanishErrorMessage(caught));
      }
    },
    [profile],
  );

  const confirmSale = useCallback(async () => {
    if (!profile) {
      notify.error('No se pudo identificar al usuario o la sede.');
      return;
    }
    if (!startedAt) {
      notify.error('Inicia una venta antes de confirmar.');
      return;
    }
    if (cart.length === 0) {
      notify.error('Agrega al menos un producto al carrito.');
      return;
    }

    const resolution = resolvePayments(total, paymentMethod, paymentSplits);
    if (!resolution.ok) {
      notify.error(PAYMENT_ERROR_MESSAGES[resolution.error]);
      return;
    }

    setStatus(SALE_STATUS.Saving);
    try {
      const saleUuid = crypto.randomUUID();
      const itemRows: CreateSaleItemInput[] = [];
      const movementRows: SaleMovementInput[] = [];

      for (const line of cart) {
        const batches = await repository.getAvailableBatches(line.productUuid, profile.branchUuid);
        const allocations = pickBatchesFEFO(batches, line.quantity);
        const lineTotals = splitCartLineTotal(
          cartLineTotal(line),
          allocations.map((allocation) => allocation.quantity),
        );
        const unitCostByBatch = new Map(batches.map((batch) => [batch.batchUuid, batch.unitCost]));
        for (const [index, allocation] of allocations.entries()) {
          const unitCost = unitCostByBatch.get(allocation.batchUuid);
          if (unitCost === undefined) throw new Error('No se encontró el costo del lote vendido.');
          const saleItemUuid = crypto.randomUUID();
          itemRows.push({
            uuid: saleItemUuid,
            saleUuid,
            batchUuid: allocation.batchUuid,
            branchUuid: profile.branchUuid,
            quantity: allocation.quantity,
            unitPrice: line.unitPrice,
            lineTotal: lineTotals[index],
            unitCost,
          });
          movementRows.push(
            buildSaleMovement({
              uuid: crypto.randomUUID(),
              batchUuid: allocation.batchUuid,
              branchUuid: profile.branchUuid,
              quantity: allocation.quantity,
              userUuid: profile.uuid,
              saleItemUuid,
            }),
          );
        }
      }

      const finishedAt = nowIso();

      await repository.createSale(
        {
          uuid: saleUuid,
          branchUuid: profile.branchUuid,
          userUuid: profile.uuid,
          startedAt,
          finishedAt,
          totalAmount: total,
        },
        itemRows,
        movementRows,
        resolution.payments,
      );

      setTicket({
        saleUuid,
        items: cart,
        total,
        startedAt,
        finishedAt,
        payments: resolution.payments.map(({ method, amount }) => ({
          methodName: paymentMethods.find((option) => option.code === method)?.name ?? method,
          amount,
        })),
      });
      setStatus(SALE_STATUS.Done);
      notify.success('Venta registrada correctamente.');
    } catch (caught) {
      setStatus(SALE_STATUS.Error);
      notify.error(toSpanishErrorMessage(caught));
    }
  }, [cart, total, profile, startedAt, paymentMethod, paymentMethods, paymentSplits]);

  const startNewSale = useCallback(() => {
    startSale();
  }, [startSale]);

  // Closing the sale modal without confirming discards the in-progress sale —
  // nothing was written to the DB yet, this only resets local UI state.
  const discardSale = useCallback(() => {
    setStatus(SALE_STATUS.Idle);
    setCart([]);
    setStartedAt(null);
    setTicket(null);
    resetPayment();
  }, [resetPayment]);

  return {
    status,
    cart,
    total,
    startedAt,
    ticket,
    paymentMethods,
    paymentMethod,
    setPaymentMethod,
    paymentSplits,
    addPaymentSplit,
    updatePaymentSplit,
    removePaymentSplit,
    // What the main method is left to pay, or why the division is not valid yet.
    paymentRemainder: paymentResolution.ok ? paymentResolution.remainder : null,
    paymentError: paymentResolution.ok ? null : PAYMENT_ERROR_MESSAGES[paymentResolution.error],
    startSale,
    addProduct,
    removeItem,
    setQuantity,
    confirmSale,
    startNewSale,
    discardSale,
  };
}
