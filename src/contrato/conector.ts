// Interfaz que implementa cada conector de src/conectores/<fuente>/.
import type { FuenteDatos } from './comun.ts';
import type { Licitacion } from './licitacion.ts';

export type EntradaConector =
  /** Una versión de una licitación, ya validada con el esquema Licitacion. */
  | { tipo: 'licitacion'; licitacion: Licitacion; bruto: string }
  /** La fuente retiró la entrada (deleted-entry en los ATOM de la PLACSP). */
  | { tipo: 'retirada'; idOrigen: string; cuando: string }
  /** No cumple el contrato. Se cuenta y se registra, pero no detiene la lectura. */
  | { tipo: 'invalida'; idOrigen: string | null; error: string; bruto: string };

export interface Conector {
  fuente: FuenteDatos;
  /** Lee archivos ya descargados (.atom, ZIP descomprimido, JSON). Nunca accede a la red. */
  leerArchivos(rutas: string[]): AsyncIterable<EntradaConector>;
}
