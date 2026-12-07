import { z } from 'zod';

export const profileNameSchema = z.object({
  // Same LENGTH-only hole as products.code (schemas.ts): .trim() before the
  // .min() checks so whitespace-only input can't pass as a real name.
  fullName: z
    .string()
    .trim()
    .min(1, 'El nombre es obligatorio')
    .min(3, 'El nombre debe tener al menos 3 caracteres')
    .max(80, 'El nombre no puede superar los 80 caracteres'),
});
export type ProfileNameFormValues = z.infer<typeof profileNameSchema>;

export const emailChangeSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'El correo es obligatorio')
    .pipe(z.email('Correo electrónico inválido')),
});
export type EmailChangeFormValues = z.infer<typeof emailChangeSchema>;

export const passwordChangeSchema = z
  .object({
    password: z.string().min(6, 'La contraseña debe tener al menos 6 caracteres'),
    confirmPassword: z.string().min(1, 'Confirmá la contraseña'),
  })
  .refine((values) => values.password === values.confirmPassword, {
    message: 'Las contraseñas no coinciden',
    path: ['confirmPassword'],
  });
export type PasswordChangeFormValues = z.infer<typeof passwordChangeSchema>;
