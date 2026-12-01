// Programa local del panel. Lo abre "Abrir panel.cmd" con doble clic (Windows) o
// `node scripts/aplicacion.ts --abrir` (cualquier sistema): arranca, abre el navegador
// y sirve el panel con sus botones (agregar PDF, descargar pliegos, buscar en Descargas, buscar
// licitaciones nuevas y analizar con IA). Solo se puede usar desde este ordenador.
// La clave de la API de Claude se lee de .env (ANTHROPIC_API_KEY=...), que no se sube al repositorio.
//
// Uso: node scripts/aplicacion.ts [--puerto 4173] [--abrir] [--fecha 2026-11-24]
import { parseArgs } from 'node:util';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { crearAplicacion } from '../src/aplicacion/servidor.ts';

const RAIZ = join(import.meta.dirname, '..');
if (existsSync(join(RAIZ, '.env'))) process.loadEnvFile(join(RAIZ, '.env'));

const { values } = parseArgs({
  options: {
    puerto: { type: 'string', default: '4173' },
    abrir: { type: 'boolean', default: false },
    fecha: { type: 'string', default: '2026-11-24' },
  },
});

// Carpeta de descargas: CARPETA_DESCARGAS en .env si se indica; si no, la primera que exista
// (XDG_DOWNLOAD_DIR en Linux, ~/Downloads, ~/Descargas). Si no existe ninguna, ~/Downloads.
function carpetaDescargas(): string {
  const candidatas = [
    process.env.CARPETA_DESCARGAS,
    process.env.XDG_DOWNLOAD_DIR,
    join(homedir(), 'Downloads'),
    join(homedir(), 'Descargas'),
  ].filter((c): c is string => Boolean(c));
  return candidatas.find((c) => existsSync(c)) ?? join(homedir(), 'Downloads');
}

// Abre la URL en el navegador por defecto de cada sistema. Si falla, solo avisa.
function abrirNavegador(url: string): void {
  const [comando, args]: [string, string[]] =
    process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]]
    : process.platform === 'darwin' ? ['open', [url]]
    : ['xdg-open', [url]];
  const hijo = spawn(comando, args, { detached: true, stdio: 'ignore' });
  hijo.on('error', () => console.log(`No he podido abrir el navegador: abre ${url} a mano.`));
  hijo.unref();
}

const servidor = await crearAplicacion({ raiz: RAIZ, fechaPorDefecto: values.fecha, descargas: carpetaDescargas() });

// Solo escucha en IPv4 local. Se anuncia 127.0.0.1 y no "localhost", porque en algunos equipos
// "localhost" se resuelve primero a IPv6 (::1) y no conectaría.
servidor.listen(Number(values.puerto), '127.0.0.1', () => {
  const url = `http://127.0.0.1:${values.puerto}`;
  console.log(`Panel de licitaciones abierto en ${url}`);
  console.log('Deja esta ventana abierta mientras lo usas. Para cerrarlo, cierra esta ventana.');
  if (values.abrir) abrirNavegador(url);
});
