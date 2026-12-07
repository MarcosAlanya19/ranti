import { useState } from 'react';
import { CartIcon, MinusIcon, PlusIcon, TrashIcon, WarningTriangleIcon } from '@/app/icons';
import { useCategories } from '@/features/categories/hooks';
import { ADVISORY_SEVERITY, baseQuantityInCart, cartLineKey, previewPicks } from '@/features/sales/domain';
import type { AdvisorySeverity } from '@/features/sales/domain';
import { SALE_STATUS, usePosProducts, type useSale } from '@/features/sales/hooks';
import type { PosProduct } from '@/features/sales/repository';
import { EmptyState } from '@/shared/components/EmptyState';
import { Modal } from '@/shared/components/Modal';
import { SearchField } from '@/shared/components/SearchField';
import { Skeleton } from '@/shared/components/Skeleton';
import { Button, IconButton, Text } from '@/shared/components/ui';
import { isLowStock } from '@/shared/constants';
import { formatPEN, multiplyMoney } from '@/shared/money';
import { PaymentPicker } from '../PaymentPicker';
import { SaleTicket } from '../SaleTicket';
import { LinePicks, NextBatchHint } from './BatchHints';
import { ElapsedTimer } from './ElapsedTimer';

type Sale = ReturnType<typeof useSale>;

interface NewSaleModalProps {
  open: boolean;
  onClose: () => void;
  sale: Sale;
  branchUuid: string;
}

const ALL_CATEGORIES_VALUE = '';

const ADVISORY_CLASSES: Record<AdvisorySeverity, string> = {
  [ADVISORY_SEVERITY.Info]: 'bg-surface-2 text-text-2',
  [ADVISORY_SEVERITY.Warning]: 'bg-warning/10 text-warning-strong',
};

// Stock badge for a product-list row: neutral, warning (low), or danger (none). Counts
// what the card sells — whole boxes on a box card — while "low" is judged on the
// product's own units, so one full box of 100 is not a warning. The `!` is needed:
// Text's own color is emitted after text-danger and would win.
function stockPresentation({ stock, expiredStock, minStock }: PosProduct, factor: number) {
  if (stock <= 0) {
    // There are units on the shelf, so "Sin stock" would read as a mistake.
    const label = expiredStock > 0 ? 'Solo queda vencido' : 'Sin stock';
    return { label, className: 'font-medium text-danger!' };
  }
  const sellable = Math.floor(stock / factor);
  if (sellable === 0) return { label: 'No alcanza', className: 'font-medium text-danger!' };
  if (isLowStock(stock, minStock)) {
    return { label: `Stock: ${sellable}`, className: 'font-medium text-warning' };
  }
  return { label: `Stock: ${sellable}`, className: '' };
}

export function NewSaleModal({ open, onClose, sale, branchUuid }: NewSaleModalProps) {
  const [search, setSearch] = useState('');
  const [categoryUuid, setCategoryUuid] = useState(ALL_CATEGORIES_VALUE);
  const { categories } = useCategories();
  const {
    products,
    batchesByProduct,
    isLoading: productsLoading,
  } = usePosProducts({
    branchUuid,
    search,
    categoryUuid,
  });

  function chooseCategory(uuid: string) {
    sale.beginTimer();
    setCategoryUuid(uuid);
  }

  const showTicket = sale.status === SALE_STATUS.Done && sale.ticket !== null;
  const stockByProduct = new Map(products.map((product) => [product.uuid, product.stock]));
  const picksByLine = previewPicks(sale.cart, batchesByProduct);

  return (
    <Modal open={open} onClose={onClose} title="Nueva venta" size="full">
      <div className="flex h-full min-h-0 flex-col gap-3 p-4">
        {/* Discreet OE.3 elapsed-time readout — logic untouched, presentation only. */}
        {sale.startedAt && !showTicket && (
          <div className="flex flex-none items-center justify-end gap-1">
            <Text as="span" variant="label" className="font-normal text-text-3">
              Tiempo:
            </Text>
            <ElapsedTimer startedAt={sale.startedAt} />
          </div>
        )}

        {showTicket && sale.ticket ? (
          <div className="flex flex-1 items-center justify-center overflow-y-auto">
            <div className="w-full max-w-xl">
              <SaleTicket ticket={sale.ticket} onNewSale={sale.startNewSale} />
            </div>
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col gap-4 md:flex-row">
            {/* onInput on the section: it fires on the first keystroke, while SearchField only
                reports a search once typing pauses (OE.3). */}
            <section
              className="flex min-h-0 min-w-0 flex-1 flex-col gap-3"
              onInput={sale.beginTimer}
            >
              <SearchField
                value={search}
                onSearch={setSearch}
                placeholder="Nombre o código"
                ariaLabel="Buscar producto"
                autoFocus
              />
              <div className="flex flex-none gap-2 overflow-x-auto pb-1">
                <Button
                  type="button"
                  size="sm"
                  shape="pill"
                  className="shrink-0"
                  variant={categoryUuid === ALL_CATEGORIES_VALUE ? 'tint' : 'ghost'}
                  onClick={() => chooseCategory(ALL_CATEGORIES_VALUE)}
                >
                  Todas
                </Button>
                {categories.map((category) => (
                  <Button
                    key={category.uuid}
                    type="button"
                    size="sm"
                    shape="pill"
                    className="shrink-0"
                    variant={categoryUuid === category.uuid ? 'tint' : 'ghost'}
                    onClick={() => chooseCategory(category.uuid)}
                  >
                    {category.name}
                  </Button>
                ))}
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto">
                {productsLoading ? (
                  <Skeleton lines={3} className="h-12 w-full" />
                ) : products.length === 0 ? (
                  <Text variant="body" className="text-text-3">
                    {search || categoryUuid
                      ? 'No se encontraron productos en esta sede.'
                      : 'Esta sede aún no maneja productos. Registra una entrada para empezar a venderlos.'}
                  </Text>
                ) : (
                  <ul className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-2">
                    {products.map((product) => {
                      const factor = product.packaging?.factor ?? 1;
                      const inCart = baseQuantityInCart(sale.cart, product.uuid);
                      const stock = stockPresentation(product, factor);
                      const canAdd = inCart + factor <= product.stock;
                      const addLabel = product.packaging
                        ? `Agregar ${product.name} (${product.packaging.label}) al carrito`
                        : `Agregar ${product.name} al carrito`;

                      return (
                        <li
                          key={cartLineKey({
                            productUuid: product.uuid,
                            packaging: product.packaging,
                          })}
                          className={`flex flex-col gap-2 rounded-lg border border-border p-3 ${
                            product.stock < factor ? 'opacity-60' : ''
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex min-w-0 flex-col">
                              <Text as="span" variant="body" className="truncate">
                                {product.name}
                              </Text>
                              {product.packaging && (
                                <Text as="span" variant="label" className="truncate font-normal">
                                  {product.packaging.label}
                                </Text>
                              )}
                              {product.advisory && (
                                <span
                                  className={`mt-1 flex w-fit items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium ${ADVISORY_CLASSES[product.advisory.severity]}`}
                                >
                                  <WarningTriangleIcon size={12} />
                                  {product.advisory.name}
                                </span>
                              )}
                            </div>
                            <IconButton
                              Icon={PlusIcon}
                              label={addLabel}
                              disabled={!canAdd}
                              onClick={() =>
                                void sale.addProduct(
                                  {
                                    productUuid: product.uuid,
                                    productName: product.name,
                                    unitPrice: product.unitPrice,
                                    packaging: product.packaging,
                                    advisory: product.advisory,
                                    baseUnit: product.baseUnit,
                                  },
                                  1,
                                )
                              }
                            />
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <Text
                              as="span"
                              variant="label"
                              className={`tabular-nums ${stock.className}`}
                            >
                              {stock.label}
                            </Text>
                            <Text as="span" variant="body" className="tabular-nums">
                              {formatPEN(product.unitPrice)}
                            </Text>
                          </div>
                          <NextBatchHint product={product} />
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </section>

            {/* Phones scroll the whole panel (cart + payment) with the confirm button pinned;
                from md up only the cart list scrolls. */}
            <section className="flex max-h-[60vh] min-h-0 w-full flex-none flex-col gap-3 overflow-y-auto md:max-h-none md:w-[380px] md:overflow-visible">
              <Text as="h2" variant="subheading" className="flex-none">
                Venta actual
              </Text>

              <div className="flex-none md:min-h-0 md:flex-1 md:overflow-y-auto">
                {sale.cart.length === 0 ? (
                  <EmptyState
                    icon={<CartIcon size={24} />}
                    title="Carrito vacío"
                    description="Agregá productos desde la lista para empezar la venta."
                  />
                ) : (
                  <ul className="flex flex-col gap-2">
                    {sale.cart.map((line) => {
                      const key = cartLineKey(line);
                      const stock = stockByProduct.get(line.productUuid);
                      const canIncrement =
                        stock === undefined ||
                        baseQuantityInCart(sale.cart, line.productUuid) +
                          (line.packaging?.factor ?? 1) <=
                          stock;
                      const lineName = line.packaging
                        ? `${line.productName} (${line.packaging.label})`
                        : line.productName;

                      return (
                        <li
                          key={key}
                          className="flex flex-col gap-2 rounded-lg border border-border p-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex min-w-0 flex-col">
                              <Text as="span" variant="body" className="truncate">
                                {line.productName}
                              </Text>
                              {line.packaging && (
                                <Text as="span" variant="label" className="truncate font-normal">
                                  {line.packaging.label}
                                </Text>
                              )}
                              <Text
                                as="span"
                                variant="label"
                                className="font-normal tabular-nums text-text-3"
                              >
                                {formatPEN(multiplyMoney(line.unitPrice, line.quantity))}
                              </Text>
                            </div>
                            <div className="flex flex-none items-center gap-2">
                              <IconButton
                                Icon={MinusIcon}
                                label={`Quitar una unidad de ${lineName}`}
                                disabled={line.quantity <= 1}
                                onClick={() => void sale.setQuantity(key, line.quantity - 1)}
                              />
                              <Text
                                as="span"
                                variant="body"
                                className="w-6 text-center tabular-nums"
                              >
                                {line.quantity}
                              </Text>
                              <IconButton
                                Icon={PlusIcon}
                                label={`Agregar una unidad de ${lineName}`}
                                disabled={!canIncrement}
                                onClick={() => void sale.setQuantity(key, line.quantity + 1)}
                              />
                              <IconButton
                                Icon={TrashIcon}
                                variant="danger"
                                label={`Quitar ${lineName} del carrito`}
                                onClick={() => sale.removeItem(key)}
                              />
                            </div>
                          </div>
                          <LinePicks line={line} picks={picksByLine.get(key) ?? []} />
                          {line.advisory && (
                            <p
                              className={`flex items-start gap-1.5 rounded px-2 py-1.5 text-xs ${ADVISORY_CLASSES[line.advisory.severity]}`}
                            >
                              <span className="mt-0.5 flex-none">
                                <WarningTriangleIcon size={12} />
                              </span>
                              <span>
                                <strong className="font-semibold">{line.advisory.name}.</strong>{' '}
                                {line.advisory.message}
                              </span>
                            </p>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              <div className="flex flex-none items-end justify-between border-t border-border pt-3">
                <Text as="span" variant="label" className="font-normal text-text-2">
                  Total
                </Text>
                <Text as="span" variant="heading" className="tabular-nums">
                  {formatPEN(sale.total)}
                </Text>
              </div>
              {sale.cart.length > 0 && <PaymentPicker sale={sale} />}
              <Button
                fullWidth
                className="sticky bottom-0 flex-none md:static"
                disabled={sale.cart.length === 0 || sale.paymentError !== null}
                isLoading={sale.status === SALE_STATUS.Saving}
                onClick={() => void sale.confirmSale()}
              >
                Confirmar venta
              </Button>
            </section>
          </div>
        )}
      </div>
    </Modal>
  );
}
