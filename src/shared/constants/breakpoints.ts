export const BREAKPOINTS = {
  SM: 640,
  MD: 768,
  LG: 1024,
} as const;

export function minWidth(px: number): string {
  return `(min-width: ${px}px)`;
}

export function maxWidth(px: number): string {
  return `(max-width: ${px}px)`;
}
