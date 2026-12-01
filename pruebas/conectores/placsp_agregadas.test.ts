// Pruebas del conector placsp_agregadas con entradas reales recortadas del ZIP de noviembre de 2026
// (PlataformasAgregadasSinMenores_202611.zip). No acceden a la red.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { Licitacion } from '../../src/contrato/index.ts';
import type { EntradaConector } from '../../src/contrato/index.ts';
import { conectorPlacspAgregadas } from '../../src/conectores/placsp_agregadas/index.ts';
import { Recuento } from '../../src/conectores/codice/recuento.ts';

const MUESTRA = join(import.meta.dirname, '..', 'fixtures', 'placsp_agregadas', 'muestra.atom');
const ID = 'https://contrataciondelestado.es/sindicacion/PlataformasAgregadasSinMenores/';

async function leer(): Promise<EntradaConector[]> {
  const salida: EntradaConector[] = [];
  for await (const e of conectorPlacspAgregadas.leerArchivos([MUESTRA])) salida.push(e);
  return salida;
}

function licitacion(entradas: EntradaConector[], idNum: string): Licitacion {
  const l = entradas.flatMap((e) => (e.tipo === 'licitacion' ? [e.licitacion] : [])).find((x) => x.idOrigen === ID + idNum);
  assert.ok(l, `no está la licitación ${idNum}`);
  return l;
}

test('todas las entradas salen como placsp_agregadas y cumplen el contrato', async () => {
  const entradas = await leer();
  assert.deepEqual(entradas.map((e) => e.tipo), ['licitacion', 'licitacion', 'licitacion', 'retirada']);
  for (const e of entradas) {
    if (e.tipo !== 'licitacion') continue;
    assert.equal(e.licitacion.fuente, 'placsp_agregadas');
    assert.equal(e.licitacion.id, `placsp_agregadas:${e.licitacion.idOrigen}`);
    assert.doesNotThrow(() => Licitacion.parse(e.licitacion));
  }
});

test('una licitación de la Plataforma de Contratos Públicos de Galicia se lee completa', async () => {
  const l = licitacion(await leer(), '20997632');
  assert.equal(l.expediente, 'PcPG/2026/829652');
  assert.match(l.organo.nombre, /^Axencia para a Modernización Tecnolóxica/);
  assert.equal(l.importes.presupuestoSinIva, 29040);
  assert.ok(l.cpv.includes('48000000'));
  assert.equal(l.primeraPublicacion, '2026-11-24');
  assert.deepEqual([l.plazo.fecha, l.plazo.hora, l.plazo.zonaHoraria], ['2026-12-11', '14:00:00', 'Europe/Madrid']);
  // El enlace lleva a la plataforma de origen, no a la PLACSP.
  assert.match(l.enlace ?? '', /^https:\/\/www\.contratosdegalicia\.gal\//);
});

test('un anuncio previo de Navarra sin expediente se guarda con expediente null', async () => {
  const l = licitacion(await leer(), '20826941');
  assert.equal(l.estado, 'PRE');
  assert.equal(l.expediente, null);
  assert.equal(l.primeraPublicacion, null);
});

test('la deleted-entry sale como retirada', async () => {
  const r = (await leer()).find((e) => e.tipo === 'retirada');
  assert.ok(r?.tipo === 'retirada');
  assert.equal(r.idOrigen, `${ID}8769493`);
  assert.equal(r.cuando, '2026-11-28T00:00:01.861+01:00');
});

test('el recuento de la muestra cuenta las dos publicadas el 24/11', async () => {
  const recuento = new Recuento();
  for (const e of await leer()) recuento.sumar(e);
  const r = recuento.resumen('2026-11-24');
  assert.equal(r.unicas, 3);
  assert.equal(r.conPrimeraPublicacion, 2);
});
