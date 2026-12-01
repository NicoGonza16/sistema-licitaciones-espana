// Paso de IA 2: lee los pliegos de una licitación con la API de Claude y escribe su ficha.
// Se le pasa el texto ya extraído de los PDF, página a página (más barato que el PDF y las
// citas cuadran con lo que comprueba el validador). La respuesta es salida estructurada con
// el esquema FichaPliegoIA; después se valida en código y, si hay errores, se pide una corrección.
import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { copyFile, readFile, writeFile, access } from 'node:fs/promises';
import { join } from 'node:path';
import { FichaPliego, FichaPliegoIA } from '../contrato/index.ts';
import type { Licitacion } from '../contrato/index.ts';
import { leerDocumentos } from '../documentos/preparar.ts';
import { validarFicha } from '../validador/ficha.ts';
import type { ResultadoValidacion, TextosPorDocumento } from '../validador/ficha.ts';

export const MODELO_IA = 'claude-opus-5-5';
/** USD por token de claude-opus-5-5 (4 $ y 20 $ por millón; referencia de noviembre de 2026). */
const PRECIO = { entrada: 4 / 1e6, salida: 20 / 1e6 };
const RUTA_PROMPT = join(import.meta.dirname, 'prompts', 'lector-pliegos.md');

export function estadoIa(): { disponible: boolean; motivo: string | null; modelo: string } {
  const hayClave = Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
  return {
    disponible: hayClave,
    motivo: hayClave ? null : 'Falta la clave de la API de Claude: ponla en el archivo .env (ANTHROPIC_API_KEY=...) y vuelve a abrir el programa.',
    modelo: MODELO_IA,
  };
}

async function leerPrompt(): Promise<{ texto: string; version: string }> {
  const bruto = await readFile(RUTA_PROMPT, 'utf8');
  const version = /^version:\s*(\S+)/m.exec(bruto)?.[1] ?? 'sin-version';
  return { texto: bruto.replace(/^version:.*\n+/, ''), version };
}

async function textosDe(carpeta: string) {
  const info = await leerDocumentos(carpeta);
  if (!info?.documentos.length) throw new Error('Esta licitación no tiene PDF: descárgalos o súbelos primero');
  const textos: TextosPorDocumento = {};
  for (const d of info.documentos) textos[d.tipo] = JSON.parse(await readFile(join(carpeta, `texto-${d.tipo}.json`), 'utf8'));
  return { info, textos };
}

/** Estimación previa: el texto de los PDF en tokens (≈ 3,5 caracteres por token) más la respuesta. */
export async function estimarCoste(carpeta: string) {
  const { info, textos } = await textosDe(carpeta);
  const caracteres = Object.values(textos).flat().reduce((s, p) => s + p.length, 0);
  const entrada = Math.round(caracteres / 3.5) + 2500;
  const coste = (salida: number, veces: number) => Math.round((entrada * PRECIO.entrada + salida * PRECIO.salida) * veces * 100) / 100;
  return {
    documentos: info.documentos.map((d) => ({ tipo: d.tipo, paginas: d.paginas })),
    paginas: info.documentos.reduce((s, d) => s + d.paginas, 0),
    tokensEntrada: entrada,
    // Mínimo: una pasada con respuesta corta. Máximo: dos pasadas (con corrección) y respuesta larga.
    costeUsd: { min: Math.max(0.01, coste(6000, 1)), max: Math.max(0.02, coste(24000, 2)) },
    modelo: MODELO_IA,
  };
}

function mensajeUsuario(l: Licitacion, info: NonNullable<Awaited<ReturnType<typeof leerDocumentos>>>, textos: TextosPorDocumento) {
  const anuncio = {
    expediente: l.expediente,
    titulo: l.titulo,
    organo: l.organo.nombre,
    importes: l.importes,
    plazo: l.plazo,
    duracion: l.duracion,
    procedimiento: l.procedimiento,
    criteriosDelAnuncio: l.criteriosFeed,
  };
  const bloques: Anthropic.Beta.BetaContentBlockParam[] = info.documentos.map((d) => ({
    type: 'text',
    text: `### Documento ${d.tipo}: ${d.nombre}\n\n${(textos[d.tipo] ?? []).map((p, i) => `=== Página ${i + 1} ===\n${p}`).join('\n\n')}`,
  }));
  bloques.push({
    type: 'text',
    text: `Datos del anuncio oficial, para comparar:\n${JSON.stringify(anuncio, null, 2)}\n\nEscribe la ficha de esta licitación con el esquema indicado.`,
  });
  return bloques;
}

export interface ResultadoAnalisis {
  ficha: FichaPliego;
  validacion: ResultadoValidacion;
  costeUsd: number;
  copiaAnterior: string | null;
}

/**
 * Lee los pliegos ya preparados de la carpeta, pide la ficha a Claude, la valida y la guarda
 * en ficha.json. Si había una ficha, la deja en ficha.anterior.json.
 */
export async function analizarPliegos(carpeta: string, l: Licitacion, cliente: Anthropic = new Anthropic()): Promise<ResultadoAnalisis> {
  const { info, textos } = await textosDe(carpeta);
  const prompt = await leerPrompt();
  const mensajes: Anthropic.Beta.BetaMessageParam[] = [{ role: 'user', content: mensajeUsuario(l, info, textos) }];
  let coste = 0;

  async function pedirFicha() {
    const stream = cliente.beta.messages.stream({
      model: MODELO_IA,
      max_tokens: 48000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: prompt.texto,
      cache_control: { type: 'ephemeral' },
      output_config: { effort: 'high', format: betaZodOutputFormat(FichaPliegoIA) },
      messages: mensajes,
    });
    const respuesta = await stream.finalMessage();
    coste += respuesta.usage.input_tokens * PRECIO.entrada + respuesta.usage.output_tokens * PRECIO.salida;
    if (respuesta.stop_reason === 'refusal') throw new Error('El modelo no ha querido analizar este pliego');
    if (respuesta.stop_reason === 'max_tokens') throw new Error('La respuesta se cortó por larga: vuelve a intentarlo');
    if (!respuesta.parsed_output) throw new Error('La respuesta no tiene la forma de una ficha');
    return { respuesta, ficha: FichaPliegoIA.parse(respuesta.parsed_output) };
  }

  let { respuesta, ficha } = await pedirFicha();
  let validacion = validarFicha(ficha, textos, l);
  if (validacion.errores.length) {
    // Una corrección como mucho: se le devuelven los errores del validador.
    mensajes.push({ role: 'assistant', content: respuesta.content as Anthropic.Beta.BetaContentBlockParam[] });
    mensajes.push({
      role: 'user',
      content: `El validador ha encontrado estos errores en la ficha:\n${validacion.errores.map((e) => `- ${e}`).join('\n')}\n\nCorrígelos (copia las citas literalmente del texto y con su página) y devuelve la ficha completa.`,
    });
    ({ respuesta, ficha } = await pedirFicha());
    validacion = validarFicha(ficha, textos, l);
  }

  const guardada = FichaPliego.parse({
    meta: {
      licitacionId: info.licitacionId,
      documentos: info.documentos.map(({ tipo, nombre, sha256 }) => ({ tipo, nombre, sha256 })),
      modelo: respuesta.model,
      versionPrompt: prompt.version,
      extraidaEn: new Date().toISOString(),
    },
    ficha,
  });
  const destino = join(carpeta, 'ficha.json');
  let copiaAnterior: string | null = null;
  if (await access(destino).then(() => true, () => false)) {
    copiaAnterior = join(carpeta, 'ficha.anterior.json');
    await copyFile(destino, copiaAnterior);
  }
  await writeFile(destino, JSON.stringify(guardada, null, 2) + '\n');
  return { ficha: guardada, validacion, costeUsd: Math.round(coste * 100) / 100, copiaAnterior };
}
