# Operación

Cómo instalar Ranti desde cero, respaldarlo, restaurarlo y resolver lo que suele
fallar.

## Instalar desde cero

Para un negocio nuevo, o para separar las pruebas de los datos reales.

### 1. Supabase

1. Crea un proyecto en [supabase.com](https://supabase.com).
2. En **SQL Editor**, ejecuta:

   ```sql
   create publication powersync;
   ```

3. Ejecuta **todas** las migraciones de `supabase/migrations/`, una por una y en
   orden numérico. No existe la 011. Si la 002 falla en `pg_cron`, activa esa
   extensión en **Database > Extensions** y repítela.
4. Ejecuta `supabase/maintenance/powersync_publication.sql`. Debe responder 21.
5. En **Authentication > Users**, crea la cuenta del administrador con **Auto
   Confirm User** activado.
6. Edita los cuatro valores de `supabase/manual_seed.sql` y ejecútalo.
7. En **Edge Functions > Deploy a new function > Via Editor**, crea una función
   llamada `workers` con el contenido de `supabase/functions/workers/index.ts`.
8. En **Authentication**, desactiva **Allow new users to sign up**. Necesitas ser
   dueño o administrador de la organización en Supabase.
9. Ejecuta `supabase/tests/rls_role_permissions.sql`. Todas las filas deben decir
   `OK`.

### 2. PowerSync

1. Crea una instancia en [powersync.com](https://www.powersync.com) conectada a la
   base de Supabase.
2. En la autenticación de clientes, activa Supabase Auth.
3. Pega `powersync/sync-config.yaml` en las reglas y despliega. El aviso de que
   `bucket_definitions` es un formato antiguo no impide desplegar.

### 3. Aplicación

Configura las tres variables y publica: ver [`DEPLOY.md`](DEPLOY.md). Entra con el
administrador y crea las demás sedes y trabajadores desde la app.

## Publicar un cambio

1. Aplica la migración nueva en el **SQL Editor**.
2. Si cambió `powersync/sync-config.yaml`, despliégalo.
3. Si cambió `supabase/functions/workers/index.ts`, actualiza la función.
4. Si la migración toca permisos, ejecuta `rls_role_permissions.sql`.
5. Sube a `main`. GitHub ejecuta las pruebas y Vercel publica.

Vercel publica aunque las pruebas fallen. Revisa la pestaña **Actions** después de
subir.

## Respaldos

`.github/workflows/backup.yml` hace cada noche, a las 10:17 p. m. de Perú, una copia
de la base y la guarda **cifrada** en GitHub durante 30 días.

El cifrado es obligatorio porque el repositorio es público, y cualquiera con una
cuenta de GitHub puede descargar esos archivos.

### Activarlo

Hay que ser administrador del repositorio.

1. **Settings > General > Default branch:** cambia `production` por `main`. GitHub
   solo ejecuta las tareas programadas de la rama predeterminada.
2. **Settings > Secrets and variables > Actions**, crea dos secretos:

   | Secreto | Valor |
   |---|---|
   | `BACKUP_DB_URL` | En Supabase, **Connect > Session pooler**: la cadena completa, con la contraseña |
   | `BACKUP_PASSPHRASE` | Una frase de al menos 20 caracteres, inventada para esto |

3. **Guarda la frase fuera de GitHub**, por ejemplo en un gestor de contraseñas.
   GitHub no la vuelve a mostrar, y sin ella los respaldos no se pueden abrir.
4. En **Actions > Database backup**, pulsa **Enable workflow** y luego **Run
   workflow**. Debe terminar en verde y dejar un archivo `ranti-backup-…`.
5. Haz una **restauración de prueba**. Un respaldo que nunca se restauró no es un
   respaldo.

No crees un secreto llamado `SUPABASE_DB_URL`. Lo usaba la versión anterior, que
subía la base sin cifrar.

GitHub desactiva las tareas programadas de un repositorio sin actividad. Revisa una
vez al mes que la última corrida sea reciente.

### Restaurar

En una base **nueva y vacía**, nunca encima de la que está en uso:

1. Descarga el archivo desde **Actions** y descomprime el `.zip`.
2. Ábrelo. Pedirá la frase:

   ```bash
   gpg --decrypt backup.sql.gz.gpg | gunzip > backup.sql
   ```

3. Cárgalo:

   ```bash
   psql "CADENA_DE_LA_BASE_NUEVA" -f backup.sql
   ```

   Es normal que avise de que el esquema `public` ya existe.
4. Vuelve a programar las alertas, que no viajan en el respaldo:

   ```sql
   create extension if not exists pg_cron;
   select cron.schedule('generate-expiry-alerts-daily', '0 6 * * *', $$select generate_expiry_alerts()$$);
   ```

5. Ejecuta `powersync_publication.sql` y `rls_role_permissions.sql`, despliega la
   función `workers`, y conecta PowerSync y la app a la base nueva.

El archivo `backup.sql` contiene todos los datos sin cifrar. Bórralo al terminar.

## Empezar con datos reales

Justo antes del primer uso real, o del pretest de la tesis:

1. Haz un respaldo.
2. En **cada equipo**, comprueba que la app esté sincronizada y que **Datos no
   enviados** esté vacía. Un equipo con ventas de prueba sin enviar las subiría
   después.
3. Lee `supabase/maintenance/reset_operational_data.sql`, escribe la confirmación y
   ejecútalo. Borra ventas, lotes, movimientos, auditorías y alertas. Conserva las
   sedes, los trabajadores y, si no pides lo contrario, el catálogo.
   Para empezar de cero, usa en su lugar `supabase/maintenance/reset_everything.sql`:
   borra también las sedes, el catálogo y todas las cuentas, salvo los administradores
   que escribas.
4. Deja las sedes con su nombre real. Lo normal es **cambiarles el nombre** en **Sedes**. Si
   sobra una sede de prueba, bórrala por su id con
   `supabase/maintenance/delete_branch.sql`. Nunca borres así una sede real: se pierde su
   historia.
5. Desactiva las cuentas de prueba en **Trabajadores**.
6. Pon el nombre real del negocio:

   ```sql
   update organizations set name = 'NOMBRE DEL NEGOCIO';
   ```

7. Cambia las contraseñas y claves que se hayan compartido. Al cambiar la de la base,
   actualízala también en PowerSync y en `BACKUP_DB_URL`.
8. Registra el stock inicial de cada sede como entradas de compra, con su lote,
   vencimiento y costo.

## Planes gratuitos

- **Supabase** pausa los proyectos tras cerca de una semana sin actividad. El respaldo
  diario cuenta como actividad.
- **PowerSync** desactiva las instancias gratuitas tras una semana sin uso. Basta con
  que algún equipo abra la app con internet antes de que pase la semana. El respaldo no
  sirve para esto. Si se desactiva, se reactiva desde su panel.

Con las boticas trabajando a diario, ninguno debería desactivarse.

## Problemas frecuentes

| Qué pasa | Causa probable | Qué hacer |
|---|---|---|
| Productos, ventas y stock salen vacíos en un equipo nuevo | PowerSync está desactivado | Reactivar la instancia |
| Una función nueva sale vacía y no hay errores | Faltan las reglas de PowerSync, o la tabla no está publicada | Desplegar `sync-config.yaml` y ejecutar `powersync_publication.sql` |
| Aviso rojo en la barra superior | El servidor rechazó un registro | Abrirlo: dice el motivo y permite reintentar |
| Un producto no aparece en el punto de venta | Esa sede nunca lo compró, o está inactivo | Registrar una entrada en esa sede |
| Trabajadores dice que falta desplegar la función | No existe `workers`, o tiene otro nombre | Desplegarla con ese nombre exacto |
| Un trabajador no ve nada al entrar | No tiene sede asignada | Asignársela en Trabajadores |
| La pantalla queda en blanco en desarrollo | Se actualizaron dependencias con el servidor encendido | Detenerlo y volver a ejecutar `npm run dev` |
