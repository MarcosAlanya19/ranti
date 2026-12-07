# Guía de pruebas

Un recorrido completo, en el orden en que se usaría de verdad. Cada parte depende de la
anterior. Toma alrededor de una hora.

**Antes de empezar:** un administrador, internet, y las migraciones, las reglas de
PowerSync y la función `workers` al día. Ten a mano dos navegadores, o uno normal y otro
en incógnito, para usar dos cuentas a la vez.

Si algo no coincide, anota el número del paso, una captura y la hora.

## A. Sedes y trabajadores

| # | Haz esto | Debe pasar |
|---|---|---|
| 1 | Entra como administrador | Ves el punto de venta y todo el menú |
| 2 | **Sedes:** crea `Sede Prueba` | Aparece en la lista, con 1 trabajador |
| 3 | Crea otra con el mismo nombre en mayúsculas | No la deja: ya existe |
| 4 | **Trabajadores:** crea un vendedor asignado solo a `Sede Prueba` | Aparece como Activo |
| 5 | Abre el menú de usuario, arriba a la derecha | `Sede Prueba` está entre tus sedes |
| 6 | En el otro navegador, entra con el vendedor | No ve Productos, Ajustes, Auditoría, Dashboard ni Administración |
| 7 | Con el vendedor, escribe `/dashboard` en la dirección | Lo regresa, sin mostrar el dashboard |

## B. Catálogo

| # | Haz esto | Debe pasar |
|---|---|---|
| 8 | **Marcas:** crea `Marca Prueba`. Intenta crear `marca prueba` | La segunda no se permite |
| 9 | **Productos:** crea `Prueba 500 mg`, código `PRB1`, S/ 0.50 por unidad, stock mínimo 30, con la marca y la advertencia de receta | Aparece como "No se maneja en esta sede" |
| 10 | Edítalo: agrega un blíster de 10 sin precio y una caja de 100 a S/ 40 | Se guardan |
| 11 | Botón **Precios por sede:** en `Sede Prueba`, S/ 0.60 por unidad | El blíster muestra 6.00 en esa sede y 5.00 en las demás |

## C. Compras

Cambia a **Sede Prueba** desde el menú de usuario.

| # | Haz esto | Debe pasar |
|---|---|---|
| 12 | **Punto de venta > Nueva venta** | `Prueba 500 mg` no está: la sede aún no lo maneja |
| 13 | **Entradas > Nueva entrada:** lote `A1`, vence en 20 días, 1 caja a S/ 25 | Anuncia 100 unidades a S/ 0.25 antes de guardar |
| 14 | Otra entrada: lote `B1`, vence en 1 año, 1 caja a S/ 30 | El historial muestra las dos |
| 15 | **Productos** | 200 unidades en esta sede |
| 16 | Intenta una entrada con fecha de vencimiento pasada, y otra repitiendo el lote `A1` | No deja ninguna. Con `A1` ofrece agregarla a ese lote |

## D. Ventas

Con el **vendedor**, en el otro navegador.

| # | Haz esto | Debe pasar |
|---|---|---|
| 17 | **Nueva venta** y espera 15 segundos sin tocar nada | El cronómetro no aparece |
| 18 | Escribe `Prueba` en el buscador | Empieza el cronómetro. Hay tres tarjetas: unidad S/ 0.60, blíster S/ 6.00 y caja S/ 40.00. Las tres dicen que se entregue primero el lote `A1` |
| 19 | Agrega primero 1 caja y después 5 unidades | Total S/ 43.00, con el aviso de receta. El carrito indica sacar la caja del lote `A1` y las 5 unidades del `B1` |
| 20 | Confirma en efectivo | El ticket muestra la caja, las unidades, el pago y el tiempo |
| 21 | Abre la venta en el historial | La caja salió del lote `A1`, que vence antes, y las 5 unidades de `B1` |
| 22 | Vende 1 blíster con Yape | Total S/ 6.00, pagado con Yape |
| 23 | Vende 2 blísteres: S/ 5 en Plin y el resto en efectivo | Calcula S/ 7.00 en efectivo |
| 24 | Intenta un pago dividido mayor que el total | No deja confirmar |
| 25 | Intenta agregar otra caja | No alcanza: quedan 65 unidades |

## E. Sin internet

| # | Haz esto | Debe pasar |
|---|---|---|
| 26 | Con el vendedor, desconecta el internet y vende 5 unidades | Se registra normal y el indicador dice que trabaja sin conexión |
| 27 | Cierra y abre el navegador, aún sin internet | La app abre y la venta sigue ahí. **Pruébalo en la versión publicada**, no en `npm run dev` |
| 28 | Reconecta | En poco tiempo dice sincronizado |
| 29 | Con el administrador, en la misma sede | Ve la venta, y el stock es 60 |

## F. Control de inventario

Con el **administrador**, en `Sede Prueba`.

| # | Haz esto | Debe pasar |
|---|---|---|
| 30 | **Ajustes:** registra una merma de 10 del lote `B1` | El stock baja a 50 |
| 31 | **Productos > Stock bajo** | `Prueba 500 mg` no aparece: 50 es más que 30 |
| 32 | En **Precios por sede**, pon stock mínimo 60 en esta sede | Ahora sí aparece, y la campana lo muestra en **Por reponer** |
| 33 | **Auditoría > Nueva auditoría > Empezar conteo** | No muestra el stock del sistema. `A1` está agotado y no sale en la lista |
| 34 | Cuenta 48 en `B1` y compara | Diferencia de −2; 0 % por líneas y 96 % por cantidad |
| 35 | Guarda | Queda "1 de 1" en la lista |
| 36 | **Kardex** del producto | Están las compras, ventas y la merma, y suman 50 |

La campana avisa al instante cuando un producto llega a su stock mínimo o se agota, y
deja de avisar al reponerlo. La primera vez que cada persona entra en el día a una sede, una
ventana muestra lo que hay por reponer y por vencer; si no hay nada, no aparece.

Para probar las alertas de vencimiento, crea una entrada de un lote que venza en 20 días. En
**Stock** sale al instante como «Pendiente», y en la campana. Al marcarla como atendida deja
de avisar hasta la siguiente etapa: 60 días, 30 días y al vencer.

## G. Reportes

En **Dashboard**, filtrando por `Sede Prueba`.

| # | Haz esto | Debe pasar |
|---|---|---|
| 37 | **Margen** | Ventas S/ 64.00, costo S/ 37.00, utilidad S/ 27.00, margen 42.2 % y mermas S/ 3.00 |
| 38 | **Pagos** | Efectivo S/ 53.00, Yape S/ 6.00 y Plin S/ 5.00, sin ventas que no cuadren |
| 39 | **Tiempo de venta** | 4 ventas, sin los segundos que esperaste en el paso 17 |
| 40 | **Exportar CSV** | El archivo abre en Excel con las tildes correctas |
| 41 | Cambia a otra sede | `Prueba 500 mg` no está en su punto de venta |

## H. Cierre

| # | Haz esto | Debe pasar |
|---|---|---|
| 42 | **Trabajadores:** desactiva al vendedor mientras tiene la app abierta | Queda Inactivo |
| 43 | Con el vendedor, haz una venta | La app la guarda en el equipo, pero el servidor la rechaza: sale el aviso rojo |
| 44 | Abre el aviso rojo | Dice "Venta de S/ …" y "Sin permiso" |
| 45 | Reactiva al vendedor y, con su cuenta, pulsa **Reintentar** | La venta se envía y el aviso desaparece |
| 46 | Desactívalo, cierra su sesión e intenta entrar | Dice que la cuenta está desactivada |

## I. En el celular

Repite los pasos 18 a 22 en un teléfono, con la app publicada. El carrito, los métodos de
pago y el botón de confirmar deben verse sin ampliar la pantalla. Prueba también a
instalarla desde el menú del navegador.

## Al terminar

Los datos de esta prueba quedan en la base. Para borrarlos antes del uso real, sigue
"Empezar con datos reales" en [`OPERACION.md`](OPERACION.md).
