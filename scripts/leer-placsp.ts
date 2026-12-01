// Pasa un conector de la PLACSP por archivos ATOM ya descargados e imprime el recuento.
// Con --guardar, además lleva las licitaciones de --fecha a la jornada del panel
// (datos/<fuente>/licitaciones-<fecha>.json). No accede a la red.
//
// Uso:
//   node scripts/leer-placsp.ts [--fuente placsp_perfiles|placsp_agregadas] [--fecha AAAA-MM-DD] [--ejemplos N]
//                               [--guardar] [--raiz <carpeta>] <archivos .atom o carpetas>...
//
// Ejemplos (ZIP de noviembre descomprimido + feed del día):
//   node scripts/leer-placsp.ts --fecha 2026-11-24 datos/zip-202611 datos/feed-placsp.atom
//   node scripts/leer-placsp.ts --fuente placsp_agregadas --fecha 2026-11-24 datos/placsp_agregadas/202611/atom
//   node scripts/leer-placsp.ts --fecha 2026-11-24 --guardar datos/zip-202611
import { parseArgs } from 'node:util';
import { basename, join, resolve } from 'node:path';
import type { Conector } from '../src/contrato/index.ts';
import { listarArchivosAtom } from '../src/conectores/codice/atom.ts';
import { Recuento } from '../src/conectores/codice/recuento.ts';
import { conectorPlacspPerfiles } from '../src/conectores/placsp_perfiles/index.ts';
import { conectorPlacspAgregadas } from '../src/conectores/placsp_agregadas/index.ts';
import { SeleccionDelDia } from '../src/fuentes/seleccion-dia.ts';
import { guardarEnJornada, resumenPorFecha } from '../src/fuentes/feed-dia.ts';

const CONECTORES: Record<string, Conector> = {
  placsp_perfiles: conectorPlacspPerfiles,
  placsp_agregadas: conectorPlacspAgregadas,
};

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    fuente: { type: 'string', default: 'placsp_perfiles' },
    fecha: { type: 'string' },
    ejemplos: { type: 'string', default: '3' },
    guardar: { type: 'boolean', default: false },
    raiz: { type: 'string' },
  },
});
const RAIZ = values.raiz ? resolve(values.raiz) : join(import.meta.dirname, '..');
const conector = CONECTORES[values.fuente];
if (!conector) {
  console.error(`--fuente debe ser ${Object.keys(CONECTORES).join(' o ')} (recibido: ${values.fuente})`);
  process.exit(2);
}
const fecha = values.fecha ?? null;
if (fecha && !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
  console.error(`--fecha debe ser AAAA-MM-DD (recibido: ${fecha})`);
  process.exit(2);
}
if (values.guardar && !fecha) {
  console.error('--guardar necesita --fecha AAAA-MM-DD (la jornada que se va a guardar)');
  process.exit(2);
}
if (!positionals.length) {
  console.error('Uso: node scripts/leer-placsp.ts [--fuente placsp_perfiles|placsp_agregadas] [--fecha AAAA-MM-DD] <archivos .atom o carpetas>...');
  process.exit(2);
}
const maxEjemplos = Number(values.ejemplos);

const inicio = performance.now();
const archivos = await listarArchivosAtom(positionals);
if (!archivos.length) {
  console.error(`No hay archivos .atom en: ${positionals.join(', ')}`);
  process.exit(1);
}
const recuento = new Recuento();
const seleccion = values.guardar && fecha ? new SeleccionDelDia(fecha) : null;
const ejemplos: string[] = [];
let minActualizada: string | null = null;
let maxActualizada: string | null = null;
for (const archivo of archivos) {
  // Un archivo cada vez, para saber de dónde sale cada inválida.
  for await (const e of conector.leerArchivos([archivo])) {
    recuento.sumar(e);
    seleccion?.sumar(e);
    if (e.tipo === 'licitacion') {
      const a = e.licitacion.actualizada;
      if (!minActualizada || Date.parse(a) < Date.parse(minActualizada)) minActualizada = a;
      if (!maxActualizada || Date.parse(a) > Date.parse(maxActualizada)) maxActualizada = a;
    } else if (e.tipo === 'invalida' && ejemplos.length < maxEjemplos) {
      ejemplos.push(`${basename(archivo)} | ${e.idOrigen ?? '(sin id)'} | ${e.error.slice(0, 300)}`);
    }
  }
}
const r = recuento.resumen(fecha);
const segundos = ((performance.now() - inicio) / 1000).toFixed(1);

console.log(`Fuente: ${conector.fuente} | archivos .atom: ${archivos.length}`);
console.log(`Entradas leídas: ${r.entradas} (válidas ${r.validas}, inválidas ${r.invalidas})`);
if (r.motivos.length) {
  console.log('Motivos de invalidez más frecuentes:');
  for (const [motivo, n] of r.motivos.slice(0, 10)) console.log(`  ${String(n).padStart(6)}  ${motivo}`);
  console.log('Ejemplos:');
  for (const ej of ejemplos) console.log(`  ${ej}`);
}
console.log(`Retiradas (deleted-entry): ${r.retiradas}, de ${r.retiradasDistintas} licitaciones distintas`);
console.log(`Rango de actualización: ${minActualizada ?? '-'} -> ${maxActualizada ?? '-'}`);
console.log(`Licitaciones distintas con alguna versión válida: ${r.distintas}`);
console.log(`  quitadas por una retirada igual o posterior a su última versión: ${r.quitadasPorRetirada}`);
if (r.soloInvalidas) console.log(`  solo con versiones inválidas (no cuentan): ${r.soloInvalidas}`);
console.log(`Licitaciones únicas (última versión, sin las retiradas): ${r.unicas}`);
if (fecha) console.log(`Con primeraPublicacion = ${fecha}: ${r.conPrimeraPublicacion}`);
console.log(`Tiempo: ${segundos} s`);

if (seleccion && fecha) {
  const delDia = seleccion.vigentes(recuento);
  const g = await guardarEnJornada(RAIZ, conector.fuente, fecha, delDia);
  console.log(`\nJornada ${fecha} guardada en ${g.ruta}`);
  console.log(`  ${delDia.length} licitaciones del día: ${g.nuevas} nuevas, ${g.actualizadas} actualizadas; el archivo tiene ${g.total}.`);
  const [resumen] = await resumenPorFecha(RAIZ, new Set([fecha]));
  if (resumen) console.log(`  Jornada completa (todas las fuentes): ${resumen.total}; de informática ${resumen.informatica}, ${resumen.informaticaHasta70k} por debajo de 70.000 € sin IVA.`);
  console.log(`  Ábrela en el panel: http://127.0.0.1:4173/?fecha=${fecha}`);
}
