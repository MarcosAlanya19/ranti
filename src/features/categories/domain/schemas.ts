import { z } from 'zod';

export const categorySchema = z.object({
  // Same LENGTH-only hole as products.code (schemas.ts): .min(1) alone lets
  // a whitespace-only name through.
  name: z.string().trim().min(1, 'El nombre es obligatorio'),
  description: z.string().optional(),
});
export type CategoryFormValues = z.infer<typeof categorySchema>;
