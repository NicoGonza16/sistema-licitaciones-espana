# Prompt 05 · Ingesta y feed del día

> **Cuándo:** con el conector (03) y el contrato (02).
> **Resultado:**
> - **A. Feed del día:** licitaciones nuevas cada pocas horas, leyendo solo la distribución oficial.
> - **B. Ingesta en PostgreSQL:** sin duplicados, con historial de versiones y vigilancia de cada fuente.
>
> **En este repositorio:**
> - A está hecho en `src/fuentes/feed-dia.ts`, probado en `pruebas/aplicacion/servidor.test.ts`;
> - B está pendiente (`src/ingesta/`). Hoy los datos se guardan en `datos/<fuente>/licitaciones-<fecha>.json`.

---

## Contexto

- **Histórico:** los ZIP mensuales, descargados a mano.
- **Día a día:** el feed ATOM de cada sindicación, cuya URL publica datos.gob.es como distribución del dataset.

Reglas de la PLACSP (ver `CLAUDE.md`):
- su robots.txt dice `Disallow: /`;
- solo se usan las URL de datos abiertos;
- una petición por feed;
- no se siguen los enlaces `next` hasta que Hacienda lo autorice.

El feed trae cambios de licitaciones de cualquier antigüedad, como adjudicaciones o correcciones: no todo lo que llega es nuevo.

## Tarea A · Feed del día (`src/fuentes/feed-dia.ts`)

1. `SINDICACIONES`: fuente, nombre, id del dataset en datos.gob.es y conector de cada una (643 y 1044).
2. `urlDelFeed(dataset)`:
   - `GET https://datos.gob.es/apidata/catalog/dataset/<id>` con `Accept: application/json`;
   - elige la distribución con `format.value === 'application/atom+xml'`;
   - **rechaza** la URL si su host no está en una lista cerrada (`contrataciondelsectorpublico.gob.es`, `contrataciondelestado.es`). Así un catálogo alterado no nos lleva a otra web.
3. `buscarNuevas({ raiz, pedir, dormir, ahora })`:
   - **Como mucho una consulta cada 15 minutos.** Si la última fue antes, devuelve el resultado guardado con `deCache: true`.
   - Una petición al catálogo y una al feed por sindicación, de una en una, con 2 s de pausa y el User-Agent del sistema.
   - Guarda el feed tal cual en `datos/feeds/<fuente>/<sello ISO>.atom`, como evidencia y para poder reprocesarlo.
   - Un error en una fuente se anota en su fila y no impide leer la otra.
   - Guarda el resultado en `datos/feeds/ultima-busqueda.json`.
4. `incorporarFeed(...)`, sin red:
   - de cada `id` se queda con la versión de `actualizada` más reciente;
   - **ventana de `DIAS_VENTANA = 10` días** por `primeraPublicacion`, calculada en `Europe/Madrid`. Lo anterior (o sin fecha) cuenta como `antiguas` y no se guarda;
   - fusiona en `datos/<fuente>/licitaciones-<fecha>.json`: añade las nuevas y sustituye solo si la versión es más reciente. Volver a pasar el mismo feed no cambia nada;
   - cuenta `nuevas`, `actualizadas` y `antiguas` por fuente.
5. `resumenPorFecha`: total, informática (reglas del 06) e informática por debajo de 70.000 € por jornada. `jornadasDisponibles(raiz)` lista las fechas con datos, de la más reciente a la más antigua.
6. Todas las dependencias externas se inyectan (`pedir`, `dormir`, `ahora`), para probar sin red ni reloj real.

## Tarea B · Ingesta en PostgreSQL (`src/ingesta/`)

1. `ingerir(conector, rutas, db)`:
   - abre una fila en `ejecuciones` (`en_curso`) y la cierra con `ok` o `error`, más `entradas_leidas`, `nuevas`, `actualizadas` y, en `detalle`, las inválidas agrupadas por motivo;
   - procesa por lotes de unos cientos de entradas, cada lote en una transacción.
2. Cada versión (`licitacion`):
   - `insert into licitacion_versiones ... on conflict (licitacion_id, actualizada) do nothing`, con el `bruto`;
   - upsert en `licitaciones` por `(fuente, id_origen)` **solo si `excluded.actualizada > licitaciones.actualizada`**. Así el orden de llegada no importa;
   - las columnas sueltas se proyectan desde el objeto validado. `plazo_presentacion` se calcula como instante a partir de fecha, hora y zona IANA; nunca se guarda la hora "tal cual" como si fuera UTC.
3. `retirada`: `retirada = true` solo si `when >= actualizada` de la versión vigente.
4. **Idempotencia:** ingerir dos veces los mismos archivos deja las tablas igual. Hay una prueba que lo comprueba.
5. **Carga inicial y conciliación:**
   - carga inicial: cargar los ZIP mensuales;
   - conciliación: cada mes, comparar el ZIP con lo que entró por el feed diario y listar lo que el feed no trajo.
6. **Vigilancia de fuentes:** consulta o vista que marque alerta si una fuente:
   - no tiene ejecución `ok` en 24 h;
   - devuelve 0 entradas;
   - cae más de un 50 % frente a la media de los 7 días anteriores;
   - sube mucho su tasa de inválidas, porque eso suele indicar un cambio de formato.
7. Migrar los JSON de `datos/` a la base y hacer que el panel lea de ella. Sin romper el modo actual hasta que esté probado.

## Restricciones

- Las pruebas usan feeds de `pruebas/fixtures/` y PGlite en memoria. Nunca la red.
- Prohibido seguir `next`, consultar más de una vez cada 15 minutos o pedir fichas o pliegos de la PLACSP desde aquí.
- Los cambios de esquema SQL los hace la sesión principal, con una migración nueva.

## Criterios de aceptación

**A (ya cubiertos por `pruebas/aplicacion/servidor.test.ts`):**
- exactamente 2 consultas al catálogo y 2 feeds por búsqueda;
- la segunda búsqueda antes de 15 minutos sale de caché y no pide nada;
- el anuncio previo sin fecha de publicación cuenta como "antigua";
- las de agregadas se guardan en la jornada de su fecha.

**B:**
- ingerir el mismo feed dos veces da 0 nuevas y 0 actualizadas la segunda vez;
- versiones desordenadas acaban con la más reciente como vigente;
- una retirada anterior a la versión vigente no la marca como retirada;
- cargar noviembre de 2026 deja tantas licitaciones vigentes no retiradas como "únicas" da el recuento del prompt 03 (37.953 y 14.866). Si no, se explica la diferencia.

`npm run check` en verde.

## Entrega

- Diagrama de secuencia de una búsqueda: catálogo → feed → disco → jornadas.
- Consultas SQL de vigilancia.
- Tiempo de carga del mes.
- Plan de migración de `datos/*.json` a la base.
