// Traducción de una entrada ATOM de la PLACSP (formato CODICE) a la forma del contrato.
// La comparten las dos sindicaciones de la PLACSP: perfiles (643) y plataformas agregadas (1044).
// Porta la lógica de scripts/02-filtrar.mjs del reto: opciones del parser, lotes,
// anuncios, documentos, criterios y la regla del primer DOC_CN en el perfil.
import { XMLParser, XMLValidator } from 'fast-xml-parser';
import * as z from 'zod';
import { EstadoLicitacion, Licitacion } from '../../contrato/index.ts';
import type { EntradaConector, FuenteDatos } from '../../contrato/index.ts';
import type { Fragmento } from './atom.ts';

/** Fuentes que publican en formato CODICE. */
export type FuenteCodice = Extract<FuenteDatos, 'placsp_perfiles' | 'placsp_agregadas'>;

// Elementos que pueden repetirse: siempre como lista, aunque venga uno solo.
const SIEMPRE_LISTA = new Set([
  'entry', 'deleted-entry', 'link', 'ValidNoticeInfo', 'AdditionalPublicationStatus', 'AdditionalPublicationDocumentReference',
  'RequiredCommodityClassification', 'AwardingCriteria', 'ProcurementProjectLot', 'LegalDocumentReference',
  'TechnicalDocumentReference', 'AdditionalDocumentReference', 'GeneralDocument', 'PartyIdentification', 'ParentLocatedParty',
]);

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@',
  removeNSPrefix: true,
  parseTagValue: false, // todo como texto: los importes se convierten a mano
  // Sin esto fast-xml-parser 5 deja sin decodificar las referencias numéricas (&#xD;, &#241;),
  // que la PLACSP usa en títulos y descripciones.
  htmlEntities: true,
  isArray: (nombre, _ruta, _hoja, esAtributo) => !esAtributo && SIEMPRE_LISTA.has(nombre),
});

// Listas de códigos de CODICE (ContractCode, SyndicationTenderingProcessCode, TenderDeliveryCode).
// Un código que no esté aquí se deja tal cual viene.
const TIPO_CONTRATO: Record<string, string> = {
  '1': 'Suministros', '2': 'Servicios', '3': 'Obras', '7': 'Administrativo especial', '8': 'Privado',
  '21': 'Gestión de servicios públicos', '22': 'Concesión de servicios', '31': 'Concesión de obras públicas',
  '32': 'Concesión de obras', '40': 'Colaboración público-privada', '50': 'Patrimonial', '999': 'Otros',
};
const PROCEDIMIENTO: Record<string, string> = {
  '1': 'Abierto', '2': 'Restringido', '3': 'Negociado sin publicidad', '4': 'Negociado con publicidad',
  '5': 'Diálogo competitivo', '6': 'Contrato menor', '7': 'Derivado de acuerdo marco', '8': 'Concurso de proyectos',
  '9': 'Abierto simplificado', '10': 'Asociación para la innovación', '11': 'Derivado de asociación para la innovación',
  '12': 'Basado en sistema dinámico de adquisición', '13': 'Licitación con negociación', '100': 'Normas internas', '999': 'Otros',
};
const PRESENTACION: Record<string, string> = { '1': 'Electrónica', '2': 'Manual', '3': 'Manual y/o electrónica' };
const UNIDADES: Record<string, [string, string]> = {
  ANN: ['año', 'años'], MON: ['mes', 'meses'], WEE: ['semana', 'semanas'], DAY: ['día', 'días'],
};
const ESTADOS = new Set<string>(EstadoLicitacion.options);

/**
 * Zona horaria del plazo. La PLACSP registra y cierra los plazos en hora peninsular,
 * también para los órganos de Canarias: en noviembre de 2026, 1.014 licitaciones de órganos
 * canarios lo dicen en el propio plazo ("Hora peninsular (una hora menos en Canarias)"), y casi
 * todas las que hablan de "hora canaria" la dan como conversión de la hora de la Plataforma.
 * Por eso no se usa Atlantic/Canary en esta fuente. Ver el informe del conector.
 * En plataformas agregadas no hay órganos canarios (noviembre de 2026): si apareciera
 * una plataforma canaria, hay que comprobar en qué hora da sus plazos.
 */
const ZONA_PLAZO = 'Europe/Madrid';

type Nodo = Record<string, unknown>;

/** Baja por la ruta de elementos; si un nivel es una lista, sigue por el primero. */
function hijo(nodo: unknown, ...ruta: string[]): unknown {
  let actual = nodo;
  for (const clave of ruta) {
    if (Array.isArray(actual)) actual = actual[0];
    if (actual == null || typeof actual !== 'object') return undefined;
    actual = (actual as Nodo)[clave];
  }
  return actual;
}

/** Texto de un elemento o atributo, sin espacios sobrantes y con saltos de línea \n. Vacío → null. */
function txt(valor: unknown): string | null {
  if (valor == null) return null;
  if (Array.isArray(valor)) return txt(valor[0]);
  if (typeof valor === 'object') return txt((valor as Nodo)['#text']);
  const s = String(valor).replace(/\r\n?/g, '\n').trim();
  return s === '' ? null : s;
}

/** Importe o peso. Falta → null (nunca 0). Si no es un número se devuelve NaN y el contrato lo rechaza. */
function num(valor: unknown): number | null {
  const s = txt(valor);
  if (s == null) return null;
  return Number(/^-?\d+,\d+$/.test(s) ? s.replace(',', '.') : s);
}

function lista(valor: unknown): unknown[] {
  return valor == null ? [] : Array.isArray(valor) ? valor : [valor];
}

const noNulo = <T>(v: T | null): v is T => v != null;

function codigo(mapa: Record<string, string>, valor: unknown): string | null {
  const c = txt(valor);
  return c == null ? null : (mapa[c] ?? c);
}

function duracion(periodo: unknown): string | null {
  const medida = hijo(periodo, 'DurationMeasure');
  const n = txt(medida);
  if (n != null) {
    const unidad = txt(hijo(medida, '@unitCode'));
    const nombres = unidad ? UNIDADES[unidad] : undefined;
    return nombres ? `${n} ${n === '1' ? nombres[0] : nombres[1]}` : `${n} ${unidad ?? ''}`.trim();
  }
  const desde = txt(hijo(periodo, 'StartDate'));
  const hasta = txt(hijo(periodo, 'EndDate'));
  return desde || hasta ? `${desde ?? '?'} a ${hasta ?? '?'}` : null;
}

function criterios(terminos: unknown) {
  return lista(hijo(terminos, 'AwardingTerms', 'AwardingCriteria')).map((c) => ({
    tipo: txt(hijo(c, 'AwardingCriteriaTypeCode')),
    descripcion: txt(hijo(c, 'Description')),
    peso: num(hijo(c, 'WeightNumeric')),
  }));
}

function cpvs(proyecto: unknown): string[] {
  return lista(hijo(proyecto, 'RequiredCommodityClassification'))
    .map((c) => txt(hijo(c, 'ItemClassificationCode')))
    .filter(noNulo);
}

function identificador(party: unknown, esquema: string): string | null {
  const id = lista(hijo(party, 'PartyIdentification')).find((p) => txt(hijo(p, 'ID', '@schemeName')) === esquema);
  return txt(hijo(id, 'ID'));
}

/** Unidades superiores del órgano, de la inmediata hacia arriba. */
function jerarquia(lcp: unknown): string[] {
  const nombres: string[] = [];
  let nivel = hijo(lcp, 'ParentLocatedParty');
  while (nivel != null) {
    const nombre = txt(hijo(nivel, 'PartyName', 'Name'));
    if (nombre) nombres.push(nombre);
    nivel = hijo(nivel, 'ParentLocatedParty');
  }
  return nombres;
}

/**
 * Un anuncio por cada fecha de publicación. Si un medio no trae fecha (publicación pedida
 * pero aún no hecha, p. ej. en el DOUE), el anuncio va con fecha null.
 */
function anuncios(cfs: unknown) {
  const salida: { tipo: string | null; medio: string | null; fecha: string | null }[] = [];
  for (const aviso of lista(hijo(cfs, 'ValidNoticeInfo'))) {
    const tipo = txt(hijo(aviso, 'NoticeTypeCode'));
    const estados = lista(hijo(aviso, 'AdditionalPublicationStatus'));
    if (!estados.length) salida.push({ tipo, medio: null, fecha: null });
    for (const estado of estados) {
      const medio = txt(hijo(estado, 'PublicationMediaName'));
      const refs = lista(hijo(estado, 'AdditionalPublicationDocumentReference'));
      if (!refs.length) salida.push({ tipo, medio, fecha: null });
      for (const ref of refs) salida.push({ tipo, medio, fecha: txt(hijo(ref, 'IssueDate')) });
    }
  }
  return salida;
}

/**
 * Fecha del primer anuncio de licitación (DOC_CN) publicado en el perfil del contratante.
 * DOUE y BOE pueden ir en otras fechas. Si no hay ningún DOC_CN en el perfil, se usa el
 * primero en cualquier medio (misma regla que el script del reto).
 */
function primeraPublicacion(avisos: ReturnType<typeof anuncios>): string | null {
  const cn = avisos.filter((a) => a.tipo === 'DOC_CN' && a.fecha);
  const enPerfil = cn.filter((a) => /perfil/i.test(a.medio ?? ''));
  return (enPerfil.length ? enPerfil : cn).map((a) => a.fecha!).sort()[0] ?? null;
}

const TIPOS_DOCUMENTO = [
  ['LegalDocumentReference', 'PCAP'],
  ['TechnicalDocumentReference', 'PPT'],
  ['AdditionalDocumentReference', 'anexo'],
] as const;

function documentos(cfs: unknown) {
  const salida: { tipo: string; nombre: string | null; url: string | null }[] = [];
  for (const [elemento, tipo] of TIPOS_DOCUMENTO) {
    for (const ref of lista(hijo(cfs, elemento))) {
      const externa = hijo(ref, 'Attachment', 'ExternalReference');
      salida.push({ tipo, nombre: txt(hijo(ref, 'ID')) ?? txt(hijo(externa, 'FileName')), url: txt(hijo(externa, 'URI')) });
    }
  }
  // Documentos generales (memoria, acuerdo de inicio, actas…): el nombre legible va en FileName.
  for (const g of lista(hijo(cfs, 'GeneralDocument'))) {
    const ref = hijo(g, 'GeneralDocumentDocumentReference');
    const externa = hijo(ref, 'Attachment', 'ExternalReference');
    salida.push({ tipo: 'general', nombre: txt(hijo(externa, 'FileName')) ?? txt(hijo(ref, 'ID')), url: txt(hijo(externa, 'URI')) });
  }
  return salida;
}

/** Candidata con todas las claves del contrato; los valores los comprueba Licitacion.safeParse. */
type Candidata = { [K in keyof Licitacion]: unknown };

/** Pasa una entrada ya parseada a la forma del contrato, sin validar. */
function mapearEntrada(entrada: unknown, idOrigen: string, cfs: unknown, fuente: FuenteCodice): Candidata {
  const pp = hijo(cfs, 'ProcurementProject');
  const presupuesto = hijo(pp, 'BudgetAmount');
  const tp = hijo(cfs, 'TenderingProcess');
  const tt = hijo(cfs, 'TenderingTerms');
  const lcp = hijo(cfs, 'LocatedContractingParty');
  const party = hijo(lcp, 'Party');
  const plazo = hijo(tp, 'TenderSubmissionDeadlinePeriod');

  const lotes = lista(hijo(cfs, 'ProcurementProjectLot')).map((l) => ({
    id: txt(hijo(l, 'ID')),
    titulo: txt(hijo(l, 'ProcurementProject', 'Name')),
    presupuestoSinIva: num(hijo(l, 'ProcurementProject', 'BudgetAmount', 'TaxExclusiveAmount')),
    presupuestoConIva: num(hijo(l, 'ProcurementProject', 'BudgetAmount', 'TotalAmount')),
    cpv: cpvs(hijo(l, 'ProcurementProject')),
    criterios: criterios(hijo(l, 'TenderingTerms')),
  }));
  const importes = ['TaxExclusiveAmount', 'TotalAmount', 'EstimatedOverallContractAmount'].map((k) => hijo(presupuesto, k));
  const avisos = anuncios(cfs);
  const estado = txt(hijo(cfs, 'ContractFolderStatusCode'));
  const fechaPlazo = txt(hijo(plazo, 'EndDate'));
  const horaPlazo = txt(hijo(plazo, 'EndTime'));
  const enlace = lista(hijo(entrada, 'link')).map((l) => txt(hijo(l, '@href'))).find(noNulo) ?? null;

  return {
    id: `${fuente}:${idOrigen}`,
    fuente,
    idOrigen,
    actualizada: txt(hijo(entrada, 'updated')),
    enlace,
    expediente: txt(hijo(cfs, 'ContractFolderID')),
    titulo: txt(hijo(pp, 'Name')) ?? txt(hijo(entrada, 'title')),
    estado: estado && ESTADOS.has(estado) ? estado : 'desconocido',
    organo: {
      nombre: txt(hijo(party, 'PartyName', 'Name')),
      nif: identificador(party, 'NIF')?.toUpperCase() ?? null,
      dir3: identificador(party, 'DIR3'),
      jerarquia: jerarquia(lcp),
      perfilContratante: txt(hijo(lcp, 'BuyerProfileURIID')),
    },
    tipoContrato: codigo(TIPO_CONTRATO, hijo(pp, 'TypeCode')),
    tipoContratoCodigo: txt(hijo(pp, 'TypeCode')),
    procedimiento: codigo(PROCEDIMIENTO, hijo(tp, 'ProcedureCode')),
    procedimientoCodigo: txt(hijo(tp, 'ProcedureCode')),
    importes: {
      presupuestoSinIva: num(importes[0]),
      presupuestoConIva: num(importes[1]),
      valorEstimado: num(importes[2]),
      moneda: importes.map((i) => txt(hijo(i, '@currencyID'))).find(noNulo) ?? 'EUR',
    },
    cpv: [...new Set([...cpvs(pp), ...lotes.flatMap((l) => l.cpv)])],
    lugar: txt(hijo(pp, 'RealizedLocation', 'CountrySubentity')),
    duracion: duracion(hijo(pp, 'PlannedPeriod')),
    prorrogas: txt(hijo(pp, 'ContractExtension', 'OptionsDescription')),
    plazo: {
      fecha: fechaPlazo,
      hora: horaPlazo,
      zonaHoraria: fechaPlazo || horaPlazo ? ZONA_PLAZO : null,
      texto: txt(hijo(plazo, 'Description')),
    },
    presentacion: codigo(PRESENTACION, hijo(tp, 'SubmissionMethodCode')),
    dondeSePresenta: txt(hijo(tt, 'TenderRecipientParty', 'EndpointID')),
    criteriosFeed: criterios(tt),
    lotes,
    anuncios: avisos,
    primeraPublicacion: primeraPublicacion(avisos),
    documentos: documentos(cfs),
    retirada: false,
  };
}

function describirError(error: z.ZodError): string {
  return error.issues
    .map((i) => {
      const ruta = i.path.map((p, n) => (typeof p === 'number' ? `[${p}]` : n ? `.${String(p)}` : String(p))).join('');
      return `${ruta || '(raíz)'}: ${i.message}`;
    })
    .join('; ');
}

const Momento = z.iso.datetime({ offset: true });

/** Identificador sacado del texto, para poder registrar entradas que no se pueden parsear. */
function idDelTexto(bruto: string): string | null {
  return /<(?:[\w.-]+:)?id>([^<]*)<\//.exec(bruto)?.[1]?.trim() || /\bref="([^"]*)"/.exec(bruto)?.[1] || null;
}

/** Convierte un fragmento del ATOM en lo que emite el conector. Nunca lanza. */
export function convertirFragmento(fragmento: Fragmento, fuente: FuenteCodice): EntradaConector {
  if (fragmento.tipo === 'sin-feed') {
    return { tipo: 'invalida', idOrigen: null, error: 'el archivo no es un feed ATOM (no tiene <feed>)', bruto: '' };
  }
  const bruto = fragmento.xml;
  if (fragmento.tipo === 'incompleta') {
    return { tipo: 'invalida', idOrigen: idDelTexto(bruto), error: 'entrada cortada: el archivo termina antes de cerrarla', bruto };
  }
  // fast-xml-parser no comprueba que el XML esté bien formado; sin esto, una entrada rota
  // saldría como licitación con datos a medias.
  const xmlValido = XMLValidator.validate(bruto);
  if (xmlValido !== true) {
    return { tipo: 'invalida', idOrigen: idDelTexto(bruto), error: `XML mal formado: ${xmlValido.err.msg}`, bruto };
  }
  let doc: Nodo;
  try {
    doc = parser.parse(bruto) as Nodo;
  } catch (e) {
    return { tipo: 'invalida', idOrigen: idDelTexto(bruto), error: `XML ilegible: ${(e as Error).message}`, bruto };
  }

  if (fragmento.tipo === 'deleted-entry') {
    const borrada = hijo(doc, 'deleted-entry');
    const ref = txt(hijo(borrada, '@ref'));
    const cuando = txt(hijo(borrada, '@when'));
    if (!ref) return { tipo: 'invalida', idOrigen: null, error: 'deleted-entry sin ref', bruto };
    if (!cuando || !Momento.safeParse(cuando).success) {
      return { tipo: 'invalida', idOrigen: ref, error: `deleted-entry con when no válido: ${cuando ?? 'falta'}`, bruto };
    }
    return { tipo: 'retirada', idOrigen: ref, cuando };
  }

  const entrada = hijo(doc, 'entry');
  const idOrigen = txt(hijo(entrada, 'id'));
  if (!idOrigen) return { tipo: 'invalida', idOrigen: null, error: 'entrada sin <id>', bruto };
  const cfs = hijo(entrada, 'ContractFolderStatus');
  if (cfs == null || typeof cfs !== 'object') {
    return { tipo: 'invalida', idOrigen, error: 'entrada sin ContractFolderStatus', bruto };
  }
  const resultado = Licitacion.safeParse(mapearEntrada(entrada, idOrigen, cfs, fuente));
  if (!resultado.success) return { tipo: 'invalida', idOrigen, error: describirError(resultado.error), bruto };
  return { tipo: 'licitacion', licitacion: resultado.data, bruto };
}
