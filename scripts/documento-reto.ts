// Genera el documento del reto (Markdown) con la lista del día y la ficha de cada licitación.
// Junta el conjunto de prueba (qué licitaciones son), los datos del feed (datos básicos y plazo)
// y las fichas de pliego validadas. Las que aún no tienen ficha salen como pendientes.
// No accede a la red.
//
// Uso:
//   node scripts/documento-reto.ts --oro pruebas/oro/2026-11-24.json \
//     --licitaciones datos/placsp_perfiles/licitaciones-2026-11-24.json \
//     --licitaciones datos/placsp_agregadas/licitaciones-2026-11-24.json \
//     --pliegos pliegos/2026-11-24 --salida entregables/reto-impulsax/licitaciones-2026-11-24.md
import { parseArgs } from 'node:util';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { ConjuntoOro, FichaPliego, Licitacion } from '../src/contrato/index.ts';
import type { Cita, FichaPliegoIA } from '../src/contrato/index.ts';
import { fichaEnCastellano } from '../src/documentos/enlaces.ts';
import { validarFicha } from '../src/validador/ficha.ts';
import type { TextosPorDocumento } from '../src/validador/ficha.ts';

const { values } = parseArgs({
  options: {
    oro: { type: 'string' },
    licitaciones: { type: 'string', multiple: true },
    pliegos: { type: 'string' },
    salida: { type: 'string' },
  },
});
if (!values.oro || !values.licitaciones?.length || !values.pliegos || !values.salida) {
  console.error('Uso: node scripts/documento-reto.ts --oro <json> --licitaciones <json>... --pliegos <carpeta> --salida <archivo.md>');
  process.exit(2);
}

const leer = async (ruta: string) => JSON.parse(await readFile(ruta, 'utf8'));
const existe = (ruta: string) => access(ruta).then(() => true, () => false);
const carpetaDe = (expediente: string) => expediente.replace(/[\\/:*?"<>|]/g, '-');

const oro = ConjuntoOro.parse(await leer(values.oro));
const feed = new Map<string, Licitacion>();
for (const ruta of values.licitaciones) for (const l of Licitacion.array().parse(await leer(ruta))) feed.set(l.idOrigen, l);

// ---------- formato ----------
const euros = (n: number | null | undefined) =>
  n == null ? 'no consta' : `${n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
const fecha = (iso: string) => {
  const [a, m, d] = iso.split('-');
  return `${Number(d)}/${Number(m)}/${a}`;
};
const zona = (z: string | null) => (z === 'Europe/Madrid' ? 'hora peninsular' : z === 'Atlantic/Canary' ? 'hora canaria' : z ?? '');
/** Texto seguro para una celda de tabla Markdown. */
const celda = (s: string | null | undefined) => (s ?? '—').replace(/\|/g, '\\|').replace(/\r?\n+/g, '<br>');
const DOC: Record<string, string> = { PCAP: 'PCAP', PPT: 'PPT', cuadro_resumen: 'cuadro resumen del PCAP', anexo: 'anexo', otro: 'otro documento' };
/** Una línea: los títulos del feed a veces traen saltos de línea y listas. */
const linea = (s: string) => s.replace(/\s+/g, ' ').trim();
const fuente = (c: Cita | null) => (c ? `${DOC[c.documento]}${c.pagina != null ? `, p. ${c.pagina}` : ''}` : '—');
const NOMBRE_FUENTE: Record<string, string> = { placsp_perfiles: 'PLACSP, perfiles del contratante', placsp_agregadas: 'PLACSP, plataformas agregadas' };

function cierreTexto(l: Licitacion | undefined, f: FichaPliegoIA | null): string {
  const fF = f?.cierre.fecha.valor;
  const hF = f?.cierre.hora.valor;
  if (fF) return `${fecha(fF)}${hF ? ` a las ${hF}` : ''} (${zona(l?.plazo.zonaHoraria ?? 'Europe/Madrid')}), según el pliego (${fuente(f!.cierre.fecha.cita)})`;
  if (l?.plazo.fecha) {
    const h = (hF ?? l.plazo.hora)?.slice(0, 5);
    const origen = f ? 'según el anuncio oficial; el pliego remite al anuncio' : 'según el anuncio oficial';
    return `${fecha(l.plazo.fecha)}${h ? ` a las ${h}` : ''} (${zona(l.plazo.zonaHoraria)}), ${origen}`;
  }
  return 'no consta';
}
const cierreCorto = (l: Licitacion | undefined, f: FichaPliegoIA | null) => {
  const d = f?.cierre.fecha.valor ?? l?.plazo.fecha;
  const h = (f?.cierre.hora.valor ?? l?.plazo.hora)?.slice(0, 5);
  return d ? `${fecha(d)}${h ? ` ${h}` : ''}` : 'no consta';
};

// ---------- fichas ----------
interface Fila {
  n: number;
  o: ConjuntoOro['licitaciones'][number];
  l: Licitacion | undefined;
  ficha: FichaPliego | null;
  paginas: string;
  estado: string;
}

const filas: Fila[] = [];
let n = 0;
for (const o of oro.licitaciones) {
  const l = feed.get(o.idOrigen);
  const carpeta = join(values.pliegos, carpetaDe(o.expediente));
  let ficha: FichaPliego | null = null;
  let paginas = '';
  let estado = o.pliegosNoDisponibles ? 'sin pliegos disponibles' : 'pliegos pendientes';
  if (await existe(join(carpeta, 'ficha.json'))) {
    ficha = FichaPliego.parse(await leer(join(carpeta, 'ficha.json')));
    const { documentos } = await leer(join(carpeta, 'documentos.json'));
    const textos: TextosPorDocumento = {};
    for (const d of documentos as { tipo: 'PCAP' | 'PPT' | 'cuadro_resumen' | 'anexo' }[]) textos[d.tipo] = await leer(join(carpeta, `texto-${d.tipo}.json`));
    const r = validarFicha(ficha.ficha, textos, l ?? null);
    estado = r.errores.length
      ? `ficha con ${r.errores.length} errores de validación`
      : ficha.ficha.baremo.criterios.length
        ? 'ficha validada'
        : o.pliegosNoDisponibles
          ? 'ficha incompleta: el documento con el baremo no está publicado'
          : 'ficha incompleta: falta un documento del pliego (sin baremo)';
    paginas = (documentos as { tipo: string; paginas: number }[]).map((d) => `${d.tipo} (${d.paginas} págs.)`).join(', ');
  }
  filas.push({ n: ++n, o, l, ficha, paginas, estado });
}

/**
 * Tabla del baremo. Si el pliego descargado no lo trae (p. ej. está en un cuadro de
 * características aparte), se muestran los criterios del anuncio, avisando de que no
 * están comprobados con el pliego.
 */
function baremo(b: FichaPliegoIA['baremo'], l: Licitacion | undefined): string {
  if (b.criterios.length) {
    return `### Baremo (${b.puntuacionTotal ?? '?'} puntos)

| Criterio | Puntos | Cómo se calcula | Fuente |
|---|---|---|---|
${b.criterios
  .map((c) => `| ${celda(c.criterio)}${c.lote ? ` (lote ${celda(c.lote)})` : ''} · ${c.tipo === 'automatico' ? 'automático' : 'juicio de valor'} | ${c.puntos ?? '—'} | ${celda(c.comoSeCalcula)} | ${fuente(c.cita)} |`)
  .join('\n')}`;
  }
  const anuncio = l?.criteriosFeed.filter((c) => c.descripcion) ?? [];
  return `### Baremo

**Los pliegos descargados no traen el baremo** (el PCAP lo remite a un documento aparte que no se ha descargado).${
    anuncio.length
      ? ` Criterios según el anuncio oficial, sin comprobar con el pliego:

| Criterio | Peso |
|---|---|
${anuncio.map((c) => `| ${celda(c.descripcion)} | ${c.peso ?? '—'} |`).join('\n')}`
      : ' El anuncio tampoco los trae.'
  }`;
}

function bloqueFicha({ n, o, l, ficha, paginas, estado }: Fila): string {
  const f = ficha!.ficha;
  const cp = f.cuantoPagan;
  const b = f.baremo;
  const fila = (nombre: string, valor: string, c: Cita | null) => `| ${nombre} | ${celda(valor)} | ${fuente(c)} |`;
  const texto = (d: { valor: string | null; cita: Cita | null }) => d.valor ?? 'no consta en el pliego';
  const enlace = l?.enlace ? fichaEnCastellano(l.enlace) : null;
  return `## ${n}. ${o.expediente}: ${l?.organo.nombre ?? o.organo}

- **Título:** ${linea(l?.titulo ?? o.titulo)}
- **Órgano de contratación:** ${l?.organo.nombre ?? o.organo}${l?.organo.jerarquia.length ? ` (${l.organo.jerarquia.slice(0, 2).join(' · ')})` : ''}
- **Enlace directo:** ${enlace ? `[ficha en la plataforma](${enlace})` : 'no consta'}
- **Fuente:** ${NOMBRE_FUENTE[o.fuente] ?? o.fuente} · pliegos leídos: ${paginas} · ${estado}

### Qué piden

${f.quePiden.resumen}

${f.quePiden.trabajos.map((t) => `- ${t}`).join('\n')}

### Cuánto pagan

| Concepto | Dato | Fuente |
|---|---|---|
${[
  fila('Presupuesto sin IVA', euros(cp.presupuestoSinIva.valor), cp.presupuestoSinIva.cita),
  fila('Presupuesto con impuestos', euros(cp.presupuestoConIva.valor), cp.presupuestoConIva.cita),
  fila('Valor estimado', euros(cp.valorEstimado.valor), cp.valorEstimado.cita),
  fila('Duración', texto(cp.duracion), cp.duracion.cita),
  fila('Prórrogas', texto(cp.prorrogas), cp.prorrogas.cita),
  fila('Forma de pago', texto(cp.formaPago), cp.formaPago.cita),
].join('\n')}

${baremo(b, l)}

- **Fórmula del precio:** ${texto(b.formulaPrecio)}${b.formulaPrecio.cita ? ` (${fuente(b.formulaPrecio.cita)})` : ''}
- **Baja temeraria (oferta anormalmente baja):** ${texto(b.bajaTemeraria)}${b.bajaTemeraria.cita ? ` (${fuente(b.bajaTemeraria.cita)})` : ''}
- **Umbral mínimo técnico:** ${texto(b.umbralMinimoTecnico)}${b.umbralMinimoTecnico.cita ? ` (${fuente(b.umbralMinimoTecnico.cita)})` : ''}

### Cierre

- **Fecha y hora:** ${cierreTexto(l, f)}
- **Dónde se presenta:** ${texto(f.cierre.dondeSePresenta)}${f.cierre.dondeSePresenta.cita ? ` (${fuente(f.cierre.dondeSePresenta.cita)})` : ''}
- **Idioma de la oferta:** ${texto(f.cierre.idiomaOferta)}

<details><summary>Dudas y puntos a revisar (${f.dudas.length})</summary>

${f.dudas.map((d) => `- ${d}`).join('\n')}

</details>
`;
}

// ---------- documento ----------
const conFicha = filas.filter((x) => x.ficha);
const principales = filas.filter((x) => x.o.nivel === 'principal');
const frontera = filas.filter((x) => x.o.nivel === 'frontera');
const pendientes = principales.filter((x) => !x.ficha);

const tabla = (lista: Fila[]) =>
  `| # | Expediente | Órgano | Qué es | Sin IVA | Cierre | Estado |
|---|---|---|---|---|---|---|
${lista
  .map((x) => `| ${x.n} | ${celda(x.o.expediente)} | ${celda(x.l?.organo.nombre ?? x.o.organo)} | ${celda(x.o.motivo.split('. ')[0])} | ${euros(x.ficha?.ficha.cuantoPagan.presupuestoSinIva.valor ?? x.o.presupuestoSinIva)} | ${cierreCorto(x.l, x.ficha?.ficha ?? null)} | ${x.estado} |`)
  .join('\n')}`;

const pendiente = ({ n, o, l }: Fila) => `### ${n}. ${o.expediente}: ${l?.organo.nombre ?? o.organo}

- **Título:** ${linea(l?.titulo ?? o.titulo)}
- **Enlace directo:** ${l?.enlace ? `[ficha en la plataforma](${fichaEnCastellano(l.enlace)})` : 'no consta'}
- **Presupuesto sin IVA (anuncio):** ${euros(l?.importes.presupuestoSinIva ?? o.presupuestoSinIva)} · **valor estimado:** ${euros(l?.importes.valorEstimado)}
- **Cierre (anuncio):** ${cierreTexto(l, null)}
- **Por qué está en la lista:** ${o.motivo}${o.pliegosNoDisponibles ? `\n- **Pliegos:** no disponibles. ${o.pliegosNoDisponibles}` : ''}
`;

const md = `# Licitaciones de desarrollo web, software e IA publicadas el ${fecha(oro.fecha)} por menos de 70.000 €

Reto práctico para Impulsax (FDE de licitaciones). Documento generado el ${fecha(new Date().toLocaleDateString('sv-SE'))} con \`scripts/documento-reto.ts\` a partir de los datos abiertos de la Plataforma de Contratación del Sector Público y de los pliegos.

## Resumen

- **Qué cuenta como "publicada el ${fecha(oro.fecha)}":** ${oro.criterio.fechaCuenta.charAt(0).toLowerCase()}${oro.criterio.fechaCuenta.slice(1)}.
- **Importe:** presupuesto base de licitación sin IVA inferior a ${euros(oro.criterio.importeMaximoSinIva)}. Se indica el valor estimado cuando lo supera.
- **Fuentes:** ${oro.criterio.fuentesCubiertas.map((f) => NOMBRE_FUENTE[f] ?? f).join(' y ')} (ZIP oficial de noviembre de 2026 y feed del día).
- **Resultado:** ${principales.length} licitaciones principales y ${frontera.length} casos frontera. De las principales, ${principales.length - pendientes.length} tienen ya su ficha sacada de los pliegos y ${pendientes.length} están pendientes de leer los pliegos.${conFicha.length > principales.length - pendientes.length ? '' : ' Los casos frontera aún no tienen ficha.'}

${tabla(principales)}

## Fichas de los pliegos

Cada dato lleva la página del pliego de donde sale. Lo que el pliego no dice aparece como "no consta en el pliego". Los pliegos de Cataluña están en catalán: la ficha va en castellano, y las citas en el idioma original están en los archivos \`ficha.json\`.

${principales.filter((x) => x.ficha).map(bloqueFicha).join('\n')}
## Sin ficha de pliegos

${pendientes.length ? pendientes.map(pendiente).join('\n') : 'Ninguna.'}

## Casos frontera

Relacionadas con el tema pero no del todo: contratos mixtos con hardware o telecomunicaciones, o servicios digitales que no son software.

${tabla(frontera)}

${frontera.filter((x) => x.ficha).map(bloqueFicha).join('\n')}
## Cómo se ha hecho

1. **Datos abiertos oficiales:** los ZIP mensuales de noviembre de las dos sindicaciones de la PLACSP (perfiles del contratante y plataformas agregadas) y el feed del día, leídos con un conector propio que valida cada licitación contra un esquema. Se respetan el robots.txt y las condiciones de cada plataforma: lo que no permite acceso automático se descargó a mano.
2. **Fecha:** el primer anuncio de licitación (DOC_CN) en el perfil del contratante es el día ${fecha(oro.fecha)}. Las republicadas ese día con un primer anuncio anterior quedan fuera.
3. **Tema:** filtro por CPV (72 y 48) y palabras clave, y después revisión a mano de todos los títulos del día, porque el filtro no detecta todo.
4. **Pliegos:** lectura de cada PCAP y PPT con IA (Claude Code). Cada dato va con su cita literal y su página, y un validador comprueba en código que las citas están en esa página del PDF, que los puntos suman el total y que importes y plazos cuadran con el anuncio.

${oro.notas.map((x) => `- ${x}`).join('\n')}
`;

await mkdir(dirname(values.salida), { recursive: true });
await writeFile(values.salida, md);
console.log(`${values.salida}: ${principales.length} principales (${principales.filter((x) => x.ficha).length} con ficha), ${frontera.length} frontera, ${pendientes.length} principales pendientes`);
const sinFeed = filas.filter((x) => !x.l).map((x) => x.o.expediente);
if (sinFeed.length) console.log(`Sin datos del feed: ${sinFeed.join(', ')}`);
