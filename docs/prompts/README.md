# Prompts para construir el sistema de licitaciones de Impulsax

Guía paso a paso, en forma de prompts para un asistente de programación con IA (Claude Code), para construir de cero el sistema que pide Impulsax. El sistema:

- detecta cada día las licitaciones públicas de desarrollo web, software e IA;
- lee sus pliegos y saca una ficha con cada dato citado;
- dice si conviene presentarse;
- avisa de los plazos.

Están escritos para quien tenga nivel de ingeniería de sistemas: hablan de contratos de datos, idempotencia, streaming, migraciones, pruebas sin red, robots.txt (RFC 9309), salida estructurada de LLM, control de costes y operación.

Cada prompt reproduce una pieza de este repositorio. Al lado se indica dónde está ya hecha y qué falta.

## Cómo usarlos

1. **El primero, una vez:** pega el [prompt 00](00-contexto-del-proyecto.md) en una sesión nueva. Crea el `CLAUDE.md`, que es el contexto que leerán todas las sesiones siguientes.
2. **Un prompt por sesión, en orden.** Abre cada sesión en la raíz del proyecto y pega el prompt completo, desde la línea de separación `---` hacia abajo.
3. **No avances sin cumplir los criterios de aceptación.** Cada prompt termina con criterios verificables (comandos, cifras, pruebas). `npm run check` tiene que pasar siempre.
4. **Revisión independiente después de cada pieza.** Pasa el [prompt 13](13-calidad-y-entrega.md), apartado "Revisión de una pieza", con una sesión distinta de la que escribió el código.
5. **Haz un commit al cerrar cada paso,** con el número del prompt en el mensaje.

## Orden y dependencias

| # | Prompt | Resultado | Depende de | En este repositorio |
|---|---|---|---|---|
| 00 | [Contexto del proyecto](00-contexto-del-proyecto.md) | `CLAUDE.md`, estructura y reglas | — | Hecho |
| 01 | [Investigación de fuentes](01-investigacion-fuentes.md) | Informe por fuente en `docs/fuentes/` | 00 | Hecho (PLACSP, Cataluña, Euskadi, Navarra) |
| 02 | [Contrato de datos](02-contrato-de-datos.md) | Esquemas Zod, JSON Schema y SQL | 00 | Hecho (v0.6.0) |
| 03 | [Conector CODICE de la PLACSP](03-conector-codice.md) | Lectura de los ATOM de perfiles y agregadas | 02 | Hecho |
| 04 | [Conjunto de prueba](04-conjunto-de-prueba.md) | Lista correcta de un día, revisada a mano | 03 | Hecho (24/11/2026, provisional) |
| 05 | [Ingesta y feed del día](05-ingesta-y-feed-del-dia.md) | Datos al día en PostgreSQL, sin duplicados | 02, 03 | Parcial: feed del día hecho; base de datos pendiente |
| 06 | [Clasificador de relevancia](06-clasificador-relevancia.md) | Reglas + IA, medido contra el conjunto de prueba | 02, 04 | Parcial: reglas hechas; IA pendiente |
| 07 | [Documentos y descarga](07-documentos-y-descarga.md) | Pliegos preparados, descarga que respeta cada plataforma | 02, 01 | Hecho |
| 08 | [Validador de fichas](08-validador-fichas.md) | Comprobación en código de cada ficha | 02, 07 | Hecho |
| 09 | [Lector de pliegos con IA](09-lector-pliegos-ia.md) | Ficha automática con citas verificadas | 07, 08 | Hecho; faltan sus pruebas propias, probarlo con clave real y pasar a Batch |
| 10 | [Evaluador de encaje](10-evaluador-encaje.md) | "Presentarse, revisar o descartar", con motivos | 09 | Pendiente |
| 11 | [Aplicación y panel](11-aplicacion-y-panel.md) | Panel para usuarias no técnicas | 05-09 | Hecho (local); web multiusuario pendiente |
| 12 | [Automatización y operación](12-automatizacion-y-operacion.md) | Ejecución diaria sola, avisos, costes y vigilancia | 05-11 | Pendiente |
| 13 | [Calidad y entrega](13-calidad-y-entrega.md) | Revisión, CI, seguridad y entrega del reto | todos | Parcial |

## Principios que repiten todos los prompts

- **Primero el contrato.** Ningún módulo inventa la forma de los datos: todo sale de `src/contrato/` y se valida antes de guardarse.
- **Fuentes oficiales y legales.** Datos abiertos antes que scraping. Se respetan robots.txt y condiciones de uso. Nunca se saltan captchas, bloqueos geográficos ni inicios de sesión.
- **Pruebas sin red y con datos reales recortados.** Las cifras de un mes real sirven de prueba de regresión.
- **La IA, con salida estructurada y verificable.** Cada dato lleva su cita, y el código comprueba que la cita está en esa página. Un `null` significa "no consta", nunca un dato inventado.
- **Coste bajo control.** Se estima antes de gastar y se pide confirmación. La ejecución masiva va por la API Batch.
- **Una persona en el bucle.** El sistema propone y la persona decide si se presenta.
