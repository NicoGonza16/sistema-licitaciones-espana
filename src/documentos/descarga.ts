// Descarga automática de pliegos, solo de plataformas autorizadas y respetando su robots.txt.
// La lista POLITICAS es la decisión del equipo sobre cada plataforma (ver CLAUDE.md, reglas
// de fuentes). Antes de cada descarga se vuelve a leer el robots.txt de la plataforma.
import type { Licitacion } from '../contrato/index.ts';
import { agregarPdf, tipoDe } from './preparar.ts';
import type { DocumentoPreparado, TipoPreparado } from './preparar.ts';
import { analizarRobots, rutaPermitida } from './robots.ts';
import type { Robots } from './robots.ts';

export interface PoliticaPlataforma {
  host: string;
  nombre: string;
  /** true solo cuando el equipo ha revisado robots.txt y condiciones de uso. */
  autorizada: boolean;
  motivo: string;
  /** Segundos mínimos entre peticiones, aunque el robots.txt no pida nada. */
  esperaMinima: number;
  /** Franja horaria (hora peninsular) en la que la plataforma pide que se descargue. */
  horario?: { desde: string; hasta: string };
}

export const POLITICAS: PoliticaPlataforma[] = [
  {
    host: 'contractaciopublica.cat',
    nombre: 'Cataluña',
    autorizada: true,
    // Visit-time 18:00-07:00 sin zona: 20:00-07:00 peninsular cumple tanto si es UTC como hora de Madrid.
    motivo: 'robots.txt Allow: /, Crawl-delay 1, Request-rate 60/1m, Visit-time 18:00-07:00; reutilización Ley 37/2007 (docs/fuentes/descarga-pliegos-autonomicas.md, 28/11/2026)',
    esperaMinima: 2,
    horario: { desde: '20:00', hasta: '07:00' },
  },
  {
    host: 'www.contratacion.euskadi.eus',
    nombre: 'Euskadi',
    autorizada: true,
    motivo: 'robots.txt sin Disallow general; se comprueba cada URL. Sin licencia expresa: conviene confirmarlo con opendata@euskadi.eus (docs/fuentes/descarga-pliegos-autonomicas.md, 28/11/2026)',
    esperaMinima: 3,
  },
  {
    host: 'hacienda.navarra.es',
    nombre: 'Navarra',
    autorizada: false,
    motivo: 'el feed no trae enlaces a pliegos y no se pudo leer el aviso legal; pedir permiso a navarra@navarra.es',
    esperaMinima: 3,
  },
  {
    host: 'contrataciondelestado.es',
    nombre: 'Plataforma del Estado',
    autorizada: false,
    motivo: 'robots.txt: Disallow: /. Pendiente de permiso de Hacienda (datos.abiertos@hacienda.gob.es)',
    esperaMinima: 2,
  },
  {
    host: 'contrataciondelsectorpublico.gob.es',
    nombre: 'Plataforma del Estado',
    autorizada: false,
    motivo: 'robots.txt: Disallow: /. Pendiente de permiso de Hacienda (datos.abiertos@hacienda.gob.es)',
    esperaMinima: 2,
  },
  {
    host: 'www.contratosdegalicia.gal',
    nombre: 'Galicia',
    autorizada: false,
    motivo: 'robots.txt prohíbe todo salvo la portada',
    esperaMinima: 2,
  },
];

export const politicaDe = (host: string) => POLITICAS.find((p) => p.host === host) ?? null;
export const hostsAutorizados = () => POLITICAS.filter((p) => p.autorizada).map((p) => p.host);

export const AGENTE = 'sistema-licitaciones/0.3 (descarga de pliegos publicados para estudiar licitaciones)';

export interface ResultadoDescarga {
  documento: string;
  url: string;
  estado: 'descargado' | 'simulado' | 'no_autorizada' | 'fuera_de_horario' | 'bloqueado_por_robots' | 'omitido' | 'error';
  detalle: string;
  preparado?: DocumentoPreparado;
}

export interface OpcionesDescarga {
  dirFecha: string;
  simular?: boolean;
  /** Para pruebas: sustituyen a fetch, a la espera y al reloj. */
  pedir?: typeof fetch;
  dormir?: (ms: number) => Promise<void>;
  ahora?: () => Date;
}

const robotsEnMemoria = new Map<string, { robots: Robots; leido: number }>();
const ultimaPeticion = new Map<string, number>();

/** Para pruebas: olvida los robots.txt leídos y las últimas peticiones. */
export function olvidarMemoria() {
  robotsEnMemoria.clear();
  ultimaPeticion.clear();
}

function horaPeninsular(fecha: Date): string {
  return fecha.toLocaleTimeString('es-ES', { timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit', hour12: false });
}

export function dentroDeHorario(h: { desde: string; hasta: string }, ahora: Date): boolean {
  const t = horaPeninsular(ahora);
  return h.desde <= h.hasta ? t >= h.desde && t < h.hasta : t >= h.desde || t < h.hasta;
}

export async function descargarDocumentos(l: Licitacion, o: OpcionesDescarga): Promise<ResultadoDescarga[]> {
  const pedir = o.pedir ?? fetch;
  const dormir = o.dormir ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const ahora = o.ahora ?? (() => new Date());
  const resultados: ResultadoDescarga[] = [];
  const tiposHechos = new Set<TipoPreparado>();

  async function esperarTurno(host: string, segundos: number) {
    const desde = Date.now() - (ultimaPeticion.get(host) ?? 0);
    if (desde < segundos * 1000) await dormir(segundos * 1000 - desde);
    ultimaPeticion.set(host, Date.now());
  }

  async function robotsDe(origen: URL, politica: PoliticaPlataforma): Promise<Robots> {
    const enMemoria = robotsEnMemoria.get(origen.host);
    if (enMemoria && Date.now() - enMemoria.leido < 3600_000) return enMemoria.robots;
    await esperarTurno(origen.host, politica.esperaMinima);
    const res = await pedir(new URL('/robots.txt', origen), { headers: { 'User-Agent': AGENTE } });
    // Sin robots.txt (404) no hay restricciones; cualquier otro error, por prudencia, lo prohíbe todo.
    const robots = res.ok ? analizarRobots(await res.text()) : res.status === 404 ? analizarRobots('') : analizarRobots('User-agent: *\nDisallow: /');
    robotsEnMemoria.set(origen.host, { robots, leido: Date.now() });
    return robots;
  }

  for (const d of l.documentos) {
    const nombre = d.nombre ?? d.tipo;
    if (!d.url) continue;
    // El PCAP y el PPT los marca el feed. El resto ("anexo" o "general" en el feed: declaraciones,
    // memorias, modelos…) solo se baja si su nombre dice que es el cuadro de características o los anexos.
    const tipo = d.tipo === 'PCAP' || d.tipo === 'PPT' ? d.tipo : tipoDe(nombre, { ...l, documentos: [] });
    if (!tipo || (tipo === 'anexo' && !/\.pdf$/i.test(nombre))) {
      resultados.push({ documento: nombre, url: d.url, estado: 'omitido', detalle: 'no es un pliego en PDF (PCAP, PPT, cuadro o anexo)' });
      continue;
    }
    if (tiposHechos.has(tipo)) {
      resultados.push({ documento: nombre, url: d.url, estado: 'omitido', detalle: `ya hay un ${tipo}` });
      continue;
    }
    const url = new URL(d.url);
    const politica = politicaDe(url.host);
    if (!politica?.autorizada) {
      resultados.push({ documento: nombre, url: d.url, estado: 'no_autorizada', detalle: politica?.motivo ?? `${url.host} no está revisada para descarga automática` });
      continue;
    }
    if (politica.horario && !dentroDeHorario(politica.horario, ahora())) {
      resultados.push({
        documento: nombre,
        url: d.url,
        estado: 'fuera_de_horario',
        detalle: `${politica.nombre} pide descargar entre las ${politica.horario.desde} y las ${politica.horario.hasta} (hora peninsular)`,
      });
      continue;
    }
    try {
      const robots = await robotsDe(url, politica);
      if (!rutaPermitida(robots, url.pathname + url.search)) {
        resultados.push({ documento: nombre, url: d.url, estado: 'bloqueado_por_robots', detalle: 'el robots.txt de la plataforma no permite esta ruta' });
        continue;
      }
      if (o.simular) {
        tiposHechos.add(tipo);
        resultados.push({ documento: nombre, url: d.url, estado: 'simulado', detalle: `se descargaría como ${tipo}` });
        continue;
      }
      await esperarTurno(url.host, Math.max(politica.esperaMinima, robots.esperaSegundos ?? 0));
      const res = await pedir(url, { headers: { 'User-Agent': AGENTE } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const datos = new Uint8Array(await res.arrayBuffer());
      const preparado = await agregarPdf(o.dirFecha, l, nombre, datos, tipo);
      tiposHechos.add(tipo);
      resultados.push({ documento: nombre, url: d.url, estado: 'descargado', detalle: `${tipo}, ${preparado.paginas} páginas`, preparado });
    } catch (e) {
      resultados.push({ documento: nombre, url: d.url, estado: 'error', detalle: (e as Error).message });
    }
  }
  return resultados;
}
