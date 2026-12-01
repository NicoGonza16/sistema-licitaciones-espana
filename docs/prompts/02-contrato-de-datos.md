# Prompt 02 · Contrato de datos

> **Cuándo:** después del 00 y antes de cualquier conector o paso de IA.
> **Resultado:**
> - esquemas Zod con la única definición de los datos;
> - JSON Schema generado;
> - migraciones de PostgreSQL;
> - pruebas que mantienen todo alineado.
>
> **En este repositorio:** `src/contrato/` (v0.6.0), `db/migraciones/`, `scripts/exportar-esquemas.ts`, `pruebas/contrato.test.ts`, `pruebas/db.test.ts`.

---

Esta tarea la hace la sesión principal, no un subagente: el contrato es de todos y solo se cambia desde aquí.

## Contexto

Habrá conectores de varias fuentes (PLACSP, TED, BOE, plataformas autonómicas), tres pasos de IA, un validador, un panel y una base de datos. Para que encajen sin adaptadores, todos hablan el mismo contrato: un conjunto de esquemas Zod del que salen los tipos (`z.infer`), los JSON Schema para la salida estructurada de la API de Claude y los `check` de la base de datos.

## Tarea

1. **`src/contrato/comun.ts`**
   - `VERSION_CONTRATO` (semver).
   - Enums `FuenteDatos`, `TipoDocumento` (como viene en la fuente) y `DocumentoPliego` (parte del pliego de la que sale un dato: `PCAP`, `PPT`, `cuadro_resumen`, `anexo`, `otro`).
   - `Cita`: `{ documento, pagina: number|null, texto }`. Es la prueba de cada dato. Va dentro del esquema porque la API no permite combinar citas nativas con salida estructurada.
   - Ayudante `dato(valor, descripcion)`, que crea `{ valor: T|null, cita: Cita|null }`. Un `null` significa "no consta en el pliego".
2. **`licitacion.ts`:** `Licitacion` normalizada, con la nomenclatura de CODICE como referencia.
   - `id` estable: `${fuente}:${idOrigen}`.
   - `actualizada`: datetime con zona horaria.
   - `expediente`: puede ser null (los anuncios previos de algunas plataformas no lo traen).
   - `estado`: enum de `ContractFolderStatusCode`, más `desconocido`.
   - `organo`, con su jerarquía.
   - Tipo de contrato y procedimiento: código sin traducir y etiqueta legible.
   - `importes`: sin impuestos, con impuestos y valor estimado. Son `number|null`; nunca 0 cuando falta.
   - `cpv`: los del expediente más los de los lotes, sin repetir.
   - `plazo`: fecha, hora, **zona IANA** y texto.
   - `criteriosFeed`, `lotes`, `anuncios` (tipo, medio y fecha), `primeraPublicacion`, `documentos` y `retirada`.
3. **`clasificacion.ts`:** `CategoriaTI` y `ClasificacionRelevanciaIA` (`decision` si/no/dudoso, `categoria` y `motivo`).
4. **`ficha-pliego.ts`**
   - `FichaPliegoIA`, la salida del modelo, con los bloques:
     - `quePiden`;
     - `cuantoPagan`;
     - `baremo`: criterios con tipo automático o juicio de valor, puntos, cómo se calcula, lote y cita; puntuación total; fórmula del precio; baja temeraria; umbral técnico;
     - `cierre`;
     - `solvencia`;
     - `documentacion`;
     - `dudas`.
   - `MetaFicha` (licitación, documentos con sha256, modelo, versión del prompt, fecha) y `FichaPliego = { meta, ficha }`, que es lo que se guarda.
5. **`encaje.ts`:** `PerfilEmpresa` (volumen anual, trabajos, clasificaciones, certificaciones, medios, CPV de interés, importe máximo, ámbitos) y `EvaluacionEncajeIA` (`recomendacion`, `motivo`, `cumple`, `falta`, `riesgos`).
6. **`conector.ts`**
   - Interfaz `Conector { fuente; leerArchivos(rutas): AsyncIterable<EntradaConector> }`. Lee archivos ya descargados, nunca la red.
   - `EntradaConector`: unión discriminada `licitacion`, `retirada` o `invalida`. Las inválidas llevan `error` y `bruto`, y no detienen la lectura.
7. **`oro.ts`:** `ConjuntoOro`, la lista correcta de un día.
   - Criterio: tema, importe máximo, qué fecha cuenta como "publicada ese día" y fuentes cubiertas.
   - Licitaciones con `nivel` (principal o frontera), `motivo` y `pliegosNoDisponibles`.
   - `estado`: provisional o verificado.
8. **`index.ts`:** reexporta todo y define `ESQUEMAS_IA` (los tres esquemas que van a la API).
9. **`scripts/exportar-esquemas.ts`** (`npm run esquemas`): escribe `esquemas/*.json` con `z.toJSONSchema`. Esos archivos no se editan a mano.
10. **`db/migraciones/001_inicial.sql`**, con 8 tablas:
    - `ejecuciones`, `licitaciones` (versión vigente), `licitacion_versiones` (historial con el `bruto`), `documentos`, `clasificaciones`, `fichas_pliego`, `evaluaciones_encaje` y `decisiones`;
    - el objeto completo va en `jsonb`, ya validado, y las columnas sueltas son copias para filtrar e indexar;
    - índices: GIN sobre `cpv`, `to_tsvector('spanish', titulo)`, plazo y primera publicación;
    - `unique (fuente, id_origen)` y clave primaria `(licitacion_id, actualizada)` en las versiones;
    - `check` con exactamente los valores de cada enum.

## Requisitos técnicos

- Zod 4: `import * as z from 'zod'`; `z.iso.date()` y `z.iso.datetime({ offset: true })`.
- **Reglas de los esquemas de IA** (los de `ESQUEMAS_IA` y todo lo que contienen):
  - `z.strictObject` (`additionalProperties: false`);
  - `.nullable()`, nunca `.optional()`, porque la salida estructurada exige que todas las propiedades sean `required`;
  - sin `z.int()`, `.min()`, `.max()`, `.length()` ni `.regex()`: la salida estructurada no los admite. Lo que haga falta se comprueba en el validador;
  - `.describe()` en cada campo que pueda confundir al modelo. Esa descripción es parte del prompt.
- Los tipos se sacan siempre con `z.infer`. Nunca se escribe una interfaz paralela.
- Importaciones con extensión `.ts`.

## Restricciones

- Nada de lógica de negocio en `src/contrato/`: solo esquemas y tipos.
- Cualquier cambio posterior sigue este orden:
  1. sube `VERSION_CONTRATO`;
  2. si cambia un enum, añade una migración nueva (nunca edites una aplicada) que actualice el `check`;
  3. ejecuta `npm run esquemas`;
  4. comprueba que pasan las pruebas.

## Criterios de aceptación

- `pruebas/contrato.test.ts` comprueba:
  - recorre el JSON Schema de cada esquema de `ESQUEMAS_IA` y falla si encuentra `minimum`, `maximum`, `exclusiveMinimum`, `exclusiveMaximum`, `multipleOf`, `minLength`, `maxLength`, `minItems`, `maxItems` o `uniqueItems`, una propiedad no `required` o un objeto sin `additionalProperties: false` (`z.int()` se detecta porque genera `minimum` y `maximum`);
  - una licitación real (`pruebas/fixtures/licitacion-placsp-<expediente>.json`) cumple `Licitacion`;
  - el esquema rechaza campos de más;
  - una ficha completa pasa, y una con un criterio sin cita no.
- `pruebas/db.test.ts`, con PGlite en memoria:
  - aplica todas las migraciones en orden;
  - crea las 8 tablas;
  - cada `check` acepta todos los valores de su enum de Zod (sacados de `.options`, no escritos a mano) y rechaza uno inventado.
- `npm run esquemas` genera un archivo por esquema y no cambia nada si se ejecuta dos veces.
- `npm run check` en verde.

## Entrega

- Diagrama entidad-relación en texto.
- Tabla "campo del contrato → columna SQL".
- Lista de decisiones de diseño con su porqué: id estable, `null` frente a 0, zona horaria del plazo y cita dentro del esquema.
