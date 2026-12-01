// Pruebas de la descarga automática sin red: las plataformas se simulan con una función "pedir".
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Licitacion } from '../../src/contrato/index.ts';
import { dentroDeHorario, descargarDocumentos, olvidarMemoria } from '../../src/documentos/descarga.ts';
import { pdfMinimo } from '../ayuda/pdf-minimo.ts';

const base = Licitacion.parse(JSON.parse(await readFile(join(import.meta.dirname, '..', 'fixtures', 'licitacion-placsp-2026-065.json'), 'utf8')));
const catalana: Licitacion = {
  ...base,
  id: 'placsp_agregadas:prueba',
  expediente: 'PRUEBA-1',
  documentos: [
    { tipo: 'PCAP', nombre: 'PCAP prueba.pdf', url: 'https://contractaciopublica.cat/portal-api/descarrega-document/1/a' },
    { tipo: 'PPT', nombre: 'PPT prueba.pdf', url: 'https://contractaciopublica.cat/portal-api/descarrega-document/2/b' },
    { tipo: 'anexo', nombre: 'Model oferta.docx', url: 'https://contractaciopublica.cat/portal-api/descarrega-document/3/c' },
  ],
};
const DE_NOCHE = () => new Date('2026-11-30T21:00:00+01:00'); // 21:00 peninsular, dentro de 20:00-07:00
const DE_DIA = () => new Date('2026-11-30T11:00:00+01:00');
const sinEspera = async () => {};

function plataforma(robots: string | null) {
  const pedidas: string[] = [];
  const pedir = (async (url: URL | string) => {
    const u = String(url);
    pedidas.push(u);
    if (u.endsWith('/robots.txt')) return robots == null ? new Response('', { status: 404 }) : new Response(robots);
    return new Response(pdfMinimo(`Documento ${u.split('/').at(-2)}`), { headers: { 'Content-Type': 'application/pdf' } });
  }) as typeof fetch;
  return { pedir, pedidas };
}

beforeEach(() => olvidarMemoria());

test('el horario de Cataluña (20:00-07:00) cruza la medianoche', () => {
  const h = { desde: '20:00', hasta: '07:00' };
  assert.equal(dentroDeHorario(h, DE_NOCHE()), true);
  assert.equal(dentroDeHorario(h, new Date('2026-11-30T06:59:00+01:00')), true);
  assert.equal(dentroDeHorario(h, DE_DIA()), false);
});

test('descarga y prepara el PCAP y el PPT de una plataforma autorizada, y omite lo que no es PDF', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'descarga-'));
  try {
    const { pedir, pedidas } = plataforma('User-Agent: *\nAllow: /\nCrawl-delay: 1\n');
    const r = await descargarDocumentos(catalana, { dirFecha: dir, pedir, dormir: sinEspera, ahora: DE_NOCHE });
    assert.deepEqual(r.map((x) => x.estado), ['descargado', 'descargado', 'omitido']);
    assert.equal(pedidas.filter((u) => u.endsWith('robots.txt')).length, 1, 'el robots.txt se lee una vez');
    const info = JSON.parse(await readFile(join(dir, 'PRUEBA-1', 'documentos.json'), 'utf8'));
    assert.deepEqual(info.documentos.map((d: { tipo: string }) => d.tipo), ['PCAP', 'PPT']);
    const texto = JSON.parse(await readFile(join(dir, 'PRUEBA-1', 'texto-PCAP.json'), 'utf8'));
    assert.match(texto[0], /Documento 1/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('fuera de horario, sin autorización o con el robots.txt en contra no descarga nada', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'descarga-'));
  try {
    const dia = plataforma('User-Agent: *\nAllow: /\n');
    const r1 = await descargarDocumentos(catalana, { dirFecha: dir, pedir: dia.pedir, dormir: sinEspera, ahora: DE_DIA });
    assert.ok(r1.slice(0, 2).every((x) => x.estado === 'fuera_de_horario'));
    assert.equal(dia.pedidas.length, 0);

    const estado = plataforma('User-agent: *\nDisallow: /\n');
    const r2 = await descargarDocumentos(base, { dirFecha: dir, pedir: estado.pedir, dormir: sinEspera, ahora: DE_NOCHE });
    assert.ok(r2.filter((x) => x.estado !== 'omitido').every((x) => x.estado === 'no_autorizada'));
    assert.equal(estado.pedidas.length, 0, 'a una plataforma no autorizada no se le pide ni el robots.txt');

    const cerrada = plataforma('User-agent: *\nDisallow: /portal-api/\n');
    const r3 = await descargarDocumentos(catalana, { dirFecha: dir, pedir: cerrada.pedir, dormir: sinEspera, ahora: DE_NOCHE });
    assert.ok(r3.slice(0, 2).every((x) => x.estado === 'bloqueado_por_robots'));
    assert.deepEqual(cerrada.pedidas, ['https://contractaciopublica.cat/robots.txt']);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('el modo simulación comprueba todo pero no descarga ningún pliego', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'descarga-'));
  try {
    const { pedir, pedidas } = plataforma('User-Agent: *\nAllow: /\n');
    const r = await descargarDocumentos(catalana, { dirFecha: dir, simular: true, pedir, dormir: sinEspera, ahora: DE_NOCHE });
    assert.deepEqual(r.map((x) => x.estado), ['simulado', 'simulado', 'omitido']);
    assert.deepEqual(pedidas, ['https://contractaciopublica.cat/robots.txt']);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
