// Programa local del panel: sirve el panel por jornadas (/?fecha=AAAA-MM-DD) y atiende sus botones:
// agregar PDF, descargar pliegos, buscar en Descargas, buscar licitaciones nuevas y analizar con IA.
// Solo escucha en 127.0.0.1 y rechaza peticiones de otras webs (cabeceras Host y Origin).
import { createServer } from 'node:http';
import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import { access, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type Anthropic from '@anthropic-ai/sdk';
import { ConjuntoOro } from '../contrato/index.ts';
import type { Licitacion } from '../contrato/index.ts';
import { generarPanel, cargarLicitaciones } from '../panel/generar.ts';
import { agregarPdf, carpetaDe, tipoDe, TIPOS_PREPARADOS } from '../documentos/preparar.ts';
import type { TipoPreparado } from '../documentos/preparar.ts';
import { descargarDocumentos, hostsAutorizados } from '../documentos/descarga.ts';
import { importarDesdeCarpeta } from '../documentos/bandeja.ts';
import { buscarNuevas, jornadasDisponibles, SINDICACIONES, ultimaBusqueda } from '../fuentes/feed-dia.ts';
import { analizarPliegos, estadoIa, estimarCoste } from '../ia/lector-pliegos.ts';

export interface ConfiguracionAplicacion {
  /** Raíz del proyecto: datos/, pliegos/ y pruebas/oro/ cuelgan de aquí. */
  raiz: string;
  fechaPorDefecto: string;
  /** Carpeta donde el equipo descarga los PDF (normalmente Descargas). */
  descargas?: string | null;
  /** Para pruebas: sustituye a la red (descargas de pliegos y feeds) y a las pausas entre peticiones. */
  pedir?: typeof fetch;
  dormir?: (ms: number) => Promise<void>;
  /** Para pruebas: fija el reloj de la búsqueda de licitaciones nuevas. */
  ahora?: () => Date;
  /** Para pruebas: sustituye al cliente de la API de Claude. */
  clienteIa?: Anthropic;
}

const MAX_PDF = 60 * 1024 * 1024;

class ErrorHttp extends Error {
  estado: number;
  constructor(estado: number, mensaje: string) {
    super(mensaje);
    this.estado = estado;
  }
}

async function leerCuerpo(req: IncomingMessage): Promise<Uint8Array> {
  const trozos: Buffer[] = [];
  let total = 0;
  for await (const trozo of req) {
    total += (trozo as Buffer).length;
    if (total > MAX_PDF) throw new ErrorHttp(413, 'El archivo pasa de 60 MB');
    trozos.push(trozo as Buffer);
  }
  return Buffer.concat(trozos);
}

function responder(res: ServerResponse, estado: number, cuerpo: unknown, tipo = 'application/json; charset=utf-8') {
  res.writeHead(estado, { 'Content-Type': tipo, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo));
}

const existe = (ruta: string) => access(ruta).then(() => true, () => false);

export async function crearAplicacion(cfg: ConfiguracionAplicacion) {
  /** Archivos de una jornada. */
  async function rutas(fecha: string) {
    const licitaciones: string[] = [];
    for (const s of SINDICACIONES) {
      const ruta = join(cfg.raiz, 'datos', s.fuente, `licitaciones-${fecha}.json`);
      if (await existe(ruta)) licitaciones.push(ruta);
    }
    const oro = join(cfg.raiz, 'pruebas', 'oro', `${fecha}.json`);
    return { licitaciones, oro: (await existe(oro)) ? oro : null, pliegos: join(cfg.raiz, 'pliegos', fecha) };
  }

  /** Busca una licitación por id en todas las jornadas, de la más reciente a la más antigua. */
  async function buscarLicitacion(id: string): Promise<{ l: Licitacion; fecha: string; pliegos: string }> {
    for (const fecha of await jornadasDisponibles(cfg.raiz)) {
      const r = await rutas(fecha);
      const l = (await cargarLicitaciones(r.licitaciones)).find((x) => x.id === id);
      if (l) return { l, fecha, pliegos: r.pliegos };
    }
    throw new ErrorHttp(404, 'No encuentro esa licitación');
  }

  const servidor: Server = createServer(async (req, res) => {
    try {
      const puerto = (servidor.address() as { port: number }).port;
      const propios = [`localhost:${puerto}`, `127.0.0.1:${puerto}`];
      if (!propios.includes(req.headers.host ?? '')) throw new ErrorHttp(403, 'Solo se puede usar desde este ordenador');
      const origen = req.headers.origin;
      if (origen && !propios.some((h) => origen === `http://${h}`)) throw new ErrorHttp(403, 'Petición de otra web rechazada');

      const url = new URL(req.url ?? '/', `http://${req.headers.host}`);
      const id = () => url.searchParams.get('id') ?? '';

      if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
        const jornadas = await jornadasDisponibles(cfg.raiz);
        const pedida = url.searchParams.get('fecha');
        const fecha = pedida && jornadas.includes(pedida) ? pedida : jornadas.includes(cfg.fechaPorDefecto) ? cfg.fechaPorDefecto : (jornadas[0] ?? cfg.fechaPorDefecto);
        const r = await rutas(fecha);
        const { html } = await generarPanel({
          fecha,
          ...r,
          conServidor: true,
          descargaAutomatica: hostsAutorizados(),
          jornadas,
          ia: estadoIa(),
          ultimaBusqueda: (await ultimaBusqueda(cfg.raiz))?.consultado ?? null,
        });
        return responder(res, 200, html, 'text/html; charset=utf-8');
      }
      if (req.method === 'GET' && url.pathname === '/api/estado') {
        return responder(res, 200, { ok: true, jornadas: await jornadasDisponibles(cfg.raiz), descargaAutomatica: hostsAutorizados(), ia: estadoIa() });
      }
      if (req.method === 'POST' && url.pathname === '/api/pdf') {
        const { l, pliegos } = await buscarLicitacion(id());
        const nombre = url.searchParams.get('nombre') || 'documento.pdf';
        const pedido = url.searchParams.get('tipo') ?? 'auto';
        const tipo: TipoPreparado | null = pedido === 'auto' ? tipoDe(nombre, l) : TIPOS_PREPARADOS.includes(pedido as TipoPreparado) ? (pedido as TipoPreparado) : null;
        if (!tipo) throw new ErrorHttp(400, `No sé si "${nombre}" es el PCAP, el PPT, el cuadro de características o un anexo: elige el tipo`);
        const datos = await leerCuerpo(req);
        try {
          return responder(res, 200, { ok: true, documento: await agregarPdf(pliegos, l, nombre, datos, tipo) });
        } catch (e) {
          throw new ErrorHttp(400, (e as Error).message);
        }
      }
      if (req.method === 'POST' && url.pathname === '/api/descargar') {
        const { l, pliegos } = await buscarLicitacion(id());
        return responder(res, 200, { ok: true, resultados: await descargarDocumentos(l, { dirFecha: pliegos, pedir: cfg.pedir, dormir: cfg.dormir }) });
      }
      if (req.method === 'POST' && url.pathname === '/api/buscar-descargas') {
        if (!cfg.descargas) throw new ErrorHttp(400, 'No hay carpeta de Descargas configurada');
        // Solo las licitaciones revisadas de cada jornada: así un nombre genérico como "PCAP.pdf" no se cuela en otra.
        const resultados = [];
        for (const fecha of await jornadasDisponibles(cfg.raiz)) {
          const r = await rutas(fecha);
          if (!r.oro) continue;
          const oro = ConjuntoOro.parse(JSON.parse(await readFile(r.oro, 'utf8')));
          const vigiladas = (await cargarLicitaciones(r.licitaciones)).filter((l) => oro.licitaciones.some((o) => o.idOrigen === l.idOrigen));
          resultados.push(...(await importarDesdeCarpeta(cfg.descargas, vigiladas, r.pliegos)));
        }
        return responder(res, 200, { ok: true, carpeta: cfg.descargas, resultados });
      }
      if (req.method === 'POST' && url.pathname === '/api/buscar-nuevas') {
        return responder(res, 200, { ok: true, resultado: await buscarNuevas({ raiz: cfg.raiz, pedir: cfg.pedir, dormir: cfg.dormir, ahora: cfg.ahora }) });
      }
      if (req.method === 'POST' && url.pathname === '/api/estimar') {
        const { l, pliegos } = await buscarLicitacion(id());
        try {
          return responder(res, 200, { ok: true, ...(await estimarCoste(join(pliegos, carpetaDe(l)))) });
        } catch (e) {
          throw new ErrorHttp(400, (e as Error).message);
        }
      }
      if (req.method === 'POST' && url.pathname === '/api/analizar') {
        if (!cfg.clienteIa && !estadoIa().disponible) throw new ErrorHttp(400, estadoIa().motivo ?? 'La IA no está disponible');
        const { l, pliegos } = await buscarLicitacion(id());
        try {
          const r = await analizarPliegos(join(pliegos, carpetaDe(l)), l, cfg.clienteIa);
          return responder(res, 200, { ok: true, validacion: r.validacion, costeUsd: r.costeUsd, copiaAnterior: Boolean(r.copiaAnterior) });
        } catch (e) {
          throw new ErrorHttp(502, `No se pudo analizar: ${(e as Error).message}`);
        }
      }
      throw new ErrorHttp(404, 'No existe');
    } catch (e) {
      const estado = e instanceof ErrorHttp ? e.estado : 500;
      responder(res, estado, { ok: false, error: e instanceof ErrorHttp ? e.message : `Error interno: ${(e as Error).message}` });
    }
  });
  // El análisis con IA puede tardar varios minutos.
  servidor.requestTimeout = 15 * 60_000;
  return servidor;
}
