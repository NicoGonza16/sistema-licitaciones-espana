// Pruebas de los datos del panel y de las reglas del filtro informático, con licitaciones reales.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ConjuntoOro, Licitacion } from '../../src/contrato/index.ts';
import { conectorPlacspAgregadas } from '../../src/conectores/placsp_agregadas/index.ts';
import { construirRegistros, plataformaDe } from '../../src/panel/datos.ts';
import { reglasInformatica } from '../../src/clasificacion/reglas.ts';

const FIXTURES = join(import.meta.dirname, '..', 'fixtures');
const perfiles = Licitacion.parse(JSON.parse(await readFile(join(FIXTURES, 'licitacion-placsp-2026-065.json'), 'utf8')));
const agregadas: Licitacion[] = [];
for await (const e of conectorPlacspAgregadas.leerArchivos([join(FIXTURES, 'placsp_agregadas', 'muestra.atom')])) {
  if (e.tipo === 'licitacion') agregadas.push(e.licitacion);
}
const oro = ConjuntoOro.parse(JSON.parse(await readFile(join(import.meta.dirname, '..', 'oro', '2026-11-24.json'), 'utf8')));

test('la plataforma sale del dominio del enlace', () => {
  assert.equal(plataformaDe('https://www.contratosdegalicia.gal/licitacion?N=1'), 'Galicia');
  assert.equal(plataformaDe('https://contractaciopublica.cat/ca/detall-publicacio/x'), 'Cataluña');
  assert.equal(plataformaDe('https://contrataciondelestado.es/wps/poc?uri=x'), 'Plataforma del Estado (PLACSP)');
  assert.equal(plataformaDe(null), 'Sin enlace');
});

test('las reglas marcan como informática por CPV y por palabra clave', () => {
  assert.deepEqual(reglasInformatica(perfiles), { pasa: true, porCpv: true, palabras: [] });
  const sinCpv = { ...perfiles, cpv: ['79340000'], titulo: 'Mantenimiento de la sede electrónica', lotes: [] };
  assert.equal(reglasInformatica(sinCpv).pasa, true);
  assert.equal(reglasInformatica({ ...sinCpv, titulo: 'Limpieza de edificios' }).pasa, false);
});

test('cada registro lleva su revisión, su plataforma y el enlace en castellano', () => {
  const registros = construirRegistros([perfiles, ...agregadas], oro, new Map());
  const calvia = registros.find((r) => r.expediente === '2026-065')!;
  assert.equal(calvia.revision?.nivel, 'principal');
  assert.equal(calvia.plataforma, 'Plataforma del Estado (PLACSP)');
  assert.equal(calvia.ficha, null);
  const galicia = registros.find((r) => r.expediente === 'PcPG/2026/829652')!;
  assert.equal(galicia.plataforma, 'Galicia');
  assert.equal(galicia.revision?.nivel, 'principal');
  assert.deepEqual(galicia.documentos, []);
  const navarra = registros.find((r) => r.expediente === null)!;
  assert.equal(navarra.estado, 'PRE');
  assert.equal(navarra.revision, null);
});
