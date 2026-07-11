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

## Arquitectura y reglas de lint

El código de `src/` está organizado por capas, de arriba hacia abajo:

- **`app/`** — rutas, providers y shell de la PWA.
- **`features/<feature>/`** — módulos por característica (`auth`, `sales`,
  `inventory`, `alerts`), cada uno con `components/`, `hooks/`, `domain/`
  (lógica pura de negocio) y su propio `repository.ts` (único punto de acceso
  a los datos de esa feature).
- **`shared/`** — componentes, hooks y constantes genéricas, sin conocimiento
  de ninguna feature concreta.
- **`lib/`** — wrappers de los SDK externos (`powersync/`, `supabase/`), la
  capa más baja.

La regla de dependencias es `components → hooks → domain + repository → lib`,
nunca al revés:

- `domain/` es lógica pura: no puede importar React, `lib/`, ni `components/`
  u `hooks/` de su propia feature (solo `shared/constants/` está permitido).
- `components/` no puede importar `lib/` directamente — debe pasar por un
  hook o por el `repository.ts` de la feature. En general, solo
  `repository.ts` y el propio `lib/` pueden importar `lib/`.
- `shared/` no puede importar de `features/` ni de `app/`.
- `lib/` no puede importar hacia arriba (`features/`, `shared/`, `app/`).
- Una feature no puede importar los archivos internos de otra feature
  directamente; solo puede hacerlo a través del barrel público de esa
  feature (un `index.ts`).

ESLint (`eslint.config.js`, regla `import-x/no-restricted-paths`) hace cumplir
todas estas reglas automáticamente: cualquier import que las viole falla el
lint con un error, no una advertencia. Los imports internos usan siempre el
alias `@/` (por ejemplo `@/shared/constants`) en vez de rutas relativas
profundas (`../../`), lo cual también está reforzado por lint
(`no-restricted-imports`).

## Variables de entorno

Copiar `.env.example` a `.env` y completar con los valores de tu proyecto de
Supabase y de tu instancia de PowerSync Cloud:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `VITE_POWERSYNC_URL`
