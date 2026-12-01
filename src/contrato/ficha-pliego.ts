// Paso de IA 2: ficha de una licitación sacada de sus pliegos (PCAP y PPT).
// FichaPliegoIA es lo que devuelve el modelo; FichaPliego es lo que se guarda.
// Regla: cada dato lleva su cita, y lo que no está en el pliego va a null.
import * as z from 'zod';
import { Cita, DocumentoPliego, dato } from './comun.ts';

export const CriterioBaremo = z.strictObject({
  criterio: z.string(),
  tipo: z
    .enum(['automatico', 'juicio_de_valor'])
    .describe('automatico: se valora con fórmula o de forma objetiva; juicio_de_valor: valoración subjetiva'),
  puntos: z.number().nullable().describe('Puntuación máxima del criterio'),
  comoSeCalcula: z.string().describe('Fórmula o forma de valorarlo, tal como la describe el pliego'),
  lote: z.string().nullable().describe('Lote al que se aplica; null si es para todos'),
  cita: Cita,
});
export type CriterioBaremo = z.infer<typeof CriterioBaremo>;

export const FichaPliegoIA = z.strictObject({
  expediente: z.string(),

  quePiden: z.strictObject({
    resumen: z.string().describe('Objeto del contrato y trabajos, en 3 o 4 líneas'),
    trabajos: z.array(z.string()).describe('Trabajos o entregables concretos que pide el PPT'),
    lotes: z.array(z.strictObject({ id: z.string(), descripcion: z.string() })),
    cita: Cita,
  }),

  cuantoPagan: z.strictObject({
    presupuestoSinIva: dato(z.number(), 'Presupuesto base de licitación sin IVA, en euros'),
    presupuestoConIva: dato(z.number(), 'Presupuesto base de licitación con impuestos (IVA, o IGIC en Canarias), en euros'),
    valorEstimado: dato(z.number(), 'Valor estimado del contrato, en euros'),
    duracion: dato(z.string(), 'Duración del contrato'),
    prorrogas: dato(z.string(), 'Prórrogas previstas y su duración'),
    formaPago: dato(z.string(), 'Forma y plazos de pago (mensual, por hitos, a la entrega…)'),
  }),

  baremo: z.strictObject({
    criterios: z.array(CriterioBaremo),
    puntuacionTotal: z.number().nullable().describe('Suma máxima según el pliego'),
    formulaPrecio: dato(z.string(), 'Fórmula exacta de valoración del precio, copiada del pliego'),
    bajaTemeraria: dato(
      z.string(),
      'Cuándo una oferta se considera anormalmente baja: umbral, fórmula o remisión legal (art. 149 LCSP, art. 85 RGLCAP)',
    ),
    umbralMinimoTecnico: dato(z.string(), 'Puntuación mínima en criterios de juicio de valor para seguir en el procedimiento'),
  }),

  cierre: z.strictObject({
    fecha: dato(z.string(), 'Último día de presentación, AAAA-MM-DD'),
    hora: dato(z.string(), 'Hora límite, HH:MM, hora local del órgano'),
    dondeSePresenta: dato(z.string(), 'Plataforma o lugar de presentación'),
    idiomaOferta: dato(z.string(), 'Idiomas en los que se puede presentar la oferta, según el pliego'),
  }),

  solvencia: z.strictObject({
    economica: dato(z.string(), 'Solvencia económica y financiera exigida'),
    tecnica: dato(z.string(), 'Solvencia técnica o profesional exigida'),
    clasificacion: dato(z.string(), 'Clasificación empresarial exigida o admitida (grupo, subgrupo, categoría)'),
  }),

  documentacion: z
    .array(
      z.strictObject({
        nombre: z.string(),
        sobre: z.string().nullable().describe('Sobre o archivo electrónico en el que va'),
        cita: Cita.nullable(),
      }),
    )
    .describe('Documentos que hay que presentar'),

  dudas: z
    .array(z.string())
    .describe('Contradicciones entre documentos, datos que no cuadran con el anuncio o puntos que debe revisar una persona'),
}).describe(
  'Ficha en castellano aunque el pliego esté en catalán, euskera, gallego u otra lengua. Solo el texto de las citas va en el idioma original del pliego',
);
export type FichaPliegoIA = z.infer<typeof FichaPliegoIA>;

export const MetaFicha = z.strictObject({
  licitacionId: z.string(),
  documentos: z.array(z.strictObject({ tipo: DocumentoPliego, nombre: z.string(), sha256: z.string() })),
  modelo: z.string(),
  versionPrompt: z.string(),
  extraidaEn: z.iso.datetime({ offset: true }),
});

export const FichaPliego = z.strictObject({
  meta: MetaFicha,
  ficha: FichaPliegoIA,
});
export type FichaPliego = z.infer<typeof FichaPliego>;
