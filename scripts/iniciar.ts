// Arranque sencillo del panel, pensado para quien no es técnico. Lo usan "Abrir panel.cmd"
// (Windows), "Abrir panel.command" (macOS) y el atajo /abrir-panel de Claude.
//   1. Comprueba que Node.js es la versión 24 o superior.
//   2. La primera vez (o si cambió package-lock.json), instala los componentes con `npm ci`.
//   3. Arranca el panel (scripts/aplicacion.ts) con los mismos argumentos.
// Solo usa módulos internos de Node, para poder ejecutarse antes de instalar nada.
//
// Uso: node scripts/iniciar.ts [--solo-preparar] [--abrir] [--puerto 4173] [--fecha AAAA-MM-DD]
import { existsSync, statSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { join } from 'node:path';

const RAIZ = join(import.meta.dirname, '..');
const VERSION_MINIMA = 24;

const version = Number(process.versions.node.split('.')[0]);
if (version < VERSION_MINIMA) {
  console.log(`Este programa necesita Node.js ${VERSION_MINIMA} o superior y tienes la ${process.versions.node}.`);
  console.log('Instala la versión LTS desde https://nodejs.org y vuelve a abrirlo.');
  process.exit(1);
}

// npm ci deja node_modules/.package-lock.json: si falta o es más antiguo que package-lock.json,
// hay que (re)instalar.
const marca = join(RAIZ, 'node_modules', '.package-lock.json');
const lock = join(RAIZ, 'package-lock.json');
const hayQueInstalar = !existsSync(marca) || statSync(lock).mtimeMs > statSync(marca).mtimeMs;

if (hayQueInstalar) {
  console.log('Preparando el programa (solo la primera vez): instalando los componentes. Puede tardar un par de minutos...');
  // shell: true para que funcione `npm` en Windows (npm.cmd). Los argumentos son fijos.
  const r = spawnSync('npm', ['ci', '--no-audit', '--no-fund'], { cwd: RAIZ, stdio: 'inherit', shell: true });
  if (r.status !== 0) {
    console.log('\nNo se pudieron instalar los componentes. Comprueba tu conexión a internet y vuelve a intentarlo.');
    console.log('Si sigue fallando, abre esta carpeta en Claude y escribe /problema.');
    process.exit(1);
  }
  console.log('Componentes instalados.\n');
}

const args = process.argv.slice(2);
if (args.includes('--solo-preparar')) {
  console.log('Todo listo. Para abrir el panel: node scripts/iniciar.ts --abrir');
  process.exit(0);
}

const panel = spawn(process.execPath, [join(RAIZ, 'scripts', 'aplicacion.ts'), ...args], { cwd: RAIZ, stdio: 'inherit' });
panel.on('exit', (codigo) => process.exit(codigo ?? 0));
for (const senal of ['SIGINT', 'SIGTERM'] as const) process.on(senal, () => panel.kill(senal));
