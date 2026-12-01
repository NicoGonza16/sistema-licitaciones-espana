// Selección de las licitaciones de un día a partir de archivos ATOM ya descargados (por ejemplo,
// el ZIP mensual de datos abiertos descomprimido), para llevarlas a una jornada del panel.
// No accede a la red. La usa `scripts/leer-placsp.ts --guardar`.
import type { EntradaConector, Licitacion } from '../contrato/index.ts';
import type { Recuento } from '../conectores/codice/recuento.ts';

export class SeleccionDelDia {
  readonly fecha: string;
  /** De cada licitación con primera publicación en `fecha`, su versión más reciente leída. */
  private readonly candidatas = new Map<string, Licitacion>();

  constructor(fecha: string) {
    this.fecha = fecha;
  }

  sumar(e: EntradaConector): void {
    if (e.tipo !== 'licitacion' || e.licitacion.primeraPublicacion !== this.fecha) return;
    const l = e.licitacion;
    const previa = this.candidatas.get(l.idOrigen);
    if (!previa || Date.parse(l.actualizada) > Date.parse(previa.actualizada)) this.candidatas.set(l.idOrigen, l);
  }

  /**
   * Las candidatas que siguen vigentes con la misma regla que el recuento: su versión es la última
   * de esa licitación, no la retiró una deleted-entry posterior y su primera publicación es `fecha`.
   * Su número coincide con `recuento.resumen(fecha).conPrimeraPublicacion`.
   */
  vigentes(recuento: Recuento): Licitacion[] {
    return [...this.candidatas.values()].filter((l) => {
      const v = recuento.vigente(l.idOrigen);
      return v !== null && v.ms === Date.parse(l.actualizada) && v.primeraPublicacion === this.fecha;
    });
  }
}
