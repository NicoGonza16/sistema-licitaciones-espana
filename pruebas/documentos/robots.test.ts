// Pruebas del lector de robots.txt con los de las plataformas reales (copiados el 28-29/11/2026).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analizarRobots, rutaPermitida } from '../../src/documentos/robots.ts';

test('la PLACSP lo prohíbe todo', () => {
  const r = analizarRobots('User-agent: *\nDisallow: /\n');
  assert.equal(rutaPermitida(r, '/FileSystem/servlet/GetDocumentByIdServlet?x=1'), false);
});

test('Cataluña lo permite todo y pide 1 segundo entre peticiones', () => {
  const r = analizarRobots('User-Agent: *\nAllow: /\nVisit-time: 18:00-07:00\nCrawl-delay: 1\nRequest-rate: 60/1m\n');
  assert.equal(rutaPermitida(r, '/portal-api/descarrega-document/30283173/x'), true);
  assert.equal(r.esperaSegundos, 1);
});

test('Galicia solo permite unas páginas concretas', () => {
  const r = analizarRobots('user-agent: *\nallow: /portada.jsp\nallow: /inicio.jsp\ndisallow: /\n');
  assert.equal(rutaPermitida(r, '/portada.jsp'), true);
  assert.equal(rutaPermitida(r, '/licitacion?N=829652'), false);
});

test('Euskadi: comodines y fin de ruta', () => {
  const r = analizarRobots(
    'User-agent:* \nDisallow: *expjaso509056/*\nDisallow: /*_partial.shtml$\nDisallow: /*/serv_proc_registro/*\n',
  );
  assert.equal(rutaPermitida(r, '/webkpe00-kpeperfi/es/contenidos/anuncio_contratacion/expjaso766529/es_doc/index.html'), true);
  assert.equal(rutaPermitida(r, '/webkpe00-kpeperfi/es/contenidos/anuncio_contratacion/expjaso509056/es_doc/index.html'), false);
  assert.equal(rutaPermitida(r, '/algo/pagina_partial.shtml'), false);
  assert.equal(rutaPermitida(r, '/algo/pagina_partial.shtml?x=1'), true);
});

test('gana la regla más larga y, si empatan, Allow; un grupo con nuestro nombre manda sobre *', () => {
  const r = analizarRobots('User-agent: *\nDisallow: /docs/\nAllow: /docs/publicos/\n');
  assert.equal(rutaPermitida(r, '/docs/privados/a.pdf'), false);
  assert.equal(rutaPermitida(r, '/docs/publicos/a.pdf'), true);
  const nuestro = analizarRobots('User-agent: *\nDisallow: /\n\nUser-agent: sistema-licitaciones\nAllow: /\n');
  assert.equal(rutaPermitida(nuestro, '/x'), true);
});

test('sin robots.txt (404) se representa sin reglas: todo permitido', () => {
  assert.equal(rutaPermitida(analizarRobots(''), '/sicpportal/ficha'), true);
});
