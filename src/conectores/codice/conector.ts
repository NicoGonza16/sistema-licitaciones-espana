// Conector genérico para los ATOM CODICE de la PLACSP. Cada sindicación lo instancia con su fuente.
// Lee archivos ya descargados (ZIP mensuales descomprimidos y feed del día); no accede a la red.
//
// Emite todas las versiones de cada entrada, en el orden de los archivos; la ingesta se queda
// con la más reciente por `actualizada`. Las deleted-entry salen como { tipo: 'retirada' }.
import type { Conector, EntradaConector } from '../../contrato/index.ts';
import { leerEnTrozos, listarArchivosAtom, trocearAtom } from './atom.ts';
import { convertirFragmento } from './codice.ts';
import type { FuenteCodice } from './codice.ts';

export function crearConectorCodice(fuente: FuenteCodice): Conector {
  return {
    fuente,
    async *leerArchivos(rutas: string[]): AsyncIterable<EntradaConector> {
      for (const archivo of await listarArchivosAtom(rutas)) {
        for await (const fragmento of trocearAtom(leerEnTrozos(archivo))) yield convertirFragmento(fragmento, fuente);
      }
    },
  };
}
