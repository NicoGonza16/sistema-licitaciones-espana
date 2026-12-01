// Descarga automática de los pliegos de las licitaciones elegidas, solo desde plataformas
// autorizadas en src/documentos/descarga.ts y respetando su robots.txt. Los PDF se preparan
// como con "Agregar PDF". Con --simular comprueba todo sin descargar ningún pliego.
//
// Uso:
//   node scripts/descargar-pliegos.ts --licitaciones <json>... --pliegos pliegos/2026-11-24 \
//     (--oro pruebas/oro/2026-11-24.json | --expediente X ...) [--simular]
import { parseArgs } from 'node:util';
import { readFile } from 'node:fs/promises';
import { ConjuntoOro } from '../src/contrato/index.ts';
import { cargarLicitaciones } from '../src/panel/generar.ts';
import { descargarDocumentos } from '../src/documentos/descarga.ts';

const { values } = parseArgs({
  options: {
    licitaciones: { type: 'string', multiple: true },
    pliegos: { type: 'string' },
    oro: { type: 'string' },
    expediente: { type: 'string', multiple: true },
    simular: { type: 'boolean', default: false },
  },
});
if (!values.licitaciones?.length || !values.pliegos || (!values.oro && !values.expediente?.length)) {
  console.error('Uso: node scripts/descargar-pliegos.ts --licitaciones <json>... --pliegos <carpeta> (--oro <json> | --expediente X ...) [--simular]');
  process.exit(2);
}
const licitaciones = await cargarLicitaciones(values.licitaciones);
const ids = values.oro
  ? new Set(ConjuntoOro.parse(JSON.parse(await readFile(values.oro, 'utf8'))).licitaciones.map((o) => o.idOrigen))
  : null;
const elegidas = licitaciones.filter((l) => (ids ? ids.has(l.idOrigen) : values.expediente!.includes(l.expediente ?? '')));

for (const l of elegidas) {
  console.log(`\n${l.expediente} (${l.organo.nombre})`);
  for (const r of await descargarDocumentos(l, { dirFecha: values.pliegos, simular: values.simular })) {
    console.log(`  ${r.estado.padEnd(20)} ${r.documento}: ${r.detalle}`);
  }
}
