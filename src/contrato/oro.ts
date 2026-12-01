// Conjunto de prueba ("oro"): la lista correcta de un día, revisada por una persona.
// qa-licitaciones mide contra estos archivos cuántas licitaciones se escapan.
import * as z from 'zod';
import { FuenteDatos } from './comun.ts';

export const ConjuntoOro = z.strictObject({
  fecha: z.iso.date(),
  estado: z.enum(['provisional', 'verificado']),
  criterio: z.strictObject({
    tema: z.string(),
    importeMaximoSinIva: z.number(),
    fechaCuenta: z.string().describe('Qué fecha cuenta como "publicada ese día"'),
    fuentesCubiertas: z.array(z.string()),
  }),
  notas: z.array(z.string()),
  licitaciones: z.array(
    z.strictObject({
      nivel: z.enum(['principal', 'frontera']),
      fuente: FuenteDatos.describe('Conector que debe encontrarla'),
      expediente: z.string(),
      motivo: z.string().describe('Por qué está en este nivel'),
      pliegosNoDisponibles: z
        .string()
        .nullable()
        .describe('Si los pliegos (o parte) no se pueden conseguir, por qué. null si están o se pueden descargar'),
      idOrigen: z.string(),
      organo: z.string(),
      titulo: z.string(),
      enlace: z.string().nullable(),
      presupuestoSinIva: z.number().nullable(),
    }),
  ),
});
export type ConjuntoOro = z.infer<typeof ConjuntoOro>;
