import { cartLineKey, saleReference } from '@/features/sales/domain';
import type { SaleTicketData } from '@/features/sales/hooks';
import { BRANDING } from '@/shared/branding';
import { Button, Logo } from '@/shared/components/ui';
import { elapsedSeconds, formatDate, formatDateTime } from '@/shared/datetime';
import { formatPEN, multiplyMoney } from '@/shared/money';
import { pickQuantity } from '../pickQuantity';

interface SaleTicketProps {
  ticket: SaleTicketData;
  branchName: string | null;
  onNewSale: () => void;
  onClose: () => void;
}

const SEPARATOR = 'border-t border-dashed border-border-strong';

// The batches only need their quantities when the line was split among several.
function batchLines(item: SaleTicketData['items'][number]): string[] {
  const isSplit = item.picks.length > 1;
  return item.picks.map(({ batch, quantity }) => {
    const name = `Lote ${batch.batchNumber}, vence ${formatDate(batch.expiryDate)}`;
    return isSplit ? `${name}: ${pickQuantity(quantity, item)}` : name;
  });
}

// Laid out as a paper voucher. Only the voucher scrolls: the total and the buttons stay
// in sight however long the sale was.
export function SaleTicket({ ticket, branchName, onNewSale, onClose }: SaleTicketProps) {
  return (
    <div className="flex flex-col gap-4">
      <article
        aria-label="Comprobante de la venta"
        className="flex max-h-[62vh] flex-col gap-3 overflow-y-auto rounded-lg border border-border-strong bg-field px-4 pt-4 text-sm text-text"
      >
        <header className="flex flex-col items-center gap-0.5 text-center">
          <Logo size={28} />
          <p className="text-base font-semibold">{BRANDING.name}</p>
          {branchName && <p className="text-text-2">{branchName}</p>}
        </header>

        <dl className={`grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 pt-3 ${SEPARATOR}`}>
          <dt className="text-text-2">Venta</dt>
          <dd className="text-right font-medium tabular-nums">{saleReference(ticket.saleUuid)}</dd>
          <dt className="text-text-2">Fecha</dt>
          <dd className="text-right tabular-nums">{formatDateTime(ticket.finishedAt)}</dd>
          <dt className="text-text-2">Atendió</dt>
          <dd className="text-right">{ticket.cashierName}</dd>
        </dl>

        <div className={`pt-3 ${SEPARATOR}`}>
          <div aria-hidden="true" className="flex justify-between text-xs font-medium text-text-2">
            <span>Producto</span>
            <span>Importe</span>
          </div>
          <ul aria-label="Productos" className="mt-2 flex flex-col gap-2.5">
            {ticket.items.map((item) => (
              <li key={cartLineKey(item)}>
                <div className="flex justify-between gap-3 font-medium">
                  <span className="min-w-0">{item.productName}</span>
                  <span className="flex-none tabular-nums">
                    {formatPEN(multiplyMoney(item.unitPrice, item.quantity))}
                  </span>
                </div>
                {item.packaging && <p className="text-text-2">{item.packaging.label}</p>}
                <p className="tabular-nums text-text-2">
                  {item.quantity} × {formatPEN(item.unitPrice)}
                </p>
                {batchLines(item).map((line) => (
                  <p key={line} className="text-xs text-text-3">
                    {line}
                  </p>
                ))}
              </li>
            ))}
          </ul>
        </div>

        {/* Stays in sight while a long list of products scrolls behind it. */}
        <dl
          className={`sticky bottom-0 grid grid-cols-[auto_1fr] items-baseline gap-x-4 gap-y-1 bg-field py-3 ${SEPARATOR}`}
        >
          <dt className="text-base font-semibold">Total</dt>
          <dd className="text-right text-xl font-semibold tabular-nums">{formatPEN(ticket.total)}</dd>
          {ticket.payments.map((payment) => (
            <div key={payment.methodName} className="col-span-2 flex justify-between gap-4">
              <dt className="text-text-2">{payment.methodName}</dt>
              <dd className="tabular-nums">{formatPEN(payment.amount)}</dd>
            </div>
          ))}
        </dl>

        <footer className="-mt-3 pb-4 text-center text-xs text-text-3">
          <p>Registrada en {elapsedSeconds(ticket.startedAt, ticket.finishedAt)} s</p>
          <p>Control interno. No reemplaza a la boleta ni a la factura.</p>
        </footer>
      </article>

      <div className="flex gap-2">
        <Button type="button" variant="secondary" fullWidth onClick={onClose}>
          Cerrar
        </Button>
        <Button type="button" fullWidth onClick={onNewSale}>
          Nueva venta
        </Button>
      </div>
    </div>
  );
}
