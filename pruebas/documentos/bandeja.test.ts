// Pruebas de "Buscar pliegos en Descargas" con una carpeta temporal.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Licitacion } from '../../src/contrato/index.ts';
import { importarDesdeCarpeta } from '../../src/documentos/bandeja.ts';
import { pdfMinimo } from '../ayuda/pdf-minimo.ts';

const calvia = Licitacion.parse(JSON.parse(await readFile(join(import.meta.dirname, '..', 'fixtures', 'licitacion-placsp-2026-065.json'), 'utf8')));
const otra: Licitacion = {
  ...calvia,
  id: 'placsp_perfiles:otra',
  idOrigen: 'otra',
  expediente: 'OTRA-1',
  documentos: [{ tipo: 'PCAP', nombre: '2026-065-PCAP.pdf', url: 'https://contrataciondelestado.es/x' }],
};

test('incorpora el PDF que coincide con un pliego, ignora el resto y no lo repite', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'bandeja-'));
  try {
    const descargas = join(dir, 'Descargas');
    await mkdir(join(descargas, '1. carpeta'), { recursive: true });
    await writeFile(join(descargas, 'DOC202611241421462026-065-PCAP.pdf'), pdfMinimo('PCAP de Calvia'));
    await writeFile(join(descargas, '1. carpeta', 'DOC202611241421252026-065---PPT.pdf'), pdfMinimo('PPT de Calvia'));
    await writeFile(join(descargas, 'Acta de grado.pdf'), 'no es un pliego y no se abre');
    const pliegos = join(dir, 'pliegos');

    const r1 = await importarDesdeCarpeta(descargas, [calvia], pliegos);
    assert.deepEqual(r1.map((x) => [x.estado, x.expediente]).sort(), [['importado', '2026-065'], ['importado', '2026-065']]);
    const info = JSON.parse(await readFile(join(pliegos, '2026-065', 'documentos.json'), 'utf8'));
    assert.deepEqual(info.documentos.map((d: { tipo: string }) => d.tipo), ['PCAP', 'PPT']);

    const r2 = await importarDesdeCarpeta(descargas, [calvia], pliegos);
    assert.ok(r2.every((x) => x.estado === 'ya_estaba'));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('si el nombre coincide con varias licitaciones, no adivina', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'bandeja-'));
  try {
    await writeFile(join(dir, '2026-065-PCAP.pdf'), pdfMinimo('x'));
    const r = await importarDesdeCarpeta(dir, [calvia, otra], join(dir, 'pliegos'));
    assert.equal(r.length, 1);
    assert.equal(r[0]!.estado, 'ambiguo');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
