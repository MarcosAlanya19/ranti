import { useCallback, useState } from 'react';
import { useAuth } from '@/features/auth/hooks';
import { nowIso } from '@/shared/datetime';
import { notify } from '@/shared/services/toast';
import { SALE_STATUS } from '../constants';
import type { SaleStatus } from '../constants';
import {
  InsufficientStockError,
  addToCart,
  buildSaleMovement,
  cartLineTotal,
  cartTotal,
  pickBatchesFEFO,
  removeFromCart,
  splitCartLineTotal,
  updateQuantity,
} from '../domain';
import type { CartLine, SaleMovementInput } from '../domain';
import * as repository from '../repository';
import type { CreateSaleItemInput } from '../repository';

export interface NewCartLine {
  productUuid: string;
  productName: string;
  unitPrice: number;
}

export interface SaleTicketData {
  saleUuid: string;
  items: CartLine[];
  total: number;
  startedAt: string;
  finishedAt: string;
}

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

  // OE.3 indicator: the timer starts here, on the user's click — never in an effect.
  const startSale = useCallback(() => {
    setStartedAt(nowIso());
    setCart([]);
    setTicket(null);
    setStatus(SALE_STATUS.InProgress);
  }, []);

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
        for (const [index, allocation] of allocations.entries()) {
          const saleItemUuid = crypto.randomUUID();
          itemRows.push({
            uuid: saleItemUuid,
            saleUuid,
            batchUuid: allocation.batchUuid,
            branchUuid: profile.branchUuid,
            quantity: allocation.quantity,
            unitPrice: line.unitPrice,
            lineTotal: lineTotals[index],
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
      const total = cartTotal(cart);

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
      );

      setTicket({ saleUuid, items: cart, total, startedAt, finishedAt });
      setStatus(SALE_STATUS.Done);
      notify.success('Venta registrada correctamente.');
    } catch (caught) {
      setStatus(SALE_STATUS.Error);
      notify.error(toSpanishErrorMessage(caught));
    }
  }, [cart, profile, startedAt]);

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
  }, []);

  return {
    status,
    cart,
    total: cartTotal(cart),
    startedAt,
    ticket,
    startSale,
    addProduct,
    removeItem,
    setQuantity,
    confirmSale,
    startNewSale,
    discardSale,
  };
}
