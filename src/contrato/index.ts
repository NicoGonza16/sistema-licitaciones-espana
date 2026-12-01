// Contrato de datos del sistema. Todo módulo importa de aquí.
// Solo la sesión principal (el orquestador) cambia estos archivos; los subagentes proponen cambios.
export * from './comun.ts';
export * from './licitacion.ts';
export * from './clasificacion.ts';
export * from './ficha-pliego.ts';
export * from './encaje.ts';
export * from './oro.ts';
export type * from './conector.ts';

import { ClasificacionRelevanciaIA } from './clasificacion.ts';
import { FichaPliegoIA } from './ficha-pliego.ts';
import { EvaluacionEncajeIA } from './encaje.ts';

/** Esquemas que se envían a la API de Claude como salida estructurada. */
export const ESQUEMAS_IA = {
  'clasificacion-relevancia': ClasificacionRelevanciaIA,
  'ficha-pliego': FichaPliegoIA,
  'evaluacion-encaje': EvaluacionEncajeIA,
} as const;
