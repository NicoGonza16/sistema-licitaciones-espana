// Pruebas del conector placsp_perfiles con entradas reales recortadas del ZIP de noviembre de 2026.
// No acceden a la red: solo leen pruebas/fixtures/ y, en algún caso, un archivo temporal propio.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Licitacion } from '../../src/contrato/index.ts';
import type { EntradaConector } from '../../src/contrato/index.ts';
import { conectorPlacspPerfiles, convertirFragmento, listarArchivosAtom, trocearAtom } from '../../src/conectores/placsp_perfiles/index.ts';
import { Recuento } from '../../src/conectores/codice/recuento.ts';

const FIXTURES = join(import.meta.dirname, '..', 'fixtures');
const DIR = join(FIXTURES, 'placsp_perfiles');
const ID = 'https://contrataciondelestado.es/sindicacion/licitacionesPerfilContratante/';
// Licitación ya en la forma del contrato, para las pruebas del recuento.
const FIXTURE_2026_065: Licitacion = Licitacion.parse(
  JSON.parse(await readFile(join(FIXTURES, 'licitacion-placsp-2026-065.json'), 'utf8')),
);

async function leerTodo(rutas: string[]): Promise<EntradaConector[]> {
  const salida: EntradaConector[] = [];
  for await (const e of conectorPlacspPerfiles.leerArchivos(rutas)) salida.push(e);
  return salida;
}

function licitaciones(entradas: EntradaConector[]): Licitacion[] {
  return entradas.flatMap((e) => (e.tipo === 'licitacion' ? [e.licitacion] : []));
}

function buscar(entradas: EntradaConector[], idNum: string, actualizada?: string): Licitacion {
  const l = licitaciones(entradas).find((x) => x.idOrigen === ID + idNum && (!actualizada || x.actualizada === actualizada));
  assert.ok(l, `no está la licitación ${idNum}`);
  return l;
}

async function* enTrozos(texto: string, tamano: number): AsyncGenerator<string> {
  for (let i = 0; i < texto.length; i += tamano) yield texto.slice(i, i + tamano);
}

async function convertirTexto(texto: string, tamano = 1 << 20): Promise<EntradaConector[]> {
  const salida: EntradaConector[] = [];
  for await (const f of trocearAtom(enTrozos(texto, tamano))) salida.push(convertirFragmento(f, 'placsp_perfiles'));
  return salida;
}

test('la entrada 2026-065 sale igual que el fixture del contrato', async () => {
  const entradas = await leerTodo([join(DIR, '2026-065.atom')]);
  assert.equal(entradas.length, 1);
  const fixture = JSON.parse(await readFile(join(FIXTURES, 'licitacion-placsp-2026-065.json'), 'utf8'));
  // El NIF sale de PartyIdentification (schemeName="NIF"). Esta entrada no trae DIR3: dir3 va a null.
  assert.equal(fixture.organo.nif, 'A07251895');
  assert.deepEqual(buscar(entradas, '21009401'), fixture);
});

test('lee la muestra real en el orden del archivo: una retirada y cinco versiones válidas', async () => {
  const entradas = await leerTodo([join(DIR, 'muestra.atom')]);
  assert.deepEqual(
    entradas.map((e) => e.tipo),
    ['retirada', 'licitacion', 'licitacion', 'licitacion', 'licitacion', 'licitacion'],
  );
  assert.deepEqual(entradas[0], { tipo: 'retirada', idOrigen: ID + '20887150', cuando: '2026-11-23T15:36:10.670+01:00' });
  for (const l of licitaciones(entradas)) {
    assert.doesNotThrow(() => Licitacion.parse(l));
    assert.equal(l.id, `placsp_perfiles:${l.idOrigen}`);
    assert.equal(l.retirada, false);
  }
});

test('emite todas las versiones de una misma licitación, sin quedarse con ninguna', async () => {
  const entradas = await leerTodo([join(DIR, 'muestra.atom')]);
  const versiones = licitaciones(entradas).filter((l) => l.idOrigen === ID + '20887150');
  assert.deepEqual(
    versiones.map((v) => [v.actualizada, v.estado]),
    [['2026-11-23T15:31:47.893+01:00', 'ANUL'], ['2026-11-24T10:03:02.104+01:00', 'RES']],
  );
});

test('los CPV de los lotes se suman a los del expediente sin repetir', async () => {
  const l = buscar(await leerTodo([join(DIR, 'muestra.atom')]), '21009630');
  assert.deepEqual(l.cpv, ['72411000', '48732000']);
  assert.deepEqual(
    l.lotes.map((x) => [x.id, x.cpv, x.presupuestoSinIva]),
    [['1', ['48732000'], 797.44], ['2', ['72411000'], 1636.86]],
  );
  assert.deepEqual(l.lotes[0]!.criterios, [{ tipo: 'OBJ', descripcion: 'Precio', peso: 100 }]);
});

test('un importe que falta va a null, no a 0', async () => {
  const l = buscar(await leerTodo([join(DIR, 'muestra.atom')]), '3980785');
  assert.deepEqual(l.importes, { presupuestoSinIva: 9000000, presupuestoConIva: 10890000, valorEstimado: null, moneda: 'EUR' });
});

test('primeraPublicacion es el primer DOC_CN en el perfil aunque el DOUE publique antes', async () => {
  const l = buscar(await leerTodo([join(DIR, 'muestra.atom')]), '3980785');
  assert.ok(l.anuncios.some((a) => a.tipo === 'DOC_CN' && a.medio === 'DOUE' && a.fecha === '2019-08-27'));
  assert.equal(l.primeraPublicacion, '2019-08-28');
});

test('el plazo de un órgano de Canarias va en hora peninsular, que es la de la Plataforma', async () => {
  const l = buscar(await leerTodo([join(DIR, 'muestra.atom')]), '20968049');
  assert.equal(l.lugar, 'Fuerteventura');
  assert.deepEqual(l.plazo, { fecha: '2026-11-25', hora: '12:00:00', zonaHoraria: 'Europe/Madrid', texto: 'Hora peninsular' });
});

test('sin plazo de presentación, la zona horaria también va a null', async () => {
  const l = buscar(await leerTodo([join(DIR, 'muestra.atom')]), '20887150', '2026-11-23T15:31:47.893+01:00');
  assert.deepEqual(l.plazo, { fecha: null, hora: null, zonaHoraria: null, texto: null });
});

test('un medio sin fecha de publicación se conserva como anuncio con fecha null', async () => {
  const l = buscar(await leerTodo([join(DIR, 'muestra.atom')]), '20887150', '2026-11-24T10:03:02.104+01:00');
  assert.deepEqual(l.anuncios, [
    { tipo: 'DOC_CAN_ADJ', medio: 'Perfil del contratante', fecha: '2026-11-24' },
    { tipo: 'DOC_CAN_ADJ', medio: 'Perfil del contratante', fecha: null },
    { tipo: 'DOC_CN', medio: 'Perfil del contratante', fecha: '2026-11-24' },
  ]);
});

test('el bruto de cada entrada es su XML original, sin tocar', async () => {
  const texto = await readFile(join(DIR, 'muestra.atom'), 'utf8');
  for (const e of await leerTodo([join(DIR, 'muestra.atom')])) {
    if (e.tipo !== 'licitacion') continue;
    assert.ok(e.bruto.startsWith('<entry>') && e.bruto.endsWith('</entry>'));
    assert.ok(texto.includes(e.bruto));
    assert.ok(e.bruto.includes(`<id>${e.licitacion.idOrigen}</id>`));
  }
});

test('el resultado no depende del tamaño de los trozos en que llega el archivo', async () => {
  const texto = await readFile(join(DIR, 'muestra.atom'), 'utf8');
  const enteros = await convertirTexto(texto);
  for (const tamano of [7, 61, 4096]) assert.deepEqual(await convertirTexto(texto, tamano), enteros);
});

test('las entradas rotas salen como inválidas y la lectura sigue', async () => {
  const real = await readFile(join(DIR, '2026-065.atom'), 'utf8');
  const entradaReal = real.slice(real.indexOf('<entry>'), real.lastIndexOf('</feed>'));
  // Casos inventados de datos rotos, seguidos de una entrada real que debe leerse bien.
  const roto = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xmlns:at="http://purl.org/atompub/tombstones/1.0">
  <at:deleted-entry when="2026-11-24T10:00:00.000+01:00"><at:comment type="ANULADA"/></at:deleted-entry>
  <at:deleted-entry ref="${ID}0000002" when="ayer"/>
  <entry><id>${ID}0000001</id><title>Sin ContractFolderStatus</title><updated>2026-11-24T10:00:00.000+01:00</updated></entry>
  <entry><id>${ID}0000003</id><updated>2026-11-24T10:00:00.000+01:00</updated>
    <cac-place-ext:ContractFolderStatus><cbc-place-ext:ContractFolderStatusCode>XYZ</cbc-place-ext:ContractFolderStatusCode>
      <cac:ProcurementProject><cbc:Name>Sin expediente ni órgano</cbc:Name></cac:ProcurementProject>
    </cac-place-ext:ContractFolderStatus></entry>
  <entry><id>${ID}0000004</id><updated>2026-11-24T10:00:00.000+01:00</updated>
    <cac-place-ext:ContractFolderStatus><cbc:ContractFolderID>ROTO-4</cbc:ContractFolderID>
      <cac:ProcurementProject><cbc:Name>Etiqueta sin cerrar</cbc:Name>
    </cac-place-ext:ContractFolderStatus></entry>
  <entry><id>${ID}0000005</id><updated>2026-11-24T10:00:00.000+01:00</updated>
    <cac-place-ext:ContractFolderStatus><cbc:ContractFolderID>ROTO-5</cbc:ContractFolderID>
      <cac-place-ext:LocatedContractingParty><cac:Party><cac:PartyName><cbc:Name>Órgano</cbc:Name></cac:PartyName></cac:Party></cac-place-ext:LocatedContractingParty>
      <cac:ProcurementProject><cbc:Name>Importe que no es un número</cbc:Name>
        <cac:BudgetAmount><cbc:TaxExclusiveAmount currencyID="EUR">mil euros</cbc:TaxExclusiveAmount></cac:BudgetAmount>
      </cac:ProcurementProject>
    </cac-place-ext:ContractFolderStatus></entry>
  ${entradaReal}
</feed>
`;
  const carpeta = await mkdtemp(join(tmpdir(), 'placsp-'));
  try {
    await writeFile(join(carpeta, 'roto.atom'), roto);
    const entradas = await leerTodo([carpeta]);
    const resumen = entradas.map((e) => (e.tipo === 'invalida' ? `${e.idOrigen?.slice(ID.length) ?? null}: ${e.error}` : e.tipo));
    assert.equal(resumen.length, 7);
    assert.equal(resumen[0], 'null: deleted-entry sin ref');
    assert.equal(resumen[1], '0000002: deleted-entry con when no válido: ayer');
    assert.equal(resumen[2], '0000001: entrada sin ContractFolderStatus');
    // Desde el contrato v0.3.0 el expediente puede faltar (anuncios previos); el órgano no.
    assert.match(resumen[3]!, /^0000003: organo\.nombre: /);
    assert.match(resumen[4]!, /^0000004: XML mal formado: /);
    assert.match(resumen[5]!, /^0000005: importes\.presupuestoSinIva: .*NaN/);
    assert.equal(resumen[6], 'licitacion');
    const inv = entradas[2];
    assert.ok(inv?.tipo === 'invalida' && inv.bruto.includes('Sin ContractFolderStatus'));
  } finally {
    await rm(carpeta, { recursive: true, force: true });
  }
});

test('un estado que no está en la lista se guarda como desconocido', async () => {
  const real = await readFile(join(DIR, '2026-065.atom'), 'utf8');
  const [e] = await convertirTexto(real.replace('>PUB</cbc-place-ext:ContractFolderStatusCode>', '>NUEVO</cbc-place-ext:ContractFolderStatusCode>'));
  assert.ok(e?.tipo === 'licitacion');
  assert.equal(e.licitacion.estado, 'desconocido');
});

test('una entrada cortada al final del archivo sale como inválida', async () => {
  const real = await readFile(join(DIR, '2026-065.atom'), 'utf8');
  const cortado = real.slice(0, real.indexOf('</entry>') - 500);
  const entradas = await convertirTexto(cortado, 1000);
  assert.equal(entradas.length, 1);
  const [e] = entradas;
  assert.ok(e?.tipo === 'invalida');
  assert.equal(e.idOrigen, ID + '21009401');
  assert.match(e.error, /cortada/);
});

test('un archivo que no es un feed ATOM se marca como inválido', async () => {
  const entradas = await convertirTexto('<!doctype html><html><body>Error 503</body></html>');
  assert.deepEqual(entradas.map((e) => e.tipo === 'invalida' && e.error), ['el archivo no es un feed ATOM (no tiene <feed>)']);
});

test('listarArchivosAtom recorre carpetas, quita repetidos y rechaza los ZIP', async () => {
  const archivos = await listarArchivosAtom([DIR, join(DIR, 'muestra.atom')]);
  assert.deepEqual(archivos.map((a) => a.slice(DIR.length + 1)), ['2026-065.atom', 'muestra.atom']);
  await assert.rejects(listarArchivosAtom([join(DIR, 'noviembre.zip')]), /descomprime/);
});

test('el recuento se queda con la versión más reciente y quita las retiradas posteriores a ella', async () => {
  const entradas = await leerTodo([join(DIR, 'muestra.atom'), join(DIR, '2026-065.atom')]);
  const completo = new Recuento();
  entradas.forEach((e) => completo.sumar(e));
  const r = completo.resumen('2026-11-24');
  // 20887150 se retiró el 23/11 a las 15:36, pero volvió con una versión del 24/11: cuenta.
  assert.equal(r.entradas, 6);
  assert.equal(r.retiradas, 1);
  assert.equal(r.distintas, 5);
  assert.equal(r.quitadasPorRetirada, 0);
  assert.equal(r.unicas, 5);
  // 2026-065, 21009630 y la versión RES de 20887150 tienen su primer DOC_CN el 24/11.
  assert.equal(r.conPrimeraPublicacion, 3);

  // Sin la versión del 24/11, la última es anterior a la retirada y se quita.
  const sinUltima = new Recuento();
  for (const e of entradas) if (!(e.tipo === 'licitacion' && e.licitacion.actualizada.startsWith('2026-11-24T10:03'))) sinUltima.sumar(e);
  const r2 = sinUltima.resumen('2026-11-24');
  assert.equal(r2.quitadasPorRetirada, 1);
  assert.equal(r2.unicas, 4);
  assert.equal(r2.conPrimeraPublicacion, 2);
});

test('el recuento compara fechas y no el orden de lectura, y agrupa los motivos de invalidez', () => {
  const base = FIXTURE_2026_065;
  const version = (actualizada: string, primeraPublicacion: string | null): EntradaConector => ({
    tipo: 'licitacion',
    licitacion: { ...base, actualizada, primeraPublicacion },
    bruto: '',
  });
  const r = new Recuento();
  r.sumar(version('2026-11-24T09:00:00.000+01:00', '2026-11-24'));
  r.sumar(version('2026-11-20T09:00:00.000+01:00', '2026-11-20')); // llega después pero es más antigua
  r.sumar({ tipo: 'retirada', idOrigen: base.idOrigen, cuando: '2026-11-22T09:00:00.000+01:00' }); // anterior a la última
  r.sumar({ tipo: 'invalida', idOrigen: 'x', error: 'lotes[0].id: falta; lotes[3].id: falta', bruto: '' });
  const res = r.resumen('2026-11-24');
  assert.equal(res.unicas, 1);
  assert.equal(res.conPrimeraPublicacion, 1);
  assert.equal(res.soloInvalidas, 1);
  assert.deepEqual(res.motivos, [['lotes[].id: falta', 2]]);
});
