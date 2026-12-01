// Copia los pliegos descargados a mano a pliegos/<fecha>/<expediente>/, los identifica
// (PCAP, PPT o cuadro resumen) y saca su texto página a página. No accede a la red.
// Para las usuarias, lo mismo se hace con el botón "Agregar PDF" del programa local.
//
// Uso:
//   node scripts/preparar-pliegos.ts --licitaciones <licitaciones.json> --salida pliegos/2026-11-24 \
//     "CONMIX-0310/2026=C:\...\Downloads\1. CONMIX-03102026" "310/26=C:\...\Downloads\DOC...PCAP.pdf" ...
//
// Cada ruta puede ser una carpeta (todos sus PDF) o un PDF suelto, y un expediente puede repetirse.
// Por cada expediente deja: los PDF, texto-<TIPO>.txt (con "=== Página N ===") y su versión .json,
// documentos.json (tipo, sha256, páginas) y licitacion.json (datos del feed).
import { parseArgs } from 'node:util';
import { readdir, readFile, stat } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { Licitacion } from '../src/contrato/index.ts';
import { agregarPdf, leerDocumentos, carpetaDe, tipoDe } from '../src/documentos/preparar.ts';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { licitaciones: { type: 'string' }, salida: { type: 'string' } },
});
if (!values.licitaciones || !values.salida || !positionals.length) {
  console.error('Uso: node scripts/preparar-pliegos.ts --licitaciones <json> --salida <carpeta> "EXPEDIENTE=carpeta" ...');
  process.exit(2);
}
const licitaciones = Licitacion.array().parse(JSON.parse(await readFile(values.licitaciones, 'utf8')));

const porExpediente = new Map<string, string[]>();
for (const par of positionals) {
  const i = par.indexOf('=');
  const expediente = par.slice(0, i);
  porExpediente.set(expediente, [...(porExpediente.get(expediente) ?? []), par.slice(i + 1)]);
}

async function pdfsDe(ruta: string): Promise<string[]> {
  if ((await stat(ruta)).isDirectory()) {
    return (await readdir(ruta)).filter((f) => f.toLowerCase().endsWith('.pdf')).sort().map((f) => join(ruta, f));
  }
  return [ruta];
}

for (const [expediente, rutas] of porExpediente) {
  const l = licitaciones.find((x) => x.expediente === expediente);
  if (!l) {
    console.error(`${expediente}: no está en ${values.licitaciones}`);
    process.exitCode = 1;
    continue;
  }
  for (const ruta of (await Promise.all(rutas.map(pdfsDe))).flat()) {
    const tipo = tipoDe(basename(ruta), l);
    if (!tipo) {
      console.error(`${expediente}: no sé si "${basename(ruta)}" es PCAP, PPT o cuadro resumen; lo salto`);
      continue;
    }
    await agregarPdf(values.salida, l, basename(ruta), await readFile(ruta), tipo);
  }
  const info = await leerDocumentos(join(values.salida, carpetaDe(l)));
  console.log(
    `${expediente} -> ${join(values.salida, carpetaDe(l))}: ` +
      (info?.documentos ?? []).map((d) => `${d.tipo} ${d.paginas} págs${d.paginasSinTexto.length ? ` (sin texto: ${d.paginasSinTexto.length})` : ''}`).join(' | '),
  );
}
