// Enlaces a las fichas de las plataformas, para mostrarlos a personas.

/**
 * Ficha con la interfaz en castellano. La plataforma de Cataluña publica en /ca/ y tiene la
 * misma ficha en /es/ (comprobado el 28/11/2026). Euskadi ya enlaza a la versión /es/.
 * El texto que escribe el órgano (título, pliegos) sigue en su idioma.
 */
export function fichaEnCastellano(url: string): string {
  return url.replace(/^(https:\/\/contractaciopublica\.cat\/)ca\//, '$1es/');
}
