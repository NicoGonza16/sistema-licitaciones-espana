// Lectura de robots.txt (RFC 9309): antes de descargar nada de una plataforma se comprueba
// que la ruta está permitida. Gana la regla más larga; si empatan, gana Allow.
// Las reglas del grupo "User-agent: *" valen para nosotros, salvo que haya un grupo con nuestro nombre.

export interface Robots {
  reglas: { permitir: boolean; patron: string }[];
  /** Segundos de espera entre peticiones (Crawl-delay), si lo indica. */
  esperaSegundos: number | null;
}

export function analizarRobots(texto: string, agente = 'sistema-licitaciones'): Robots {
  const grupos: { agentes: string[]; lineas: [string, string][] }[] = [];
  let actual: { agentes: string[]; lineas: [string, string][] } | null = null;
  let enCabecera = false;
  for (const bruta of texto.split(/\r?\n/)) {
    const linea = bruta.replace(/#.*$/, '').trim();
    const m = /^([A-Za-z-]+)\s*:\s*(.*)$/.exec(linea);
    if (!m) continue;
    const campo = m[1]!.toLowerCase();
    const valor = m[2]!.trim();
    if (campo === 'user-agent') {
      if (!actual || !enCabecera) {
        actual = { agentes: [], lineas: [] };
        grupos.push(actual);
      }
      actual.agentes.push(valor.toLowerCase());
      enCabecera = true;
    } else if (actual) {
      actual.lineas.push([campo, valor]);
      enCabecera = false;
    }
  }
  const nuestro = grupos.filter((g) => g.agentes.some((a) => a !== '*' && agente.toLowerCase().includes(a)));
  const elegidos = nuestro.length ? nuestro : grupos.filter((g) => g.agentes.includes('*'));
  const reglas: Robots['reglas'] = [];
  let esperaSegundos: number | null = null;
  for (const g of elegidos) {
    for (const [campo, valor] of g.lineas) {
      if ((campo === 'allow' || campo === 'disallow') && valor) reglas.push({ permitir: campo === 'allow', patron: valor });
      if (campo === 'crawl-delay' && Number.isFinite(Number(valor))) esperaSegundos = Number(valor);
    }
  }
  return { reglas, esperaSegundos };
}

function coincide(patron: string, ruta: string): boolean {
  const anclado = patron.endsWith('$');
  const cuerpo = (anclado ? patron.slice(0, -1) : patron)
    .split('*')
    .map((trozo) => trozo.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*');
  return new RegExp(`^${cuerpo}${anclado ? '$' : ''}`).test(ruta);
}

/** ¿Se puede pedir esta ruta (con su query)? Sin reglas aplicables, sí. */
export function rutaPermitida(robots: Robots, rutaConQuery: string): boolean {
  let mejor: { permitir: boolean; largo: number } | null = null;
  for (const r of robots.reglas) {
    if (!coincide(r.patron, rutaConQuery)) continue;
    const largo = r.patron.length;
    if (!mejor || largo > mejor.largo || (largo === mejor.largo && r.permitir)) mejor = { permitir: r.permitir, largo };
  }
  return mejor?.permitir ?? true;
}
