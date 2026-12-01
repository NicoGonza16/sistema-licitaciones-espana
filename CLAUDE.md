# Sistema de Licitaciones España

**Si ayudas a una persona que usa el programa (lo normal), sigue primero estas instrucciones.** Tienen prioridad sobre el resto de este archivo, que está pensado para quien desarrolla:

@docs/ayuda-claude.md

Atajos para quien usa el programa: `/empezar`, `/abrir-panel`, `/cargar-dia` y `/problema` (en `.claude/skills/`).

---

Detecta cada día las licitaciones públicas que encajan con Impulsax (desarrollo web, software e IA), lee sus pliegos con IA, dice si conviene presentarse y avisa de los plazos. Nace del reto de la candidatura a FDE de licitaciones de Impulsax (plazo: 5/12/2026, 23:59 hora peninsular).

## Cómo fluye

| Paso | Tipo | Dónde |
|---|---|---|
| Conectores, uno por fuente | Código | `src/conectores/<fuente>/` |
| Ingesta: deduplicar y guardar versiones | Código | `src/ingesta/` |
| 1. Clasificador de relevancia | IA | `src/ia/clasificador.ts` |
| Descarga de pliegos | Código o a mano (ver reglas) | `src/documentos/` |
| 2. Lector de pliegos → `FichaPliego` | IA (API Batch) | `src/ia/lector-pliegos.ts` |
| Validador de fichas | Código | `src/validador/` |
| 3. Evaluador de encaje con el perfil de la empresa | IA | `src/ia/encaje.ts` |
| Panel, avisos y vigilancia de fuentes | Código | `web/`, `src/avisos/` |

Más adelante: el preparador de ofertas, un agente que redacta la documentación de la oferta y que siempre revisa una persona.

## Estructura

```
src/contrato/      contrato de datos (Zod). Solo lo cambia la sesión principal
src/conectores/    subagente conector-fuentes (codice/ es el parseo común de las dos sindicaciones de la PLACSP)
src/documentos/    PDF: texto (pdf.ts), preparar (preparar.ts), robots.txt (robots.ts), descarga automática (descarga.ts)
src/panel/         panel: datos.ts, plantilla.html y generar.ts
src/aplicacion/    programa local (servidor.ts): sirve el panel, "Agregar PDF" y descarga automática
src/ia/            subagente extractor-pliegos (prompts en src/ia/prompts/)
src/validador/     subagente extractor-pliegos
web/               subagente panel
db/migraciones/    SQL de PostgreSQL. Solo lo cambia la sesión principal
esquemas/          JSON Schema generado con npm run esquemas (no editar)
pruebas/           pruebas, fixtures reales y conjuntos de prueba (oro/)
docs/fuentes/      informes del subagente investigador-fuentes
docs/prompts/      guía de prompts (00-13) para construir el sistema paso a paso
```

## Contrato de datos (`src/contrato/`)

- Es la única definición de los datos. Los tipos se sacan con `z.infer`, nunca se duplican a mano.
- Toda salida de un conector o de un paso de IA se valida con su esquema antes de guardarla.
- Esquemas de IA (`ESQUEMAS_IA`):
  - se usa `z.strictObject` y `.nullable()`, nunca `.optional()`;
  - nada de `z.int()`, `.min()` ni `.max()`, porque la salida estructurada no los admite. La prueba `pruebas/contrato.test.ts` lo comprueba.
- Para cambiar el contrato:
  - se sube `VERSION_CONTRATO`;
  - si cambia un enum, se añade una migración nueva que actualice el `check` del SQL;
  - se ejecuta `npm run esquemas`.
- Los subagentes no cambian el contrato: lo proponen en su informe.

## Reglas de fuentes (no negociables)

- Primero, fuentes oficiales y datos abiertos:
  - PLACSP, sindicación 643 (`placsp_perfiles`) y plataformas agregadas (`placsp_agregadas`);
  - TED API v3 (`POST https://api.ted.europa.eu/v3/notices/search`, sin clave);
  - API de datos abiertos del BOE;
  - datos abiertos de cada comunidad.
- Se respetan el `robots.txt` y las condiciones de uso. Nunca se evitan captchas, inicios de sesión o bloqueos, ni se rotan proxies. Si no hay vía permitida, se pide permiso o acceso por API.
- **PLACSP:** su `robots.txt` dice `Disallow: /`.
  - Solo se usan las URLs que datos.gob.es y Hacienda publican como distribución de datos abiertos.
  - No se siguen los enlaces `next` del feed en producción hasta que Hacienda lo confirme (datos.abiertos@hacienda.gob.es). Mientras tanto se usan los ZIP mensuales, descargados a mano, más el feed del día.
  - Los pliegos se descargan a mano en el navegador.
  - Los ZIP mensuales están en `https://contrataciondelsectorpublico.gob.es/sindicacion/sindicacion_643/licitacionesPerfilesContratanteCompleto3_AAAAMM.zip` (perfiles) y `.../sindicacion_1044/PlataformasAgregadasSinMenores_AAAAMM.zip` (agregadas). El de perfiles se descargó desde Colombia el 28/11 sin problema; la página de Hacienda que los lista no abre desde fuera de España (bloqueo geográfico). No se usa VPN para saltar ese bloqueo: se usan estos enlaces directos o el feed que lista datos.gob.es.
- **Plataformas autonómicas:** primero se lee su `robots.txt` en una petición aparte, y solo después, si lo permite, se pide otra cosa. Comprobado el 28/11/2026:
  - `contractaciopublica.cat` (Cataluña) permite todo (`Allow: /`, `Crawl-delay: 1`);
  - `contratosdegalicia.gal` (Galicia) prohíbe todo salvo la portada y unas pocas páginas, así que sus fichas y pliegos solo se abren a mano. Además, su feed agregado no trae enlaces a los pliegos.
  - Comprobado el 29/11/2026, solo leyendo el robots.txt:
    - `www.contratacion.euskadi.eus` (Euskadi) solo prohíbe rutas concretas, no las fichas de anuncio;
    - `contratos-publicos.comunidad.madrid` (Madrid) y `www.juntadeandalucia.es` (Andalucía) prohíben algunas rutas;
    - `hacienda.navarra.es` (Navarra) no tiene robots.txt (404).

    Antes de automatizar la descarga de cualquiera de ellas, hay que leer el robots.txt entero y sus condiciones de uso (subagente `investigador-fuentes`).
  - Revisadas el 28/11/2026 (`docs/fuentes/descarga-pliegos-autonomicas.md`):
    - **Cataluña:** descarga automática autorizada, solo de 20:00 a 07:00 hora peninsular, con 2 s entre peticiones;
    - **Euskadi:** autorizada, comprobando cada URL contra su robots.txt y con 3 s entre peticiones. No hay licencia expresa: conviene confirmarlo con opendata@euskadi.eus;
    - **Navarra:** solo a mano; el feed no trae enlaces a sus pliegos.
- **Descarga automática de pliegos:** solo desde las plataformas con `autorizada: true` en `POLITICAS` (`src/documentos/descarga.ts`).
  - Antes de cada descarga se vuelve a leer su robots.txt y se respetan su `Crawl-delay` y su horario.
  - Para autorizar una plataforma nueva:
    - el subagente `investigador-fuentes` revisa su robots.txt y sus condiciones de uso;
    - se pone `autorizada: true`, con el motivo y la fecha.
  - La PLACSP sigue sin autorizar hasta que conteste Hacienda. El correo está redactado en `docs/correo-hacienda.md` y lo envía el usuario.
- Las peticiones van de una en una, con pausa, y con un User-Agent que diga para qué son, sin datos personales.
- Las pruebas nunca acceden a la red.

## IA

- SDK oficial `@anthropic-ai/sdk` y modelo `claude-opus-5-5`. Antes de escribir código de la API, carga la skill `claude-api`.
- Salida estructurada con `ESQUEMAS_IA`. La cita de cada dato va dentro del esquema, porque las citas nativas no se pueden combinar con la salida estructurada.
- La ejecución diaria va por la API Batch, con caché en las instrucciones fijas.
- No se inventa nada: un `null` significa "no consta en el pliego". Lo dudoso va a `dudas` y lo revisa una persona.
- Las fichas van siempre en castellano, aunque el pliego esté en catalán, euskera o gallego. Las citas se copian en el idioma original.
- Las llamadas reales cuestan dinero: antes de hacerlas, se da una estimación y se pide permiso. Las pruebas usan respuestas grabadas.

## Comandos

```
npm run check      # tipos + pruebas
npm run typecheck
npm test           # node --test; PGlite aplica db/migraciones en memoria
npm run esquemas   # regenera esquemas/*.json desde el contrato
```

Node 26 ejecuta los `.ts` directamente (sin compilar). Por eso las importaciones relativas llevan la extensión `.ts`.

### Del feed al documento del reto

Ninguno de estos scripts accede a la red:

1. `node scripts/leer-placsp.ts [--fuente placsp_agregadas] --fecha AAAA-MM-DD [--guardar] [--raiz <carpeta>] <atom>`: recuento de una fuente.
   - Con `--guardar`, lleva las licitaciones de esa fecha a la jornada del panel (`datos/<fuente>/licitaciones-<fecha>.json`).
   - La selección está en `src/fuentes/seleccion-dia.ts` y sigue la regla del recuento: última versión, sin retiradas. La escritura usa `guardarEnJornada` de `src/fuentes/feed-dia.ts`, la misma que "Buscar licitaciones nuevas".
   - `--raiz` escribe en otra carpeta, para pruebas.
2. `node scripts/lista-pliegos.ts --oro <oro.json> --placsp_agregadas <atom> --salida <html>`: página con los enlaces a los pliegos, para descargarlos a mano.
3. `node scripts/preparar-pliegos.ts --licitaciones <json> --salida pliegos/<fecha> "EXPEDIENTE=carpeta" ...`: copia los PDF descargados y saca su texto página a página.
4. Por cada carpeta de `pliegos/<fecha>/`, alguien (de momento un subagente con Claude Code) escribe `ficha.json`. Después, `node scripts/validar-ficha.ts pliegos/<fecha>/*` la comprueba: citas en su página, puntos, impuestos y plazos contra el feed.
5. `node scripts/documento-reto.ts --oro <oro.json> --licitaciones <json>... --pliegos pliegos/<fecha> --salida entregables/...md`: genera el documento.
6. **Programa local** para el equipo: doble clic en `Abrir panel.cmd`, que ejecuta `node scripts/aplicacion.ts --abrir`.
   - Sirve el panel en `http://127.0.0.1:4173`, solo para este ordenador. Escucha solo en IPv4 (127.0.0.1): no uses `localhost`, que en algunos equipos va primero a IPv6 (`::1`) y no conecta.
   - `--abrir` abre el navegador en Windows (`start`), macOS (`open`) y Linux (`xdg-open`). La carpeta de descargas se puede cambiar con `CARPETA_DESCARGAS` en `.env`.
   - Añade en cada ficha "Agregar PDF" (sube el PDF y lo prepara) y "Descargar los pliegos automáticamente" (solo plataformas autorizadas).
   - Añade el botón "Buscar pliegos en Descargas" (`src/documentos/bandeja.ts`):
     - mira la carpeta Descargas y un nivel de subcarpetas;
     - incorpora los PDF cuyo nombre (sin el prefijo "DOC" + 14 cifras de la PLACSP) coincide con un pliego de las licitaciones revisadas;
     - no abre los demás archivos;
     - si el nombre coincide con varias licitaciones, no adivina y pide subirlo desde su ficha.
   - Los PDF recibidos sin ficha se marcan como "ficha pendiente".
   - **Jornadas:** el panel se sirve por fecha (`/?fecha=AAAA-MM-DD`). Cada fecha con `datos/placsp_*/licitaciones-<fecha>.json` es una jornada. Las de los últimos 10 días salen de "Buscar licitaciones nuevas"; las anteriores, del ZIP mensual con `leer-placsp.ts --guardar`.
   - **"Buscar licitaciones nuevas"** (`src/fuentes/feed-dia.ts`):
     - pregunta a datos.gob.es por la URL del feed ATOM de cada sindicación (643 y 1044);
     - lee ese feed una sola vez, sin seguir `next`, y como mucho una vez cada 15 minutos (si no, devuelve el resultado guardado);
     - reparte por fecha de primera publicación en `datos/placsp_*/licitaciones-<fecha>.json` solo las licitaciones de los últimos 10 días (`DIAS_VENTANA`); los cambios de licitaciones más antiguas (adjudicaciones, correcciones) se cuentan como "antiguas" y no se guardan. Cada feed se guarda en `datos/feeds/`.
   - **"Analizar con IA"** (`src/ia/lector-pliegos.ts`, prompt versionado en `src/ia/prompts/lector-pliegos.md`):
     - primero `/api/estimar` da el coste aproximado y la persona confirma;
     - después `/api/analizar` envía a `claude-opus-5-5` el texto de los PDF página a página, con salida estructurada `FichaPliegoIA` y respaldo automático si el modelo rechaza;
     - valida la ficha y, si hay errores, pide una corrección como mucho;
     - guarda `ficha.json` y deja la anterior en `ficha.anterior.json`.
     - La clave va en `.env` (`ANTHROPIC_API_KEY=`; ver `.env.example`). Sin clave, el botón sale desactivado con la explicación.
   - Necesita Node.js 24 o superior. En `.claude/launch.json` está como "panel".
   - Para descargar sin panel: `node scripts/descargar-pliegos.ts --licitaciones <json>... --pliegos pliegos/<fecha> (--oro <json> | --expediente X) [--simular]`.
7. `node scripts/panel.ts --fecha <fecha> --licitaciones <json>... --oro <oro.json> --pliegos pliegos/<fecha> --salida entregables/panel/panel-<fecha>.html`: genera el **panel para el equipo** en un solo archivo, sin "Agregar PDF".
   - Es un único HTML con los datos dentro: se abre con doble clic, sin servidor ni instalación.
   - Tiene vistas rápidas, filtros y la ficha de cada licitación, con sus pliegos y citas.
   - La plantilla está en `src/panel/plantilla.html` y los datos se preparan en `src/panel/datos.ts`.
   - Para verlo dentro de la app de Claude, usa el programa local ("panel" en `.claude/launch.json`): el panel lateral no abre HTML de más de 512 KB.
   - Las usuarias no son técnicas: todo en castellano, sin comandos, y lo que falta se ve en la vista "Pliegos por descargar".
   - El panel web con base de datos (subagente `panel`) lo sustituirá cuando haya ingesta diaria.

`datos/placsp_*/licitaciones-2026-11-24.json` guardan las licitaciones de ese día con la forma del contrato (414 de perfiles y 161 de agregadas).

## Datos del reto

La primera versión del reto se hizo en una carpeta local aparte, que no forma parte de este repositorio:

- `scripts/02-filtrar.mjs`: parseo de CODICE (base del conector de la PLACSP);
- `datos/`: ZIP de noviembre de 2026 y JSON de las licitaciones del 24/11;
- `pliegos-a-revisar.html`: enlaces a los pliegos.

En este proyecto:

- `pruebas/oro/2026-11-24.json`: lista del 24/11, con 13 principales y 5 de frontera de perfiles y agregadas. Cada una lleva el motivo de su nivel. Es **provisional**: está revisada con los datos del feed, pero no con los pliegos.
- `pruebas/fixtures/licitacion-placsp-2026-065.json`: una licitación real con la forma del contrato.

## Orquestación

Los subagentes están en `.claude/agents/`. Cada uno toca solo sus carpetas.

1. **Contrato:** hecho, v0.5.0.
2. **En paralelo**, cada uno en lo suyo:
   - `conector-fuentes`: `placsp_perfiles` y `placsp_agregadas` hechos; comparten el parseo CODICE de `src/conectores/codice/`. Para leerlos: `node scripts/leer-placsp.ts [--fuente placsp_agregadas] --fecha AAAA-MM-DD <carpetas o .atom>`. Los datos de agregadas de noviembre están en `datos/placsp_agregadas/202611/atom/`;
   - `extractor-pliegos`: el clasificador primero;
   - `panel`.
3. **Control de calidad:** `qa-licitaciones` después de cada pieza, antes de darla por buena.
4. **Fuentes nuevas:** `investigador-fuentes` va antes de cualquier conector nuevo. Su informe se guarda en `docs/fuentes/`.

El proyecto es un repositorio Git: los subagentes pueden trabajar en paralelo con aislamiento (worktrees).
