# Prompt 01 · Investigación de fuentes

> **Cuándo:** antes de programar cualquier conector o descarga, y cada vez que entre una fuente nueva.
> **Resultado:** un informe por fuente en `docs/fuentes/` y una decisión por plataforma (se usa o no, cómo y con qué límites).
> **En este repositorio:** `docs/fuentes/descarga-pliegos-autonomicas.md`, las reglas de fuentes de `CLAUDE.md` y la lista `POLITICAS` de `src/documentos/descarga.ts`.

---

Usa el subagente `investigador-fuentes`. No escribe código ni toca archivos fuera de `docs/fuentes/`: investiga y entrega un informe.

## Contexto

El sistema tiene que encontrar **todas** las licitaciones públicas españolas de desarrollo web, software e IA que se publiquen cada día, y conseguir sus pliegos.

La contratación pública española está repartida:
- la Plataforma de Contratación del Sector Público (PLACSP) publica los perfiles del Estado y de muchos ayuntamientos;
- varias comunidades tienen plataforma propia (Cataluña, Euskadi, Galicia, Madrid, Andalucía, Navarra…), que la PLACSP agrega en otra sindicación;
- los contratos con publicidad europea aparecen además en TED;
- algunos anuncios salen en el BOE y en los boletines autonómicos.

Antes de leer una sola licitación hay que saber qué vía es legal y estable para cada fuente.

## Tarea

1. **Inventario de fuentes.** Como mínimo:
   - PLACSP, sindicación 643 (perfiles del contratante) y 1044 (plataformas agregadas, sin contratos menores);
   - TED API v3 (`POST https://api.ted.europa.eu/v3/notices/search`);
   - API de datos abiertos del BOE;
   - las plataformas autonómicas que aparecen como origen en la sindicación 1044.
2. **Ficha de cada fuente**, con URL de la evidencia y fecha de comprobación en cada afirmación:
   - **Vía de datos abiertos:** dataset en datos.gob.es o en el portal autonómico, URL de distribución (ATOM, ZIP mensual, API), formato (CODICE, eForms, JSON), frecuencia, histórico disponible y licencia de reutilización.
   - **Cobertura:** qué órganos y tipos de contrato incluye, si trae contratos menores, si trae enlaces a los pliegos y cómo se ve una retirada o una corrección.
   - **robots.txt:** léelo **en una petición aparte, antes de pedir nada más a ese dominio**. Cópialo entero en el informe y aplícale el RFC 9309: gana la regla más larga, Allow gana los empates, comodines `*` y `$`, grupo propio frente a `*`. Anota también `Crawl-delay`, `Request-rate` y `Visit-time` si los hay.
   - **Condiciones de uso y aviso legal:**
     - si permiten la reutilización (Ley 37/2007 y RD 1495/2011) y con qué condiciones;
     - si exigen citar la fuente;
     - si prohíben el acceso automatizado.
   - **Barreras:** bloqueo geográfico, captcha, inicio de sesión, límites de peticiones. Solo se documentan, nunca se saltan.
   - **Contacto** para pedir permiso o acceso por API.
3. **Matriz de decisión** con una fila por plataforma:

   | Plataforma | Datos abiertos | robots.txt | Condiciones | Pliegos | Decisión | Espera mínima | Horario |
   |---|---|---|---|---|---|---|---|

   La decisión es una de estas:
   - `autorizada`: descarga automática permitida;
   - `solo a mano`: una persona descarga en el navegador;
   - `pedir permiso`: se redacta el correo y no se automatiza hasta tener respuesta.

   Si la plataforma marca un horario (por ejemplo `Visit-time` sin zona), elige una franja en hora peninsular que lo cumpla tanto si es UTC como si es hora de Madrid.
4. **Recomendación de arquitectura de ingesta:** qué fuente es la principal, cuáles complementan y cómo se deduplica entre ellas. Por ejemplo, una licitación con anuncio en TED y en la PLACSP.
5. **Correos de solicitud** para lo que no tenga vía clara (por ejemplo, a datos.abiertos@hacienda.gob.es para seguir los enlaces `next` del feed). Se redactan en `docs/`, y los envía una persona, nunca el sistema.

## Restricciones

- Solo lectura y peticiones mínimas: el robots.txt, la página de condiciones y la documentación de la API. Nada de rastrear fichas ni descargar pliegos durante la investigación.
- Si el robots.txt prohíbe una ruta, no se pide, ni siquiera "para ver qué hay".
- Nada de VPN, proxies ni cambios de User-Agent para saltar bloqueos. Si una página no abre desde fuera de España, se busca la distribución oficial directa (por ejemplo, el ZIP mensual) o se documenta el bloqueo.
- User-Agent identificable, sin datos personales.
- Lo que no se pueda comprobar se marca como "sin comprobar". Nunca se presenta como hecho.

## Criterios de aceptación

- Hay un informe por fuente en `docs/fuentes/`, con fecha. Cada afirmación lleva su URL.
- La matriz tiene todas las plataformas que aparecen en un día real de la sindicación 1044.
- Para la PLACSP queda escrito:
  - `Disallow: /` en su robots.txt;
  - que solo se usan las URLs publicadas como distribución de datos abiertos;
  - que no se siguen los enlaces `next` sin permiso;
  - que los pliegos se descargan a mano.
- Cada plataforma `autorizada` tiene motivo, fecha, espera mínima y, si hace falta, horario. Con eso se rellena `POLITICAS` sin volver a investigar.
- Los riesgos y las dudas abiertas están en una sección propia.

## Entrega

- Los informes.
- La matriz.
- Los correos redactados.
- Una lista de cambios propuestos para las reglas de `CLAUDE.md`. La sesión principal decide si los aplica.
