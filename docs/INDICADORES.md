# Indicadores de la tesis

Qué mide exactamente el sistema. El diseño es pretest/postest: **estas definiciones, y
la pantalla de venta, no deben cambiar entre una medición y la otra**. Si algo cambia,
los resultados dejan de ser comparables aunque el código sea correcto.

Definiciones vigentes desde la migración `022_thesis_indicators.sql`. Las semanas
empiezan el lunes y usan la hora de Perú.

## OE.1: Precisión de inventario

**Pregunta:** ¿lo que dice el sistema coincide con lo que hay en el estante?

**Cómo se mide:** en **Auditoría**, un administrador cuenta los lotes sin ver el stock
del sistema. Al terminar, la app los compara y guarda el resultado.

| Medida | Cálculo |
|---|---|
| Precisión por líneas | lotes sin diferencia ÷ lotes contados × 100 |
| Precisión por cantidad | (1 − suma de diferencias sin signo ÷ stock del sistema en los lotes contados) × 100, nunca menor que 0 |
| Cobertura | lotes contados ÷ lotes por contar |

**Reglas**

- Solo entra lo que se contó. Un lote que nadie contó es desconocido, no exacto.
- Escribir 0 es un conteo; dejar la casilla vacía, no.
- Confirmar que un lote agotado está vacío no suma aciertos. Encontrar unidades en un
  lote que el sistema daba por agotado sí es una diferencia.
- Una auditoría parcial representa solo a los lotes contados. Conviene reportar siempre
  la cobertura, y contar todo si se puede.
- No hay que vender mientras dura el conteo: el stock del sistema se toma al empezar.

**Dónde está:** tabla `inventory_audits`, página **Auditoría**. Las auditorías no
corrigen el stock; eso se hace en **Ajustes**.

## OE.2: Productos vencidos por semana

**Pregunta:** ¿cuánta mercadería se vence sin venderse?

**Cómo se mide:** un lote venció si le quedaba stock al terminar el día de su fecha de
vencimiento. Cuenta en la semana de esa fecha y en su sede.

| Medida | Qué cuenta |
|---|---|
| Productos vencidos | productos distintos con al menos un lote vencido |
| Lotes vencidos | lotes |
| Unidades vencidas | unidades que quedaban en esos lotes |

**Reglas**

- Un lote que se vendió completo antes de vencer no cuenta.
- Registrar la merma después no borra el vencimiento.
- Si se retira el lote como merma **antes** de su fecha, no cuenta como vencido. El
  equipo debe acordar cuándo se retira la mercadería y hacerlo igual en ambas
  mediciones.
- Las semanas sin vencidos aparecen en cero, desde el primer movimiento de la sede. Así
  el promedio semanal no se calcula solo con las semanas malas.
- La semana en curso está incompleta.

**Dónde está:** vista `weekly_expired_products`, pestaña **Vencidos por semana**.

## OE.3: Tiempo de registro de una venta

**Pregunta:** ¿cuánto tarda el vendedor en registrar una venta?

**Cómo se mide:** en cada venta, desde la primera acción hasta confirmarla.

- **Empieza** al escribir en el buscador, elegir una categoría o agregar un producto.
- **Termina** al pulsar **Confirmar venta**.

La medida semanal es el promedio simple de las ventas de cada sede.

**Reglas**

- La espera entre clientes no cuenta, aunque la pantalla de venta esté abierta.
- Cerrar la venta sin confirmarla no registra nada.
- Sí cuenta una interrupción a mitad de la venta, por ejemplo si el cliente va a buscar
  dinero. En el promedio, unas pocas ventas así pesan mucho; conviene revisar los
  valores extremos al analizar.
- El tiempo queda registrado igual sin internet, con el reloj del equipo.

**Dónde está:** columnas `started_at` y `finished_at` de `sales`; vista
`avg_sale_registration_time`, pestaña **Tiempo de venta**.

## Antes del pretest

- [ ] La persona que asesora la tesis revisó estas tres definiciones
- [ ] Se decidió si el indicador principal de OE.1 es por líneas o por cantidad, y si el
      de OE.2 es por productos, lotes o unidades
- [ ] No quedan cambios pendientes en la pantalla de venta
- [ ] Se borraron los datos de prueba: [`OPERACION.md`](OPERACION.md), "Empezar con datos
      reales"
- [ ] Los trabajadores ya saben usar el sistema, para no medir el aprendizaje
- [ ] El respaldo diario funciona

Las cifras se exportan con **Exportar CSV** en el dashboard. Las auditorías se consultan
en su página.

`supabase/seed/thesis_dataset.sql` genera datos inventados para desarrollar. **Nunca debe
ejecutarse en la base de la que saldrán los resultados.**
