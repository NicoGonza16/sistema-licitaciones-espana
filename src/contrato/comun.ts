// Piezas compartidas por todo el contrato.
import * as z from 'zod';

/** Versión del contrato. Súbela cuando cambie la forma de cualquier esquema. */
export const VERSION_CONTRATO = '0.6.0';

/** De dónde viene una licitación. Cada valor es un conector en src/conectores/. */
export const FuenteDatos = z.enum([
  'placsp_perfiles', // PLACSP, sindicación 643: perfiles del contratante alojados en la Plataforma
  'placsp_agregadas', // PLACSP, plataformas agregadas: comunidades con plataforma propia
  'ted', // Diario Oficial de la UE (TED API v3)
  'boe', // BOE, sección V
  'galicia', // Plataforma de Contratos Públicos de Galicia
  'otra',
]);
export type FuenteDatos = z.infer<typeof FuenteDatos>;

/** Documento de un expediente, tal como lo publica la fuente. */
export const TipoDocumento = z.enum(['PCAP', 'PPT', 'anexo', 'general', 'otro']);
export type TipoDocumento = z.infer<typeof TipoDocumento>;

/** Parte del pliego de la que sale un dato (incluye el cuadro resumen del PCAP). */
export const DocumentoPliego = z.enum(['PCAP', 'PPT', 'cuadro_resumen', 'anexo', 'otro']);
export type DocumentoPliego = z.infer<typeof DocumentoPliego>;

/**
 * Prueba de dónde sale un dato. La API de Claude no permite combinar citas nativas
 * con salida estructurada, así que la cita va dentro del esquema y el validador
 * comprueba en local que el texto existe en esa página del PDF.
 */
export const Cita = z.strictObject({
  documento: DocumentoPliego,
  pagina: z.number().nullable().describe('Página del PDF, contando desde 1. null si el documento no tiene páginas'),
  texto: z.string().describe('Cita literal y breve (una o dos frases) copiada del pliego, sin reformular ni traducir'),
});
export type Cita = z.infer<typeof Cita>;

/**
 * Un dato extraído del pliego con su cita. Si el pliego no lo dice,
 * valor y cita van a null: nunca se inventa ni se deduce.
 */
export function dato<T extends z.ZodType>(valor: T, descripcion: string) {
  return z
    .strictObject({
      valor: valor.nullable().describe('null si no consta en el pliego'),
      cita: Cita.nullable().describe('Obligatoria si hay valor; null solo cuando valor es null'),
    })
    .describe(descripcion);
}
