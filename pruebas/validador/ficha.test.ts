// Pruebas del validador de fichas con una ficha y unos textos inventados. Sin red ni PDF.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { FichaPliegoIA, Licitacion } from '../../src/contrato/index.ts';
import type { FichaPliegoIA as Ficha } from '../../src/contrato/index.ts';
import { validarFicha } from '../../src/validador/ficha.ts';
import { normalizar } from '../../src/documentos/pdf.ts';

const licitacion = Licitacion.parse(
  JSON.parse(await readFile(join(import.meta.dirname, '..', 'fixtures', 'licitacion-placsp-2026-065.json'), 'utf8')),
);
const textos = {
  PCAP: [
    'Cuadro resumen\nPresupuesto base de licitación: 60.450,00 euros, IVA excluido.\nImporte con IVA: 73.144,50 euros.',
    'Criterios de adjudicación\nPrecio: hasta 60 puntos. Mejoras técni-\ncas: hasta 40 puntos.',
  ],
  PPT: ['El objeto es el suministro en modalidad SaaS de la aplicación de nóminas.'],
};
const cita = (documento: 'PCAP' | 'PPT', pagina: number, texto: string) => ({ documento, pagina, texto });
const vacio = { valor: null, cita: null };

function ficha(): Ficha {
  return FichaPliegoIA.parse({
    expediente: '2026-065',
    quePiden: { resumen: 'SaaS de nóminas.', trabajos: [], lotes: [], cita: cita('PPT', 1, 'suministro en modalidad SaaS de la aplicación') },
    cuantoPagan: {
      presupuestoSinIva: { valor: 60450, cita: cita('PCAP', 1, 'Presupuesto base de licitación: 60.450,00 euros') },
      presupuestoConIva: { valor: 73144.5, cita: cita('PCAP', 1, 'Importe con IVA: 73.144,50 euros') },
      valorEstimado: vacio, duracion: vacio, prorrogas: vacio, formaPago: vacio,
    },
    baremo: {
      criterios: [
        { criterio: 'Precio', tipo: 'automatico', puntos: 60, comoSeCalcula: 'Fórmula', lote: null, cita: cita('PCAP', 2, 'Precio: hasta 60 puntos') },
        { criterio: 'Mejoras', tipo: 'juicio_de_valor', puntos: 40, comoSeCalcula: 'Juicio', lote: null, cita: cita('PCAP', 2, 'Mejoras técnicas: hasta 40 puntos') },
      ],
      puntuacionTotal: 100, formulaPrecio: vacio, bajaTemeraria: vacio, umbralMinimoTecnico: vacio,
    },
    cierre: { fecha: { valor: '2026-12-09', cita: cita('PCAP', 1, 'Cuadro resumen') }, hora: vacio, dondeSePresenta: vacio, idiomaOferta: vacio },
    solvencia: { economica: vacio, tecnica: vacio, clasificacion: vacio },
    documentacion: [],
    dudas: [],
  });
}

test('una ficha coherente pasa sin errores (la cita partida con guion también se encuentra)', () => {
  const r = validarFicha(ficha(), textos, licitacion);
  assert.deepEqual(r.errores, []);
});

test('una cita inventada o en otra página es un error', () => {
  const f = ficha();
  f.quePiden.cita = cita('PPT', 1, 'mantenimiento de la sede electrónica municipal');
  f.baremo.criterios[0]!.cita = cita('PCAP', 1, 'Precio: hasta 60 puntos');
  const r = validarFicha(f, textos, licitacion);
  assert.ok(r.errores.some((e) => e.startsWith('quePiden: la cita no aparece')));
  assert.ok(r.errores.some((e) => /PCAP página 2, no en la 1/.test(e)));
});

test('los puntos que no suman la puntuación total y un valor sin cita son errores', () => {
  const f = ficha();
  f.baremo.criterios[1]!.puntos = 30;
  f.cuantoPagan.duracion = { valor: '1 año', cita: null };
  const r = validarFicha(f, textos, licitacion);
  assert.ok(r.errores.includes('baremo: los criterios suman 90 y la puntuación total es 100'));
  assert.ok(r.errores.includes('cuantoPagan.duracion: tiene valor pero no cita'));
});

test('un impuesto raro o un importe distinto del feed son avisos, no errores', () => {
  const f = ficha();
  f.cuantoPagan.presupuestoConIva.valor = 66495;
  f.cuantoPagan.presupuestoSinIva.valor = 60000;
  const r = validarFicha(f, textos, licitacion);
  assert.ok(r.avisos.some((a) => a.includes('el impuesto implícito')));
  assert.ok(r.avisos.some((a) => a.includes('el pliego dice 60000 y el feed 60450')));
});

test('normalizar quita acentos, mayúsculas, guiones de partición y espacios de más', () => {
  assert.equal(normalizar('Mejoras  técni-\ncas:\tHASTA'), 'mejoras tecnicas: hasta');
  assert.equal(normalizar('L’objecte'), "l'objecte");
});
