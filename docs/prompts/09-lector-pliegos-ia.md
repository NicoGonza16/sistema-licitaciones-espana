# Prompt 09 · Lector de pliegos con IA

> **Cuándo:** con los documentos preparados (07) y el validador (08).
> **Resultado:** `FichaPliego` automática por licitación, con citas verificadas, coste estimado antes de gastar y ejecución diaria por lotes.
> **En este repositorio:**
> - hecho: `src/ia/lector-pliegos.ts`, `src/ia/prompts/lector-pliegos.md` (versión `lector-pliegos-1`) y los botones "Analizar con IA" del programa local;
> - pendiente: probarlo con una clave real y la versión Batch nocturna.

---

Usa el subagente `extractor-pliegos`. **Antes de escribir código de la API, carga la skill `claude-api`** y sigue su documentación vigente, no la de memoria.

## Contexto

La ficha tiene cuatro bloques: qué piden; cuánto pagan; baremo, con la fórmula del precio y la baja temeraria; y cierre. Además lleva solvencia, documentación y dudas.

Los pliegos llegan en castellano, catalán, euskera o gallego, y suman de 20 a 150 páginas por licitación. La ficha va siempre en castellano, y las citas se copian en el idioma original.

Decisión de diseño: al modelo se le pasa **el texto ya extraído, página a página**, no el PDF. Hay tres motivos:
- es más barato;
- las marcas `=== Página N ===` coinciden con lo que comprueba el validador;
- las citas nativas de la API no se pueden combinar con salida estructurada, así que la cita va dentro del esquema.

## Tarea

1. **Prompt versionado** (`src/ia/prompts/lector-pliegos.md`). La primera línea es `version: lector-pliegos-N`. Reglas mínimas:
   - ficha en castellano y citas literales en el idioma original;
   - cada cita, de una o dos frases y de más de 8 caracteres, con su página (la N de la marca) y su documento;
   - lo que no está, `null` con `cita: null`, sin deducirlo ni completarlo con conocimiento general;
   - si el pliego remite a un documento que falta, anotarlo en `dudas`;
   - fórmulas completas, sin alterar su contenido matemático;
   - una baja temeraria que remite a la ley (art. 149 LCSP, art. 85 RGLCAP) se recoge citada;
   - una fórmula que en el PDF es una imagen va a `null` y se anota en `dudas`;
   - el baremo, con todos los criterios, su tipo, sus puntos, su lote y su cita;
   - cierre en `AAAA-MM-DD` y `HH:MM`, comparado con el anuncio;
   - en `dudas`: contradicciones, erratas relevantes y requisitos que pueden excluir a una pyme (ser partner del fabricante, ENS o ISO, clasificación, experiencia muy específica).
2. **`estimarCoste(carpeta)`**, sin llamar a la API:
   - tokens de entrada ≈ caracteres / 3,5, más las instrucciones;
   - horquilla: el mínimo es una pasada con respuesta corta; el máximo, dos pasadas (con corrección) y respuesta larga;
   - precios del modelo en una constante con su fecha de referencia. Compruébalos en la skill `claude-api`.
3. **`analizarPliegos(carpeta, licitacion, cliente)`**
   - **Mensaje:** un bloque de texto por documento (`### Documento PCAP: nombre`, seguido de sus páginas marcadas), más los datos del anuncio oficial (importes, plazo, duración, criterios del feed) para comparar.
   - **Petición:**
     - `client.beta.messages.stream` con `model: 'claude-opus-5-5'`;
     - salida estructurada con `betaZodOutputFormat(FichaPliegoIA)`;
     - `max_tokens` amplio y `effort: 'high'`;
     - prompt en `system`, con `cache_control`;
     - **respaldo automático del servidor** si el modelo rechaza (`fallbacks: 'default'` con su beta; consulta en la skill el nombre vigente).
   - **Respuesta:**
     - `stop_reason: 'refusal'`, `max_tokens` o sin `parsed_output` son errores con un mensaje legible;
     - la salida se vuelve a validar con `FichaPliegoIA.parse`.
   - **Validación y una corrección como mucho:** se pasa `validarFicha`. Si hay **errores**, se devuelve la respuesta como turno de asistente, junto con la lista de errores, y se pide la ficha completa corregida. No se reintenta más.
   - **Guardado:**
     - `FichaPliego` con `meta` (licitación, documentos con sha256, modelo **devuelto por la API**, versión del prompt y fecha);
     - si había una ficha, se copia antes a `ficha.anterior.json`;
     - se devuelven la validación y el coste real calculado con `usage`.
4. **`estadoIa()`:** dice si hay clave (`ANTHROPIC_API_KEY` en `.env`, cargada con `process.loadEnvFile`) y, si no, por qué, en lenguaje para la usuaria.
5. **Ejecución diaria por la API Batch** (pendiente):
   - `src/ia/lote-lector.ts` crea un lote con una petición por licitación clasificada `si` que tenga pliegos, con `custom_id = licitacion.id`;
   - el prompt va en caché;
   - guarda el id del lote, consulta su estado (sin bucles agresivos: una vez por ejecución programada) y procesa los resultados con el mismo validador;
   - la corrección de las que tengan errores va en un segundo lote.
   - Hace falta un trabajo recuperable: si el proceso se corta, se retoma por el id del lote.
6. **Medición** (`scripts/medir-lector.ts`): compara las fichas automáticas con las revisadas a mano del 24/11/2026, campo a campo (importe, plazo, puntos, fórmula del precio presente o no, baja temeraria presente o no). Da el porcentaje de citas válidas a la primera y tras la corrección.

## Restricciones

- **Cada llamada real cuesta dinero:** primero `estimarCoste`, se muestra la cifra y se pide permiso. En el panel son dos pasos: estimar y después confirmar.
- Las pruebas usan un cliente simulado que devuelve `parsed_output` grabado. Ninguna prueba llama a la API, ni siquiera si hay clave en el entorno.
- La clave nunca se escribe en el código, los registros ni la respuesta HTTP.
- No se guarda una ficha que no pase `FichaPliego.parse`.
- Si cambias el prompt, sube su versión. Las fichas guardan qué versión las generó.

## Criterios de aceptación

En `pruebas/aplicacion/servidor.test.ts`, con un cliente simulado:
- `/api/estimar` da páginas y una horquilla de coste **sin llamar a la API**;
- `/api/analizar` guarda una ficha validada, con `versionPrompt` y un coste calculado (10.000 tokens de entrada y 2.000 de salida: 0,08 $ a 4 $/20 $ por millón);
- al volver a analizar se crea `ficha.anterior.json`;
- sin clave, el botón explica qué falta en lugar de fallar.

Pruebas propias del lector:
- con errores de validación, hace exactamente una corrección;
- un rechazo o una respuesta cortada dan un error legible y no guardan nada.

Con clave real y permiso: 3 licitaciones del 24/11/2026 (una en castellano, una en catalán y una con lotes). Se informa del coste real frente al estimado y de los errores del validador antes y después de la corrección.

## Entrega

- Diagrama de secuencia: estimar → confirmar → analizar → validar → (corregir) → guardar.
- Coste medio por licitación.
- Resultado de la medición.
- Lista de fallos típicos del modelo, con la regla del prompt que los ataca.
