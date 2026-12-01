// Preparación de pliegos: guarda un PDF en pliegos/<fecha>/<expediente>/, saca su texto página
// a página y actualiza documentos.json. Lo usan el script preparar-pliegos (archivos descargados
// a mano), la descarga automática y el botón "Agregar PDF" del programa local.
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import type { Licitacion } from '../contrato/index.ts';
import { extraerPaginas, normalizar, sha256 } from './pdf.ts';

/** Un documento de cada tipo por expediente; los anexos de varios archivos se suben juntos en uno. */
export type TipoPreparado = 'PCAP' | 'PPT' | 'cuadro_resumen' | 'anexo';
export const TIPOS_PREPARADOS: TipoPreparado[] = ['PCAP', 'PPT', 'cuadro_resumen', 'anexo'];

export interface DocumentoPreparado {
  tipo: TipoPreparado;
  nombre: string;
  ruta: string;
  sha256: string;
  paginas: number;
  paginasSinTexto: number[];
}

export interface DocumentosExpediente {
  licitacionId: string;
  expediente: string | null;
  documentos: DocumentoPreparado[];
}

/** Carpeta de un expediente: el número sin caracteres que Windows no admite. */
export const carpetaDe = (l: Pick<Licitacion, 'expediente' | 'idOrigen'>) =>
  (l.expediente ?? `sin-expediente-${l.idOrigen.split('/').pop()}`).replace(/[\\/:*?"<>|]/g, '-');

/**
 * PCAP, PPT o cuadro resumen, por el nombre del archivo: primero el nombre que da el feed y,
 * si no coincide, palabras del nombre. La PLACSP antepone "DOC" y 14 cifras al descargar.
 */
export function tipoDe(archivo: string, l: Licitacion): TipoPreparado | null {
  const n = normalizar(archivo).replace(/^doc\d{14}/, '').replace(/ \(\d+\)(?=\.pdf$)/, '');
  if (/cuadro de caracteristicas|cuadro resumen|caratula|quadre de caracteristiques/.test(n)) return 'cuadro_resumen';
  const delFeed = l.documentos.find((d) => d.nombre && normalizar(d.nombre) === n);
  if (delFeed?.tipo === 'PCAP' || delFeed?.tipo === 'PPT' || delFeed?.tipo === 'anexo') return delFeed.tipo;
  if (/\banexos?\b|\bannex/.test(n)) return 'anexo';
  if (/\bppt|tecnic|prescrip|agiri/.test(n)) return 'PPT';
  if (/\bpca|administra|clausul|clausules|condiciones generales/.test(n)) return 'PCAP';
  return null;
}

export async function leerDocumentos(destino: string): Promise<DocumentosExpediente | null> {
  try {
    return JSON.parse(await readFile(join(destino, 'documentos.json'), 'utf8'));
  } catch {
    return null;
  }
}

/** Nombre de archivo seguro: sin rutas ni caracteres que Windows no admite. */
export function nombreSeguro(nombre: string): string {
  const limpio = basename(nombre.replace(/\\/g, '/')).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim();
  return (limpio || 'documento.pdf').toLowerCase().endsWith('.pdf') ? limpio || 'documento.pdf' : `${limpio}.pdf`;
}

/**
 * Guarda un PDF del expediente y saca su texto. Si ya había un documento del mismo tipo,
 * lo sustituye. Lanza un error si el archivo no es un PDF.
 */
export async function agregarPdf(
  dirFecha: string,
  l: Licitacion,
  nombre: string,
  datos: Uint8Array,
  tipo: TipoPreparado,
): Promise<DocumentoPreparado> {
  if (Buffer.from(datos.subarray(0, 5)).toString('latin1') !== '%PDF-') throw new Error(`"${nombre}" no es un PDF`);
  const destino = join(dirFecha, carpetaDe(l));
  await mkdir(destino, { recursive: true });
  const previos = (await leerDocumentos(destino))?.documentos ?? [];
  const archivo = nombreSeguro(nombre);
  const anterior = previos.find((d) => d.tipo === tipo);
  if (anterior && anterior.ruta !== archivo) await rm(join(destino, anterior.ruta), { force: true });

  const ruta = join(destino, archivo);
  await writeFile(ruta, datos);
  const paginas = await extraerPaginas(ruta);
  await writeFile(join(destino, `texto-${tipo}.json`), JSON.stringify(paginas));
  await writeFile(join(destino, `texto-${tipo}.txt`), paginas.map((p, n) => `=== Página ${n + 1} ===\n${p}`).join('\n\n'));
  const documento: DocumentoPreparado = {
    tipo,
    nombre: archivo,
    ruta: archivo,
    sha256: await sha256(ruta),
    paginas: paginas.length,
    paginasSinTexto: paginas.flatMap((p, n) => (p.trim().length < 20 ? [n + 1] : [])),
  };
  const documentos = [...previos.filter((d) => d.tipo !== tipo), documento].sort(
    (a, b) => TIPOS_PREPARADOS.indexOf(a.tipo) - TIPOS_PREPARADOS.indexOf(b.tipo),
  );
  const info: DocumentosExpediente = { licitacionId: l.id, expediente: l.expediente, documentos };
  await writeFile(join(destino, 'documentos.json'), JSON.stringify(info, null, 2) + '\n');
  await writeFile(join(destino, 'licitacion.json'), JSON.stringify(l, null, 2) + '\n');
  return documento;
}
