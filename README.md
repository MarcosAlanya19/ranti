# Ranti

Ranti ("intercambio" en quechua: _rantiy_, comprar; _rantikuy_, vender) es una
aplicación web de inventario y punto de venta para negocios pequeños con
internet inestable. Guarda los datos en el propio equipo y los sincroniza cuando
hay conexión, así que se puede vender sin internet.

Es también el artefacto central de una tesis de pregrado: una microempresa
farmacéutica con dos sedes en Huanta, Ayacucho. Cómo mide el sistema los tres
indicadores de la tesis está en [`docs/INDICADORES.md`](docs/INDICADORES.md).

## Qué hace

- **Punto de venta:** por unidad, blíster o caja; descuenta primero el lote que
  vence antes; efectivo, Yape, Plin, tarjeta o transferencia, también divididos;
  aviso de receta médica.
- **Inventario:** lotes con vencimiento y costo, compras por presentación,
  ajustes, mermas, kardex, alertas a 90 días y conteo físico a ciegas.
- **Varias sedes:** un catálogo común; stock, precios, stock mínimo y ventas de
  cada una.
- **Administración:** productos, marcas, categorías, trabajadores con rol y sedes.
- **Dashboard:** valorizado, margen, pagos, vencidos y tiempo de venta, con
  exportación a CSV.

| Rol | Puede |
|---|---|
| Vendedor | Vender, registrar compras, ver stock y kardex de sus sedes, atender alertas |
| Administrador | Todo lo anterior, más catálogo, precios, ajustes, auditorías, trabajadores, sedes y dashboard |

Los permisos se aplican en la base de datos (RLS), no solo en las pantallas.
`supabase/tests/rls_role_permissions.sql` los comprueba.

## Cómo está hecho

| Capa | Tecnología |
|---|---|
| Aplicación | React 18, TypeScript, Vite, Tailwind; instalable (PWA) |
| Datos en el equipo | SQLite, con PowerSync |
| Servidor | Postgres y autenticación en Supabase; la función `workers` crea cuentas |
| Publicación | Vercel, en cada subida a `main` |

Las pantallas leen y escriben en la copia local. PowerSync baja los cambios del
servidor, y la app sube los suyos directamente a Supabase. **Necesitan internet**
el primer inicio de sesión, cambiar el correo o la contraseña, y las páginas
Dashboard, Trabajadores y Sedes. Todo lo demás funciona sin conexión.

Si el servidor rechaza un registro, no se pierde: queda en **Datos no enviados**,
la página que abre el aviso rojo de la barra superior.

## Desarrollo

Requiere Node.js `^20.19.0` o `>=22.12.0`.

```bash
npm install
cp .env.example .env    # y completa los tres valores
npm run dev
```

| Comando | Qué hace |
|---|---|
| `npm test` | Pruebas |
| `npm run lint` | Reglas de código y de arquitectura |
| `npm run build` | Compila para producción, con verificación de tipos |

**`npm run dev` usa la base de datos que diga el `.env`.** Si apunta a la de
producción, lo que registres llega ahí.

### Organización del código

- **`src/app/`**: rutas y estructura general.
- **`src/features/<nombre>/`**: un módulo por función, con `components/`,
  `hooks/`, `domain/` (lógica pura) y `repository.ts` (único acceso a datos).
- **`src/shared/`**: lo reutilizable, sin conocer ninguna función.
- **`src/lib/`**: PowerSync y Supabase.

La dependencia va en un solo sentido: `components → hooks → domain + repository →
lib`. ESLint lo comprueba y falla si se rompe. Los imports usan el alias `@/`.

### Al cambiar la base de datos

Una tabla o columna que usa la app tiene que estar en **todos** estos lugares. Si
falta en uno, el dato se guarda en el equipo y no llega, o no baja:

1. una migración nueva en `supabase/migrations/`;
2. `powersync/sync-config.yaml` y `sync_rules.yaml`, con el mismo contenido;
3. `src/lib/powersync/schema.ts`, y `tables.ts` si es una tabla;
4. `BOOLEAN_COLUMNS` en `src/lib/powersync/uploadMapping.ts`, si es booleana;
5. la publicación `powersync`, si es una tabla.

**El orden de publicación es siempre: migración, reglas de PowerSync y, al final,
subir a `main`.** Una app publicada antes que su migración produce registros
rechazados.

## Documentación

| Documento | Para qué |
|---|---|
| [`docs/OPERACION.md`](docs/OPERACION.md) | Instalar desde cero, respaldos, restauración, limpieza de datos y problemas frecuentes |
| [`docs/DEPLOY.md`](docs/DEPLOY.md) | Publicación en Vercel |
| [`docs/INDICADORES.md`](docs/INDICADORES.md) | Definición exacta de los indicadores de la tesis |
| [`docs/GUIA_DE_PRUEBAS.md`](docs/GUIA_DE_PRUEBAS.md) | Probar el sistema completo, paso a paso |
| [`docs/DESIGN_NOTES.md`](docs/DESIGN_NOTES.md) | Notas técnicas de decisiones puntuales |

`CATALOG_MODEL.md`, `PACKAGING_DESIGN.md` y `VARIANTS_DESIGN.md` son propuestas
previas a la construcción. Sirven para entender el porqué, no como descripción
del sistema actual: en caso de duda mandan las migraciones, cuyos comentarios
explican cada decisión.
