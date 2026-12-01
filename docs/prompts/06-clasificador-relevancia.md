# Prompt 06 · Clasificador de relevancia

> **Cuándo:** con el conjunto de prueba (04) y el contrato (02).
> **Resultado:** decide, para cada licitación del día, si es de desarrollo web, software o IA que Impulsax puede ejecutar. Tiene una capa de reglas y otra de IA, y se mide contra el conjunto de prueba.
> **En este repositorio:** las reglas están hechas en `src/clasificacion/reglas.ts`; la capa de IA (`src/ia/clasificador.ts`) está pendiente.

---

Usa el subagente `extractor-pliegos`. Antes de escribir código de la API, carga la skill `claude-api`.

## Contexto

Cada día salen cientos de licitaciones (575 el 24/11/2026) y solo un puñado encaja. El CPV ayuda, pero muchos órganos lo ponen mal: un desarrollo puede venir como "servicios de comunicación" (79340000) o como "formación".

La cobertura de las principales tiene que ser total. La precisión importa menos, porque una persona revisa la lista.

## Tarea

1. **Capa 1: reglas, sin coste** (`src/clasificacion/reglas.ts`, hecha).
   - `CPV_TI`: prefijos 72 (servicios TI) y 48 (software).
   - `PALABRAS_TI`: expresiones regulares sobre el título y los títulos de los lotes (web, portal, sede electrónica, software, aplicación, plataforma digital, sistema de información, IA, chatbot, licencias, mantenimiento evolutivo…), con límites de palabra para no cazar falsos positivos.
   - `reglasInformatica(l)` devuelve `{ pasa, porCpv, palabras }`, para poder explicar por qué ha pasado.
2. **Capa 2: IA** (`src/ia/clasificador.ts`, pendiente).
   - **A quién se pasa:**
     - a las que pasan las reglas, para decidir `si/no/dudoso` y la `categoria`;
     - a las que no pasan pero están por debajo del importe y tienen un CPV "sospechoso" (79, 80, 92, 30, 32, 48, 50, 64, 72…) o una palabra ambigua (digital, plataforma, gestión, datos, contenidos).
     - La lista de sospechosos se ajusta con la medición.
   - **Qué se le envía:** título, órgano, tipo de contrato, CPV con su descripción, lotes, importe y duración. Ni pliegos ni datos personales.
   - **Cómo se pide:**
     - salida estructurada con `ClasificacionRelevanciaIA` de `ESQUEMAS_IA` (`decision`, `categoria`, `motivo`);
     - prompt versionado en `src/ia/prompts/clasificador.md`, con la línea `version: clasificador-N` al principio;
     - las instrucciones fijas van en `system`, con `cache_control`, para aprovechar la caché entre peticiones;
     - el prompt describe a Impulsax (consultora pequeña, sin hardware ni obra) y da los criterios de principal y frontera del conjunto de prueba, con ejemplos que **no** sean del día que se mide.
   - **Ejecución diaria por la API Batch** (una petición por licitación, con `custom_id` igual a `licitacion.id`), y lectura de resultados cuando el lote termine. Para probar a mano, la API normal con una sola licitación.
   - **Modelo:** el de `CLAUDE.md`. Si propones uno más barato para este paso, justifícalo con la medición, no con la intuición.
3. **Guardado:** una fila por decisión en `clasificaciones`, con `origen` `reglas`, `ia` o `persona`, el modelo y la versión del prompt. Vale la última, y la de una persona siempre manda sobre las automáticas.
4. **Medición** (`scripts/medir-clasificador.ts --oro <oro.json> --licitaciones <json>...`):
   - recall de las **principales** (objetivo: 100 %), recall de las de frontera y precisión;
   - falsos negativos y falsos positivos con su motivo;
   - coste real de la ejecución;
   - salida en tabla y en JSON, para compararla entre versiones del prompt.
5. **Coste:** antes de cualquier ejecución real, calcula tokens × licitaciones × precio vigente (consúltalo en la skill `claude-api`, no de memoria), muéstralo y pide permiso.

## Restricciones

- Las pruebas usan respuestas grabadas (`pruebas/fixtures/ia/clasificador/*.json`) y un cliente simulado con la misma forma que el SDK. Nunca llaman a la API.
- No se ajusta el prompt con los ejemplos del día que se mide: eso infla la métrica. Si hace falta, se usa otro día como conjunto de desarrollo.
- Las reglas no se tocan para "arreglar" un caso concreto si eso rompe otros. Los casos que las reglas no ven son trabajo de la capa de IA.
- `dudoso` no es un cajón de sastre: si más del 20 % sale dudoso, el prompt está mal.

## Criterios de aceptación

- Reglas (`pruebas/panel/datos.test.ts`): marcan por CPV y por palabra clave, y explican el motivo.
- Clasificador con IA, con respuestas grabadas:
  - salida válida con el esquema;
  - un rechazo (`stop_reason: 'refusal'`) o una respuesta cortada se registran como `dudoso` y no rompen el lote;
  - un `custom_id` que no existe se ignora con aviso.
- Medición sobre el 24/11/2026:
  - **13 de 13 principales**, incluidos `300/2026/00590` y `2026-02`, que las reglas no detectan;
  - recall de frontera y precisión publicados en la entrega.
- El coste por día queda estimado y por debajo del presupuesto que fije el equipo.

## Entrega

- Tabla de la medición.
- Lista de fallos con su análisis.
- Coste estimado por día y por mes.
- Prompt versionado.
- Siguientes ajustes propuestos, con la métrica que deberían mover.
