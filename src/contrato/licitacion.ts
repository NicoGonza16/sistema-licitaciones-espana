// Licitación normalizada: lo que entrega cualquier conector, venga de la fuente que venga.
// Los nombres siguen los datos CODICE de la PLACSP; los conectores de TED, BOE o
// plataformas autonómicas traducen sus campos a esta misma forma.
import * as z from 'zod';
import { FuenteDatos, TipoDocumento } from './comun.ts';

/** Estado del expediente (ContractFolderStatusCode de CODICE). */
export const EstadoLicitacion = z.enum([
  'PRE', // anuncio previo
  'PUB', // en plazo de presentación
  'EV', // pendiente de adjudicación
  'ADJ', // adjudicada
  'RES', // resuelta / formalizada
  'ANUL', // anulada
  'desconocido',
]);
export type EstadoLicitacion = z.infer<typeof EstadoLicitacion>;

export const Organo = z.strictObject({
  nombre: z.string(),
  nif: z.string().nullable(),
  dir3: z.string().nullable(),
  jerarquia: z.array(z.string()).describe('Unidades superiores, de la inmediata hacia arriba'),
  perfilContratante: z.string().nullable(),
});

export const Importes = z.strictObject({
  presupuestoSinIva: z.number().nullable().describe('Presupuesto base de licitación sin IVA (TaxExclusiveAmount)'),
  presupuestoConIva: z
    .number()
    .nullable()
    .describe('Presupuesto base de licitación con impuestos (TotalAmount): IVA, o IGIC en Canarias, o IPSI en Ceuta y Melilla'),
  valorEstimado: z.number().nullable().describe('Valor estimado del contrato, con prórrogas y modificaciones (EstimatedOverallContractAmount)'),
  moneda: z.string(),
});

export const Plazo = z.strictObject({
  fecha: z.iso.date().nullable(),
  hora: z.string().nullable().describe('HH:MM o HH:MM:SS, hora local del órgano'),
  zonaHoraria: z
    .string()
    .nullable()
    .describe('Zona IANA en la que se expresa el plazo. En la PLACSP es la hora de la Plataforma (peninsular, Europe/Madrid), también para los órganos de Canarias'),
  texto: z.string().nullable(),
});

export const CriterioFeed = z.strictObject({
  tipo: z.string().nullable().describe('Código del tipo de criterio en la fuente'),
  descripcion: z.string().nullable(),
  peso: z.number().nullable(),
});

export const Lote = z.strictObject({
  id: z.string(),
  titulo: z.string().nullable(),
  presupuestoSinIva: z.number().nullable(),
  presupuestoConIva: z.number().nullable(),
  cpv: z.array(z.string()),
  criterios: z.array(CriterioFeed),
});

export const Anuncio = z.strictObject({
  tipo: z.string().describe('DOC_CN (licitación), DOC_CD (pliegos), DOC_PIN (previo), DOC_CAN_ADJ (adjudicación)…'),
  medio: z.string().nullable().describe('Dónde se publicó: perfil del contratante, DOUE, BOE…'),
  fecha: z.iso.date().nullable(),
});

export const DocumentoRef = z.strictObject({
  tipo: TipoDocumento,
  nombre: z.string().nullable(),
  url: z.string().nullable(),
});

export const Licitacion = z.strictObject({
  id: z.string().describe('`${fuente}:${idOrigen}`. Estable entre versiones'),
  fuente: FuenteDatos,
  idOrigen: z.string().describe('Identificador en la fuente: id de la entrada ATOM, número de publicación de TED…'),
  actualizada: z.iso.datetime({ offset: true }).describe('Fecha de esta versión en la fuente (updated del ATOM)'),
  enlace: z.string().nullable().describe('Enlace directo a la ficha pública'),
  expediente: z
    .string()
    .nullable()
    .describe('Número de expediente. null solo cuando la fuente no lo trae, como los anuncios previos (PRE) de Navarra'),
  titulo: z.string(),
  estado: EstadoLicitacion,
  organo: Organo,
  tipoContrato: z.string().nullable().describe('Etiqueta legible. Para filtrar, usa tipoContratoCodigo'),
  tipoContratoCodigo: z.string().nullable().describe('Código de la fuente sin traducir (TypeCode en CODICE)'),
  procedimiento: z.string().nullable().describe('Etiqueta legible. Para filtrar, usa procedimientoCodigo'),
  procedimientoCodigo: z.string().nullable().describe('Código de la fuente sin traducir (ProcedureCode en CODICE)'),
  importes: Importes,
  cpv: z.array(z.string()).describe('CPV del expediente y de todos sus lotes, sin repetir'),
  lugar: z.string().nullable(),
  duracion: z.string().nullable(),
  prorrogas: z.string().nullable(),
  plazo: Plazo,
  presentacion: z.string().nullable().describe('Electrónica, manual o ambas'),
  dondeSePresenta: z.string().nullable(),
  criteriosFeed: z.array(CriterioFeed).describe('Criterios tal como vienen en el feed. Los buenos salen del pliego'),
  lotes: z.array(Lote),
  anuncios: z.array(Anuncio),
  primeraPublicacion: z.iso
    .date()
    .nullable()
    .describe('Fecha del primer anuncio de licitación (DOC_CN en el perfil). Es la que cuenta como "publicada el día X"'),
  documentos: z.array(DocumentoRef),
  retirada: z.boolean().describe('true si la fuente la retiró del feed (deleted-entry)'),
});
export type Licitacion = z.infer<typeof Licitacion>;
