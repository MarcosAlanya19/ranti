import { z } from 'zod';

export const brandSchema = z.object({
  name: z.string().trim().min(1, 'El nombre es obligatorio'),
});
export type BrandFormValues = z.infer<typeof brandSchema>;

// Mirrors the unique index in 021_brands_client_writes.sql. Local SQLite does not
// enforce it, and a 23505 on upload is treated as success, so a duplicate must be
// caught before writing or it would exist on this device only.
export function isBrandNameTaken(
  brands: { uuid: string; name: string }[],
  name: string,
  exceptUuid?: string,
): boolean {
  const normalized = name.trim().toLowerCase();
  return brands.some((brand) => brand.uuid !== exceptUuid && brand.name.trim().toLowerCase() === normalized);
}
