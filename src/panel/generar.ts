// Genera el HTML del panel con los datos dentro. Lo usan scripts/panel.ts (archivo para abrir
// con doble clic) y el programa local scripts/aplicacion.ts (que además permite agregar PDF).
import { access, readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { ConjuntoOro, FichaPliego, Licitacion } from '../contrato/index.ts';
import { leerDocumentos } from '../documentos/preparar.ts';
import { validarFicha } from '../validador/ficha.ts';
import type { TextosPorDocumento } from '../validador/ficha.ts';
import { construirRegistros } from './datos.ts';
import type { FichaEnPanel } from './datos.ts';

export interface OpcionesPanel {
  fecha: string;
  licitaciones: string[];
  oro?: string | null;
  pliegos?: string | null;
  /** Hosts desde los que el programa local puede descargar pliegos solo. */
  descargaAutomatica?: string[];
  /** true cuando lo sirve el programa local: aparecen "Agregar PDF" y "Descargar". */
  conServidor?: boolean;
  /** Fechas con datos, para el selector de jornada (solo con el programa local). */
  jornadas?: string[];
  ia?: { disponible: boolean; motivo: string | null; modelo: string };
  ultimaBusqueda?: string | null;
}

const leer = async (ruta: string) => JSON.parse(await readFile(ruta, 'utf8'));
const existe = (ruta: string) => access(ruta).then(() => true, () => false);

export async function cargarLicitaciones(rutas: string[]): Promise<Licitacion[]> {
  const todas: Licitacion[] = [];
  for (const ruta of rutas) todas.push(...Licitacion.array().parse(await leer(ruta)));
  return todas;
}

export async function generarPanel(o: OpcionesPanel): Promise<{ html: string; resumen: string }> {
  const licitaciones = await cargarLicitaciones(o.licitaciones);
  const oro = o.oro ? ConjuntoOro.parse(await leer(o.oro)) : null;

  // Fichas (revalidadas) y PDF recibidos aún sin ficha.
  const fichas = new Map<string, FichaEnPanel>();
  const recibidos = new Map<string, { tipo: string; nombre: string; paginas: number }[]>();
  if (o.pliegos && (await existe(o.pliegos))) {
    for (const carpeta of await readdir(o.pliegos)) {
      const ruta = join(o.pliegos, carpeta);
      const info = await leerDocumentos(ruta);
      if (!info) continue;
      const documentos = info.documentos.map(({ tipo, nombre, paginas }) => ({ tipo, nombre, paginas }));
      if (!(await existe(join(ruta, 'ficha.json')))) {
        recibidos.set(info.licitacionId, documentos);
        continue;
      }
      const ficha = FichaPliego.parse(await leer(join(ruta, 'ficha.json')));
      const textos: TextosPorDocumento = {};
      for (const d of info.documentos) textos[d.tipo] = await leer(join(ruta, `texto-${d.tipo}.json`));
      const licitacion = licitaciones.find((l) => l.id === ficha.meta.licitacionId) ?? null;
      fichas.set(ficha.meta.licitacionId, { ficha: ficha.ficha, validacion: validarFicha(ficha.ficha, textos, licitacion), documentos });
    }
  }

  const registros = construirRegistros(licitaciones, oro, fichas).map((r) => ({ ...r, pliegosRecibidos: recibidos.get(r.id) ?? [] }));
  const fuentes = [...new Set(registros.map((r) => r.fuente))];
  const datos = {
    meta: {
      fecha: o.fecha,
      generado: new Date().toLocaleDateString('sv-SE'),
      generadoHora: new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }),
      fuentes,
      conServidor: Boolean(o.conServidor),
      descargaAutomatica: o.descargaAutomatica ?? [],
      jornadas: o.jornadas ?? [o.fecha],
      ia: o.ia ?? { disponible: false, motivo: 'El análisis con IA solo está en el programa local («Abrir panel.cmd»)', modelo: '' },
      ultimaBusqueda: o.ultimaBusqueda ?? null,
    },
    registros,
  };
  // Dentro de <script type="application/json"> no puede aparecer "</script>": se escapa el "<".
  const json = JSON.stringify(datos).replace(/</g, '\\u003c');
  const plantilla = await readFile(join(import.meta.dirname, 'plantilla.html'), 'utf8');
  if (!plantilla.includes('/*__DATOS__*/')) throw new Error('La plantilla no tiene el marcador /*__DATOS__*/');
  const html = plantilla.replace('/*__DATOS__*/', () => json);
  const pendientes = registros.filter((r) => r.revision && !r.ficha && !r.revision.pliegosNoDisponibles).length;
  return {
    html,
    resumen: `${registros.length} licitaciones, ${registros.filter((r) => r.revision).length} revisadas, ${fichas.size} fichas, ${recibidos.size} con PDF recibidos sin ficha, ${pendientes} revisadas sin ficha (${(json.length / 1024).toFixed(0)} KB de datos)`,
  };
}
