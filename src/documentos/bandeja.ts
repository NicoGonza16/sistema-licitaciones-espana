// "Buscar pliegos en Descargas": incorpora los PDF que el equipo ha descargado a mano y que
// coinciden por nombre con un pliego de las licitaciones vigiladas. Solo mira PDF cuyo nombre
// coincide con un documento del feed; el resto de archivos de la carpeta no se abren.
import { readdir, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import type { Licitacion } from '../contrato/index.ts';
import { agregarPdf, carpetaDe, leerDocumentos, tipoDe } from './preparar.ts';
import type { TipoPreparado } from './preparar.ts';
import { normalizar, sha256 } from './pdf.ts';

export interface ResultadoBandeja {
  archivo: string;
  expediente: string | null;
  estado: 'importado' | 'ya_estaba' | 'ambiguo' | 'error';
  detalle: string;
}

/** Nombre tal como lo da el feed: sin el "DOC" + 14 cifras de la PLACSP ni el " (1)" de las copias. */
const nombreBase = (archivo: string) => normalizar(archivo).replace(/^doc\d{14}/, '').replace(/ \(\d+\)(?=\.pdf$)/, '');

async function pdfsDe(carpeta: string): Promise<string[]> {
  const salida: string[] = [];
  for (const nombre of await readdir(carpeta)) {
    const ruta = join(carpeta, nombre);
    const info = await stat(ruta).catch(() => null);
    if (info?.isFile() && nombre.toLowerCase().endsWith('.pdf')) salida.push(ruta);
    else if (info?.isDirectory()) {
      // Un nivel de subcarpetas (p. ej. "1. CONMIX-03102026"), no más.
      for (const dentro of await readdir(ruta).catch(() => [] as string[])) {
        if (dentro.toLowerCase().endsWith('.pdf')) salida.push(join(ruta, dentro));
      }
    }
  }
  return salida;
}

export async function importarDesdeCarpeta(carpeta: string, vigiladas: Licitacion[], dirFecha: string): Promise<ResultadoBandeja[]> {
  // Índice: nombre del documento en el feed -> licitaciones que lo tienen.
  const indice = new Map<string, { l: Licitacion; tipoFeed: string }[]>();
  for (const l of vigiladas) {
    for (const d of l.documentos) {
      if (!d.nombre || !d.nombre.toLowerCase().endsWith('.pdf')) continue;
      const clave = nombreBase(d.nombre);
      indice.set(clave, [...(indice.get(clave) ?? []), { l, tipoFeed: d.tipo }]);
    }
  }
  const resultados: ResultadoBandeja[] = [];
  for (const ruta of await pdfsDe(carpeta)) {
    const archivo = ruta.slice(carpeta.length + 1);
    const candidatos = indice.get(nombreBase(ruta.split(/[\\/]/).at(-1)!));
    if (!candidatos) continue; // no es un pliego de las licitaciones vigiladas: ni se abre
    const distintas = [...new Map(candidatos.map((c) => [c.l.id, c])).values()];
    // Si ese mismo archivo (mismo contenido) ya está en alguna de ellas, no hay nada que hacer.
    const hash = await sha256(ruta);
    let yaEn: { expediente: string | null; tipo: string } | null = null;
    for (const c of distintas) {
      const doc = (await leerDocumentos(join(dirFecha, carpetaDe(c.l))))?.documentos.find((d) => d.sha256 === hash);
      if (doc) yaEn = { expediente: c.l.expediente, tipo: doc.tipo };
    }
    if (yaEn) {
      resultados.push({ archivo, expediente: yaEn.expediente, estado: 'ya_estaba', detalle: `ya estaba como ${yaEn.tipo}` });
      continue;
    }
    if (distintas.length > 1) {
      resultados.push({
        archivo,
        expediente: null,
        estado: 'ambiguo',
        detalle: `el nombre coincide con ${distintas.length} licitaciones (${distintas.map((c) => c.l.expediente).join(', ')}): súbelo con «Agregar PDF» en su ficha`,
      });
      continue;
    }
    const { l, tipoFeed } = distintas[0]!;
    const nombre = ruta.split(/[\\/]/).at(-1)!;
    const tipo: TipoPreparado | null = tipoFeed === 'PCAP' || tipoFeed === 'PPT' ? tipoFeed : tipoDe(nombre, { ...l, documentos: [] });
    if (!tipo) continue;
    try {
      const doc = await agregarPdf(dirFecha, l, nombre, await readFile(ruta), tipo);
      resultados.push({ archivo, expediente: l.expediente, estado: 'importado', detalle: `${doc.tipo}, ${doc.paginas} páginas` });
    } catch (e) {
      resultados.push({ archivo, expediente: l.expediente, estado: 'error', detalle: (e as Error).message });
    }
  }
  return resultados;
}
