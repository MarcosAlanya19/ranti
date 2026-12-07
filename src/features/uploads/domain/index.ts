import { MOVEMENT_TYPES, TABLES } from '@/shared/constants';
import { formatPEN } from '@/shared/money';

export interface StoredOperation {
  op: string;
  type: string;
  id: string;
  data?: Record<string, unknown> | null;
}

export interface FailedUpload {
  uuid: string;
  createdAt: string;
  errorCode: string | null;
  errorMessage: string;
  operations: StoredOperation[];
}

const TABLE_LABELS: Record<string, string> = {
  [TABLES.INVENTORY_AUDITS]: 'Auditoría de inventario',
  [TABLES.PRODUCTS]: 'Producto',
  [TABLES.PRODUCT_PACKAGINGS]: 'Presentación de un producto',
  [TABLES.CATEGORIES]: 'Categoría',
  [TABLES.BRANDS]: 'Marca',
  [TABLES.BRANCH_PRODUCT_SETTINGS]: 'Precios por sede',
  [TABLES.EXPIRY_ALERTS]: 'Alerta atendida',
  [TABLES.PROFILES]: 'Datos del perfil',
};

const MOVEMENT_LABELS: Record<string, string> = {
  [MOVEMENT_TYPES.PurchaseEntry]: 'Entrada de compra',
  [MOVEMENT_TYPES.Adjustment]: 'Ajuste de inventario',
  [MOVEMENT_TYPES.Shrinkage]: 'Merma',
};

// What the person did, not which tables it touched: a sale is one sale, not seven rows.
export function describeOperations(operations: StoredOperation[]): string {
  const sale = operations.find((operation) => operation.type === TABLES.SALES);
  if (sale) return `Venta de ${formatPEN(Number(sale.data?.total_amount ?? 0))}`;

  const movement = operations.find((operation) => operation.type === TABLES.INVENTORY_MOVEMENTS);
  if (movement) return MOVEMENT_LABELS[String(movement.data?.movement_type)] ?? 'Movimiento de inventario';

  const first = operations.at(0);
  if (!first) return 'Registro';
  const name = first.data?.name;
  const label = TABLE_LABELS[first.type] ?? 'Registro';
  return typeof name === 'string' ? `${label}: ${name}` : label;
}

// Why the server refused it and, when there is one, what to do about it.
export function explainError(code: string | null): string {
  if (code === '42501') {
    return 'Sin permiso. Quizá cambió tu rol o tu sede, o lo registró otra persona en este equipo: reintenta con su cuenta.';
  }
  if (code === '23505') return 'Ya existe otro registro con el mismo código o nombre.';
  if (code === '23503') return 'Depende de algo que ya no existe en el servidor.';
  if (code === '23502') return 'Le falta un dato obligatorio.';
  if (code === 'PGRST204' || code === 'PGRST205') {
    return 'La base de datos está desactualizada: falta aplicar una migración. Aplícala y reintenta.';
  }
  if (code?.startsWith('22') || code?.startsWith('23')) return 'Tiene un valor que el servidor no acepta.';
  return 'El servidor lo rechazó.';
}
