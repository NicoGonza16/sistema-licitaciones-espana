// Primera capa del clasificador de relevancia: reglas baratas, sin IA.
// Son las del reto (scripts/02-filtrar.mjs). Se quedan cortas a propósito en algunos casos
// (p. ej. 300/2026/00590 o 2026-02), que son los que debe recuperar el clasificador con IA.
import type { Licitacion } from '../contrato/index.ts';

/** CPV 72: servicios TI. CPV 48: paquetes de software y sistemas de información. */
export const CPV_TI = [/^72/, /^48/];

/** Palabras clave en el título y los lotes, para lo que está mal codificado. */
export const PALABRAS_TI = [
  /\bweb\b/i, /p[aá]gina[s]? web/i, /\bportal(es)?\b/i, /sede electr[oó]nica/i,
  /\bsoftware\b/i, /aplicaci[oó]n(es)? (inform[aá]tica|m[oó]vil|web)/i, /\bapp\b/i,
  /plataforma (digital|web|tecnol[oó]gica|inform[aá]tica|online|on-line)/i,
  /programa(s)? inform[aá]tico/i, /sistema(s)? de informaci[oó]n/i, /desarrollo inform[aá]tico/i,
  /inteligencia artificial/i, /\bIA\b/, /machine learning/i, /aprendizaje autom[aá]tico/i,
  /chatbot/i, /asistente virtual/i, /\bLLM\b/i, /anal[ií]tica de datos/i,
  /licencia(s)? (de )?(uso )?(software|microsoft|oracle|adobe)/i,
  /mantenimiento (evolutivo|correctivo|del software|de la aplicaci)/i,
];

export interface ResultadoReglas {
  pasa: boolean;
  porCpv: boolean;
  palabras: string[];
}

export function reglasInformatica(l: Licitacion): ResultadoReglas {
  const porCpv = l.cpv.some((c) => CPV_TI.some((re) => re.test(c)));
  const texto = [l.titulo, ...l.lotes.map((x) => x.titulo)].filter(Boolean).join(' | ');
  const palabras = PALABRAS_TI.filter((re) => re.test(texto)).map((re) => re.source);
  return { pasa: porCpv || palabras.length > 0, porCpv, palabras };
}
