# Farmacia Inventario

Sistema de gestión de inventarios offline-first para una microempresa farmacéutica
con dos sedes en Huanta, Ayacucho. Es una PWA (React + Vite) que guarda los datos
localmente en SQLite (vía PowerSync) y sincroniza automáticamente con Supabase
(Postgres) al recuperar conexión, permitiendo vender, registrar entradas de
inventario y ver alertas de vencimiento incluso sin internet.

## Requisitos

- Node.js `^20.19.0` o `>=22.12.0`

## Desarrollo

```bash
npm install
npm run dev
```

## Build de producción

```bash
npm run build
npm run preview
```

## Tests

```bash
npm test
```

## Lint y formato

```bash
npm run lint
npm run format
```

## Variables de entorno

Copiar `.env.example` a `.env` y completar con los valores de tu proyecto de
Supabase y de tu instancia de PowerSync Cloud:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `VITE_POWERSYNC_URL`
