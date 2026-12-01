// Comprueba que el contrato encaja con datos reales y que los esquemas de IA
// cumplen las limitaciones de la salida estructurada de la API de Claude.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import * as z from 'zod';
import { ConjuntoOro, ESQUEMAS_IA, FichaPliegoIA, Licitacion } from '../src/contrato/index.ts';

const leer = async (ruta: string) => JSON.parse(await readFile(join(import.meta.dirname, ruta), 'utf8'));

test('una licitación real de la PLACSP cumple el contrato', async () => {
  const l = Licitacion.parse(await leer('fixtures/licitacion-placsp-2026-065.json'));
  assert.equal(l.expediente, '2026-065');
  assert.equal(l.primeraPublicacion, '2026-11-24');
  assert.ok(l.documentos.some((d) => d.tipo === 'PCAP'));
});

test('el conjunto de prueba del 24/11 cumple su esquema', async () => {
  const oro = ConjuntoOro.parse(await leer('oro/2026-11-24.json'));
  const cuantas = (nivel: string, fuente: string) => oro.licitaciones.filter((l) => l.nivel === nivel && l.fuente === fuente).length;
  assert.deepEqual(
    [cuantas('principal', 'placsp_perfiles'), cuantas('principal', 'placsp_agregadas'), cuantas('frontera', 'placsp_perfiles'), cuantas('frontera', 'placsp_agregadas')],
    [6, 7, 2, 3],
  );
  assert.deepEqual(oro.criterio.fuentesCubiertas, ['placsp_perfiles', 'placsp_agregadas']);
  // Ningún expediente repetido.
  assert.equal(new Set(oro.licitaciones.map((l) => l.idOrigen)).size, oro.licitaciones.length);
});

// Palabras de JSON Schema que la salida estructurada no admite.
const NO_ADMITIDAS = ['minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum', 'multipleOf', 'minLength', 'maxLength', 'minItems', 'maxItems', 'uniqueItems'];

function revisar(nodo: unknown, ruta: string, errores: string[]) {
  if (Array.isArray(nodo)) return nodo.forEach((n, i) => revisar(n, `${ruta}[${i}]`, errores));
  if (!nodo || typeof nodo !== 'object') return;
  const o = nodo as Record<string, unknown>;
  for (const k of NO_ADMITIDAS) if (k in o) errores.push(`${ruta}: usa "${k}"`);
  if (o.type === 'object') {
    if (o.additionalProperties !== false) errores.push(`${ruta}: falta additionalProperties: false`);
    const props = Object.keys((o.properties as object) ?? {});
    const req = new Set((o.required as string[]) ?? []);
    for (const p of props) if (!req.has(p)) errores.push(`${ruta}.${p}: no es obligatorio (usa .nullable(), no .optional())`);
  }
  for (const [k, v] of Object.entries(o)) revisar(v, `${ruta}.${k}`, errores);
}

for (const [nombre, esquema] of Object.entries(ESQUEMAS_IA)) {
  test(`el esquema de IA "${nombre}" es válido para la salida estructurada`, () => {
    const errores: string[] = [];
    revisar(z.toJSONSchema(esquema), nombre, errores);
    assert.deepEqual(errores, []);
  });
}

// Ficha mínima inventada, solo para probar la forma del esquema.
const cita = { documento: 'PCAP', pagina: 3, texto: 'texto de ejemplo' } as const;
const vacio = { valor: null, cita: null };
const fichaEjemplo = {
  expediente: 'EJEMPLO-1',
  quePiden: { resumen: 'Ejemplo.', trabajos: [], lotes: [], cita },
  cuantoPagan: { presupuestoSinIva: { valor: 1000, cita }, presupuestoConIva: vacio, valorEstimado: vacio, duracion: vacio, prorrogas: vacio, formaPago: vacio },
  baremo: {
    criterios: [{ criterio: 'Precio', tipo: 'automatico', puntos: 100, comoSeCalcula: 'Fórmula de ejemplo', lote: null, cita }],
    puntuacionTotal: 100, formulaPrecio: vacio, bajaTemeraria: vacio, umbralMinimoTecnico: vacio,
  },
  cierre: { fecha: vacio, hora: vacio, dondeSePresenta: vacio, idiomaOferta: vacio },
  solvencia: { economica: vacio, tecnica: vacio, clasificacion: vacio },
  documentacion: [],
  dudas: [],
};

test('una ficha con todos los campos pasa y una sin cita en un criterio no', () => {
  assert.doesNotThrow(() => FichaPliegoIA.parse(fichaEjemplo));
  const sinCita = structuredClone(fichaEjemplo) as { baremo: { criterios: Record<string, unknown>[] } };
  delete sinCita.baremo.criterios[0]!.cita;
  assert.throws(() => FichaPliegoIA.parse(sinCita));
});

test('el esquema rechaza campos que no están en el contrato', () => {
  assert.throws(() => FichaPliegoIA.parse({ ...fichaEjemplo, campoInventado: 1 }));
});
