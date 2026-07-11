import { useQuery } from '@powersync/react';
import { SALE_STATUS, useSale } from '@/features/sales/hooks';
import { mapProductRow, searchProductsQuery } from '@/features/sales/repository';
import { SearchField } from '@/shared/components/SearchField';
import { Button, Text } from '@/shared/components/ui';
import { useSearchParamState } from '@/shared/hooks';
import { formatPEN, multiplyMoney } from '@/shared/money';
import { SaleTicket } from '../SaleTicket';

export function PosPage() {
  const [searchTerm, setSearchTerm] = useSearchParamState('q');
  const sale = useSale();

  const { sql, parameters } = searchProductsQuery(searchTerm);
  const { data } = useQuery(sql, parameters);
  const products = data.map(mapProductRow);

  if (sale.status === SALE_STATUS.Done && sale.ticket) {
    return <SaleTicket ticket={sale.ticket} onNewSale={sale.startNewSale} />;
  }

  const saleInProgress =
    sale.status === SALE_STATUS.InProgress ||
    sale.status === SALE_STATUS.Saving ||
    sale.status === SALE_STATUS.Error;

  return (
    <div className="flex min-h-screen flex-col gap-6 bg-slate-50 p-6">
      <Text as="h1" variant="heading">
        Punto de venta
      </Text>

      {!saleInProgress ? (
        <Button onClick={sale.startSale}>Nueva venta</Button>
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          <section className="flex flex-col gap-3">
            <Text as="label" variant="label" htmlFor="product-search" className="block">
              Buscar producto
            </Text>
            <SearchField
              id="product-search"
              value={searchTerm}
              onSearch={setSearchTerm}
              placeholder="Nombre o código"
            />
            <ul className="space-y-2">
              {products.map((product) => (
                <li
                  key={product.uuid}
                  className="flex items-center justify-between rounded-md border border-slate-200 bg-white p-2"
                >
                  <div className="flex items-baseline gap-2">
                    <Text as="span" variant="body">
                      {product.name}
                    </Text>
                    <Text as="span" variant="label" className="text-slate-500">
                      {formatPEN(product.unitPrice)}
                    </Text>
                  </div>
                  <Button
                    size="sm"
                    onClick={() =>
                      void sale.addProduct(
                        { productUuid: product.uuid, productName: product.name, unitPrice: product.unitPrice },
                        1,
                      )
                    }
                  >
                    Agregar
                  </Button>
                </li>
              ))}
            </ul>
          </section>

          <section className="flex flex-col gap-4">
            <Text as="h2" variant="subheading">
              Carrito
            </Text>
            {sale.cart.length === 0 ? (
              <Text variant="body">El carrito está vacío.</Text>
            ) : (
              <ul className="space-y-2">
                {sale.cart.map((line) => (
                  <li
                    key={line.productUuid}
                    className="flex items-center justify-between rounded-md border border-slate-200 bg-white p-2"
                  >
                    <div className="flex items-baseline gap-2">
                      <Text as="span" variant="body">
                        {line.productName}
                      </Text>
                      <Text as="span" variant="label" className="text-slate-500">
                        {formatPEN(multiplyMoney(line.unitPrice, line.quantity))}
                      </Text>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        aria-label={`Quitar una unidad de ${line.productName}`}
                        disabled={line.quantity <= 1}
                        onClick={() => void sale.setQuantity(line.productUuid, line.quantity - 1)}
                      >
                        -
                      </Button>
                      <Text as="span" variant="body">
                        {line.quantity}
                      </Text>
                      <Button
                        size="sm"
                        variant="secondary"
                        aria-label={`Agregar una unidad de ${line.productName}`}
                        onClick={() => void sale.setQuantity(line.productUuid, line.quantity + 1)}
                      >
                        +
                      </Button>
                      <Button size="sm" variant="danger" onClick={() => sale.removeItem(line.productUuid)}>
                        Quitar
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <Text as="p" variant="subheading">
              Total: {formatPEN(sale.total)}
            </Text>
            <Button
              fullWidth
              disabled={sale.cart.length === 0}
              isLoading={sale.status === SALE_STATUS.Saving}
              onClick={() => void sale.confirmSale()}
            >
              Confirmar venta
            </Button>
          </section>
        </div>
      )}
    </div>
  );
}
