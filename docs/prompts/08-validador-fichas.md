# Prompt 08 · Validador de fichas

> **Cuándo:** con los documentos preparados (07), antes del lector con IA (09). El lector depende de él para corregirse.
> **Resultado:** comprobación determinista, sin IA ni red, de que cada ficha de pliego dice lo que dicen los PDF.
> **En este repositorio:** `src/validador/ficha.ts`, `scripts/validar-ficha.ts`, `pruebas/validador/ficha.test.ts`.

---

Usa el subagente `extractor-pliegos`.

## Contexto

Un LLM puede inventar una cita, poner la página equivocada, sumar mal el baremo o confundir el importe con IVA y sin IVA.

La salida estructurada garantiza la **forma** de la ficha, no su **verdad**. Por eso cada dato lleva su cita, y este validador comprueba en código que la cita existe en esa página del texto extraído. Es el mismo texto que recibió el modelo, así que una cita correcta siempre se encuentra.

Hay dos niveles de resultado:
- **errores:** la ficha no se puede dar por buena;
- **avisos:** hay que mirarlo, pero puede ser correcto.

## Tarea

`validarFicha(ficha: FichaPliegoIA, textos: TextosPorDocumento, licitacion: Licitacion | null): { errores, avisos }`

1. **Coherencia entre valor y cita.** En cada `dato()` de `cuantoPagan`, `baremo` (fórmula del precio, baja temeraria, umbral), `cierre` y `solvencia`:
   - un valor sin cita es un **error**;
   - una cita sin valor es un **aviso**.
2. **Cada cita en su página.** Recorre todas las citas: `quePiden`, cada `dato`, cada criterio del baremo y cada documento de `documentacion`.
   - Compara los textos ya normalizados (`normalizar` de `src/documentos/pdf.ts`).
   - Busca en el documento indicado y en los que lo contienen:

     | La cita dice | Se busca en |
     |---|---|
     | `cuadro_resumen` | cuadro resumen, PCAP |
     | `anexo` | anexo, PCAP, PPT |
     | `otro` | todos |

   - Una cita está en la página N si está entera en ella, o si **empieza** en ella y termina en la siguiente. Si está entera en la siguiente, la página es la siguiente, no la N.
   - Encontrada en otra página: **error** que dice en cuál está.
   - No encontrada en ningún documento: **error**.
   - Cita de menos de 8 caracteres, o sin texto del documento para comprobarla: **aviso**.
3. **Baremo**
   - Los puntos de los criterios generales (`lote == null`) suman `puntuacionTotal`, con 0,01 de margen. Si no, **error**.
   - Criterios sin puntos: **aviso**.
   - Ningún criterio automático: **aviso** (¿y el precio?).
4. **Impuestos.** El tipo implícito `conIva / sinIva - 1` tiene que ser 21 % (IVA), 7 % (IGIC) o 0 %, con ±0,2 puntos de margen. Si no, **aviso**. No hay error porque existen tipos reducidos.
5. **Contra el feed** (si se pasa la licitación), todo como **aviso**, porque puede haber ampliaciones o fórmulas de días:
   - el presupuesto sin IVA difiere en más de 1 € y del 0,1 %;
   - la fecha o la hora de cierre son distintas;
   - el expediente es distinto.
6. **Formato:**
   - `cierre.fecha` tiene que ser `AAAA-MM-DD` y `cierre.hora` `HH:MM`. Si no, **error**.
   - Estas comprobaciones van aquí y no en el esquema porque la salida estructurada no admite `pattern`.
7. **`scripts/validar-ficha.ts pliegos/<fecha>/*`:** valida cada carpeta con su `ficha.json`, sus `texto-*.json` y su `licitacion.json`. Imprime un resumen por expediente y sale con código ≠ 0 si hay errores.

## Restricciones

- Puro y determinista: sin IA, red ni disco dentro de `validarFicha`. El script es el que lee los archivos.
- No "arregla" la ficha: solo informa. La corrección la pide el lector (09) o la hace una persona.
- Los mensajes van en castellano llano y dicen el campo afectado, porque los leen el modelo (en la corrección) y una persona.

## Criterios de aceptación

`pruebas/validador/ficha.test.ts`:
- una ficha coherente pasa sin errores, incluida una cita partida con guion entre líneas;
- una cita inventada, o en otra página, es un error con la página correcta;
- los puntos que no suman y un valor sin cita son errores;
- un impuesto raro o un importe distinto del feed son avisos, no errores;
- `normalizar` quita acentos, mayúsculas, guiones de partición y espacios de más.

**Con fichas reales:** las del 24/11/2026 (`pliegos/2026-11-24/*/ficha.json`) pasan sin errores, salvo las que tienen documentos que faltan, explicadas en `dudas`.

`npm run check` en verde.

## Entrega

- Catálogo de comprobaciones, con su nivel y su porqué.
- Resultado de validar las fichas reales.
- Comprobaciones propuestas para más adelante: por ejemplo, que la fórmula del precio use las variables que define, o que la baja temeraria cite el art. 149 de la LCSP cuando remite a la ley.
