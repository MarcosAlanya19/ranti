import { PlusIcon, TrashIcon } from '@/app/icons';
import type { useSale } from '@/features/sales/hooks';
import { Input } from '@/shared/components/Input';
import { Select } from '@/shared/components/Select';
import { Button, IconButton, Text } from '@/shared/components/ui';
import { formatPEN } from '@/shared/money';

type PaymentState = Pick<
  ReturnType<typeof useSale>,
  | 'paymentMethods'
  | 'paymentMethod'
  | 'setPaymentMethod'
  | 'paymentSplits'
  | 'addPaymentSplit'
  | 'updatePaymentSplit'
  | 'removePaymentSplit'
  | 'paymentRemainder'
  | 'paymentError'
>;

interface PaymentPickerProps {
  sale: PaymentState;
}

// One tap for the common case: cash starts selected and dividing the payment stays
// behind a button, so an ordinary sale keeps its registration time (OE.3).
export function PaymentPicker({ sale }: PaymentPickerProps) {
  const usedInSplits = new Set(sale.paymentSplits.map((split) => split.method));
  const available = sale.paymentMethods.filter(
    (method) => method.code !== sale.paymentMethod && !usedInSplits.has(method.code),
  );
  const nextMethod = available.at(0);
  const isDivided = sale.paymentSplits.length > 0;
  const nameOf = (code: string) => sale.paymentMethods.find((method) => method.code === code)?.name ?? code;

  return (
    <div className="flex flex-none flex-col gap-2">
      <Text as="span" variant="label" className="font-normal text-text-2">
        Método de pago
      </Text>
      <div role="group" aria-label="Método de pago" className="flex flex-wrap gap-1.5">
        {sale.paymentMethods.map((method) => {
          const isSelected = method.code === sale.paymentMethod;
          return (
            <Button
              key={method.code}
              type="button"
              size="sm"
              variant={isSelected ? 'primary' : 'secondary'}
              aria-pressed={isSelected}
              disabled={usedInSplits.has(method.code)}
              onClick={() => sale.setPaymentMethod(method.code)}
            >
              {method.name}
            </Button>
          );
        })}
      </div>

      {sale.paymentSplits.map((split) => {
        const name = nameOf(split.method);
        return (
          <div key={split.id} className="flex items-center gap-2">
            <Select
              aria-label="Otro método de pago"
              className="min-w-0 flex-1"
              value={split.method}
              onChange={(event) => sale.updatePaymentSplit(split.id, { method: event.target.value })}
              options={[{ code: split.method, name }, ...available].map((method) => ({
                value: method.code,
                label: method.name,
              }))}
            />
            <div className="w-28 flex-none">
              <Input
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                placeholder="S/ 0.00"
                aria-label={`Monto en ${name}`}
                value={split.amount}
                onChange={(event) => sale.updatePaymentSplit(split.id, { amount: event.target.value })}
              />
            </div>
            <IconButton
              Icon={TrashIcon}
              variant="danger"
              label={`Quitar el pago en ${name}`}
              onClick={() => sale.removePaymentSplit(split.id)}
            />
          </div>
        );
      })}

      {isDivided && sale.paymentRemainder !== null && (
        <Text as="p" variant="label" className="font-normal tabular-nums text-text-2">
          Resto en {nameOf(sale.paymentMethod)}: {formatPEN(sale.paymentRemainder)}
        </Text>
      )}
      {isDivided && sale.paymentError && (
        <Text variant="error" role="alert">
          {sale.paymentError}
        </Text>
      )}

      {nextMethod && (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="self-start"
          onClick={() => sale.addPaymentSplit(nextMethod.code)}
        >
          <PlusIcon size={14} />
          {isDivided ? 'Agregar otro método' : 'Dividir pago'}
        </Button>
      )}
    </div>
  );
}
