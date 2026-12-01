# Descarga automática de pliegos en Cataluña, Euskadi y Navarra

Informe del subagente `investigador-fuentes` del 28/11/2026. Solo leyó robots.txt, avisos legales y documentación. No descargó ningún pliego ni ninguna ficha; como muestra pidió 1 fila de datos abiertos de Cataluña.

## Decisión aplicada en `src/documentos/descarga.ts`

| Plataforma | Estado | Condiciones |
|---|---|---|
| Cataluña (`contractaciopublica.cat`) | **Autorizada** | Solo las URL `portal-api/descarrega-document/...` del feed. Una petición cada vez, con 2 s de pausa (el robots.txt pide `Crawl-delay: 1` y `Request-rate: 60/1m`). Solo **de 20:00 a 07:00, hora peninsular** (ver abajo) |
| Euskadi (`www.contratacion.euskadi.eus`) | **Autorizada** | Solo las URL `downloadDokusiREST/...` del feed. Cada URL se comprueba contra el robots.txt (RFC 9309), que se vuelve a leer al menos cada 24 h. Una petición cada vez, con 3 s de pausa |
| Navarra (`hacienda.navarra.es`) | Solo a mano | El feed no trae enlaces a sus pliegos y no se pudo leer su aviso legal. Para pedir permiso: navarra@navarra.es |

## Robots.txt

- **Cataluña:**
  - `User-Agent: *`, `Allow: /`, `Visit-time: 18:00-07:00`, `Crawl-delay: 1`, `Request-rate: 60/1m`.
  - `Visit-time` y `Request-rate` no son estándar (RFC 9309 §2.2.4), pero los respetamos.
  - `Visit-time` no dice en qué zona horaria va: puede ser UTC o la hora de Madrid. La franja que cumple las dos lecturas es de 20:00 a 07:00, Europe/Madrid, todo el año.
  - El feed de agregadas se genera hacia las 03:00, así que la descarga encaja de 03:30 a 06:30.
- **Euskadi:**
  - Es el robots.txt común del Gobierno Vasco: un solo grupo `User-agent: *` con unos 500 `Disallow` (sobre todo del BOPV), sin `Allow`, sin `Crawl-delay` y sin `Disallow: /`.
  - Reglas que afectan a nuestras rutas:
    - `Disallow` de expedientes concretos (`*expjaso509056/*`, `/*expjaso13381*`, `/*expjaso17722*`…);
    - `/ac70cPublicidadWar/downloadDokusiREST/descargaFicheroPorOid?oiddokusi=0901a0fe85a16756`, que es otro endpoint distinto.
  - Las URL de documentos del feed (`descargaFicheroPublicadoPorIdFichero?idFichero=…`) no coinciden con ninguna regla.
- **Navarra:** `hacienda.navarra.es/robots.txt` da 404, y `portalcontratacion.navarra.es` tiene `Disallow:` vacío. Que no haya robots.txt puede ser un descuido, no una autorización.

## Condiciones de uso

- **Cataluña:**
  - El aviso legal de la Generalitat (https://web.gencat.cat/ca/avis-legal) permite la reutilización conforme a la Ley 37/2007, con la Llicència oberta d'ús d'informació o CC0.
  - Las condiciones son no alterar el contenido, citar la fuente y la fecha de actualización.
  - No habla de robots.
- **Euskadi:**
  - La información legal de euskadi.eus no habla de reutilización ni de robots. Open Data Euskadi usa CC BY 4.0.
  - El anuncio de la API cita la LCSP (arts. 347.8 y 63.1): el perfil de contratante se publica en formatos abiertos y reutilizables.
  - No hay una licencia expresa para los documentos de contratacion.euskadi.eus. Conviene una confirmación por escrito (opendata@euskadi.eus), aunque no bloquea.
- **Navarra:** el aviso legal (https://www.navarra.es/es/aviso-legal) rechazó la conexión, así que no está comprobado.

## Datos abiertos y API

- **Cataluña y Euskadi:** la mejor vía es la que ya usamos. El feed `placsp_agregadas` trae las URL de los documentos: en noviembre hubo 19.120 apariciones de `descarrega-document` y 9.807 de `ac70cPublicidadWar`.
- **Cataluña:** el conjunto `ybgg-dgi6` (https://analisi.transparenciacatalunya.cat/resource/ybgg-dgi6.json) es diario y trae expediente, CPV, importes y plazo, este sin zona horaria. No trae enlaces a pliegos.
- **Euskadi:**
  - Existe la API REST KontratazioA: https://opendata.euskadi.eus/webopd00-apicontract/es/?api=procurements.
  - No se pudo comprobar si devuelve documentos.
  - Contacto: opendata@euskadi.eus.
- **Navarra:** solo tiene datos abiertos anuales de 2025, sin enlaces a pliegos.

## Riesgos y dudas abiertas

- **Euskadi:** los `Disallow` de URL concretas cambiarán con el tiempo. Por eso se comprueba cada URL y el robots.txt se vuelve a leer al menos cada 24 h (el sistema lo hace cada hora).
- **Reutilización:** si el panel publica o reenvía los PDF, hay que citar la fuente y la fecha.
- **Sin comprobar:**
  - el aviso legal propio de la plataforma de Cataluña (PSCP);
  - la especificación de la API de Euskadi;
  - el convenio que conecta la PLACSP con KontratazioA (BOPV de febrero de 2026, https://www.euskadi.eus/bopv2/datos/2026/02/2600473a.pdf).
