import type { SaleTicketData } from '@/features/sales/hooks';
import { Button, Text } from '@/shared/components/ui';
import { elapsedSeconds, formatDateTime } from '@/shared/datetime';
import { formatPEN, multiplyMoney } from '@/shared/money';

interface SaleTicketProps {
  ticket: SaleTicketData;
  onNewSale: () => void;
}

// Embedded inside NewSaleModal's panel as the post-confirm state — no outer
// page/card chrome of its own, the Modal already supplies that.
export function SaleTicket({ ticket, onNewSale }: SaleTicketProps) {
  const durationSeconds = elapsedSeconds(ticket.startedAt, ticket.finishedAt);

  return (
    <div className="flex flex-col gap-4">
      <Text as="h2" variant="subheading">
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
