// Lectura de los archivos ATOM de la PLACSP sin cargarlos enteros en memoria.
// Cada archivo se lee en trozos y se corta en fragmentos <entry> y <at:deleted-entry>,
// que luego se parsean de uno en uno. Así se conserva también el XML original
// de cada entrada (el campo `bruto` de EntradaConector).
import { createReadStream } from 'node:fs';
import { readdir, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';

export type Fragmento =
  /** Una entrada completa, tal cual viene en el archivo. */
  | { tipo: 'entry' | 'deleted-entry'; xml: string }
  /** El archivo terminó en mitad de una entrada (descarga cortada). */
  | { tipo: 'incompleta'; xml: string }
  /** El archivo no tiene elemento <feed>: no es un ATOM (p. ej., una página de error guardada). */
  | { tipo: 'sin-feed' };

// Apertura de <entry> o <at:deleted-entry> (con o sin prefijo de espacio de nombres).
const APERTURA = String.raw`<((?:[A-Za-z_][\w.-]*:)?(entry|deleted-entry))(?=[\s>/])`;
const FEED = /<(?:[A-Za-z_][\w.-]*:)?feed[\s>]/;
// Lo que se guarda del final del búfer por si una etiqueta de apertura queda partida entre dos trozos.
const COLA = 200;

/** Corta un ATOM que llega en trozos de texto en sus entradas, en el orden del archivo. */
export async function* trocearAtom(trozos: AsyncIterable<string>): AsyncGenerator<Fragmento> {
  // Una expresión por llamada: lastIndex no se comparte entre lecturas simultáneas.
  const apertura = new RegExp(APERTURA, 'g');
  let bufer = '';
  let hayFeed = false;
  for await (const trozo of trozos) {
    bufer += trozo;
    if (!hayFeed && FEED.test(bufer)) hayFeed = true;
    let pos = 0;
    for (;;) {
      apertura.lastIndex = pos;
      const m = apertura.exec(bufer);
      if (!m) {
        pos = Math.max(pos, bufer.length - COLA);
        break;
      }
      const nombre = m[1]!;
      const inicio = m.index;
      const finApertura = bufer.indexOf('>', inicio);
      if (finApertura < 0) {
        pos = inicio;
        break;
      }
      let fin: number;
      if (bufer[finApertura - 1] === '/') {
        fin = finApertura + 1; // <at:deleted-entry ... /> sin contenido
      } else {
        const cierre = bufer.indexOf(`</${nombre}>`, finApertura);
        if (cierre < 0) {
          pos = inicio; // la entrada sigue en el siguiente trozo
          break;
        }
        fin = cierre + nombre.length + 3;
      }
      yield { tipo: m[2] === 'entry' ? 'entry' : 'deleted-entry', xml: bufer.slice(inicio, fin) };
      pos = fin;
    }
    bufer = bufer.slice(pos);
  }
  apertura.lastIndex = 0;
  const resto = apertura.exec(bufer);
  if (resto) yield { tipo: 'incompleta', xml: bufer.slice(resto.index) };
  if (!hayFeed) yield { tipo: 'sin-feed' };
}

/** Lee un archivo como texto UTF-8, en trozos de 1 MB. */
export function leerEnTrozos(ruta: string): AsyncIterable<string> {
  return createReadStream(ruta, { encoding: 'utf8', highWaterMark: 1 << 20 });
}

/**
 * Convierte la lista de rutas en la lista de archivos que hay que leer.
 * Las carpetas se recorren enteras (también subcarpetas) buscando .atom, en orden alfabético.
 * Un archivo indicado a mano se lee aunque no acabe en .atom, salvo los .zip, que hay que descomprimir antes.
 */
export async function listarArchivosAtom(rutas: string[]): Promise<string[]> {
  const salida: string[] = [];
  for (const ruta of rutas) {
    if (ruta.toLowerCase().endsWith('.zip')) {
      throw new Error(`${ruta}: descomprime el ZIP y pasa la carpeta; el conector no lee ZIP`);
    }
    if ((await stat(ruta)).isDirectory()) {
      const dentro = (await readdir(ruta, { recursive: true }))
        .filter((f) => f.toLowerCase().endsWith('.atom'))
        .sort()
        .map((f) => join(ruta, f));
      salida.push(...dentro);
    } else {
      salida.push(ruta);
    }
  }
  const vistos = new Set<string>();
  return salida.filter((f) => {
    const clave = process.platform === 'win32' ? resolve(f).toLowerCase() : resolve(f);
    if (vistos.has(clave)) return false;
    vistos.add(clave);
    return true;
  });
}
