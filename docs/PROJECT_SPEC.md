# PROJECT SPEC — Sistema de Gestión de Inventarios para Farmacia (PWA Offline-First)

> **Instrucción para Claude Code:** Este documento es la especificación completa y
> autoritativa del proyecto. Léelo entero antes de escribir código. Construye el
> proyecto en el orden indicado en la sección FASES. Ante cualquier ambigüedad,
> respeta las CONVENCIONES y las decisiones de arquitectura aquí documentadas.

---

## 1. CONTEXTO Y PROPÓSITO

Sistema web de gestión de inventarios para una microempresa farmacéutica con **2
sedes** en Huanta, Ayacucho, Perú. Es el artefacto central de una tesis de
pregrado con diseño cuasi-experimental (pretest/postest), por lo que el sistema
**debe producir por sí mismo los datos de tres indicadores**:

| Objetivo | Indicador | Cómo lo mide el sistema |
|---|---|---|
| OE.1 — Control de stock | % de precisión de inventario | Conteo físico vs. stock calculado del kardex |
| OE.2 — Reducción de vencidos | Productos vencidos por semana por sede | Vista `weekly_expired_products` + alertas FEFO |
| OE.3 — Control de ventas | Tiempo promedio de registro de venta | `started_at`/`finished_at` en cada venta |

**Restricción crítica:** internet limitado e intermitente en las sedes. El
sistema debe operar 100% offline y sincronizar automáticamente al recuperar
conexión. **Restricción de costo:** despliegue íntegramente en planes gratuitos.

---

## 2. ARQUITECTURA (DECISIONES CERRADAS — NO REABRIR)

```
PWA (React+Vite) → SQLite/WASM local → PowerSync → Supabase (Postgres+Auth+Edge Functions)
                                                  → Vercel (hosting del front)
```

> Hosting del front revisado de Cloudflare Pages a Vercel — ver `docs/DEPLOY.md`
> para el razonamiento. El resto de esta sección sigue cerrada.

- **Frontend:** React 18 + Vite + TypeScript, como **SPA/PWA** (vite-plugin-pwa
  con Workbox). NO usar Next.js ni SSR: la app debe funcionar sin servidor.
- **UI:** Tailwind CSS.
- **Datos en cliente:** SQLite vía el SDK `@powersync/web` + `@powersync/react`
  (el SDK ya incluye SQLite/WASM con persistencia; no configurar IndexedDB a mano).
- **Sync:** PowerSync Cloud (plan gratuito). Bajada por Sync Rules; subida por
  `uploadData()` hacia Supabase.
- **Backend:** Supabase (plan gratuito). Postgres + Auth + RLS. Lógica servidor
  mínima (alertas de vencimiento) en funciones Postgres/pg_cron o Edge Functions.
  **NO construir una API propia (NestJS/Express): no se necesita.**
- **Principios de datos:**
  1. El stock NUNCA se guarda ni se actualiza: se deriva del kardex append-only.
  2. UUIDs v4 generados en el cliente (`crypto.randomUUID()`) para todo lo que
     nace offline → idempotencia natural.
  3. Particionamiento por sede: cada cliente solo contiene datos de su sede.
- **Arquitectura del front:** modular por características (feature-based).
  NO hexagonal/clean architecture completa: sin puertos, adaptadores, mappers ni
  inyección de dependencias. Sí sus principios: componentes nunca tocan SQL
  (pasa por `repository.ts` de cada feature) y la lógica de negocio vive en
  funciones puras en `domain/`.

---

## 3. CONVENCIONES (OBLIGATORIAS)

- **Todo identificador de base de datos y de código en INGLÉS.**
- **La clave primaria de toda tabla se llama `uuid`** (tipo uuid), nunca `id`.
  Las foráneas son `<entity>_uuid` (ej. `branch_uuid`, `product_uuid`).
- **Excepción obligada:** el SDK cliente de PowerSync exige que la PK local se
  llame `id`; se resuelve con alias `SELECT uuid AS id` en las Sync Rules, y el
  esquema cliente TypeScript usa `id`. Postgres mantiene `uuid`.
- Timestamps `timestamptz` con sufijo `_at`. Soft delete con `deleted_at`.
- Comentarios de código en inglés. Textos de UI en español (usuarios peruanos).
- Moneda: PEN, 2 decimales.
- Tests unitarios con Vitest para todo `domain/`.
- PROHIBIDO usar localStorage/sessionStorage para datos de negocio.

---

## 4. ESQUEMA DE BASE DE DATOS (SUPABASE / POSTGRES)

Ejecutar como migración inicial (`supabase/migrations/001_initial_schema.sql`).
Incluye tablas, vistas, funciones RLS, políticas, índices y triggers:

```sql
-- TABLES ------------------------------------------------------

create table branches (
  uuid        uuid primary key default gen_random_uuid(),
  name        text not null,
  address     text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz
);

create table profiles (
  uuid        uuid primary key references auth.users (id) on delete cascade,
  branch_uuid uuid not null references branches (uuid),
  role        text not null check (role in ('admin', 'seller')),
  full_name   text not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table products (
  uuid        uuid primary key default gen_random_uuid(),
  code        text not null unique,
  name        text not null,
  description text,
  unit_price  numeric(10,2) not null check (unit_price >= 0),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz
);

create table batches (
  uuid          uuid primary key default gen_random_uuid(),
  product_uuid  uuid not null references products (uuid),
  branch_uuid   uuid not null references branches (uuid),
  batch_number  text not null,
  expiry_date   date not null,
  unit_cost     numeric(10,2) not null check (unit_cost >= 0),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz,
  unique (product_uuid, branch_uuid, batch_number)
);

-- Append-only kardex. Stock is DERIVED, never stored.
-- PK generated CLIENT-SIDE (offline) -> natural idempotency key.
create table inventory_movements (
  uuid           uuid primary key,
  batch_uuid     uuid not null references batches (uuid),
  branch_uuid    uuid not null references branches (uuid),
  movement_type  text not null check (movement_type in
                   ('purchase_entry', 'sale', 'adjustment', 'shrinkage')),
  quantity       integer not null check (quantity <> 0),  -- signed
  user_uuid      uuid not null references profiles (uuid),
  reference_uuid uuid,
  created_at     timestamptz not null default now()
);

create table sales (
  uuid         uuid primary key,          -- client-generated
  branch_uuid  uuid not null references branches (uuid),
  user_uuid    uuid not null references profiles (uuid),
  started_at   timestamptz not null,      -- OE.3 indicator
  finished_at  timestamptz not null,      -- OE.3 indicator
  total_amount numeric(10,2) not null check (total_amount >= 0),
  created_at   timestamptz not null default now(),
  check (finished_at >= started_at)
);

-- branch_uuid denormalized on purpose: PowerSync data queries
-- cannot JOIN, and it simplifies RLS.
create table sale_items (
  uuid        uuid primary key,           -- client-generated
  sale_uuid   uuid not null references sales (uuid) on delete cascade,
  batch_uuid  uuid not null references batches (uuid),
  branch_uuid uuid not null references branches (uuid),
  quantity    integer not null check (quantity > 0),
  unit_price  numeric(10,2) not null check (unit_price >= 0)
);

create table expiry_alerts (
  uuid           uuid primary key default gen_random_uuid(),
  batch_uuid     uuid not null references batches (uuid),
  branch_uuid    uuid not null references branches (uuid),
  days_remaining integer not null,
  acknowledged   boolean not null default false,
  generated_at   timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- VIEWS (thesis indicators) -----------------------------------

create view current_stock as
select
  b.branch_uuid, b.product_uuid, b.uuid as batch_uuid,
  b.batch_number, b.expiry_date,
  coalesce(sum(m.quantity), 0) as stock
from batches b
left join inventory_movements m on m.batch_uuid = b.uuid
where b.deleted_at is null
group by b.branch_uuid, b.product_uuid, b.uuid, b.batch_number, b.expiry_date;

create view weekly_expired_products as
select branch_uuid,
       date_trunc('week', expiry_date)::date as week_start,
       count(*) as expired_batches
from batches
where expiry_date < current_date and deleted_at is null
group by branch_uuid, date_trunc('week', expiry_date);

create view avg_sale_registration_time as
select branch_uuid,
       date_trunc('week', started_at)::date as week_start,
       avg(extract(epoch from (finished_at - started_at))) as avg_seconds,
       count(*) as sales_count
from sales
group by branch_uuid, date_trunc('week', started_at);

-- RLS HELPERS --------------------------------------------------

create function my_branch() returns uuid
language sql stable security definer set search_path = public as $$
  select branch_uuid from profiles where uuid = auth.uid()
$$;

create function my_role() returns text
language sql stable security definer set search_path = public as $$
  select role from profiles where uuid = auth.uid()
$$;

-- RLS ----------------------------------------------------------

alter table branches            enable row level security;
alter table profiles            enable row level security;
alter table products            enable row level security;
alter table batches             enable row level security;
alter table inventory_movements enable row level security;
alter table sales               enable row level security;
alter table sale_items          enable row level security;
alter table expiry_alerts       enable row level security;

-- Shared catalog: everyone reads, only admin writes
create policy branches_read on branches
  for select to authenticated using (true);
create policy branches_admin_write on branches
  for all to authenticated
  using (my_role() = 'admin') with check (my_role() = 'admin');

create policy products_read on products
  for select to authenticated using (true);
create policy products_admin_write on products
  for all to authenticated
  using (my_role() = 'admin') with check (my_role() = 'admin');

-- Profiles
create policy profiles_read on profiles
  for select to authenticated
  using (uuid = auth.uid() or my_role() = 'admin');
create policy profiles_admin_write on profiles
  for all to authenticated
  using (my_role() = 'admin') with check (my_role() = 'admin');

-- Branch-partitioned tables: read own branch (admin all), insert own branch
create policy batches_read on batches
  for select to authenticated
  using (branch_uuid = my_branch() or my_role() = 'admin');
create policy batches_insert on batches
  for insert to authenticated with check (branch_uuid = my_branch());
create policy batches_update on batches
  for update to authenticated
  using (branch_uuid = my_branch()) with check (branch_uuid = my_branch());

create policy sales_read on sales
  for select to authenticated
  using (branch_uuid = my_branch() or my_role() = 'admin');
create policy sales_insert on sales
  for insert to authenticated
  with check (branch_uuid = my_branch() and user_uuid = auth.uid());

create policy sale_items_read on sale_items
  for select to authenticated
  using (branch_uuid = my_branch() or my_role() = 'admin');
create policy sale_items_insert on sale_items
  for insert to authenticated with check (branch_uuid = my_branch());

create policy expiry_alerts_read on expiry_alerts
  for select to authenticated
  using (branch_uuid = my_branch() or my_role() = 'admin');
create policy expiry_alerts_ack on expiry_alerts
  for update to authenticated
  using (branch_uuid = my_branch()) with check (branch_uuid = my_branch());

-- Kardex: APPEND-ONLY. No UPDATE/DELETE policies exist on purpose:
-- with RLS enabled, operations without a policy are denied.
create policy movements_read on inventory_movements
  for select to authenticated
  using (branch_uuid = my_branch() or my_role() = 'admin');
create policy movements_insert on inventory_movements
  for insert to authenticated
  with check (branch_uuid = my_branch() and user_uuid = auth.uid());

-- INDEXES ------------------------------------------------------

create index idx_movements_branch_created on inventory_movements (branch_uuid, created_at);
create index idx_movements_batch on inventory_movements (batch_uuid);
create index idx_batches_branch_expiry on batches (branch_uuid, expiry_date);
create index idx_batches_product on batches (product_uuid);
create index idx_sales_branch_started on sales (branch_uuid, started_at);
create index idx_sale_items_sale on sale_items (sale_uuid);
create index idx_alerts_branch_ack on expiry_alerts (branch_uuid, acknowledged);

-- UPDATED_AT TRIGGER -------------------------------------------

create function touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

create trigger trg_branches_touch before update on branches
  for each row execute function touch_updated_at();
create trigger trg_profiles_touch before update on profiles
  for each row execute function touch_updated_at();
create trigger trg_products_touch before update on products
  for each row execute function touch_updated_at();
create trigger trg_batches_touch before update on batches
  for each row execute function touch_updated_at();
create trigger trg_alerts_touch before update on expiry_alerts
  for each row execute function touch_updated_at();
```

---

## 5. SYNC RULES DE POWERSYNC (`sync_rules.yaml`)

```yaml
bucket_definitions:

  # Shared catalog: every authenticated user
  global:
    data:
      - SELECT uuid AS id, name, address
        FROM branches
        WHERE deleted_at IS NULL
      - SELECT uuid AS id, code, name, description, unit_price
        FROM products
        WHERE deleted_at IS NULL

  # Each user syncs only their own profile row
  user_profile:
    parameters: SELECT request.user_id() AS profile_id
    data:
      - SELECT uuid AS id, branch_uuid, role, full_name
        FROM profiles
        WHERE uuid = bucket.profile_id

  # Branch partition: SQLite of branch 1 never contains branch 2 data
  by_branch:
    parameters: >
      SELECT branch_uuid
      FROM profiles
      WHERE uuid = request.user_id()
    data:
      - SELECT uuid AS id, product_uuid, branch_uuid, batch_number,
               expiry_date, unit_cost
        FROM batches
        WHERE branch_uuid = bucket.branch_uuid AND deleted_at IS NULL
      - SELECT uuid AS id, batch_uuid, branch_uuid, movement_type,
               quantity, user_uuid, reference_uuid, created_at
        FROM inventory_movements
        WHERE branch_uuid = bucket.branch_uuid
      - SELECT uuid AS id, branch_uuid, user_uuid, started_at,
               finished_at, total_amount
        FROM sales
        WHERE branch_uuid = bucket.branch_uuid
      - SELECT uuid AS id, sale_uuid, batch_uuid, branch_uuid,
               quantity, unit_price
        FROM sale_items
        WHERE branch_uuid = bucket.branch_uuid
      - SELECT uuid AS id, batch_uuid, branch_uuid, days_remaining,
               acknowledged, generated_at
        FROM expiry_alerts
        WHERE branch_uuid = bucket.branch_uuid
```

Notas:
- El **dashboard consolidado del admin es online-only**: consulta Supabase
  directamente (las vistas); no sincroniza todas las sedes al dispositivo.
- La subida NO pasa por Sync Rules: la maneja `uploadData()` del cliente
  escribiendo vía el cliente de Supabase (RLS es el guardián de escritura).

---

## 6. ESTRUCTURA DEL PROYECTO FRONTEND

```
src/
├── features/
│   ├── sales/                  # OE.3 — punto de venta
│   │   ├── components/         # POS, carrito, ticket
│   │   ├── hooks/              # useSale (cronómetro started/finished)
│   │   ├── domain/             # fefo.ts, cart.ts (funciones PURAS)
│   │   ├── __tests__/          # tests Vitest del dominio
│   │   └── repository.ts       # único acceso a SQLite de la feature
│   ├── inventory/              # OE.1 — kardex, entradas, ajustes, conteo físico
│   │   ├── components/
│   │   ├── domain/             # buildMovement(), stockAccuracy()
│   │   ├── __tests__/
│   │   └── repository.ts
│   ├── alerts/                 # OE.2 — bandeja de alertas de vencimiento
│   └── auth/                   # login, perfil, sede/rol
├── lib/
│   ├── powersync/              # database.ts, schema.ts, connector.ts (uploadData)
│   └── supabase/               # cliente supabase-js
├── shared/
│   └── components/             # UI genérica (botones, tablas, layout)
└── app/                        # rutas, providers, shell PWA
```

Regla de dependencias: `components → hooks → domain + repository → lib`.
Nunca al revés. `domain/` no importa nada de React ni de `lib/`.

---

## 7. PATRÓN DE REFERENCIA — FEATURE `sales/` (REPLICAR EN LAS DEMÁS)

### 7.1 `domain/fefo.ts` — lógica pura FEFO

```typescript
export interface BatchStock {
  batchUuid: string;
  productUuid: string;
  batchNumber: string;
  expiryDate: string; // ISO 'YYYY-MM-DD'
  stock: number;
}

export interface BatchAllocation {
  batchUuid: string;
  quantity: number;
}

export class InsufficientStockError extends Error {
  constructor(
    public readonly productUuid: string,
    public readonly requested: number,
    public readonly available: number,
  ) {
    super(`Insufficient stock for product ${productUuid}: ` +
          `requested ${requested}, available ${available}`);
    this.name = 'InsufficientStockError';
  }
}

export function pickBatchesFEFO(
  batches: BatchStock[],
  quantity: number,
): BatchAllocation[] {
  if (quantity <= 0) throw new Error(`Quantity must be positive, got ${quantity}`);

  const available = batches
    .filter((b) => b.stock > 0)
    .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));

  const totalStock = available.reduce((sum, b) => sum + b.stock, 0);
  if (totalStock < quantity) {
    throw new InsufficientStockError(
      batches[0]?.productUuid ?? 'unknown', quantity, totalStock);
  }

  const allocations: BatchAllocation[] = [];
  let remaining = quantity;
  for (const batch of available) {
    if (remaining === 0) break;
    const take = Math.min(batch.stock, remaining);
    allocations.push({ batchUuid: batch.batchUuid, quantity: take });
    remaining -= take;
  }
  return allocations;
}
```

### 7.2 `repository.ts` — transacción atómica local

Puntos no negociables:
- `getAvailableBatches(productUuid, branchUuid)`: agrega stock por lote desde
  `inventory_movements` local (`GROUP BY`, `HAVING stock > 0`,
  `ORDER BY expiry_date ASC`).
- `createSale(sale, items)`: **una sola `db.writeTransaction`** que inserta
  `sales` + `sale_items` + un `inventory_movements` por item con `quantity`
  NEGATIVA, `movement_type = 'sale'` y `reference_uuid = sale_item.uuid`.
- Jamás un `UPDATE` de stock. Jamás SQL fuera de repositorios.

### 7.3 `hooks/useSale.ts` — orquestación y cronómetro OE.3

- `startSale()` fija `startedAt = new Date().toISOString()` al abrir la venta.
- `confirmSale()` fija `finishedAt`, resuelve FEFO por línea del carrito
  (una línea puede volverse varios `sale_items` si cruza lotes), y llama a
  `createSale` con UUIDs de `crypto.randomUUID()`.
- Estados: `idle | in_progress | saving | done | error`.

### 7.4 Tests

Todo `domain/` lleva tests Vitest: FEFO consume primero el lote que vence antes,
reparte entre lotes, ignora stock 0, lanza `InsufficientStockError` con el
faltante exacto, rechaza cantidades no positivas.

---

## 8. `lib/powersync/` — LO QUE FALTA POR CONSTRUIR

1. **`schema.ts`**: definición del esquema cliente con `new Schema({...})` del
   SDK, espejando EXACTAMENTE las columnas de las Sync Rules (PK = `id`).
2. **`database.ts`**: instancia de `PowerSyncDatabase` con el schema.
3. **`connector.ts`**: implementa `PowerSyncBackendConnector`:
   - `fetchCredentials()`: token de sesión de Supabase Auth.
   - `uploadData(database)`: recorre `database.getCrudBatch()`, mapea cada
     operación a inserts/updates vía supabase-js (recordar: cliente usa `id`,
     Postgres usa `uuid` → mapear `id → uuid` al subir). Los INSERT deben ser
     idempotentes (ignorar conflicto de PK duplicada: reintento tras corte).
   - El kardex y las ventas solo generan INSERTs (append-only).

---

## 9. FASES DE CONSTRUCCIÓN (EN ESTE ORDEN)

1. **Scaffolding**: Vite + React + TS + Tailwind + vite-plugin-pwa + Vitest.
   ESLint/Prettier. Estructura de carpetas de la sección 6.
2. **Migración SQL**: carpeta `supabase/migrations/` con el script de la
   sección 4 (el usuario la corre en el SQL Editor de Supabase).
3. **`lib/supabase` + `features/auth`**: login con Supabase Auth, carga del
   perfil (sede y rol), guard de rutas.
4. **`lib/powersync`**: schema cliente, database, connector (sección 8).
   Archivo `sync_rules.yaml` en el repo como referencia para configurar
   PowerSync Cloud.
5. **`features/sales`**: portar el patrón de la sección 7 completo, con tests.
   UI del POS: búsqueda de producto, carrito, confirmación, ticket simple.
6. **`features/inventory`**: entradas de compra (crear lote + movimiento
   `purchase_entry`), ajustes (`adjustment`), mermas (`shrinkage`), vista de
   kardex por producto, y **módulo de conteo físico** que calcula precisión
   (stock físico vs. calculado) — indicador OE.1.
7. **`features/alerts`**: bandeja de alertas por sede (semáforo por
   `days_remaining`: rojo ≤30, ámbar ≤60, verde ≤90), marcar `acknowledged`.
   La generación de alertas vive en el servidor (pg_cron diario) — incluir el
   SQL de esa función como migración adicional.
8. **PWA**: manifest (nombre, íconos, standalone), estrategia de cache Workbox,
   indicador de estado de conexión/sync en la UI.
9. **Dashboard admin (online-only)**: consulta las vistas de Supabase
   (`current_stock`, `weekly_expired_products`, `avg_sale_registration_time`)
   con filtro por sede y exportación CSV — es la fuente del postest de la tesis.
10. **CI**: GitHub Actions con lint + tests; workflow adicional diario de
    `pg_dump` (backup) que además funciona como keep-alive del plan gratuito
    de Supabase.

## 10. PASOS MANUALES (NO AUTOMATIZABLES POR CLAUDE CODE)

Documentar en el README para que el usuario los haga:
- Crear proyecto en Supabase, correr la migración, crear usuarios y perfiles.
- Crear instancia en PowerSync Cloud, conectarla a Supabase, pegar sync_rules.
- Variables de entorno: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`,
  `VITE_POWERSYNC_URL`.
- Conectar el repo a Vercel (build: `npm run build`, dir: `dist`) — ver `docs/DEPLOY.md`.

## 11. CRITERIOS DE ACEPTACIÓN GLOBALES

- Con el navegador en modo offline: login previo activo, vender, registrar
  entradas y ver stock/alertas funciona sin errores; al reconectar, todo
  aparece en Supabase sin duplicados.
- `npm test` en verde; dominio con cobertura de casos borde.
- Ninguna tabla local ni remota expone edición/borrado de movimientos de kardex.
- Los tres indicadores de tesis se obtienen de la app/BD sin cálculo manual.
