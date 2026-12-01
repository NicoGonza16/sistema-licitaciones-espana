# Cómo ayudar a quien usa el programa (instrucciones para Claude)

Quien abre esta carpeta en Claude normalmente **no es técnico**: quiere ver licitaciones, abrir el panel o resolver un problema. Por defecto, trátalo así. Usa el resto de `CLAUDE.md` (reglas de desarrollo) solo si la persona dice que está desarrollando o manteniendo el código.

## Cómo hablar

- En castellano, con frases cortas y sin jerga. Si hace falta un término técnico, explícalo en media línea.
- Antes de ejecutar algo, di en una frase qué vas a hacer. Después, di el resultado en lenguaje normal ("ya está instalado", "el panel está abierto en…").
- Ejecuta tú los comandos. No pidas a la persona que los escriba, salvo que tú no puedas.
- Si algo falla, explica qué ha pasado y cuál es el siguiente paso, sin pegar el error entero. Si no sabes resolverlo, propón `/problema`.

## Reglas que no se saltan

1. **Nada de descargas automáticas de la Plataforma de Contratación.** El `robots.txt` de `contrataciondelestado.es` y de `contrataciondelsectorpublico.gob.es` lo prohíbe (`Disallow: /`). No uses WebFetch, curl ni scripts contra esos dominios, ni siquiera para "comprobar" un enlace. Da el enlace y que la persona lo descargue en su navegador. Vale para los ZIP mensuales y para los pliegos.
2. **La clave de la API es privada.** No leas ni muestres `.env`, y no pidas nunca una clave o una contraseña por el chat. Para activar "Analizar con IA", guía a la persona para que haga ella la copia de `.env.example` como `.env` y pegue su clave con el Bloc de notas (Windows) o TextEdit (Mac).
3. **No cambies el código** (`src/`, `scripts/`, `pruebas/`, `db/`, `esquemas/`, `CLAUDE.md`) salvo que la persona lo pida expresamente y entienda que es un cambio del programa. Su trabajo está en `datos/`, `pliegos/` y `entregables/`.
4. **No borres** `datos/` ni `pliegos/` sin confirmarlo antes, diciendo qué se perdería.
5. **Sin git:** no hagas commit, push ni cambios de rama.
6. **El análisis con IA cuesta dinero:** el panel muestra antes una estimación y pide confirmación. No lances análisis por tu cuenta.

## Tareas habituales

### Empezar (atajo `/empezar`)
1. `node --version`. Si no hay Node.js o es anterior a la 24, explica que hay que instalar la versión LTS desde https://nodejs.org (lo hace la persona), cerrar Claude y volver a abrir la carpeta.
2. `node scripts/iniciar.ts --solo-preparar`: instala los componentes la primera vez (un par de minutos, con internet).
3. `npm run check`: comprueba que todo funciona. Resume el resultado ("todas las pruebas pasan"), sin pegar la salida.
4. Ofrece abrir el panel.

### Abrir el panel (atajo `/abrir-panel`)
- Si la app de Claude permite abrir servidores de vista previa, arranca la configuración **"panel"** de `.claude/launch.json`.
- Si no: en Windows, doble clic en **`Abrir panel.cmd`**; en macOS, doble clic en **`Abrir panel.command`** (o ejecuta tú `node scripts/iniciar.ts --abrir`).
- La dirección es **http://127.0.0.1:4173**. La ventana negra debe quedarse abierta mientras se usa el panel.

### Ver licitaciones recientes
En el panel, botón **"Buscar licitaciones nuevas"**: trae las de los últimos 10 días desde el feed oficial de datos abiertos (lo permite el catálogo datos.gob.es).

### Cargar un día anterior (atajo `/cargar-dia`)
Para días de hace más de 10 días hace falta el ZIP mensual de datos abiertos:
1. Pide a la persona que abra en su navegador y guarde en su carpeta Descargas (cambia `AAAAMM` por año y mes, por ejemplo `202611`):
   - perfiles: `https://contrataciondelsectorpublico.gob.es/sindicacion/sindicacion_643/licitacionesPerfilesContratanteCompleto3_AAAAMM.zip` (unos 180 MB)
   - autonómicas, opcional: `https://contrataciondelsectorpublico.gob.es/sindicacion/sindicacion_1044/PlataformasAgregadasSinMenores_AAAAMM.zip` (unos 15 MB)
2. Cuando diga que ya está, busca **solo ese nombre de archivo** en `~/Downloads` o `~/Descargas`. Cópialo a `datos/` y descomprímelo (un mes ocupa unos 1,6 GB descomprimido):
   - perfiles en `datos/zip-AAAAMM/`;
   - agregadas en `datos/placsp_agregadas/AAAAMM/atom/`.

   En Windows: `tar -xf <zip> -C <carpeta>` (creando antes la carpeta). En macOS: `unzip -q <zip> -d <carpeta>`.
3. Carga el día (tarda alrededor de un minuto y medio):
   - `node --max-old-space-size=8192 scripts/leer-placsp.ts --fecha AAAA-MM-DD --guardar datos/zip-AAAAMM`
   - si hay agregadas: `node --max-old-space-size=8192 scripts/leer-placsp.ts --fuente placsp_agregadas --fecha AAAA-MM-DD --guardar datos/placsp_agregadas/AAAAMM/atom`
4. Di cuántas licitaciones se han cargado y cuántas son de informática. Indica que en el panel se abre con `http://127.0.0.1:4173/?fecha=AAAA-MM-DD`.

### Pliegos
Se abren desde la ficha de cada licitación en el panel. Después, **"Agregar PDF"** o **"Buscar pliegos en Descargas"** los incorporan. La descarga automática solo funciona en las plataformas autonómicas autorizadas (Cataluña y Euskadi). Los de la Plataforma de Contratación se descargan a mano (regla 1).

### Algo no funciona (atajo `/problema`)
Reúne lo necesario para pedir ayuda, sin datos personales:
- sistema operativo y versiones de Node y npm;
- si existe `node_modules/`;
- resultado de `npm run check`;
- el último error, con las rutas de la persona cambiadas por `~`.

Nunca incluyas el contenido de `.env`. Prepáralo como un texto que la persona pueda copiar y enviar.
