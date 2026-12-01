// Genera esquemas/*.json a partir del contrato Zod.
// Los de IA son los que se envían como salida estructurada; los demás sirven de documentación.
// Uso: npm run esquemas
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import * as z from 'zod';
import { ESQUEMAS_IA, FichaPliego, Licitacion, PerfilEmpresa, ConjuntoOro, VERSION_CONTRATO } from '../src/contrato/index.ts';

const SALIDA = join(import.meta.dirname, '..', 'esquemas');
const todos: Record<string, z.ZodType> = {
  ...ESQUEMAS_IA,
  licitacion: Licitacion,
  'ficha-pliego-guardada': FichaPliego,
  'perfil-empresa': PerfilEmpresa,
  'conjunto-oro': ConjuntoOro,
};

await mkdir(SALIDA, { recursive: true });
for (const [nombre, esquema] of Object.entries(todos)) {
  const json = { ...z.toJSONSchema(esquema), $comment: `Generado desde src/contrato (v${VERSION_CONTRATO}). No editar a mano.` };
  await writeFile(join(SALIDA, `${nombre}.json`), JSON.stringify(json, null, 2) + '\n');
  console.log(`esquemas/${nombre}.json`);
}
