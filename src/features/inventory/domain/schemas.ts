import { z } from 'zod';
import { compareIsoDates, startOfTodayIso } from '@/shared/datetime';

const productUuidField = z.string().min(1, 'Selecciona un producto');
const batchUuidField = z.string().min(1, 'Selecciona un lote');

// See DESIGN_NOTES.md for why these are plain z.number()/required fields, not
// z.coerce/.optional().default() — it's a zodResolver typing constraint.
const quantityField = z
  .number({ error: 'La cantidad debe ser un número' })
  .int('La cantidad debe ser un número entero');

const purchaseEntryShape = z.object({
  batchMode: z.enum(['new', 'existing']),
  productUuid: productUuidField,
  batchUuid: z.string(),
  // '' means by base unit. quantity and unitCost below count THIS presentation.
  packagingUuid: z.string(),
  batchNumber: z.string(),
  expiryDate: z.string(),
  unitCost: z.number({ error: 'El costo unitario debe ser un número' }),
  quantity: quantityField.positive('La cantidad debe ser mayor a 0'),
});

export const purchaseEntrySchema = purchaseEntryShape.superRefine((values, ctx) => {
  if (values.unitCost < 0) {
    ctx.addIssue({ code: 'custom', path: ['unitCost'], message: 'El costo unitario no puede ser negativo' });
  }
  if (values.batchMode === 'existing') {
    if (!values.batchUuid) {
      ctx.addIssue({ code: 'custom', path: ['batchUuid'], message: 'Selecciona un lote' });
    }
    return;
  }
  if (!values.batchNumber.trim()) {
    ctx.addIssue({ code: 'custom', path: ['batchNumber'], message: 'El número de lote es obligatorio' });
  }
  if (!values.expiryDate) {
    ctx.addIssue({ code: 'custom', path: ['expiryDate'], message: 'La fecha de vencimiento es obligatoria' });
  } else if (compareIsoDates(values.expiryDate, startOfTodayIso().slice(0, 10)) <= 0) {
    ctx.addIssue({ code: 'custom', path: ['expiryDate'], message: 'La fecha de vencimiento debe ser futura' });
  }
});
export type PurchaseEntryFormValues = z.infer<typeof purchaseEntryShape>;

export const adjustmentSchema = z.object({
  productUuid: productUuidField,
  batchUuid: batchUuidField,
  quantity: quantityField.refine((value) => value !== 0, 'La cantidad no puede ser cero'),
});
export type AdjustmentFormValues = z.infer<typeof adjustmentSchema>;

export const shrinkageSchema = z.object({
  productUuid: productUuidField,
  batchUuid: batchUuidField,
  quantity: quantityField.positive('La cantidad debe ser mayor a 0'),
});
export type ShrinkageFormValues = z.infer<typeof shrinkageSchema>;

export const physicalCountLineSchema = z.object({
  batchUuid: z.string().min(1),
  countedStock: z.coerce
    .number({ error: 'La cantidad contada debe ser un número' })
    .int('La cantidad contada debe ser un número entero')
    .min(0, 'La cantidad contada no puede ser negativa'),
});
export type PhysicalCountLineFormValues = z.infer<typeof physicalCountLineSchema>;
