# Prompt 07 · Documentos y descarga de pliegos

> **Cuándo:** con el contrato (02) y las decisiones por plataforma del informe de fuentes (01).
> **Resultado:**
> - cada pliego guardado en su carpeta, con su texto página a página y su huella;
> - descarga automática solo donde está permitida;
> - dos vías manuales para el resto.
>
> **En este repositorio:**
> - `src/documentos/`: `pdf.ts`, `preparar.ts`, `robots.ts`, `descarga.ts`, `bandeja.ts` y `enlaces.ts`;
> - `scripts/preparar-pliegos.ts` y `scripts/descargar-pliegos.ts`;
> - `pruebas/documentos/`.

---

## Contexto

Los datos buenos están en los pliegos (PCAP, PPT y cuadro de características), no en el feed. Conseguirlos depende de la plataforma:

| Plataforma | Cómo se consiguen los pliegos |
|---|---|
| PLACSP | Su robots.txt prohíbe todo: se descargan a mano en el navegador. |
| Cataluña y Euskadi | Permiten la descarga automática, con pausas (y, en Cataluña, horario). |
| Galicia | Su robots.txt solo permite la portada. |
| Navarra | No publica los enlaces en el feed. |

El sistema tiene que tratar las dos vías por igual: lo descargado a mano y lo automático acaban en el mismo sitio y con la misma forma.

## Tarea

1. **`pdf.ts`**
   - `extraerPaginas(ruta)` con `pdfjs-dist` (build legacy para Node) en una versión actual, sin red y sin ejecutar nada del contenido del PDF. Las versiones antiguas permitían ejecutar código con fuentes manipuladas: comprueba en la documentación de la versión instalada qué opción lo controla.
   - Devuelve el texto de cada página; una página escaneada sale vacía.
   - Libera recursos con `tarea.destroy()` aunque haya error.
   - `sha256(ruta)`.
   - `normalizar(texto)`: minúsculas, sin acentos, sin guiones de partición de palabra al final de línea y con los espacios colapsados. La usan el validador y la detección de tipo.
2. **`preparar.ts`**
   - Estructura en disco por expediente, en `pliegos/<fecha>/<carpeta>/`:
     - el PDF;
     - `texto-<TIPO>.json` (array de páginas) y `texto-<TIPO>.txt` (con marcas `=== Página N ===`);
     - `documentos.json` (tipo, nombre, sha256, páginas, páginas sin texto);
     - `licitacion.json`.
   - `carpetaDe(l)`: el expediente sin caracteres prohibidos en Windows, o `sin-expediente-<id>`.
   - `tipoDe(nombre, l)` detecta el tipo por el nombre del archivo:
     1. quita el prefijo `DOC` + 14 cifras que añade la PLACSP y el ` (1)` de las copias;
     2. compara con el nombre que da el feed;
     3. si no coincide, busca palabras en castellano, catalán y euskera (cuadro de características, *quadre*, *agiri*, prescripciones, cláusulas…).

     Si no está claro, devuelve `null`: se pregunta, no se adivina.
   - `agregarPdf(dirFecha, l, nombre, datos, tipo)`:
     - comprueba la cabecera `%PDF-`;
     - limpia el nombre con `nombreSeguro` (sin rutas, sin `..`, sin caracteres de control);
     - sustituye al documento anterior del mismo tipo;
     - extrae el texto y actualiza `documentos.json`.
3. **`robots.ts`, según el RFC 9309**
   - `analizarRobots(texto, agente)` agrupa por `User-agent`: un grupo con nuestro nombre manda sobre `*`. Lee `Allow`, `Disallow` y `Crawl-delay`.
   - `rutaPermitida(robots, rutaConQuery)`:
     - gana la regla más larga y, si empatan, `Allow`;
     - `*` vale cualquier secuencia y `$` marca el final de la ruta;
     - `Disallow:` vacío no prohíbe nada.
   - Sin robots.txt (404), todo está permitido. Ante cualquier otro error, **se prohíbe todo** por prudencia.
4. **`descarga.ts`**
   - `POLITICAS`: una entrada por host, con `autorizada`, `motivo` (con la fecha y el informe de `docs/fuentes/`), `esperaMinima` en segundos y `horario` opcional en hora peninsular, que puede cruzar la medianoche (Cataluña: de 20:00 a 07:00).
   - `descargarDocumentos(l, { dirFecha, simular, pedir, dormir, ahora })`, para cada documento del feed:
     1. Decide si es un pliego en PDF. El PCAP y el PPT los marca el feed; los "anexos" del feed solo se bajan si su nombre dice que son el cuadro o los anexos. Si no es un pliego, sale como `omitido`.
     2. Si la plataforma no está autorizada, sale como `no_autorizada` **sin hacer ninguna petición**.
     3. Si está fuera de horario, sale como `fuera_de_horario`.
     4. Lee el robots.txt de la plataforma (como mucho una vez por hora y host) y comprueba la ruta. Si no la permite, sale como `bloqueado_por_robots`.
     5. Espera `max(esperaMinima, Crawl-delay)` desde la última petición a ese host.
     6. Descarga con el User-Agent del sistema, prepara el PDF y sale como `descargado`.

     Con `simular` hace todas las comprobaciones salvo la descarga. Cada documento devuelve su estado y un detalle legible.
5. **`bandeja.ts`: "Buscar pliegos en Descargas"**
   - Mira la carpeta Descargas y un nivel de subcarpetas.
   - Solo abre los PDF cuyo nombre base coincide con un pliego de las licitaciones vigiladas (las del conjunto de prueba o, más adelante, las clasificadas como `si`). **Los demás archivos de la carpeta ni se abren:** pueden ser personales.
   - Si el mismo contenido (sha256) ya está, sale como `ya_estaba`.
   - Si el nombre coincide con varias licitaciones, sale como `ambiguo` y no adivina: se pide subirlo desde su ficha.
6. **`enlaces.ts`:** `fichaEnCastellano(url)` (en Cataluña, `/ca/` → `/es/`) para los enlaces que ven las personas.
7. **Scripts**
   - `preparar-pliegos.ts --licitaciones <json> --salida pliegos/<fecha> "EXPEDIENTE=carpeta"…` prepara lo descargado a mano.
   - `descargar-pliegos.ts --licitaciones <json>… --pliegos <dir> (--oro <json> | --expediente X) [--simular]`.

## Restricciones

- Autorizar una plataforma nueva exige su informe en `docs/fuentes/`, revisado por `investigador-fuentes`, más el motivo y la fecha en `POLITICAS`. Nunca se autoriza "para probar".
- Una petición cada vez, sin paralelismo por host.
- Sin reintentos agresivos: como mucho uno, y después de la espera.
- Las pruebas usan `pedir`, `dormir` y `ahora` simulados y un PDF mínimo generado en memoria (`pruebas/ayuda/pdf-minimo.ts`). Nunca la red.
- Límite de tamaño por PDF (60 MB en el programa local).

## Criterios de aceptación

- `robots.test.ts` cubre:
  - la PLACSP lo prohíbe todo;
  - Cataluña lo permite todo y pide 1 s entre peticiones;
  - Galicia solo permite unas páginas concretas;
  - Euskadi, con comodines y `$`;
  - empate entre `Allow` y `Disallow`;
  - un grupo propio frente a `*`;
  - el 404.
- `descarga.test.ts` cubre:
  - descarga y prepara el PCAP y el PPT de una plataforma autorizada, y omite lo que no es PDF;
  - fuera de horario, sin autorización o con el robots.txt en contra, **0 peticiones de descarga**;
  - el modo simulación no descarga;
  - el horario que cruza la medianoche.
- `bandeja.test.ts` cubre:
  - importa el que coincide;
  - ignora el resto;
  - no lo repite;
  - no adivina si es ambiguo.
- La prueba del servidor confirma que, con la PLACSP, la descarga no hace **ninguna** petición.

## Entrega

- Tabla de estados de descarga con su significado para la usuaria.
- Diagrama de decisión de `descargarDocumentos`.
- Lista de plataformas con su política vigente y la fecha de revisión.
