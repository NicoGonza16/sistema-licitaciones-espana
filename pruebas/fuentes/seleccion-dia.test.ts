// Pruebas de `leer-placsp.ts --guardar`: selección de las licitaciones de un día desde archivos
// ATOM y su paso a la jornada del panel. No acceden a la red: leen pruebas/fixtures/ y escriben
// en una carpeta temporal.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { EntradaConector } from '../../src/contrato/index.ts';
import { conectorPlacspPerfiles } from '../../src/conectores/placsp_perfiles/index.ts';
import { Recuento } from '../../src/conectores/codice/recuento.ts';
import { SeleccionDelDia } from '../../src/fuentes/seleccion-dia.ts';
import { guardarEnJornada, jornadasDisponibles } from '../../src/fuentes/feed-dia.ts';

const DIR = join(import.meta.dirname, '..', 'fixtures', 'placsp_perfiles');
const FECHA = '2026-11-24';

async function leerTodo(): Promise<EntradaConector[]> {
  const salida: EntradaConector[] = [];
  for await (const e of conectorPlacspPerfiles.leerArchivos([join(DIR, 'muestra.atom'), join(DIR, '2026-065.atom')])) salida.push(e);
  return salida;
}

function seleccionar(entradas: EntradaConector[]) {
  const recuento = new Recuento();
  const seleccion = new SeleccionDelDia(FECHA);
  for (const e of entradas) {
    recuento.sumar(e);
    seleccion.sumar(e);
  }
  return { recuento, delDia: seleccion.vigentes(recuento) };
}

test('la selección del día coincide con el recuento y se queda con la última versión', async () => {
  const entradas = await leerTodo();
  const { recuento, delDia } = seleccionar(entradas);
  assert.equal(delDia.length, recuento.resumen(FECHA).conPrimeraPublicacion);
  assert.equal(delDia.length, 3);
  assert.ok(delDia.every((l) => l.primeraPublicacion === FECHA));
  // Una sola versión por licitación, y es la vigente.
  assert.equal(new Set(delDia.map((l) => l.idOrigen)).size, delDia.length);
  for (const l of delDia) assert.equal(recuento.vigente(l.idOrigen)?.ms, Date.parse(l.actualizada));

  // Sin la versión del 24/11 de 20887150, su última versión es anterior a la retirada: fuera.
  const sinUltima = entradas.filter((e) => !(e.tipo === 'licitacion' && e.licitacion.actualizada.startsWith('2026-11-24T10:03')));
  assert.equal(seleccionar(sinUltima).delDia.length, 2);
});

test('guardar en la jornada crea el archivo del panel y repetirlo no duplica nada', async () => {
  const raiz = await mkdtemp(join(tmpdir(), 'jornada-'));
  try {
    const { delDia } = seleccionar(await leerTodo());
    const primera = await guardarEnJornada(raiz, 'placsp_perfiles', FECHA, delDia);
    assert.deepEqual([primera.nuevas, primera.actualizadas, primera.total], [3, 0, 3]);
    const guardadas = JSON.parse(await readFile(join(raiz, 'datos', 'placsp_perfiles', `licitaciones-${FECHA}.json`), 'utf8'));
    assert.equal(guardadas.length, 3);
    assert.deepEqual(await jornadasDisponibles(raiz), [FECHA]);

    const segunda = await guardarEnJornada(raiz, 'placsp_perfiles', FECHA, delDia);
    assert.deepEqual([segunda.nuevas, segunda.actualizadas, segunda.total], [0, 0, 3]);
  } finally {
    await rm(raiz, { recursive: true, force: true });
  }
});
