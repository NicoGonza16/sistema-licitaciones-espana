// Genera una página HTML con los enlaces a los pliegos (PCAP, PPT y demás documentos) de las
// licitaciones de un conjunto de prueba, para descargarlos a mano en el navegador.
// No accede a la red: saca los enlaces de los ATOM ya descargados.
//
// Uso:
//   node scripts/lista-pliegos.ts --oro <conjunto.json> --salida <pagina.html>
//     [--placsp_perfiles <carpetas o .atom>] [--placsp_agregadas <carpetas o .atom>]
//     [--solo-fuente placsp_agregadas] [--excluir LIC_000014/2026,...]
//
// Solo salen las licitaciones de las fuentes cuyos datos se pasan.
import { parseArgs } from 'node:util';
import { readFile, writeFile } from 'node:fs/promises';
import { ConjuntoOro } from '../src/contrato/index.ts';
import type { Conector, Licitacion } from '../src/contrato/index.ts';
import { conectorPlacspPerfiles } from '../src/conectores/placsp_perfiles/index.ts';
import { conectorPlacspAgregadas } from '../src/conectores/placsp_agregadas/index.ts';
import { fichaEnCastellano } from '../src/documentos/enlaces.ts';

const { values } = parseArgs({
  options: {
    oro: { type: 'string' },
    salida: { type: 'string' },
    placsp_perfiles: { type: 'string', multiple: true },
    placsp_agregadas: { type: 'string', multiple: true },
    'solo-fuente': { type: 'string' },
    excluir: { type: 'string' },
  },
});
if (!values.oro || !values.salida) {
  console.error('Uso: node scripts/lista-pliegos.ts --oro <conjunto.json> --salida <pagina.html> --placsp_agregadas <carpeta> ...');
  process.exit(2);
}

const oro = ConjuntoOro.parse(JSON.parse(await readFile(values.oro, 'utf8')));
const fuentes: [string, Conector, string[] | undefined][] = [
  ['placsp_perfiles', conectorPlacspPerfiles, values.placsp_perfiles],
  ['placsp_agregadas', conectorPlacspAgregadas, values.placsp_agregadas],
];
const excluir = new Set((values.excluir ?? '').split(',').map((s) => s.trim()).filter(Boolean));
const buscadas = oro.licitaciones.filter(
  (l) => (!values['solo-fuente'] || l.fuente === values['solo-fuente']) && !excluir.has(l.expediente),
);

// Última versión de cada licitación buscada.
const encontradas = new Map<string, Licitacion>();
for (const [fuente, conector, rutas] of fuentes) {
  if (!rutas?.length) continue;
  const ids = new Set(buscadas.filter((l) => l.fuente === fuente).map((l) => l.idOrigen));
  for await (const e of conector.leerArchivos(rutas)) {
    if (e.tipo !== 'licitacion' || !ids.has(e.licitacion.idOrigen)) continue;
    const previa = encontradas.get(e.licitacion.idOrigen);
    if (!previa || Date.parse(e.licitacion.actualizada) > Date.parse(previa.actualizada)) encontradas.set(e.licitacion.idOrigen, e.licitacion);
  }
}

const esc = (s: string | null | undefined) =>
  (s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const euros = (n: number | null) =>
  n == null ? 'importe sin dato' : `${n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} € sin IVA`;
const corto = (s: string, max = 220) => (s.length > max ? `${s.slice(0, max).trimEnd()}…` : s);
const enlace = (url: string, texto: string) => `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(texto)}</a>`;

let n = 0;
const faltan: string[] = [];
function bloque(o: ConjuntoOro['licitaciones'][number]): string {
  const l = encontradas.get(o.idOrigen);
  if (!l) {
    faltan.push(o.expediente);
    return '';
  }
  n++;
  const docs = l.documentos.filter((d) => d.url);
  const imprescindibles = docs.filter((d) => d.tipo === 'PCAP' || d.tipo === 'PPT');
  const otros = docs.filter((d) => d.tipo !== 'PCAP' && d.tipo !== 'PPT');
  const lista = [
    ...imprescindibles.map((d) => `<li><span class="imp">imprescindible</span> <b>${d.tipo}</b>: ${enlace(d.url!, d.nombre ?? d.tipo)}</li>`),
    ...otros.map((d) => `<li><span class="util">útil</span> ${esc(d.tipo)}: ${enlace(d.url!, d.nombre ?? d.tipo)}</li>`),
  ];
  const sinDocs = docs.length
    ? ''
    : '<p class="aviso">El feed no trae los pliegos de esta licitación: descárgalos desde la ficha.</p>';
  const cierre = [l.plazo.fecha, l.plazo.hora?.slice(0, 5)].filter(Boolean).join(' ') || 'sin dato';
  return `<section><h3>${n}. ${esc(o.expediente)}</h3>
<p><b>${esc(corto(l.titulo))}</b><br>${esc(l.organo.nombre)} · ${euros(l.importes.presupuestoSinIva)} · cierre ${esc(cierre)}</p>
<p class="motivo">${esc(o.motivo)}</p>
${lista.length ? `<ul>${lista.join('')}</ul>` : ''}${sinDocs}
${l.enlace ? `<p class="ficha">${enlace(fichaEnCastellano(l.enlace), 'Ficha en la plataforma de origen')} (por si falta algún documento o hay versión en castellano)</p>` : ''}</section>`;
}

const principales = buscadas.filter((l) => l.nivel === 'principal').map(bloque).join('\n');
const nPrincipales = n;
const frontera = buscadas.filter((l) => l.nivel === 'frontera').map(bloque).join('\n');

const html = `<!doctype html><html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Pliegos a revisar ${esc(oro.fecha)}</title>
<style>body{font:15px/1.5 system-ui,sans-serif;max-width:860px;margin:24px auto;padding:0 16px;color:#222;background:#fff}
section{border-top:1px solid #ddd;padding:6px 0}h3{margin:10px 0 4px}ul{padding-left:20px}a{word-break:break-word}
.imp,.util{font-size:12px;padding:1px 6px;border-radius:8px}.imp{background:#fde2e2}.util{background:#e2effd}
.motivo{font-size:13px;color:#555;margin:2px 0}.ficha{font-size:13px;color:#555}.aviso{background:#fff7d6;padding:10px 14px;border-radius:8px}</style></head><body>
<h1>Pliegos a revisar: licitaciones del ${esc(oro.fecha)}</h1>
<p class="aviso">Haz clic en cada enlace. Si el PDF se abre en el visor, usa el botón de descarga.
Basta con que queden en tu carpeta <b>Descargas</b>: cada pliego se identifica después por su contenido,
así que no importa que dos se llamen igual.</p>
<p class="aviso"><b>Idioma.</b> Los títulos y los pliegos están en el idioma en que los publica cada órgano:
en Cataluña suelen estar solo en catalán, y en Euskadi a veces hay versión en castellano y otra en euskera.
Si en la ficha aparece una versión en castellano, descarga esa. Si no, no pasa nada: la ficha del reto se
escribe en castellano a partir del pliego original.</p>
<h2>Principales (${nPrincipales})</h2>
${principales}
<h2>Casos frontera, opcionales (${n - nPrincipales})</h2>
${frontera}
</body></html>
`;
await writeFile(values.salida, html);
console.log(`${values.salida}: ${nPrincipales} principales y ${n - nPrincipales} de frontera`);
if (faltan.length) console.log(`No encontradas en los datos pasados: ${faltan.join(', ')}`);
