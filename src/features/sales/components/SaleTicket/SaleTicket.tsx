import type { SaleTicketData } from '@/features/sales/hooks';
import { Button, Text } from '@/shared/components/ui';
import { formatDateTime } from '@/shared/datetime';
import { formatPEN, multiplyMoney } from '@/shared/money';

interface SaleTicketProps {
  ticket: SaleTicketData;
  onNewSale: () => void;
}

export function SaleTicket({ ticket, onNewSale }: SaleTicketProps) {
  // Date.parse (not `new Date`) keeps this a plain millisecond diff — no Date instance needed.
  const durationSeconds = Math.round(
    (Date.parse(ticket.finishedAt) - Date.parse(ticket.startedAt)) / 1000,
  );

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
      <div className="flex w-full max-w-md flex-col gap-4 rounded-lg bg-white p-6 shadow">
        <Text as="h1" variant="heading">
          Venta registrada
        </Text>
        <ul className="space-y-1">
          {ticket.items.map((item) => (
            <li key={item.productUuid} className="flex justify-between">
              <Text as="span" variant="body">
                {item.productName} x{item.quantity}
              </Text>
              <Text as="span" variant="body">
                {formatPEN(multiplyMoney(item.unitPrice, item.quantity))}
              </Text>
            </li>
          ))}
        </ul>
        <div className="flex flex-col gap-1">
          <Text as="p" variant="subheading">
            Total: {formatPEN(ticket.total)}
          </Text>
          <Text as="p" variant="label" className="text-slate-500">
            Registrada en {durationSeconds} s — {formatDateTime(ticket.finishedAt)}
          </Text>
        </div>
        <Button onClick={onNewSale} fullWidth>
          Nueva venta
        </Button>
      </div>
    </div>
  );
}
