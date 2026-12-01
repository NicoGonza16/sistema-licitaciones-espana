// Conector de la PLACSP, sindicación 1044: licitaciones publicadas mediante mecanismos de
// agregación por órganos que no tienen su perfil en la Plataforma (plataformas de Cataluña,
// Andalucía, País Vasco, Galicia, Madrid, Navarra…). Mismo formato CODICE que la 643.
//
// ZIP mensual: https://contrataciondelsectorpublico.gob.es/sindicacion/sindicacion_1044/PlataformasAgregadasSinMenores_AAAAMM.zip
// Feed del día (listado en datos.gob.es): .../sindicacion_1044/PlataformasAgregadasSinMenores.atom
//
// Diferencias vistas en noviembre de 2026:
// - Los anuncios previos (PRE) de Navarra no traen ContractFolderID: salen con expediente null.
// - El enlace de la ficha apunta a la plataforma de origen (p. ej. hacienda.navarra.es), no a la PLACSP.
import { crearConectorCodice } from '../codice/conector.ts';

export const conectorPlacspAgregadas = crearConectorCodice('placsp_agregadas');
