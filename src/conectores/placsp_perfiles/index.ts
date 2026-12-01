// Conector de la PLACSP, sindicación 643: licitaciones de los perfiles del contratante
// alojados en la Plataforma. El parseo CODICE está en ../codice/, compartido con placsp_agregadas.
import { crearConectorCodice } from '../codice/conector.ts';

export { listarArchivosAtom, trocearAtom } from '../codice/atom.ts';
export { convertirFragmento } from '../codice/codice.ts';

export const conectorPlacspPerfiles = crearConectorCodice('placsp_perfiles');
