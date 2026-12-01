// Paso de IA 1: ¿esta licitación encaja con lo que hace Impulsax?
// Lo que devuelve el modelo (salida estructurada). Las reglas baratas (CPV, palabras
// clave, importe) van antes, en código, y usan la misma forma con origen = 'reglas'.
import * as z from 'zod';

export const CategoriaTI = z.enum([
  'desarrollo_web',
  'software_a_medida',
  'mantenimiento_software',
  'saas_o_licencias',
  'inteligencia_artificial',
  'datos_y_analitica',
  'infraestructura_ti',
  'no_ti',
]);
export type CategoriaTI = z.infer<typeof CategoriaTI>;

export const ClasificacionRelevanciaIA = z.strictObject({
  decision: z
    .enum(['si', 'no', 'dudoso'])
    .describe('si: desarrollo web, software o IA que una consultora pequeña puede ejecutar; dudoso: falta información para decidir'),
  categoria: CategoriaTI,
  motivo: z.string().describe('Una frase con el motivo de la decisión'),
});
export type ClasificacionRelevanciaIA = z.infer<typeof ClasificacionRelevanciaIA>;
