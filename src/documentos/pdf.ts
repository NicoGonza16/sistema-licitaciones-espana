// Texto de un PDF, página a página, sin conexión. Lo usan el validador de fichas (para
// comprobar que cada cita está en su página) y la preparación de pliegos.
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

/** Texto de cada página (índice 0 = página 1). Una página escaneada sin texto sale vacía. */
export async function extraerPaginas(ruta: string): Promise<string[]> {
  const datos = new Uint8Array(await readFile(ruta));
  const tarea = getDocument({ data: datos, useSystemFonts: true, verbosity: 0 });
  const doc = await tarea.promise;
  try {
    const paginas: string[] = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const contenido = await (await doc.getPage(i)).getTextContent();
      let texto = '';
      for (const item of contenido.items) {
        if (!('str' in item)) continue;
        texto += item.str + (item.hasEOL ? '\n' : '');
      }
      paginas.push(texto);
    }
    return paginas;
  } finally {
    await tarea.destroy();
  }
}

export async function sha256(ruta: string): Promise<string> {
  return createHash('sha256').update(await readFile(ruta)).digest('hex');
}

/**
 * Normaliza texto para comparar citas: minúsculas, sin acentos ni apóstrofos tipográficos,
 * sin guiones de partición al final de línea y con todos los espacios iguales.
 */
export function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’‘´`]/g, "'")
    .replace(/[“”«»]/g, '"')
    .replace(/[‐-―]/g, '-')
    .replace(/-\s*\n\s*/g, '')
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .trim();
}
