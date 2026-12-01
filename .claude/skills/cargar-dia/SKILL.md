---
name: cargar-dia
description: Carga en el panel las licitaciones de un día de hace más de 10 días, a partir del ZIP mensual de datos abiertos que la persona descarga a mano. Úsalo cuando alguien quiere ver licitaciones de una fecha pasada.
argument-hint: "[AAAA-MM-DD]"
---

Fecha pedida: $ARGUMENTS. Si viene vacía, pregunta qué día quiere ver.

Sigue `docs/ayuda-claude.md` ("Cargar un día anterior"):

1. Si el día es de los últimos 10 días, no hace falta ZIP: basta con "Buscar licitaciones nuevas" en el panel. Dilo y para.
2. Si ya existe `datos/placsp_perfiles/licitaciones-<fecha>.json`, ese día ya está cargado: ofrece abrirlo en el panel.
3. Si no, calcula `AAAAMM` a partir de la fecha y pide a la persona que abra en **su navegador** estos enlaces y guarde los archivos en su carpeta Descargas:
   - `https://contrataciondelsectorpublico.gob.es/sindicacion/sindicacion_643/licitacionesPerfilesContratanteCompleto3_AAAAMM.zip` (perfiles, unos 180 MB)
   - opcional, autonómicas: `https://contrataciondelsectorpublico.gob.es/sindicacion/sindicacion_1044/PlataformasAgregadasSinMenores_AAAAMM.zip` (unos 15 MB)

   No los descargues tú: el `robots.txt` de la Plataforma de Contratación prohíbe el acceso automático.
4. Cuando diga que ya están, busca **solo esos nombres** en `~/Downloads` o `~/Descargas`. Cópialos a `datos/` y descomprímelos:
   - perfiles en `datos/zip-AAAAMM/`;
   - agregadas en `datos/placsp_agregadas/AAAAMM/atom/`.

   Usa `tar -xf <zip> -C <carpeta>` en Windows (crea antes la carpeta) o `unzip -q <zip> -d <carpeta>` en macOS. Avisa de que ocupa unos 1,6 GB.
5. Ejecuta (tarda alrededor de un minuto y medio):
   - `node --max-old-space-size=8192 scripts/leer-placsp.ts --fecha <fecha> --guardar datos/zip-AAAAMM`
   - y, si hay agregadas: `node --max-old-space-size=8192 scripts/leer-placsp.ts --fuente placsp_agregadas --fecha <fecha> --guardar datos/placsp_agregadas/AAAAMM/atom`
6. Resume: cuántas licitaciones se cargaron, cuántas son de informática y cuántas están por debajo de 70.000 € (lo imprime el script). Ofrece abrir `http://127.0.0.1:4173/?fecha=<fecha>`.
