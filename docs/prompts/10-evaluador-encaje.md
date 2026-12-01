# Prompt 10 · Evaluador de encaje con la empresa

> **Cuándo:** con fichas de pliego fiables (09).
> **Resultado:** para cada licitación, una recomendación (presentarse, revisar o descartar) con lo que se cumple, lo que falta y los riesgos, comparando la ficha con el perfil real de la empresa.
> **En este repositorio:** pendiente. Están hechos el contrato (`PerfilEmpresa` y `EvaluacionEncajeIA` en `src/contrato/encaje.ts`) y las tablas `evaluaciones_encaje` y `decisiones`.

---

Usa el subagente `extractor-pliegos`. Antes de escribir código de la API, carga la skill `claude-api`.

## Contexto

Que una licitación sea "de software" no significa que Impulsax pueda ganarla. Hay que cruzar la ficha con la empresa:
- **solvencia económica:** volumen anual de negocio frente a lo que pide el pliego;
- **solvencia técnica:** trabajos similares en los últimos 3 años, por importe y CPV;
- clasificación;
- certificaciones (ENS, ISO 27001…);
- medios personales;
- importe y ámbito geográfico.

Una parte se puede decidir con reglas y otra exige leer texto libre. La decisión final es siempre de una persona.

## Tarea

1. **Perfil de la empresa** (`datos/perfil-empresa.json`, validado con `PerfilEmpresa`). Lo rellena el equipo, con un formulario sencillo en el panel o editando el archivo con una plantilla comentada en `docs/`. No se inventan datos de ejemplo que parezcan reales.
2. **Reglas previas en código** (`src/encaje/reglas.ts`), sin IA:
   - **importe** por encima de `importeMaximo`: descartar;
   - **solvencia económica:** si la ficha da una cifra o un múltiplo del valor estimado (por ejemplo, 1,5 veces), compárala con el mejor ejercicio de los 3 últimos;
   - **clasificación** exigida (no solo admitida) que la empresa no tiene;
   - **certificación** exigida que no está en el perfil;
   - **plazo:** quedan menos de N días hábiles para preparar la oferta.

   Cada regla da `cumple`, `no_cumple` o `no_se_puede_saber`, con la cita de la ficha.
3. **Capa de IA** (`src/ia/encaje.ts`):
   - **Entrada:** la ficha validada, el perfil y el resultado de las reglas.
   - **Salida estructurada:** `EvaluacionEncajeIA` (`recomendacion`, `motivo`, `cumple[]` con la evidencia del perfil, `falta[]` con cómo resolverlo, `riesgos[]`).
   - Prompt versionado en `src/ia/prompts/encaje.md`. Sus reglas:
     - no recomienda `presentarse` si una regla dura dice `no_cumple`;
     - `falta` propone soluciones reales: UTE, integración de solvencia con medios externos (art. 75 LCSP) o subcontratación permitida;
     - en `riesgos` incluye la baja temeraria, un umbral técnico alto, plazos de ejecución cortos y penalidades.
   - Ejecución por la API Batch junto con el lector, con las instrucciones en caché.
4. **Guardado y decisión humana:**
   - cada evaluación va a `evaluaciones_encaje`, con el modelo y la versión del prompt;
   - en el panel, botones "Presentarse", "En estudio" y "Descartar", que escriben en `decisiones` con usuaria, nota y fecha;
   - la recomendación nunca se convierte en decisión sin ese clic.
5. **Medición:** el equipo marca a mano 15-20 licitaciones (presentarse, revisar o descartar) y se compara.
   - Lo grave son los **"presentarse" que deberían ser "descartar"**, porque hacen perder horas de preparación.
   - Se informa de la matriz de confusión.

## Restricciones

- El perfil de la empresa es información interna: no se envía a ningún servicio más que a la API de Claude, y nunca va a los registros.
- Sin datos inventados: si la ficha no dice la solvencia, es `no_se_puede_saber` y la recomendación es `revisar`.
- Las pruebas usan respuestas grabadas y un perfil ficticio, claramente marcado como de prueba.
- Si hace falta un cambio de contrato (por ejemplo, guardar el resultado de las reglas), se propone en el informe y lo aplica la sesión principal, con su migración.

## Criterios de aceptación

- **Reglas:**
  - importe superior al máximo: descartar;
  - clasificación exigida que la empresa no tiene: `no_cumple`;
  - ficha sin solvencia: `no_se_puede_saber`.
- **IA**, con respuesta grabada: nunca `presentarse` con una regla dura en `no_cumple`. Si el modelo lo devuelve, el código lo rebaja a `revisar` y lo anota.
- **Decisiones:** el botón escribe en `decisiones` y el panel muestra la última decisión, con quién y cuándo.
- **Medición publicada:** 0 "presentarse" en las licitaciones marcadas "descartar", o explicado.

## Entrega

- Tabla de reglas con su fuente legal o del pliego.
- Matriz de confusión.
- Ejemplos de evaluación de 3 licitaciones reales, con el perfil de prueba.
- Lista de datos del perfil que faltan para afinar.
