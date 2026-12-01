// Pruebas del programa local con red y API de Claude simuladas: panel, jornadas, "Agregar PDF",
// descarga, "Buscar licitaciones nuevas", "Analizar con IA" y protección frente a otras webs.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Server } from 'node:http';
import type Anthropic from '@anthropic-ai/sdk';
import { crearAplicacion } from '../../src/aplicacion/servidor.ts';
import { olvidarMemoria } from '../../src/documentos/descarga.ts';
import { pdfMinimo } from '../ayuda/pdf-minimo.ts';

const FIXTURES = join(import.meta.dirname, '..', 'fixtures');
const fixture = JSON.parse(await readFile(join(FIXTURES, 'licitacion-placsp-2026-065.json'), 'utf8'));
const atomPerfiles = await readFile(join(FIXTURES, 'placsp_perfiles', '2026-065.atom'), 'utf8');
const atomAgregadas = await readFile(join(FIXTURES, 'placsp_agregadas', 'muestra.atom'), 'utf8');

let dir: string;
let servidor: Server;
let base: string;
const pedidas: string[] = [];
let llamadasIa = 0;

/** Red simulada: catálogo de datos.gob.es y feeds del día. El resto responde 500. */
const pedir = (async (u: URL | string) => {
  const url = String(u);
  pedidas.push(url);
  if (url.startsWith('https://datos.gob.es/apidata/catalog/dataset/')) {
    const sindicacion = url.includes('perfiles') ? 'sindicacion_643/licitacionesPerfilesContratanteCompleto3' : 'sindicacion_1044/PlataformasAgregadasSinMenores';
    return Response.json({ result: { items: [{ distribution: [{ format: { value: 'application/atom+xml' }, accessURL: `https://contrataciondelsectorpublico.gob.es/sindicacion/${sindicacion}.atom` }] }] } });
  }
  if (url.endsWith('licitacionesPerfilesContratanteCompleto3.atom')) return new Response(atomPerfiles);
  if (url.endsWith('PlataformasAgregadasSinMenores.atom')) return new Response(atomAgregadas);
  return new Response('', { status: 500 });
}) as typeof fetch;

/** Ficha mínima que cita el texto del PDF de prueba. */
const cita = { documento: 'PCAP', pagina: 1, texto: 'Pliego de prueba con importe' };
const vacio = { valor: null, cita: null };
const fichaIa = {
  expediente: '2026-065',
  quePiden: { resumen: 'Prueba.', trabajos: [], lotes: [], cita },
  cuantoPagan: { presupuestoSinIva: vacio, presupuestoConIva: vacio, valorEstimado: vacio, duracion: vacio, prorrogas: vacio, formaPago: vacio },
  baremo: { criterios: [{ criterio: 'Precio', tipo: 'automatico', puntos: 100, comoSeCalcula: 'Fórmula', lote: null, cita }], puntuacionTotal: 100, formulaPrecio: vacio, bajaTemeraria: vacio, umbralMinimoTecnico: vacio },
  cierre: { fecha: vacio, hora: vacio, dondeSePresenta: vacio, idiomaOferta: vacio },
  solvencia: { economica: vacio, tecnica: vacio, clasificacion: vacio },
  documentacion: [],
  dudas: [],
};
const clienteIa = {
  beta: {
    messages: {
      stream: () => {
        llamadasIa++;
        return {
          finalMessage: async () => ({
            stop_reason: 'end_turn',
            parsed_output: fichaIa,
            usage: { input_tokens: 10_000, output_tokens: 2_000 },
            model: 'claude-opus-5-5',
            content: [],
          }),
        };
      },
    },
  },
} as unknown as Anthropic;

before(async () => {
  olvidarMemoria();
  dir = await mkdtemp(join(tmpdir(), 'aplicacion-'));
  await mkdir(join(dir, 'datos', 'placsp_perfiles'), { recursive: true });
  await writeFile(join(dir, 'datos', 'placsp_perfiles', 'licitaciones-2026-11-24.json'), JSON.stringify([fixture]));
  servidor = await crearAplicacion({
    raiz: dir,
    fechaPorDefecto: '2026-11-24',
    descargas: null,
    pedir,
    clienteIa,
    dormir: async () => {},
    ahora: () => new Date('2026-11-25T08:00:00Z'),
  });
  await new Promise<void>((r) => servidor.listen(0, '127.0.0.1', () => r()));
  base = `http://127.0.0.1:${(servidor.address() as { port: number }).port}`;
});
after(async () => {
  servidor.close();
  await rm(dir, { recursive: true, force: true });
});

const id = encodeURIComponent(fixture.id);
const expediente = () => join(dir, 'pliegos', '2026-11-24', '2026-065');

test('sirve el panel de la jornada con los datos del programa local', async () => {
  const res = await fetch(base + '/?fecha=2026-11-24');
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.ok(html.includes('"conServidor":true'));
  assert.ok(html.includes('"jornadas":["2026-11-24"]'));
});

test('"Agregar PDF" guarda el PDF, detecta el tipo por el nombre y saca el texto', async () => {
  const res = await fetch(`${base}/api/pdf?id=${id}&nombre=${encodeURIComponent('2026-065-PCAP.pdf')}&tipo=auto`, {
    method: 'POST',
    body: pdfMinimo('Pliego de prueba con importe'),
  });
  const j = await res.json();
  assert.equal(res.status, 200, JSON.stringify(j));
  assert.equal(j.documento.tipo, 'PCAP');
  const info = JSON.parse(await readFile(join(expediente(), 'documentos.json'), 'utf8'));
  assert.equal(info.documentos[0].nombre, '2026-065-PCAP.pdf');
  const panel = await (await fetch(base + '/')).text();
  assert.ok(panel.includes('"pliegosRecibidos":[{"tipo":"PCAP"'), 'el panel lo muestra como recibido');
});

test('rechaza lo que no es un PDF, un tipo que no se reconoce y una licitación que no existe', async () => {
  const noPdf = await fetch(`${base}/api/pdf?id=${id}&nombre=a.pdf&tipo=PPT`, { method: 'POST', body: 'hola' });
  assert.equal(noPdf.status, 400);
  assert.match((await noPdf.json()).error, /no es un PDF/);
  const sinTipo = await fetch(`${base}/api/pdf?id=${id}&nombre=documento.pdf&tipo=auto`, { method: 'POST', body: pdfMinimo('x') });
  assert.equal(sinTipo.status, 400);
  const otra = await fetch(`${base}/api/pdf?id=nada&nombre=a.pdf&tipo=PPT`, { method: 'POST', body: pdfMinimo('x') });
  assert.equal(otra.status, 404);
});

test('"Analizar con IA": estima el coste y después guarda una ficha validada', async () => {
  const estimacion = await (await fetch(`${base}/api/estimar?id=${id}`, { method: 'POST' })).json();
  assert.ok(estimacion.ok, JSON.stringify(estimacion));
  assert.equal(estimacion.paginas, 1);
  assert.ok(estimacion.costeUsd.min > 0 && estimacion.costeUsd.max >= estimacion.costeUsd.min);
  assert.equal(llamadasIa, 0, 'estimar no llama a la API');

  const analisis = await (await fetch(`${base}/api/analizar?id=${id}`, { method: 'POST' })).json();
  assert.ok(analisis.ok, JSON.stringify(analisis));
  assert.deepEqual(analisis.validacion.errores, []);
  assert.equal(llamadasIa, 1);
  assert.equal(analisis.costeUsd, 0.08); // 10.000 × 4 $/M + 2.000 × 20 $/M
  const guardada = JSON.parse(await readFile(join(expediente(), 'ficha.json'), 'utf8'));
  assert.equal(guardada.meta.versionPrompt, 'lector-pliegos-1');

  // Volver a analizar guarda la ficha anterior.
  await fetch(`${base}/api/analizar?id=${id}`, { method: 'POST' });
  assert.ok((await readdir(expediente())).includes('ficha.anterior.json'));
});

test('"Buscar licitaciones nuevas" lee los feeds del catálogo, los reparte por fecha y no repite antes de 15 minutos', async () => {
  const j = await (await fetch(`${base}/api/buscar-nuevas`, { method: 'POST' })).json();
  assert.ok(j.ok, JSON.stringify(j));
  const r = j.resultado;
  assert.equal(r.deCache, false);
  assert.deepEqual(r.fuentes.map((f: { error: string | null }) => f.error), [null, null]);
  assert.ok(r.fuentes[1].nuevas >= 2, 'las de agregadas son nuevas');
  // El anuncio previo de Navarra no tiene fecha de publicación: cuenta como cambio de una antigua.
  assert.equal(r.fuentes[1].antiguas, 1);
  assert.ok(r.porFecha.some((f: { fecha: string }) => f.fecha === '2026-11-24'));
  const agregadas = JSON.parse(await readFile(join(dir, 'datos', 'placsp_agregadas', 'licitaciones-2026-11-24.json'), 'utf8'));
  assert.ok(agregadas.some((l: { expediente: string }) => l.expediente === 'PcPG/2026/829652'));
  assert.equal(pedidas.filter((u) => u.includes('datos.gob.es')).length, 2, 'una consulta al catálogo por sindicación');
  assert.equal(pedidas.filter((u) => u.endsWith('.atom')).length, 2, 'un único feed por sindicación, sin seguir next');

  const otra = await (await fetch(`${base}/api/buscar-nuevas`, { method: 'POST' })).json();
  assert.equal(otra.resultado.deCache, true);
  assert.equal(pedidas.filter((u) => u.endsWith('.atom')).length, 2);
});

test('rechaza peticiones de otra web (Origin) o con otro Host', async () => {
  const otraWeb = await fetch(`${base}/api/pdf?id=${id}&nombre=a.pdf&tipo=PPT`, {
    method: 'POST',
    headers: { Origin: 'https://evil.example' },
    body: pdfMinimo('x'),
  });
  assert.equal(otraWeb.status, 403);
  const estado = await new Promise<number>((resolver) => {
    const req = request(`${base}/api/estado`, { headers: { Host: 'evil.example' } }, (res) => resolver(res.statusCode ?? 0));
    req.end();
  });
  assert.equal(estado, 403);
});

test('la descarga de una plataforma no autorizada (PLACSP) no hace ninguna petición a la plataforma', async () => {
  const antes = pedidas.length;
  const j = await (await fetch(`${base}/api/descargar?id=${id}`, { method: 'POST' })).json();
  assert.ok(j.ok);
  assert.ok(j.resultados.filter((r: { estado: string }) => r.estado !== 'omitido').every((r: { estado: string }) => r.estado === 'no_autorizada'));
  assert.equal(pedidas.length, antes);
});

test('sin clave de la API, "Analizar con IA" lo explica en vez de fallar', async () => {
  const sinIa = await crearAplicacion({ raiz: dir, fechaPorDefecto: '2026-11-24' });
  await new Promise<void>((r) => sinIa.listen(0, '127.0.0.1', () => r()));
  try {
    const url = `http://127.0.0.1:${(sinIa.address() as { port: number }).port}`;
    const res = await fetch(`${url}/api/analizar?id=${id}`, { method: 'POST' });
    if (process.env.ANTHROPIC_API_KEY) return; // con clave real, no se prueba (costaría dinero)
    assert.equal(res.status, 400);
    assert.match((await res.json()).error, /clave de la API/);
  } finally {
    sinIa.close();
  }
});
