import { z } from 'zod';

export const branchSchema = z.object({
  name: z.string().trim().min(1, 'El nombre es obligatorio'),
  address: z.string(),
});
export type BranchValues = z.infer<typeof branchSchema>;
