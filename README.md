# Sistema de Licitaciones España

Detecta las licitaciones públicas españolas de desarrollo web, software e inteligencia artificial, lee sus pliegos (PCAP y PPT) y avisa de los plazos. Funciona en local, con datos abiertos oficiales.

- **Fuentes:** Plataforma de Contratación del Sector Público (PLACSP), con los perfiles del contratante (sindicación 643) y las plataformas autonómicas agregadas (sindicación 1044).
- **Panel local:** lista de licitaciones por día, ficha de cada una con sus pliegos, "Agregar PDF", búsqueda de pliegos en la carpeta Descargas y análisis con IA (opcional).
- **Sin datos en el repositorio:** el código no incluye licitaciones ni pliegos. Cada persona los obtiene desde las fuentes oficiales (ver [Datos](#datos)).

## Empezar sin conocimientos técnicos

1. **Descarga el programa.** En esta página de GitHub, pulsa el botón verde **Code** y luego **Download ZIP**. Descomprime el ZIP donde quieras, por ejemplo en el Escritorio.
2. **Instala Node.js** (solo la primera vez). Ve a [nodejs.org](https://nodejs.org), descarga la versión **LTS** e instálala con las opciones que vienen marcadas.
3. **Abre la carpeta en Claude.** En la app de escritorio de Claude, entra en la pestaña **Code** y elige la carpeta que descomprimiste. Necesitas una cuenta de Claude con acceso a Claude Code.
4. **Escribe `/empezar`.** Claude comprueba e instala todo y te ofrece abrir el panel.

Después, pide lo que necesites con tus palabras ("ábreme el panel", "quiero ver las licitaciones del 24 de noviembre") o usa estos atajos:

| Atajo | Para qué sirve |
|---|---|
| `/empezar` | Comprueba e instala lo necesario (la primera vez) |
| `/abrir-panel` | Abre el panel de licitaciones |
| `/cargar-dia` | Carga en el panel un día de hace más de 10 días, desde el ZIP mensual de datos abiertos |
| `/problema` | Prepara un resumen del fallo, sin datos personales, para pedir ayuda |

**Sin Claude:** en Windows, doble clic en `Abrir panel.cmd`; en macOS, doble clic en `Abrir panel.command`. La primera vez tarda un par de minutos porque instala los componentes. Deja abierta la ventana negra mientras uses el panel.

> Claude no descarga nada de la Plataforma de Contratación: su `robots.txt` no lo permite. Cuando haga falta un archivo de allí, Claude te da el enlace para que lo descargues tú en el navegador.

## Requisitos

- **Node.js 24 o superior** (`.nvmrc`). Los `.ts` se ejecutan directamente con Node, sin compilar.
- Windows, macOS o Linux.
- Opcional: una clave de la API de Claude, para el botón "Analizar con IA".

## Para quien mantiene el repositorio

- `Abrir panel.command` (macOS) necesita permiso de ejecución. Desde Windows, márcalo en git al añadirlo:

  ```bash
  git add "Abrir panel.command"
  git update-index --chmod=+x "Abrir panel.command"
  ```

- `.claude/settings.json` permite sin preguntar solo los comandos seguros del proyecto (versiones, `scripts/iniciar.ts`, `scripts/leer-placsp.ts`, `npm run check`, `npm test`). Además, prohíbe leer o editar `.env` y usar WebFetch contra los dominios de la Plataforma de Contratación.
- `docs/ayuda-claude.md` (importado desde `CLAUDE.md`) y `.claude/skills/` definen cómo ayuda Claude a quien no es técnico.

## Instalación (para desarrollo)

```bash
git clone <url-del-repositorio>
cd sistema-licitaciones-espana
npm ci
npm run check        # chequeo de tipos + pruebas (no acceden a la red)
```

Para activar el análisis con IA, copia `.env.example` como `.env` y escribe tu clave en `ANTHROPIC_API_KEY=`. El archivo `.env` está en `.gitignore` y nunca se sube.

## Abrir el panel

- **Windows:** doble clic en `Abrir panel.cmd`.
- **Cualquier sistema:**

  ```bash
  node scripts/aplicacion.ts --abrir
  ```

El panel queda en **http://127.0.0.1:4173** y solo responde desde el propio ordenador. Usa `127.0.0.1`, no `localhost`: en algunos equipos `localhost` va primero a IPv6 y no conecta. Para usar otro puerto, añade `--puerto 4180`.

## Datos

Las carpetas `datos/` y `pliegos/` no se suben al repositorio (pesan cientos de MB y se regeneran).

- **Licitaciones recientes:** el botón **"Buscar licitaciones nuevas"** del panel le pide a datos.gob.es la URL oficial del feed de cada sindicación y lo lee una sola vez. Guarda las de los últimos 10 días en `datos/placsp_*/licitaciones-<fecha>.json`.
- **Días anteriores:** descarga a mano, desde el navegador, el ZIP mensual de datos abiertos y descomprímelo en `datos/`:
  - perfiles: `https://contrataciondelsectorpublico.gob.es/sindicacion/sindicacion_643/licitacionesPerfilesContratanteCompleto3_AAAAMM.zip`
  - agregadas: `https://contrataciondelsectorpublico.gob.es/sindicacion/sindicacion_1044/PlataformasAgregadasSinMenores_AAAAMM.zip`

  Después, lleva un día al panel con `--guardar` (sin `--guardar` solo imprime el recuento):

  ```bash
  node --max-old-space-size=8192 scripts/leer-placsp.ts --fecha 2026-11-24 --guardar datos/zip-202611
  node --max-old-space-size=8192 scripts/leer-placsp.ts --fuente placsp_agregadas --fecha 2026-11-24 --guardar datos/placsp_agregadas/202611/atom
  ```

  Crea o completa `datos/placsp_*/licitaciones-<fecha>.json`, y el día aparece en el panel (`http://127.0.0.1:4173/?fecha=2026-11-24`). Repetirlo no duplica nada: de cada licitación se queda la versión más reciente. Un mes entero tarda alrededor de un minuto y medio.
- **Pliegos:** se abren desde la ficha de cada licitación. "Agregar PDF" y "Buscar pliegos en Descargas" los incorporan. La carpeta de descargas se detecta sola (`~/Downloads` o `~/Descargas`) o se fija con `CARPETA_DESCARGAS` en `.env`.

## Reglas de acceso a las fuentes

- El `robots.txt` de la PLACSP (`contrataciondelestado.es` y `contrataciondelsectorpublico.gob.es`) dice `Disallow: /`. Por eso:
  - el programa solo lee por red las URLs que datos.gob.es publica como datos abiertos (el feed del día), sin seguir la paginación;
  - los ZIP mensuales y los pliegos de la PLACSP se descargan a mano;
  - hay un correo redactado para pedir permiso a Hacienda en `docs/correo-hacienda.md`.
- La descarga automática de pliegos solo funciona con las plataformas autonómicas autorizadas en `src/documentos/descarga.ts` (Cataluña y Euskadi). Antes de cada descarga se vuelve a leer su `robots.txt` y se respetan su pausa entre peticiones y su horario.
- Nunca se evitan captchas, inicios de sesión ni bloqueos.

## Estructura

```
src/contrato/     contrato de datos (Zod): la única definición de los datos
src/conectores/   lectura de las fuentes (parseo CODICE común en codice/)
src/documentos/   PDF: texto, preparación, robots.txt y descarga autorizada
src/fuentes/      feed del día
src/ia/           lector de pliegos con IA (prompts versionados en src/ia/prompts/)
src/validador/    validación de fichas (citas, puntos, importes y plazos)
src/panel/        datos y plantilla del panel
src/aplicacion/   servidor local del panel
scripts/          programas de línea de comandos
db/migraciones/   SQL de PostgreSQL (las pruebas lo aplican con PGlite en memoria)
esquemas/         JSON Schema generado (npm run esquemas)
pruebas/          pruebas y fixtures
docs/             fuentes, correo a Hacienda y guía de prompts (docs/prompts/)
```

La documentación técnica detallada (flujo, reglas, comandos de cada script) está en [`CLAUDE.md`](CLAUDE.md).

## Privacidad

- No se suben `.env`, `datos/`, `pliegos/` ni `node_modules/` (ver `.gitignore`).
- El servidor del panel solo escucha en `127.0.0.1` y rechaza peticiones de otras webs.
- Las pruebas no acceden a la red.
