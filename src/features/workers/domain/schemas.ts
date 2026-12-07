import { z } from 'zod';
import { ROLES } from '@/shared/constants';

// Same minimum the workers function enforces (supabase/functions/workers).
export const MIN_PASSWORD_LENGTH = 8;

const passwordField = z
  .string()
  .min(MIN_PASSWORD_LENGTH, `La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres`);

export const workerSchema = z.object({
  fullName: z.string().trim().min(1, 'El nombre es obligatorio'),
  role: z.enum([ROLES.Admin, ROLES.Seller]),
  branchUuids: z.array(z.string()).min(1, 'Asigna al menos una sede'),
});
export type WorkerValues = z.infer<typeof workerSchema>;

export const newWorkerSchema = workerSchema.extend({
  email: z.string().trim().min(1, 'El correo es obligatorio').pipe(z.email('Correo electrónico inválido')),
  password: passwordField,
});
export type NewWorkerValues = z.infer<typeof newWorkerSchema>;

export const passwordSchema = z.object({ password: passwordField });
export type PasswordValues = z.infer<typeof passwordSchema>;
