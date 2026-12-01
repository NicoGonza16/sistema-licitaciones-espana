// "Buscar licitaciones nuevas": lee el feed ATOM del día de las dos sindicaciones de la PLACSP.
// Reglas (CLAUDE.md): solo la URL que datos.gob.es publica como distribución del dataset, una
// petición por feed, sin seguir los enlaces `next`, y como mucho una consulta cada 15 minutos.
// Las licitaciones se reparten por fecha de primera publicación en datos/<fuente>/licitaciones-<fecha>.json.
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Licitacion } from '../contrato/index.ts';
import type { FuenteDatos } from '../contrato/index.ts';
import { conectorPlacspPerfiles } from '../conectores/placsp_perfiles/index.ts';
import { conectorPlacspAgregadas } from '../conectores/placsp_agregadas/index.ts';
import { reglasInformatica } from '../clasificacion/reglas.ts';

const AGENTE = 'sistema-licitaciones/0.3 (lectura del feed de datos abiertos de la PLACSP, una vez cada 15 minutos como máximo)';
const MINUTOS_ENTRE_CONSULTAS = 15;
/**
 * El feed del día trae también cambios de licitaciones antiguas (adjudicaciones, correcciones…).
 * Solo cuentan como nuevas las publicadas por primera vez en estos últimos días; el resto se cuenta aparte.
 */
export const DIAS_VENTANA = 10;

export const SINDICACIONES = [
  {
    fuente: 'placsp_perfiles' as const,
    nombre: 'Perfiles de la PLACSP',
    dataset: 'e05250001-licitaciones-publicadas-en-los-perfiles-del-contratante-ubicados-en-la-plataforma-de-contratacion-del-sector-publico-excluyendo-los-contratos-menores',
    conector: conectorPlacspPerfiles,
  },
  {
    fuente: 'placsp_agregadas' as const,
    nombre: 'Plataformas autonómicas (agregadas)',
    dataset: 'e05250001-licitaciones-publicadas-en-la-plataforma-mediante-mecanismos-de-agregacion-excluyendo-los-contratos-menores',
    conector: conectorPlacspAgregadas,
  },
];
const HOSTS_FEED = new Set(['contrataciondelsectorpublico.gob.es', 'contrataciondelestado.es']);

export interface ResultadoBusqueda {
  consultado: string;
  deCache: boolean;
  fuentes: {
    fuente: FuenteDatos;
    nombre: string;
    entradas: number;
    nuevas: number;
    actualizadas: number;
    /** Cambios de licitaciones publicadas antes de la ventana: no se guardan como nuevas. */
    antiguas: number;
    error: string | null;
  }[];
  porFecha: { fecha: string; total: number; informatica: number; informaticaHasta70k: number }[];
}

export interface OpcionesBusqueda {
  raiz: string;
  pedir?: typeof fetch;
  dormir?: (ms: number) => Promise<void>;
  ahora?: () => Date;
}

const rutaLicitaciones = (raiz: string, fuente: string, fecha: string) => join(raiz, 'datos', fuente, `licitaciones-${fecha}.json`);

async function leerJson<T>(ruta: string, porDefecto: T): Promise<T> {
  try {
    return JSON.parse(await readFile(ruta, 'utf8'));
  } catch {
    return porDefecto;
  }
}

/** Fechas con datos (de la más reciente a la más antigua). */
export async function jornadasDisponibles(raiz: string): Promise<string[]> {
  const fechas = new Set<string>();
  for (const s of SINDICACIONES) {
    const dir = join(raiz, 'datos', s.fuente);
    for (const f of await readdir(dir).catch(() => [] as string[])) {
      const m = /^licitaciones-(\d{4}-\d{2}-\d{2})\.json$/.exec(f);
      if (m) fechas.add(m[1]!);
    }
  }
  return [...fechas].sort().reverse();
}

export async function ultimaBusqueda(raiz: string): Promise<ResultadoBusqueda | null> {
  return leerJson<ResultadoBusqueda | null>(join(raiz, 'datos', 'feeds', 'ultima-busqueda.json'), null);
}

/** URL del feed ATOM que datos.gob.es publica como distribución del dataset. */
async function urlDelFeed(pedir: typeof fetch, dataset: string): Promise<string> {
  const res = await pedir(`https://datos.gob.es/apidata/catalog/dataset/${dataset}`, { headers: { Accept: 'application/json', 'User-Agent': AGENTE } });
  if (!res.ok) throw new Error(`datos.gob.es respondió ${res.status}`);
  const ficha = (await res.json()) as { result?: { items?: { distribution?: unknown }[] } };
  const distribuciones = ([] as { format?: { value?: string }; accessURL?: string }[]).concat(
    (ficha.result?.items?.[0]?.distribution as never) ?? [],
  );
  const atom = distribuciones.find((d) => d.format?.value === 'application/atom+xml' && d.accessURL);
  if (!atom?.accessURL) throw new Error('datos.gob.es no lista ningún feed ATOM para este dataset');
  if (!HOSTS_FEED.has(new URL(atom.accessURL).host)) throw new Error(`el feed apunta a un dominio inesperado: ${new URL(atom.accessURL).host}`);
  return atom.accessURL;
}

type Fila = ResultadoBusqueda['fuentes'][number];

/**
 * Añade licitaciones a la jornada datos/<fuente>/licitaciones-<fecha>.json, que es lo que lee el
 * panel. Fusiona por id con lo que ya hubiera: entra la nueva o la versión más reciente.
 * La usan "Buscar licitaciones nuevas" y `scripts/leer-placsp.ts --guardar`. No accede a la red.
 */
export async function guardarEnJornada(raiz: string, fuente: string, fecha: string, licitaciones: Licitacion[]) {
  const ruta = rutaLicitaciones(raiz, fuente, fecha);
  const actuales = Licitacion.array().parse(await leerJson(ruta, []));
  const porId = new Map(actuales.map((l) => [l.id, l]));
  let nuevas = 0;
  let actualizadas = 0;
  for (const l of licitaciones) {
    const previa = porId.get(l.id);
    if (!previa) nuevas++;
    else if (Date.parse(l.actualizada) > Date.parse(previa.actualizada)) actualizadas++;
    else continue;
    porId.set(l.id, l);
  }
  await mkdir(join(raiz, 'datos', fuente), { recursive: true });
  await writeFile(ruta, JSON.stringify([...porId.values()]));
  return { ruta, nuevas, actualizadas, total: porId.size };
}

/**
 * Incorpora un feed ATOM ya descargado: reparte sus licitaciones recientes por fecha de primera
 * publicación en datos/<fuente>/licitaciones-<fecha>.json. No accede a la red.
 */
export async function incorporarFeed(
  raiz: string,
  s: (typeof SINDICACIONES)[number],
  archivo: string,
  consultado: Date,
  fila: Fila,
  fechasTocadas: Set<string>,
) {
  const desde = new Date(consultado.getTime() - DIAS_VENTANA * 86_400_000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });
  const ultimas = new Map<string, Licitacion>();
  for await (const e of s.conector.leerArchivos([archivo])) {
    if (e.tipo !== 'licitacion') continue;
    fila.entradas++;
    const previa = ultimas.get(e.licitacion.id);
    if (!previa || Date.parse(e.licitacion.actualizada) > Date.parse(previa.actualizada)) ultimas.set(e.licitacion.id, e.licitacion);
  }
  const porFecha = new Map<string, Licitacion[]>();
  for (const l of ultimas.values()) {
    if (!l.primeraPublicacion || l.primeraPublicacion < desde) {
      fila.antiguas++;
      continue;
    }
    porFecha.set(l.primeraPublicacion, [...(porFecha.get(l.primeraPublicacion) ?? []), l]);
  }
  for (const [fecha, nuevas] of porFecha) {
    const r = await guardarEnJornada(raiz, s.fuente, fecha, nuevas);
    fila.nuevas += r.nuevas;
    fila.actualizadas += r.actualizadas;
    fechasTocadas.add(fecha);
  }
}

/** Resumen por jornada de las fechas tocadas. */
export async function resumenPorFecha(raiz: string, fechas: Set<string>): Promise<ResultadoBusqueda['porFecha']> {
  const salida: ResultadoBusqueda['porFecha'] = [];
  for (const fecha of [...fechas].sort().reverse()) {
    const todas: Licitacion[] = [];
    for (const s of SINDICACIONES) todas.push(...Licitacion.array().parse(await leerJson(rutaLicitaciones(raiz, s.fuente, fecha), [])));
    const informatica = todas.filter((l) => reglasInformatica(l).pasa);
    salida.push({
      fecha,
      total: todas.length,
      informatica: informatica.length,
      informaticaHasta70k: informatica.filter((l) => (l.importes.presupuestoSinIva ?? Infinity) < 70000).length,
    });
  }
  return salida;
}

export async function buscarNuevas(o: OpcionesBusqueda): Promise<ResultadoBusqueda> {
  const pedir = o.pedir ?? fetch;
  const dormir = o.dormir ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const ahora = o.ahora ?? (() => new Date());
  const anterior = await ultimaBusqueda(o.raiz);
  if (anterior && ahora().getTime() - Date.parse(anterior.consultado) < MINUTOS_ENTRE_CONSULTAS * 60_000) {
    return { ...anterior, deCache: true };
  }

  const consultado = ahora();
  const sello = consultado.toISOString().replace(/[:.]/g, '-');
  const fechasTocadas = new Set<string>();
  const fuentes: ResultadoBusqueda['fuentes'] = [];
  for (const [i, s] of SINDICACIONES.entries()) {
    if (i > 0) await dormir(2000);
    const fila: Fila = { fuente: s.fuente, nombre: s.nombre, entradas: 0, nuevas: 0, actualizadas: 0, antiguas: 0, error: null };
    fuentes.push(fila);
    try {
      const url = await urlDelFeed(pedir, s.dataset);
      await dormir(2000);
      const res = await pedir(url, { headers: { 'User-Agent': AGENTE } });
      const xml = await res.text();
      if (!res.ok || !xml.includes('<feed')) throw new Error(`el feed no devolvió un ATOM (HTTP ${res.status})`);
      const dirFeed = join(o.raiz, 'datos', 'feeds', s.fuente);
      await mkdir(dirFeed, { recursive: true });
      const archivo = join(dirFeed, `${sello}.atom`);
      await writeFile(archivo, xml);
      await incorporarFeed(o.raiz, s, archivo, consultado, fila, fechasTocadas);
    } catch (e) {
      fila.error = (e as Error).message;
    }
  }

  const porFecha = await resumenPorFecha(o.raiz, fechasTocadas);
  const resultado: ResultadoBusqueda = { consultado: consultado.toISOString(), deCache: false, fuentes, porFecha };
  await mkdir(join(o.raiz, 'datos', 'feeds'), { recursive: true });
  await writeFile(join(o.raiz, 'datos', 'feeds', 'ultima-busqueda.json'), JSON.stringify(resultado, null, 2));
  return resultado;
}
