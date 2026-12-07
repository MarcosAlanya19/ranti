import { z } from 'zod';
import { PRODUCT_TYPES } from '@/shared/constants';
import { BASE_UNITS } from '@/shared/units';
import { PRODUCT_STATUS } from './productStatus';

// Plain z.number(), no z.coerce/.optional().default() — same zodResolver
// Input/Output constraint documented in DESIGN_NOTES.md for inventory/domain/schemas.ts.
const unitPriceField = z
  .number({ error: 'El precio debe ser un número' })
  .min(0, 'El precio no puede ser negativo');

export const productSchema = z.object({
  // .trim() before .min(): products.code is UNIQUE in Postgres, so a code of
  // pure whitespace would otherwise parse successfully (min(1) measures raw
  // length, not content) and occupy a real catalogue slot nobody else can use.
  code: z.string().trim().min(1, 'El código es obligatorio'),
  name: z.string().trim().min(1, 'El nombre es obligatorio'),
  description: z.string(),
  unitPrice: unitPriceField,
  categoryUuid: z.string(),
  status: z.enum([PRODUCT_STATUS.Active, PRODUCT_STATUS.Inactive]),
  baseUnit: z.enum([
    BASE_UNITS.Unidad,
    BASE_UNITS.Gram,
    BASE_UNITS.Kilogram,
    BASE_UNITS.Milliliter,
    BASE_UNITS.Liter,
  ]),
  productType: z.enum([PRODUCT_TYPES.Good, PRODUCT_TYPES.Service]),
  // Code from the sale_advisories catalog; '' means none.
  saleAdvisory: z.string(),
  brandUuid: z.string(),
  // Text, not a number: an empty field means "use the shared default", which a number
  // input would turn into NaN.
  minStock: z.string().trim().regex(/^\d{0,6}$/, 'Escribe un número entero, o déjalo vacío'),
});
export type ProductFormValues = z.infer<typeof productSchema>;
