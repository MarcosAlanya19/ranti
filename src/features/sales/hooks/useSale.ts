import { useCallback, useRef, useState } from 'react';
import { useAuth } from '@/features/auth/hooks';
import { nowIso, todayIsoDate } from '@/shared/datetime';
import { notify } from '@/shared/services/toast';
import { DEFAULT_PAYMENT_METHOD, SALE_STATUS } from '../constants';
import type { SaleStatus } from '../constants';
import {
  InsufficientStockError,
  PAYMENT_ERROR,
  addToCart,
  allocateCart,
  baseUnitPrice,
  buildSaleMovement,
  cartLineKey,
  cartLineTotal,
  cartTotal,
  removeFromCart,
  resolvePayments,
  splitCartLineTotal,
  soldOutProducts,
  splitExpired,
  updateQuantity,
} from '../domain';
import type { BatchPick, CartLine, PaymentError, PaymentSplit, SaleMovementInput } from '../domain';
import * as repository from '../repository';
import type { AvailableBatch, CreateSaleItemInput } from '../repository';
import { usePaymentMethods } from './usePaymentMethods';

export type NewCartLine = Omit<CartLine, 'quantity'>;

export interface SaleTicketItem extends CartLine {
  // The batches it came from, as they were discounted.
  picks: BatchPick[];
}

export interface SaleTicketData {
  saleUuid: string;
  cashierName: string;
  items: SaleTicketItem[];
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

async function getSellableBatches(productUuid: string, branchUuid: string): Promise<AvailableBatch[]> {
  return splitExpired(await repository.getBatchesInStock(productUuid, branchUuid), todayIsoDate()).sellable;
}

export function useSale() {
  const { profile } = useAuth();
  const [status, setStatus] = useState<SaleStatus>(SALE_STATUS.Idle);
  const [cart, setCart] = useState<CartLine[]>([]);
  // The latest cart, readable outside a render. The domain functions throw when stock
  // runs out, and an error thrown inside a setState updater escapes the caller's
  // try/catch: it surfaces while rendering and blanks the whole app.
  const cartRef = useRef<CartLine[]>([]);
  const changeCart = useCallback((change: (current: CartLine[]) => CartLine[]) => {
    cartRef.current = change(cartRef.current);
    setCart(cartRef.current);
  }, []);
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

  // OE.3 indicator: registration starts with the FIRST ACTION of a sale (typing in the
  // search, picking a category, adding a product), not when the empty screen opens. A
  // seller opens the next sale right after a ticket, and the wait for the next customer
  // is not registration time. Called from user events, never from an effect; later calls
  // of the same sale change nothing.
  const beginTimer = useCallback(() => {
    setStartedAt((current) => current ?? nowIso());
  }, []);

  const startSale = useCallback(() => {
    setStartedAt(null);
    changeCart(() => []);
    setTicket(null);
    resetPayment();
    setStatus(SALE_STATUS.InProgress);
  }, [changeCart, resetPayment]);

  const addProduct = useCallback(
    async (product: NewCartLine, quantity: number) => {
      if (!profile) return;
      beginTimer();
      try {
        const batches = await getSellableBatches(product.productUuid, profile.branchUuid);
        const availableStock = batches.reduce((sum, batch) => sum + batch.stock, 0);
        changeCart((current) => addToCart(current, { ...product, quantity }, availableStock));
      } catch (caught) {
        notify.error(toSpanishErrorMessage(caught));
      }
    },
    [beginTimer, changeCart, profile],
  );

  const removeItem = useCallback(
    (lineKey: string) => changeCart((current) => removeFromCart(current, lineKey)),
    [changeCart],
  );

  const setQuantity = useCallback(
    async (lineKey: string, quantity: number) => {
      const line = cartRef.current.find((candidate) => cartLineKey(candidate) === lineKey);
      if (!profile || !line) return;
      try {
        const batches = await getSellableBatches(line.productUuid, profile.branchUuid);
        const availableStock = batches.reduce((sum, batch) => sum + batch.stock, 0);
        changeCart((current) => updateQuantity(current, lineKey, quantity, availableStock));
      } catch (caught) {
        notify.error(toSpanishErrorMessage(caught));
      }
    },
    [changeCart, profile],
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
      const batchesByProduct = new Map<string, AvailableBatch[]>();
      for (const { productUuid } of cart) {
        if (batchesByProduct.has(productUuid)) continue;
        batchesByProduct.set(productUuid, await getSellableBatches(productUuid, profile.branchUuid));
      }
      const picksByLine = allocateCart(cart, batchesByProduct);

      for (const [lineIndex, line] of cart.entries()) {
        const picks = picksByLine[lineIndex];
        const lineTotals = splitCartLineTotal(
          cartLineTotal(line),
          picks.map((pick) => pick.quantity),
        );
        for (const [index, { batch, quantity }] of picks.entries()) {
          const saleItemUuid = crypto.randomUUID();
          itemRows.push({
            uuid: saleItemUuid,
            saleUuid,
            batchUuid: batch.batchUuid,
            branchUuid: profile.branchUuid,
            quantity,
            unitPrice: baseUnitPrice(line),
            lineTotal: lineTotals[index],
            unitCost: batch.unitCost,
            packagingUuid: line.packaging?.uuid ?? null,
          });
          movementRows.push(
            buildSaleMovement({
              uuid: crypto.randomUUID(),
              batchUuid: batch.batchUuid,
              branchUuid: profile.branchUuid,
              quantity,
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
        cashierName: profile.fullName,
        items: cart.map((line, index) => ({ ...line, picks: picksByLine[index] })),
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
      const soldOut = soldOutProducts(cart, batchesByProduct);
      if (soldOut.length > 0) notify.warning(`Se agotó: ${soldOut.join(', ')}. Hay que reponer.`);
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
    changeCart(() => []);
    setStartedAt(null);
    setTicket(null);
    resetPayment();
  }, [changeCart, resetPayment]);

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
    beginTimer,
    addProduct,
    removeItem,
    setQuantity,
    confirmSale,
    startNewSale,
    discardSale,
  };
}
