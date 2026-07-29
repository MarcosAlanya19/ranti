// Single source of truth for product branding. Imported both from app code
// (src/**) and from vite.config.ts (Node, at build time) — this module MUST
// stay dependency-free and browser-API-free (no React, no `window`/`document`).
export const BRANDING = {
  name: 'Ranti',
  shortName: 'Ranti',
  description: 'Gestión de inventario y ventas para tu negocio',
  themeColor: '#1a1a1a',
  backgroundColor: '#fafafa',
} as const;
