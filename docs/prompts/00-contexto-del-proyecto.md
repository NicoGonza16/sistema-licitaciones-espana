# Prompt 00 · Contexto del proyecto

> **Cuándo:** una sola vez, en una carpeta vacía (o en la raíz del repositorio).
> **Resultado:**
> - `CLAUDE.md` con el contexto que leerán todas las sesiones;
> - el esqueleto del proyecto TypeScript;
> - los subagentes de `.claude/agents/`.
>
> **En este repositorio:** `CLAUDE.md`, `package.json`, `tsconfig.json`, `.claude/agents/`.

---

Vas a montar la base de un sistema para una consultora pequeña española (Impulsax: una persona técnica y dos de administración y ventas). Su objetivo es presentarse a licitaciones públicas de desarrollo web, software e inteligencia artificial.

## Qué hace el sistema

Cada día:
1. Lee las licitaciones nuevas de las fuentes oficiales.
2. Selecciona las que encajan con el tema y el importe.
3. Consigue sus pliegos (PCAP y PPT).
4. Saca de ellos una ficha con cuatro bloques, cada dato con su cita:
   - qué piden;
   - cuánto pagan;
   - baremo, con la fórmula del precio y la baja temeraria;
   - cierre.
5. Evalúa si la empresa puede presentarse.
6. Avisa de los plazos.

Lo usan personas no técnicas desde un panel.

## Tarea

1. Crea el proyecto en **TypeScript sobre Node.js 24 o superior**, que ejecuta `.ts` de forma nativa, sin paso de compilación.
   - `tsconfig.json` con `strict`, `noEmit`, `module`/`moduleResolution` `nodenext`, `allowImportingTsExtensions`, `erasableSyntaxOnly`, `verbatimModuleSyntax` y `noUncheckedIndexedAccess`.
   - Dependencias iniciales: `zod` 4 y, como desarrollo, `typescript`, `@types/node` y `@electric-sql/pglite`, que da PostgreSQL en memoria para las pruebas.
   - Scripts de npm: `typecheck` (`tsc --noEmit`), `test` (`node --test "pruebas/**/*.test.ts"`), `check` (las dos cosas) y `esquemas`.
2. **Estructura de carpetas,** con una línea en `CLAUDE.md` que diga de quién es cada una:
   - `src/contrato/`: esquemas Zod. Solo lo cambia la sesión principal.
   - `src/conectores/<fuente>/`: lectura de cada fuente.
   - `src/fuentes/`: consultas al día.
   - `src/documentos/`: PDF, robots.txt y descargas.
   - `src/clasificacion/`, `src/ia/`, con los prompts versionados en `src/ia/prompts/`.
   - `src/validador/`, `src/panel/`, `src/aplicacion/`.
   - `db/migraciones/`: SQL; solo lo cambia la sesión principal.
   - `scripts/`: puntos de entrada de línea de comandos.
   - `pruebas/`, con `fixtures/` reales recortados y `oro/` para los conjuntos de prueba.
   - `docs/fuentes/`: informes de fuentes.
   - `datos/` y `pliegos/`: no se suben al repositorio.
3. **Escribe `CLAUDE.md`** con estas secciones. Tiene que poder leerlo una sesión nueva sin otra explicación.
   - **Qué es y para quién:** el párrafo de arriba, más el plazo del proyecto si lo hay.
   - **Cómo fluye:** tabla con cada paso, si es código o IA, y su carpeta.
   - **Contrato de datos:**
     - es la única definición de los datos;
     - se valida antes de guardar;
     - los esquemas que van a la IA usan `z.strictObject` y `.nullable()`, nunca `.optional()`, y no llevan `min`, `max` ni `z.int()` (la salida estructurada no los admite);
     - para cambiarlo se sube `VERSION_CONTRATO`, se añade una migración si cambia un enum y se regeneran los JSON Schema.
   - **Reglas de fuentes (no negociables):**
     - datos abiertos oficiales antes que la web;
     - antes de pedir nada a un dominio se lee su robots.txt (RFC 9309);
     - nunca se saltan captchas, bloqueos geográficos (nada de VPN), inicios de sesión ni límites;
     - las peticiones van de una en una, con pausa y un User-Agent que diga para qué son, sin datos personales;
     - si no hay vía permitida, se pide permiso por escrito;
     - las pruebas nunca acceden a la red.
   - **Reglas de IA:**
     - SDK oficial `@anthropic-ai/sdk`, modelo `claude-opus-5-5` y salida estructurada;
     - cada dato extraído lleva su cita y su página, y un `null` significa "no consta";
     - la ficha va en castellano y las citas en el idioma original;
     - antes de cada llamada real se estima el coste y se pide permiso;
     - las pruebas usan respuestas simuladas.
   - **Comandos y definición de "hecho":** `npm run check` en verde, criterios del prompt cumplidos y revisión independiente.
4. **Crea los subagentes** en `.claude/agents/`, cada uno con su descripción, sus herramientas y las carpetas que puede tocar:

   | Subagente | Qué hace | Permisos |
   |---|---|---|
   | `investigador-fuentes` | Estudia fuentes | Solo lectura y web; no escribe |
   | `conector-fuentes` | Programa conectores | Escribe en `src/conectores/` y sus pruebas |
   | `extractor-pliegos` | Pasos de IA y validador | Escribe en `src/ia/` y `src/validador/` |
   | `panel` | Interfaz | Escribe en `src/panel/` o `web/` |
   | `qa-licitaciones` | Revisa y mide | Solo lectura; ejecuta comprobaciones, no edita |

   Ninguno cambia el contrato: lo propone en su informe.
5. **Archivos de apoyo:**
   - `.gitignore`: `node_modules/`, `.env*` salvo `.env.example`, `datos/` y `pliegos/`;
   - `.env.example` con `ANTHROPIC_API_KEY=` vacío.

## Criterios de aceptación

- `npm run check` pasa (aunque todavía no haya pruebas).
- Una sesión nueva que solo lea `CLAUDE.md` sabe:
  - qué carpeta puede tocar;
  - qué regla aplicar a una web con `Disallow: /`;
  - por qué un esquema de IA no puede llevar `.optional()`.
- No hay ningún secreto en el repositorio.

## Entrega

Lista de archivos creados y un resumen de `CLAUDE.md` en 10 líneas.
