// Genera el panel como un único HTML con los datos dentro, que se abre con doble clic
// (sin servidor ni conexión). Para agregar PDF o descargar pliegos, usa el programa local
// (scripts/aplicacion.ts, que se abre con "Abrir panel.cmd"). No accede a la red.
//
// Uso:
//   node scripts/panel.ts --fecha 2026-11-24 \
//     --licitaciones datos/placsp_perfiles/licitaciones-2026-11-24.json \
//     --licitaciones datos/placsp_agregadas/licitaciones-2026-11-24.json \
//     [--oro pruebas/oro/2026-11-24.json] [--pliegos pliegos/2026-11-24] \
//     --salida entregables/panel/panel-2026-11-24.html
import { parseArgs } from 'node:util';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { generarPanel } from '../src/panel/generar.ts';

const { values } = parseArgs({
  options: {
    fecha: { type: 'string' },
    licitaciones: { type: 'string', multiple: true },
    oro: { type: 'string' },
    pliegos: { type: 'string' },
    salida: { type: 'string' },
  },
});
if (!values.fecha || !values.licitaciones?.length || !values.salida) {
  console.error('Uso: node scripts/panel.ts --fecha AAAA-MM-DD --licitaciones <json>... [--oro <json>] [--pliegos <carpeta>] --salida <html>');
  process.exit(2);
}
const { html, resumen } = await generarPanel({ fecha: values.fecha, licitaciones: values.licitaciones, oro: values.oro, pliegos: values.pliegos });
await mkdir(dirname(values.salida), { recursive: true });
await writeFile(values.salida, html);
console.log(`${values.salida}: ${resumen}`);
