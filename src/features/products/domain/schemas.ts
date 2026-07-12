import { z } from 'zod';
import { PRODUCT_STATUS } from './productStatus';

// Plain z.number(), no z.coerce/.optional().default() — same zodResolver
// Input/Output constraint documented in DESIGN_NOTES.md for inventory/domain/schemas.ts.
const unitPriceField = z
  .number({ error: 'El precio debe ser un número' })
  .min(0, 'El precio no puede ser negativo');

export const productSchema = z.object({
  code: z.string().min(1, 'El código es obligatorio'),
  name: z.string().min(1, 'El nombre es obligatorio'),
  description: z.string(),
  presentation: z.string(),
  unitPrice: unitPriceField,
  categoryUuid: z.string(),
  status: z.enum([PRODUCT_STATUS.Active, PRODUCT_STATUS.Inactive]),
});
export type ProductFormValues = z.infer<typeof productSchema>;
