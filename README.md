# Ranti

Ranti ("intercambio" en quechua: rantiy, comprar; rantikuy, vender) es una PWA
de gestión de inventario y ventas offline-first para pequeños negocios. Guarda
los datos localmente en SQLite (vía PowerSync) y sincroniza automáticamente con
Supabase (Postgres) al recuperar conexión, permitiendo vender, registrar
entradas de inventario y ver alertas de vencimiento incluso sin internet.

Este repositorio es también el artefacto central de una tesis de pregrado: el
caso de estudio es una microempresa farmacéutica con dos sedes en Huanta,
Ayacucho, cuyos requisitos (offline-first, costo cero, indicadores de tesis)
moldearon el diseño del sistema — ver `docs/PROJECT_SPEC.md` para el detalle
completo de ese caso de estudio.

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

## Modo offline

El sistema está diseñado para operar 100% sin conexión en las sedes, donde el
internet es limitado e intermitente (PROJECT_SPEC.md, secciones 1 y 11).

**Funciona sin conexión** (una vez que hubo login previo y ya sincronizó datos
al menos una vez):

- Vender (punto de venta, carrito, confirmación, ticket).
- Registrar entradas de inventario, ajustes y mermas.
- Ver stock actual (calculado del kardex local) y el kardex por producto.
- Ver alertas de vencimiento ya sincronizadas y marcarlas como atendidas.
- Conteo físico y cálculo de precisión de inventario.

**Necesita conexión:**

- El primer inicio de sesión (login vía Supabase Auth).
- El dashboard administrativo (consulta directamente las vistas de Supabase).

**Cómo se reanuda la sincronización:** la app reconecta automáticamente al
recuperar conexión — no hace falta recargar la página ni repetir ninguna
acción. Mientras está offline, las ventas, entradas y ajustes quedan en una
cola local (SQLite vía PowerSync) con UUIDs generados en el cliente, que se
suben solas y de forma idempotente en cuanto vuelve la señal. El indicador de
estado de sincronización en la barra superior (`src/app/SyncStatus.tsx`)
muestra en todo momento si la app está sincronizada, sincronizando, o
trabajando localmente sin conexión.

## Puesta en producción (pasos manuales)

Estos pasos no los puede automatizar Claude Code (PROJECT_SPEC.md, sección
10): requieren crear cuentas y proyectos en paneles de terceros. Hacerlos una
sola vez, en este orden.

### a) Supabase

1. Crear un proyecto nuevo en [supabase.com](https://supabase.com) (plan
   gratuito).
2. Abrir el **SQL Editor** del proyecto y correr, **en este orden**:
   1. `supabase/migrations/001_initial_schema.sql` — tablas, vistas, RLS,
      índices y triggers.
   2. `supabase/migrations/002_expiry_alerts_generation.sql` — función
      `generate_expiry_alerts()` y su tarea programada con `pg_cron`.
3. Si el `create extension if not exists pg_cron;` de la migración 002
   falla por permisos, habilitar la extensión manualmente desde
   **Database > Extensions** en el panel de Supabase y volver a correr solo
   la línea `select cron.schedule(...)` de esa migración.
4. Crear un usuario por cada vendedor/administrador en **Authentication >
   Users**, y luego insertar su fila en `profiles` (sede y rol) con un SQL
   como este, reemplazando los valores:

   ```sql
   insert into profiles (uuid, branch_uuid, role, full_name)
   values (
     '00000000-0000-0000-0000-000000000000', -- uuid del usuario creado en Auth
     (select uuid from branches where name = 'Sede Huanta Centro'),
     'seller', -- o 'admin'
     'Nombre Apellido'
   );
   ```

### b) PowerSync Cloud

1. Crear una instancia en [powersync.com](https://www.powersync.com) (plan
   gratuito).
2. Conectarla al proyecto de Supabase creado en el paso anterior (cadena de
   conexión de Postgres, disponible en **Settings > Database** de Supabase).
3. Pegar el contenido de `sync_rules.yaml` (raíz del repo) en la sección de
   Sync Rules de la instancia de PowerSync.

### c) Variables de entorno

Copiar `.env.example` a `.env` y completar con los valores obtenidos en los
pasos (a) y (b):

- `VITE_SUPABASE_URL` — URL del proyecto (Supabase > Settings > API).
- `VITE_SUPABASE_ANON_KEY` — clave anónima (Supabase > Settings > API).
- `VITE_POWERSYNC_URL` — URL de la instancia de PowerSync Cloud.

### d) Cloudflare Pages

1. Conectar este repositorio en [Cloudflare Pages](https://pages.cloudflare.com)
   (plan gratuito).
2. Build command: `npm run build`.
3. Output directory: `dist`.
4. Cargar las mismas variables de entorno del paso (c) en la configuración
   del proyecto de Cloudflare Pages (**Settings > Environment variables**).

> **Nota sobre los íconos PWA:** `public/pwa-192x192.png` y
> `public/pwa-512x512.png` se generaron a partir de `public/icon.svg`
> (fuente vectorial versionada en el repo) con la herramienta de miniaturas
> de macOS. Si más adelante se rediseña el ícono, basta con editar
> `icon.svg` y volver a rasterizarlo (por ejemplo con
> [realfavicongenerator.net](https://realfavicongenerator.net)) antes de
> publicar.

### e) CI / Backup (GitHub Actions)

El repo incluye dos workflows en `.github/workflows/`:

- **`ci.yml`** — en cada push a `main` y en cada pull request corre
  `npm run lint`, `npm test` y `npm run build`. No requiere configuración
  adicional.
- **`backup.yml`** — todos los días a las 03:17 UTC (y también manualmente
  desde la pestaña Actions) hace un `pg_dump` de la base de Supabase, lo
  comprime y lo sube como artefacto (se conserva 14 días). Esta consulta
  además funciona como "keep-alive" del plan gratuito de Supabase, que
  pausa proyectos inactivos por más de una semana.

  Para que este workflow funcione hay que configurar un secreto en el
  repositorio:

  1. En Supabase: **Settings > Database > Connection string > Session
     pooler** — copiar esa cadena de conexión (incluye usuario y contraseña).
  2. En GitHub: **Settings > Secrets and variables > Actions > New
     repository secret**, nombre `SUPABASE_DB_URL`, valor la cadena copiada.

  Si el secreto no está configurado, el workflow falla explícitamente con
  un error claro en vez de terminar en verde sin haber hecho el backup.
