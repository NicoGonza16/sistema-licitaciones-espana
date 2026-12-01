// Aplica las migraciones en un PostgreSQL en memoria (PGlite) y comprueba que los
// check de la base coinciden con los enum del contrato.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { CategoriaTI, EstadoLicitacion, FuenteDatos, Licitacion, TipoDocumento } from '../src/contrato/index.ts';

const MIGRACIONES = join(import.meta.dirname, '..', 'db', 'migraciones');

async function baseConMigraciones() {
  const db = new PGlite();
  for (const f of (await readdir(MIGRACIONES)).filter((f) => f.endsWith('.sql')).sort()) {
    await db.exec(await readFile(join(MIGRACIONES, f), 'utf8'));
  }
  return db;
}

test('las migraciones se aplican y crean todas las tablas', async () => {
  const db = await baseConMigraciones();
  const r = await db.query<{ table_name: string }>(
    "select table_name from information_schema.tables where table_schema = 'public' order by 1",
  );
  assert.deepEqual(
    r.rows.map((x) => x.table_name),
    ['clasificaciones', 'decisiones', 'documentos', 'ejecuciones', 'evaluaciones_encaje', 'fichas_pliego', 'licitacion_versiones', 'licitaciones'],
  );
  await db.close();
});

test('los check de la base aceptan todos los valores del contrato', async () => {
  const db = await baseConMigraciones();
  const fixture = Licitacion.parse(
    JSON.parse(await readFile(join(import.meta.dirname, 'fixtures', 'licitacion-placsp-2026-065.json'), 'utf8')),
  );
  let n = 0;
  for (const fuente of FuenteDatos.options) {
    for (const estado of EstadoLicitacion.options) {
      const id = `prueba-${n++}`;
      await db.query(
        `insert into licitaciones (id, fuente, id_origen, expediente, titulo, organo, estado, actualizada, datos)
         values ($1, $2, $1, 'X', 'X', 'X', $3, now(), $4)`,
        [id, fuente, estado, JSON.stringify(fixture)],
      );
    }
  }
  for (const tipo of TipoDocumento.options) {
    await db.query(`insert into documentos (licitacion_id, tipo, url) values ('prueba-0', $1, $2)`, [tipo, `u-${tipo}`]);
  }
  for (const categoria of CategoriaTI.options) {
    await db.query(
      `insert into clasificaciones (licitacion_id, decision, categoria, motivo, origen) values ('prueba-0', 'si', $1, 'x', 'reglas')`,
      [categoria],
    );
  }
  await assert.rejects(
    db.query(`insert into clasificaciones (licitacion_id, decision, categoria, motivo, origen) values ('prueba-0', 'tal vez', 'no_ti', 'x', 'ia')`),
  );
  await db.close();
});

test('una licitación sin expediente (anuncio previo) se puede guardar', async () => {
  const db = await baseConMigraciones();
  await db.query(
    `insert into licitaciones (id, fuente, id_origen, expediente, titulo, organo, estado, actualizada, datos)
     values ('placsp_agregadas:x', 'placsp_agregadas', 'x', null, 'X', 'X', 'PRE', now(), '{}')`,
  );
  const r = await db.query<{ expediente: string | null }>(`select expediente from licitaciones where id = 'placsp_agregadas:x'`);
  assert.equal(r.rows[0]?.expediente, null);
  await db.close();
});
