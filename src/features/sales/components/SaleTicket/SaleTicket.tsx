import { cartLineKey } from '@/features/sales/domain';
import type { SaleTicketData } from '@/features/sales/hooks';
import { Button, Text } from '@/shared/components/ui';
import { elapsedSeconds, formatDateTime } from '@/shared/datetime';
import { formatPEN, multiplyMoney } from '@/shared/money';

interface SaleTicketProps {
  ticket: SaleTicketData;
  onNewSale: () => void;
}

export function SaleTicket({ ticket, onNewSale }: SaleTicketProps) {
  const durationSeconds = elapsedSeconds(ticket.startedAt, ticket.finishedAt);

  return (
    <div className="flex flex-col gap-4">
      <Text as="h2" variant="subheading">
        Venta registrada
      </Text>
      <ul className="space-y-1">
        {ticket.items.map((item) => (
          <li key={cartLineKey(item)} className="flex justify-between gap-3">
            <Text as="span" variant="body">
              {item.packaging ? `${item.productName} (${item.packaging.label})` : item.productName} x{item.quantity}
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
        {ticket.payments.map((payment) => (
          <Text key={payment.methodName} as="p" variant="body">
            {payment.methodName}: {formatPEN(payment.amount)}
          </Text>
        ))}
        <Text as="p" variant="label" className="text-text-2">
          Registrada en {durationSeconds} s — {formatDateTime(ticket.finishedAt)}
        </Text>
      </div>
      <Button onClick={onNewSale} fullWidth>
        Nueva venta
      </Button>
    </div>
  );
}
