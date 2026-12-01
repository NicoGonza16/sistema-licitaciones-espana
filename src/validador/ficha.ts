// Comprobaciones en código de una ficha de pliego. No usa IA ni red.
// Errores: la ficha no se puede dar por buena. Avisos: hay que mirarlo, pero puede ser correcto.
import type { Cita, DocumentoPliego, FichaPliegoIA, Licitacion } from '../contrato/index.ts';
import { normalizar } from '../documentos/pdf.ts';

export interface ResultadoValidacion {
  errores: string[];
  avisos: string[];
}

/** Texto por páginas de cada documento analizado. */
export type TextosPorDocumento = Partial<Record<DocumentoPliego, string[]>>;

/** El cuadro resumen y los anexos suelen ir dentro del PCAP. */
const DONDE_BUSCAR: Record<DocumentoPliego, DocumentoPliego[]> = {
  PCAP: ['PCAP'],
  PPT: ['PPT'],
  cuadro_resumen: ['cuadro_resumen', 'PCAP'],
  anexo: ['anexo', 'PCAP', 'PPT'],
  otro: ['otro', 'PCAP', 'PPT', 'anexo', 'cuadro_resumen'],
};

/** Recorre todas las citas de la ficha con una etiqueta que dice de qué campo son. */
function* citas(f: FichaPliegoIA): Generator<[string, Cita]> {
  yield ['quePiden', f.quePiden.cita];
  for (const [bloque, campos] of [
    ['cuantoPagan', f.cuantoPagan],
    ['baremo', { formulaPrecio: f.baremo.formulaPrecio, bajaTemeraria: f.baremo.bajaTemeraria, umbralMinimoTecnico: f.baremo.umbralMinimoTecnico }],
    ['cierre', f.cierre],
    ['solvencia', f.solvencia],
  ] as const) {
    for (const [campo, d] of Object.entries(campos)) if (d.cita) yield [`${bloque}.${campo}`, d.cita];
  }
  for (const [i, c] of f.baremo.criterios.entries()) yield [`baremo.criterios[${i}] (${c.criterio})`, c.cita];
  for (const [i, d] of f.documentacion.entries()) if (d.cita) yield [`documentacion[${i}]`, d.cita];
}

/** Datos con valor pero sin cita, o con cita pero sin valor. */
function coherenciaValorCita(f: FichaPliegoIA, r: ResultadoValidacion) {
  for (const [bloque, campos] of [
    ['cuantoPagan', f.cuantoPagan],
    ['baremo', { formulaPrecio: f.baremo.formulaPrecio, bajaTemeraria: f.baremo.bajaTemeraria, umbralMinimoTecnico: f.baremo.umbralMinimoTecnico }],
    ['cierre', f.cierre],
    ['solvencia', f.solvencia],
  ] as const) {
    for (const [campo, d] of Object.entries(campos)) {
      if (d.valor != null && !d.cita) r.errores.push(`${bloque}.${campo}: tiene valor pero no cita`);
      if (d.valor == null && d.cita) r.avisos.push(`${bloque}.${campo}: tiene cita pero el valor es null`);
    }
  }
}

function comprobarCita(etiqueta: string, cita: Cita, textos: TextosPorDocumento, r: ResultadoValidacion) {
  const buscada = normalizar(cita.texto);
  if (buscada.length < 8) {
    r.avisos.push(`${etiqueta}: la cita es demasiado corta para comprobarla ("${cita.texto}")`);
    return;
  }
  const documentos = DONDE_BUSCAR[cita.documento].filter((d) => textos[d]);
  if (!documentos.length) {
    r.avisos.push(`${etiqueta}: no hay texto del documento ${cita.documento} para comprobar la cita`);
    return;
  }
  for (const doc of documentos) {
    const paginas = textos[doc]!.map(normalizar);
    // Está en la página i si está entera en ella, o si empieza en ella y acaba en la siguiente.
    const enPagina = (i: number) =>
      (paginas[i] ?? '').includes(buscada) ||
      (`${paginas[i] ?? ''} ${paginas[i + 1] ?? ''}`.includes(buscada) && !(paginas[i + 1] ?? '').includes(buscada));
    if (cita.pagina != null && enPagina(cita.pagina - 1)) return;
    const otra = paginas.findIndex((_, i) => enPagina(i));
    if (otra >= 0) {
      r.errores.push(`${etiqueta}: la cita está en ${doc} página ${otra + 1}, no en la ${cita.pagina ?? '(sin página)'}`);
      return;
    }
  }
  r.errores.push(`${etiqueta}: la cita no aparece en ${documentos.join(' ni ')} ("${cita.texto.slice(0, 80)}")`);
}

/** Mismo importe salvo redondeo: hasta 1 € o el 0,1 %. */
const mismoImporte = (a: number, b: number) => Math.abs(a - b) <= Math.max(1, Math.abs(b) * 0.001);
/** Mismo tipo impositivo con dos décimas de punto de margen (0,21 frente a 0,2102). */
const mismoTipo = (t: number, referencia: number) => Math.abs(t - referencia) <= 0.002;

export function validarFicha(f: FichaPliegoIA, textos: TextosPorDocumento, licitacion: Licitacion | null): ResultadoValidacion {
  const r: ResultadoValidacion = { errores: [], avisos: [] };
  coherenciaValorCita(f, r);
  for (const [etiqueta, cita] of citas(f)) comprobarCita(etiqueta, cita, textos, r);

  // Baremo: los puntos de los criterios generales suman la puntuación total.
  const generales = f.baremo.criterios.filter((c) => c.lote == null);
  const suma = generales.reduce((s, c) => s + (c.puntos ?? 0), 0);
  if (f.baremo.puntuacionTotal != null && generales.length && Math.abs(suma - f.baremo.puntuacionTotal) > 0.01) {
    r.errores.push(`baremo: los criterios suman ${suma} y la puntuación total es ${f.baremo.puntuacionTotal}`);
  }
  if (f.baremo.criterios.some((c) => c.puntos == null)) r.avisos.push('baremo: hay criterios sin puntos');
  if (!f.baremo.criterios.some((c) => c.tipo === 'automatico')) r.avisos.push('baremo: ningún criterio automático (¿y el precio?)');

  // Impuestos: IVA del 21 %, IGIC del 7 % o un tipo reducido que debe justificarse.
  const sin = f.cuantoPagan.presupuestoSinIva.valor;
  const con = f.cuantoPagan.presupuestoConIva.valor;
  if (sin != null && con != null && sin > 0) {
    const tipo = con / sin - 1;
    if (!mismoTipo(tipo, 0.21) && !mismoTipo(tipo, 0.07) && !mismoTipo(tipo, 0)) {
      r.avisos.push(`cuantoPagan: el impuesto implícito es del ${(tipo * 100).toFixed(2)} % (no es 21 % ni 7 %)`);
    }
  }

  // Comparación con los datos del feed.
  if (licitacion) {
    const feed = licitacion.importes.presupuestoSinIva;
    if (sin != null && feed != null && !mismoImporte(sin, feed)) {
      r.avisos.push(`cuantoPagan.presupuestoSinIva: el pliego dice ${sin} y el feed ${feed}`);
    }
    const fecha = f.cierre.fecha.valor;
    if (fecha && licitacion.plazo.fecha && fecha !== licitacion.plazo.fecha) {
      r.avisos.push(`cierre.fecha: el pliego dice ${fecha} y el feed ${licitacion.plazo.fecha} (puede haber ampliación o fórmula de días)`);
    }
    const hora = f.cierre.hora.valor?.slice(0, 5);
    if (hora && licitacion.plazo.hora && hora !== licitacion.plazo.hora.slice(0, 5)) {
      r.avisos.push(`cierre.hora: el pliego dice ${hora} y el feed ${licitacion.plazo.hora}`);
    }
    if (f.expediente !== licitacion.expediente) r.avisos.push(`expediente: la ficha dice ${f.expediente} y el feed ${licitacion.expediente}`);
  }
  if (fechaInvalida(f.cierre.fecha.valor)) r.errores.push(`cierre.fecha: "${f.cierre.fecha.valor}" no es AAAA-MM-DD`);
  if (f.cierre.hora.valor && !/^\d{2}:\d{2}$/.test(f.cierre.hora.valor)) r.errores.push(`cierre.hora: "${f.cierre.hora.valor}" no es HH:MM`);
  return r;
}

function fechaInvalida(v: string | null): boolean {
  return v != null && !/^\d{4}-\d{2}-\d{2}$/.test(v);
}
