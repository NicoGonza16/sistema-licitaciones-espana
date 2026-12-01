// Datos del panel: una fila por licitación, con lo justo para filtrar y para la ficha.
// Función pura: recibe lo ya leído y validado, y no toca disco ni red.
import type { ConjuntoOro, FichaPliego, Licitacion } from '../contrato/index.ts';
import { reglasInformatica } from '../clasificacion/reglas.ts';
import { fichaEnCastellano } from '../documentos/enlaces.ts';
import type { ResultadoValidacion } from '../validador/ficha.ts';

export interface FichaEnPanel {
  ficha: FichaPliego['ficha'];
  validacion: ResultadoValidacion;
  documentos: { tipo: string; nombre: string; paginas: number }[];
}

export interface RegistroPanel {
  id: string;
  fuente: string;
  plataforma: string;
  zona: string;
  expediente: string | null;
  titulo: string;
  organo: string;
  administracion: string | null;
  tipoContrato: string | null;
  procedimiento: string | null;
  estado: string;
  importeSinIva: number | null;
  valorEstimado: number | null;
  cpv: string[];
  publicada: string | null;
  cierre: { fecha: string | null; hora: string | null; zona: string | null };
  enlace: string | null;
  documentos: { tipo: string; nombre: string | null; url: string }[];
  /** Criterios tal como vienen en el anuncio; se muestran solo si la ficha no trae baremo. */
  criteriosAnuncio: { descripcion: string; peso: number | null }[];
  informatica: { pasa: boolean; motivo: string };
  revision: { nivel: 'principal' | 'frontera'; motivo: string; pliegosNoDisponibles: string | null } | null;
  ficha: FichaEnPanel | null;
}

const PLATAFORMAS: [RegExp, string][] = [
  [/contractaciopublica\.cat|contractaciopublica\.gencat\.cat/, 'Cataluña'],
  [/contratacion\.euskadi\.eus/, 'Euskadi'],
  [/contratosdegalicia\.gal/, 'Galicia'],
  [/comunidad\.madrid/, 'Comunidad de Madrid'],
  [/navarra\.es/, 'Navarra'],
  [/juntadeandalucia\.es/, 'Andalucía'],
  [/larioja\.org/, 'La Rioja'],
  [/contrataciondelestado\.es|contrataciondelsectorpublico\.gob\.es/, 'Plataforma del Estado (PLACSP)'],
];

export function plataformaDe(enlace: string | null): string {
  if (!enlace) return 'Sin enlace';
  for (const [re, nombre] of PLATAFORMAS) if (re.test(enlace)) return nombre;
  try {
    return new URL(enlace).host;
  } catch {
    return 'Otra';
  }
}

const NOMBRE_FUENTE: Record<string, string> = {
  placsp_perfiles: 'Perfiles de la PLACSP',
  placsp_agregadas: 'Plataformas autonómicas (agregadas)',
};

export function construirRegistros(
  licitaciones: Licitacion[],
  oro: ConjuntoOro | null,
  fichas: Map<string, FichaEnPanel>,
): RegistroPanel[] {
  const revision = new Map(
    oro?.licitaciones.map((o) => [o.idOrigen, { nivel: o.nivel, motivo: o.motivo, pliegosNoDisponibles: o.pliegosNoDisponibles }]) ?? [],
  );
  return licitaciones.map((l) => {
    const r = reglasInformatica(l);
    const plataforma = plataformaDe(l.enlace);
    return {
      id: l.id,
      fuente: NOMBRE_FUENTE[l.fuente] ?? l.fuente,
      plataforma,
      zona: l.lugar ?? (plataforma.startsWith('Plataforma del Estado') ? 'Sin zona' : plataforma),
      expediente: l.expediente,
      titulo: l.titulo.replace(/\s+/g, ' ').trim(),
      organo: l.organo.nombre,
      administracion: l.organo.jerarquia.at(-2) ?? l.organo.jerarquia.at(-1) ?? null,
      tipoContrato: l.tipoContrato,
      procedimiento: l.procedimiento,
      estado: l.estado,
      importeSinIva: l.importes.presupuestoSinIva,
      valorEstimado: l.importes.valorEstimado,
      cpv: l.cpv,
      publicada: l.primeraPublicacion,
      cierre: { fecha: l.plazo.fecha, hora: l.plazo.hora?.slice(0, 5) ?? null, zona: l.plazo.zonaHoraria },
      enlace: l.enlace ? fichaEnCastellano(l.enlace) : null,
      documentos: l.documentos.filter((d) => d.url).map((d) => ({ tipo: d.tipo, nombre: d.nombre, url: d.url! })),
      criteriosAnuncio: l.criteriosFeed.flatMap((c) => (c.descripcion ? [{ descripcion: c.descripcion, peso: c.peso }] : [])),
      informatica: {
        pasa: r.pasa,
        motivo: r.porCpv ? `CPV ${l.cpv.filter((c) => /^(72|48)/.test(c)).join(', ')}` : r.palabras.length ? 'palabra clave en el título' : '',
      },
      revision: revision.get(l.idOrigen) ?? null,
      ficha: fichas.get(l.id) ?? null,
    };
  });
}
