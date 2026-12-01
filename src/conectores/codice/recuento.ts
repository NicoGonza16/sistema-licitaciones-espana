// Recuento de lo que emite el conector, para el CLI scripts/leer-placsp.ts y para vigilar la fuente.
// Aplica la misma regla que la ingesta: de cada licitación cuenta la versión más reciente
// por `actualizada`, y la descarta si hay una deleted-entry igual o posterior a esa versión.
// Guarda solo lo imprescindible por licitación para poder recorrer meses de datos.
import type { EntradaConector } from '../../contrato/index.ts';

export interface Resumen {
  /** Válidas + inválidas: en la práctica, las <entry> leídas (una deleted-entry rota también cuenta como inválida). */
  entradas: number;
  validas: number;
  invalidas: number;
  /** Motivos de invalidez, de más a menos frecuente (las posiciones de las listas se agrupan como []). */
  motivos: [string, number][];
  /** deleted-entry leídas y licitaciones distintas a las que afectan. */
  retiradas: number;
  retiradasDistintas: number;
  /** Licitaciones distintas con al menos una versión válida. */
  distintas: number;
  /** Distintas que se quitan porque su última versión es anterior o igual a una deleted-entry. */
  quitadasPorRetirada: number;
  /** Lo que queda: la última versión de cada una, sin las retiradas después. */
  unicas: number;
  /** Licitaciones que solo aparecen en entradas inválidas. */
  soloInvalidas: number;
  /** Únicas cuyo primer DOC_CN en el perfil es la fecha pedida (null si no se pidió fecha). */
  conPrimeraPublicacion: number | null;
}

export class Recuento {
  private validas = 0;
  private invalidas = 0;
  private retiradas = 0;
  private readonly motivos = new Map<string, number>();
  private readonly ultima = new Map<string, { ms: number; primeraPublicacion: string | null }>();
  private readonly retiradaMs = new Map<string, number>();
  private readonly idsInvalidos = new Set<string>();

  sumar(entrada: EntradaConector): void {
    if (entrada.tipo === 'licitacion') {
      this.validas++;
      const l = entrada.licitacion;
      const ms = Date.parse(l.actualizada);
      const previa = this.ultima.get(l.idOrigen);
      if (!previa || ms > previa.ms) this.ultima.set(l.idOrigen, { ms, primeraPublicacion: l.primeraPublicacion });
    } else if (entrada.tipo === 'retirada') {
      this.retiradas++;
      const ms = Date.parse(entrada.cuando);
      const previa = this.retiradaMs.get(entrada.idOrigen);
      if (previa === undefined || ms > previa) this.retiradaMs.set(entrada.idOrigen, ms);
    } else {
      this.invalidas++;
      if (entrada.idOrigen) this.idsInvalidos.add(entrada.idOrigen);
      for (const parte of entrada.error.split('; ')) {
        const motivo = parte.replace(/\[\d+\]/g, '[]').replace(/\b(line|col) \d+/g, '$1 N');
        this.motivos.set(motivo, (this.motivos.get(motivo) ?? 0) + 1);
      }
    }
  }

  /**
   * Última versión vigente de una licitación (misma regla que resumen()): la más reciente por
   * `actualizada`, o null si no hay versión válida o si una deleted-entry igual o posterior la retiró.
   */
  vigente(idOrigen: string): { ms: number; primeraPublicacion: string | null } | null {
    const v = this.ultima.get(idOrigen);
    if (!v) return null;
    const retirada = this.retiradaMs.get(idOrigen);
    return retirada !== undefined && retirada >= v.ms ? null : v;
  }

  resumen(fecha: string | null = null): Resumen {
    let unicas = 0;
    let quitadas = 0;
    let conFecha = 0;
    for (const [id, v] of this.ultima) {
      const retirada = this.retiradaMs.get(id);
      if (retirada !== undefined && retirada >= v.ms) {
        quitadas++;
        continue;
      }
      unicas++;
      if (fecha && v.primeraPublicacion === fecha) conFecha++;
    }
    let soloInvalidas = 0;
    for (const id of this.idsInvalidos) if (!this.ultima.has(id)) soloInvalidas++;
    return {
      entradas: this.validas + this.invalidas,
      validas: this.validas,
      invalidas: this.invalidas,
      motivos: [...this.motivos].sort((a, b) => b[1] - a[1]),
      retiradas: this.retiradas,
      retiradasDistintas: this.retiradaMs.size,
      distintas: this.ultima.size,
      quitadasPorRetirada: quitadas,
      unicas,
      soloInvalidas,
      conPrimeraPublicacion: fecha ? conFecha : null,
    };
  }
}
