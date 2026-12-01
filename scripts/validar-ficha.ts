// Valida la ficha de un expediente preparado con scripts/preparar-pliegos.ts.
// Lee <carpeta>/ficha.json (FichaPliego), comprueba el esquema, las citas contra el texto
// de los PDF y la coherencia de importes, baremo y cierre. No accede a la red.
//
// Uso: node scripts/validar-ficha.ts <carpeta del expediente>...
// Sale con código 1 si alguna ficha tiene errores.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { FichaPliego, Licitacion } from '../src/contrato/index.ts';
import type { TextosPorDocumento } from '../src/validador/ficha.ts';
import { validarFicha } from '../src/validador/ficha.ts';

const carpetas = process.argv.slice(2);
if (!carpetas.length) {
  console.error('Uso: node scripts/validar-ficha.ts <carpeta del expediente>...');
  process.exit(2);
}
const leer = async (ruta: string) => JSON.parse(await readFile(ruta, 'utf8'));

for (const carpeta of carpetas) {
  console.log(`\n== ${carpeta}`);
  const esquema = FichaPliego.safeParse(await leer(join(carpeta, 'ficha.json')));
  if (!esquema.success) {
    console.log('ERROR de esquema:');
    for (const i of esquema.error.issues) console.log(`  ${i.path.join('.')}: ${i.message}`);
    process.exitCode = 1;
    continue;
  }
  const { documentos } = await leer(join(carpeta, 'documentos.json'));
  const textos: TextosPorDocumento = {};
  for (const d of documentos as { tipo: 'PCAP' | 'PPT' | 'cuadro_resumen' | 'anexo' }[]) textos[d.tipo] = await leer(join(carpeta, `texto-${d.tipo}.json`));
  const licitacion = Licitacion.parse(await leer(join(carpeta, 'licitacion.json')));
  const r = validarFicha(esquema.data.ficha, textos, licitacion);
  for (const e of r.errores) console.log(`  ERROR  ${e}`);
  for (const a of r.avisos) console.log(`  aviso  ${a}`);
  console.log(r.errores.length ? `  -> con_errores (${r.errores.length})` : `  -> validada${r.avisos.length ? ` con ${r.avisos.length} avisos` : ''}`);
  if (r.errores.length) process.exitCode = 1;
}
