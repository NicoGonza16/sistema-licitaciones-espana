// Paso de IA 3: ¿puede Impulsax presentarse? Compara la ficha del pliego con el perfil de la empresa.
import * as z from 'zod';

/** Datos de la empresa con los que se compara la solvencia. Se rellenan con Impulsax. */
export const PerfilEmpresa = z.strictObject({
  nombre: z.string(),
  volumenAnualNegocio: z.array(z.strictObject({ ejercicio: z.number(), importe: z.number() })),
  trabajosRealizados: z.array(
    z.strictObject({
      descripcion: z.string(),
      cliente: z.string().nullable(),
      clientePublico: z.boolean(),
      importe: z.number().nullable(),
      anio: z.number(),
      cpv: z.array(z.string()),
    }),
  ),
  clasificaciones: z.array(z.string()).describe('Clasificación empresarial: grupo, subgrupo y categoría'),
  certificaciones: z.array(z.string()).describe('ISO 9001, ISO 27001, ENS…'),
  medios: z.array(z.string()).describe('Personal y perfiles disponibles para ejecutar contratos'),
  cpvInteres: z.array(z.string()),
  importeMaximo: z.number().nullable(),
  ambitos: z.array(z.string()).describe('Zonas o administraciones donde quiere presentarse'),
  notas: z.string().nullable(),
});
export type PerfilEmpresa = z.infer<typeof PerfilEmpresa>;

export const EvaluacionEncajeIA = z.strictObject({
  recomendacion: z.enum(['presentarse', 'revisar', 'descartar']),
  motivo: z.string().describe('Dos o tres frases'),
  cumple: z.array(z.strictObject({ requisito: z.string(), evidencia: z.string().describe('Dato del perfil que lo cumple') })),
  falta: z.array(z.strictObject({ requisito: z.string(), comoResolverlo: z.string().nullable() })),
  riesgos: z.array(z.string()),
});
export type EvaluacionEncajeIA = z.infer<typeof EvaluacionEncajeIA>;
