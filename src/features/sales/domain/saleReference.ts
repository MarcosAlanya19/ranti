// Sales are client-generated offline — there is no sequential sale number, so
// the history table shows a short prefix of the UUID instead (PROJECT_SPEC.md
// section 2, principle 2: client-generated UUIDs for everything born offline).
export function saleReference(saleUuid: string): string {
  return `V-${saleUuid.slice(0, 8).toUpperCase()}`;
}
